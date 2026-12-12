import {
  AbortMultipartUploadCommand,
  CopyObjectCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash } from "node:crypto";
import { z } from "zod";
import type { ObjectInspection, ObjectStorage } from "../types/storage.js";
import { hashReadable, hashReadableInto } from "./stream-integrity.js";
import { LocalFilesystemStorage } from "./local-filesystem-storage.js";

const optionalSecret = z.preprocess((value) => value === "" ? undefined : value, z.string().min(1).optional());
const r2EnvironmentSchema = z.object({
  STORAGE_PROVIDER: z.enum(["disabled", "r2", "local_filesystem"]).default("disabled"),
  LOCAL_STORAGE_ROOT: z.string().min(1).default(".local-storage"),
  R2_ENDPOINT: optionalSecret,
  R2_REGION: z.string().min(1).default("auto"),
  R2_BUCKET: optionalSecret,
  R2_ACCESS_KEY_ID: optionalSecret,
  R2_SECRET_ACCESS_KEY: optionalSecret,
  R2_UPLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
  R2_DOWNLOAD_URL_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
  STORAGE_VERIFY_MAX_BYTES: z.coerce.number().int().positive().default(5 * 1024 * 1024 * 1024),
  STORAGE_VERIFY_TIMEOUT_SECONDS: z.coerce.number().int().min(30).max(7200).default(1800),
}).superRefine((value, context) => {
  if (value.STORAGE_PROVIDER !== "r2") return;
  for (const field of ["R2_ENDPOINT", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"] as const) {
    if (!value[field]) context.addIssue({ code: "custom", path: [field], message: `${field} is required for R2` });
  }
  if (value.R2_ENDPOINT && !/^https:\/\/[^/]+\.r2\.cloudflarestorage\.com$/.test(value.R2_ENDPOINT)) {
    context.addIssue({ code: "custom", path: ["R2_ENDPOINT"], message: "R2 endpoint must use the Cloudflare account endpoint" });
  }
});

type R2Configuration = {
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  uploadUrlTtlSeconds: number;
  downloadUrlTtlSeconds?: number;
  verifyMaxBytes?: number;
  verifyTimeoutSeconds?: number;
};

export class R2StorageError extends Error {
  constructor(readonly code: "object_missing" | "final_object_conflict" | "storage_failure") {
    super(code);
  }
}

export function createConfiguredObjectStorage(source: NodeJS.ProcessEnv): ObjectStorage | null {
  const value = r2EnvironmentSchema.parse(source);
  if (value.STORAGE_PROVIDER === "disabled") return null;
  if (value.STORAGE_PROVIDER === "local_filesystem")return new LocalFilesystemStorage(value.LOCAL_STORAGE_ROOT,{maxBytes:value.STORAGE_VERIFY_MAX_BYTES,timeoutMs:value.STORAGE_VERIFY_TIMEOUT_SECONDS*1000});
  return new R2S3Storage({
    endpoint: value.R2_ENDPOINT!,
    region: value.R2_REGION,
    bucket: value.R2_BUCKET!,
    accessKeyId: value.R2_ACCESS_KEY_ID!,
    secretAccessKey: value.R2_SECRET_ACCESS_KEY!,
    uploadUrlTtlSeconds: value.R2_UPLOAD_URL_TTL_SECONDS,
    downloadUrlTtlSeconds: value.R2_DOWNLOAD_URL_TTL_SECONDS,
    verifyMaxBytes: value.STORAGE_VERIFY_MAX_BYTES,
    verifyTimeoutSeconds: value.STORAGE_VERIFY_TIMEOUT_SECONDS,
  });
}

export class R2S3Storage implements ObjectStorage {
  readonly provider = "s3" as const;
  readonly #client: S3Client;
  readonly #bucket: string;
  readonly #uploadUrlTtlSeconds: number;
  readonly #downloadUrlTtlSeconds: number;
  readonly #limits: { maxBytes: number; timeoutMs: number };

  constructor(configuration: R2Configuration, client?: S3Client) {
    this.#bucket = configuration.bucket;
    this.#uploadUrlTtlSeconds = configuration.uploadUrlTtlSeconds;
    this.#downloadUrlTtlSeconds = configuration.downloadUrlTtlSeconds ?? 300;
    this.#limits = { maxBytes: configuration.verifyMaxBytes ?? 5 * 1024 ** 3, timeoutMs: (configuration.verifyTimeoutSeconds ?? 1800) * 1000 };
    this.#client = client ?? new S3Client({
      endpoint: configuration.endpoint,
      region: configuration.region,
      credentials: {
        accessKeyId: configuration.accessKeyId,
        secretAccessKey: configuration.secretAccessKey,
      },
    });
  }

  async createPresignedPut(input: { objectKey: string; contentType: string; sizeBytes: number; expiresAt: Date }) {
    const requestedTtl = Math.floor((input.expiresAt.getTime() - Date.now()) / 1000);
    const expiresIn = Math.max(1, Math.min(requestedTtl, this.#uploadUrlTtlSeconds));
    const stagingKey = toStagingKey(input.objectKey);
    const command = new PutObjectCommand({
      Bucket: this.#bucket,
      Key: stagingKey,
      ContentType: input.contentType,
      ContentLength: input.sizeBytes,
    });
    return {
      url: await getSignedUrl(this.#client, command, { expiresIn }),
      method: "PUT" as const,
      headers: { "content-type": input.contentType },
      expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
    };
  }

  async createPresignedGet(input: { objectKey: string; displayName: string; contentType?: string; contentDisposition?: "inline" | "attachment"; expiresAt: Date }) {
    const requestedTtl = Math.floor((input.expiresAt.getTime() - Date.now()) / 1000);
    const expiresIn = Math.max(1, Math.min(requestedTtl, this.#downloadUrlTtlSeconds));
    const safeName = input.displayName.replace(/[\r\n"\\]/g, "_").slice(0, 180) || "download.zip";
    const command = new GetObjectCommand({
      Bucket: this.#bucket,
      Key: input.objectKey,
      ResponseContentDisposition: `${input.contentDisposition ?? "attachment"}; filename="${safeName}"`,
      ResponseContentType: input.contentType ?? "application/zip",
    });
    return { url: await getSignedUrl(this.#client, command, { expiresIn }), method: "GET" as const, expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString() };
  }

  async beginMultipart(input: { objectKey: string; contentType: string }) {
    try {
      const result = await this.#client.send(new CreateMultipartUploadCommand({
        Bucket: this.#bucket,
        Key: toStagingKey(input.objectKey),
        ContentType: input.contentType,
      }));
      if (!result.UploadId) throw new R2StorageError("storage_failure");
      return { providerUploadId: result.UploadId };
    } catch (error) {
      if (error instanceof R2StorageError) throw error;
      throw new R2StorageError("storage_failure");
    }
  }

  async createMultipartPartUrl(input: { objectKey: string; providerUploadId: string; partNumber: number; sizeBytes: number; expiresAt: Date }) {
    if (!Number.isInteger(input.partNumber) || input.partNumber < 1 || input.partNumber > 10_000 || !Number.isInteger(input.sizeBytes) || input.sizeBytes < 1) {
      throw new R2StorageError("storage_failure");
    }
    const requestedTtl = Math.floor((input.expiresAt.getTime() - Date.now()) / 1000);
    const expiresIn = Math.max(1, Math.min(requestedTtl, this.#uploadUrlTtlSeconds));
    const command = new UploadPartCommand({
      Bucket: this.#bucket,
      Key: toStagingKey(input.objectKey),
      UploadId: input.providerUploadId,
      PartNumber: input.partNumber,
    });
    try {
      return {
        url: await getSignedUrl(this.#client, command, { expiresIn }),
        method: "PUT" as const,
        headers: { "content-type": "application/octet-stream" },
        expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
      };
    } catch {
      throw new R2StorageError("storage_failure");
    }
  }

  async listMultipartParts(input: { objectKey: string; providerUploadId: string }) {
    const parts: Array<{ partNumber: number; sizeBytes: number; etag: string }> = [];
    let marker: string | undefined;
    try {
      do {
        const page = await this.#client.send(new ListPartsCommand({
          Bucket: this.#bucket,
          Key: toStagingKey(input.objectKey),
          UploadId: input.providerUploadId,
          PartNumberMarker: marker,
          MaxParts: 1_000,
        }));
        for (const part of page.Parts ?? []) {
          if (!part.PartNumber || part.Size === undefined || !part.ETag) throw new R2StorageError("storage_failure");
          parts.push({ partNumber: part.PartNumber, sizeBytes: part.Size, etag: part.ETag });
        }
        marker = page.IsTruncated ? page.NextPartNumberMarker : undefined;
        if (page.IsTruncated && !marker) throw new R2StorageError("storage_failure");
      } while (marker);
      return parts.sort((left, right) => left.partNumber - right.partNumber);
    } catch (error) {
      if (error instanceof R2StorageError) throw error;
      if (isNoSuchUpload(error)) return [];
      throw new R2StorageError("storage_failure");
    }
  }

  async completeMultipart(input: { objectKey: string; providerUploadId: string; parts: Array<{ partNumber: number; etag: string }> }) {
    const key = toStagingKey(input.objectKey);
    const normalized = [...input.parts].sort((left, right) => left.partNumber - right.partNumber);
    if (!normalized.length || normalized.some((part, index) => part.partNumber !== index + 1 || !part.etag)) {
      throw new R2StorageError("storage_failure");
    }
    try {
      await this.#client.send(new CompleteMultipartUploadCommand({
        Bucket: this.#bucket,
        Key: key,
        UploadId: input.providerUploadId,
        MultipartUpload: { Parts: normalized.map((part) => ({ PartNumber: part.partNumber, ETag: part.etag })) },
      }));
    } catch { throw new R2StorageError("storage_failure"); }
  }

  async abortMultipart(input: { objectKey: string; providerUploadId: string }) {
    try {
      await this.#client.send(new AbortMultipartUploadCommand({
        Bucket: this.#bucket,
        Key: toStagingKey(input.objectKey),
        UploadId: input.providerUploadId,
      }));
    } catch (error) {
      if (!isNoSuchUpload(error)) throw new R2StorageError("storage_failure");
    }
  }

  async inspectObject(
    objectKey: string,
    expected?: { sizeBytes: number; checksumSha256: string; contentType?: string },
  ): Promise<ObjectInspection> {
    if (!expected) return this.#inspectWithoutTrust(toStagingKey(objectKey));
    return this.#verifyAndFinalize(toStagingKey(objectKey), objectKey, expected);
  }

  async inspectStagingObject(objectKey: string): Promise<ObjectInspection> {
    try { return await this.#downloadAndHash(toStagingKey(objectKey)); }
    catch (error) {
      if (isNotFound(error)) return missingInspection();
      if (error instanceof R2StorageError) throw error;
      throw new R2StorageError("storage_failure");
    }
  }

  async #verifyAndFinalize(
    stagingKey: string,
    finalKey: string,
    expected: { sizeBytes: number; checksumSha256: string; contentType?: string },
  ): Promise<ObjectInspection> {
    const existing = await this.#inspectFinal(finalKey, expected);
    if (existing) return existing;

    try {
      const observed = await this.#downloadAndHash(stagingKey);
      if (!observed.exists || observed.sizeBytes !== expected.sizeBytes || observed.checksumSha256 !== expected.checksumSha256.toLowerCase()) {
        return observed;
      }

      try {
        try {
          await this.#client.send(new CopyObjectCommand({ Bucket: this.#bucket, Key: finalKey, CopySource: `${this.#bucket}/${encodeURIComponent(stagingKey).replace(/%2F/gu,"/")}`, ContentType: expected.contentType, IfNoneMatch: "*", Metadata: { "sha256-full-object": expected.checksumSha256.toLowerCase() } }));
        } catch (copyError) {
          if (isPreconditionFailure(copyError)) throw copyError;
          const source = await this.#client.send(new GetObjectCommand({ Bucket: this.#bucket, Key: stagingKey }));
          if (!source.Body) throw new R2StorageError("object_missing");
          await this.#client.send(new PutObjectCommand({ Bucket: this.#bucket, Key: finalKey, Body: source.Body, ContentLength: expected.sizeBytes, ContentType: expected.contentType, IfNoneMatch: "*", Metadata: { "sha256-full-object": expected.checksumSha256.toLowerCase() } }));
        }
      } catch (error) {
        if (isPreconditionFailure(error)) throw new R2StorageError("final_object_conflict");
        throw error;
      }

      const finalized = await this.#downloadAndHash(finalKey);
      if (!finalized.exists || finalized.sizeBytes !== expected.sizeBytes || finalized.checksumSha256 !== expected.checksumSha256.toLowerCase()) {
        throw new R2StorageError("storage_failure");
      }
      await this.#client.send(new DeleteObjectCommand({ Bucket: this.#bucket, Key: stagingKey }));
      return finalized;
    } catch (error) {
      if (error instanceof R2StorageError) throw error;
      if (isNotFound(error)) return missingInspection();
      throw new R2StorageError("storage_failure");
    }
  }

  async #inspectFinal(finalKey: string, expected: { sizeBytes: number; checksumSha256: string }): Promise<ObjectInspection | null> {
    try {
      await this.#client.send(new HeadObjectCommand({ Bucket: this.#bucket, Key: finalKey }));
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
    const existing = await this.#downloadAndHash(finalKey);
    if (existing.sizeBytes === expected.sizeBytes && existing.checksumSha256 === expected.checksumSha256.toLowerCase()) return existing;
    throw new R2StorageError("final_object_conflict");
  }

  async #inspectWithoutTrust(key: string): Promise<ObjectInspection> {
    try {
      const result = await this.#client.send(new HeadObjectCommand({ Bucket: this.#bucket, Key: key }));
      return { exists: true, sizeBytes: result.ContentLength ?? null, checksumSha256: null, ...(result.ContentType ? { contentType: result.ContentType } : {}), integrity: "unverified" };
    } catch (error) {
      if (isNotFound(error)) return missingInspection();
      throw new R2StorageError("storage_failure");
    }
  }

  async #downloadAndHash(key: string): Promise<ObjectInspection> {
    let head;
    try { head = await this.#client.send(new HeadObjectCommand({ Bucket: this.#bucket, Key: key })); }
    catch (error) { if (isNotFound(error)) return missingInspection(); throw new R2StorageError("storage_failure"); }
    const total = head.ContentLength;
    if (total === undefined || total > this.#limits.maxBytes) throw new R2StorageError("storage_failure");
    const hash = createHash("sha256");
    const rangeSize = 8 * 1024 * 1024;
    for (let start = 0; start < total; start += rangeSize) {
      const end = Math.min(total - 1, start + rangeSize - 1);
      let completed = false;
      for (let attempt = 0; attempt < 3 && !completed; attempt++) {
        try {
          const result = await this.#client.send(new GetObjectCommand({ Bucket: this.#bucket, Key: key, Range: `bytes=${start}-${end}` }));
          if (!result.Body) throw new R2StorageError("object_missing");
          if (total > rangeSize && !result.ContentRange) {
            const measured = await hashReadable(result.Body as NodeJS.ReadableStream, this.#limits);
            return { exists: true, ...measured, ...(head.ContentType ? { contentType: head.ContentType } : {}), integrity: "trusted_full_object" };
          }
          const bytes = await hashReadableInto(result.Body as NodeJS.ReadableStream, hash, { maxBytes: end - start + 1, timeoutMs: Math.min(this.#limits.timeoutMs, 120_000) });
          if (bytes !== end - start + 1) throw new R2StorageError("storage_failure");
          completed = true;
        } catch (error) {
          if (attempt === 2) throw error;
        }
      }
    }
    return { exists: true, sizeBytes: total, checksumSha256: hash.digest("hex"), ...(head.ContentType ? { contentType: head.ContentType } : {}), integrity: "trusted_full_object" };
  }
}

export function toStagingKey(finalKey: string): string {
  return `staging/${finalKey}`;
}

function missingInspection(): ObjectInspection {
  return { exists: false, sizeBytes: null, checksumSha256: null, integrity: "unverified" };
}

function isNotFound(error: unknown): boolean {
  const status = typeof error === "object" && error !== null && "$metadata" in error
    ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    : undefined;
  return status === 404 || (error instanceof Error && ["NotFound", "NoSuchKey"].includes(error.name));
}

function isPreconditionFailure(error: unknown): boolean {
  const status = typeof error === "object" && error !== null && "$metadata" in error
    ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    : undefined;
  return status === 412 || (error instanceof Error && error.name === "PreconditionFailed");
}

function isNoSuchUpload(error: unknown): boolean {
  const status = typeof error === "object" && error !== null && "$metadata" in error
    ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
    : undefined;
  return (error instanceof Error && error.name === "NoSuchUpload") || status === 404;
}
