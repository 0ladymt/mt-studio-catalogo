import { randomUUID } from "node:crypto";
import type { ObjectStorage, StorageUploadGateway, StorageVerificationGateway } from "../types/storage.js";

export async function processStorageVerificationBatch(storage: ObjectStorage, uploads: StorageUploadGateway, jobs: StorageVerificationGateway, limit = 2): Promise<number> {
  if (!jobs.listRunnable) return 0;
  let processed = 0;
  for (const candidate of await jobs.listRunnable(limit)) {
    if (!candidate.requestedBy) continue;
    const upload = await uploads.getUpload(candidate.storageUploadId);
    if (!upload) continue;
    const workerId = randomUUID();
    let heartbeat: ReturnType<typeof setInterval> | undefined;
    try {
      if (candidate.status === "verifying" && candidate.leaseExpiresAt && new Date(candidate.leaseExpiresAt).getTime() <= Date.now()) {
        if (!jobs.recover) continue;
        await jobs.recover(candidate.requestedBy, candidate.id, randomUUID());
      }
      await jobs.claim(candidate.requestedBy, candidate.id, workerId, 300);
      heartbeat = setInterval(() => void jobs.heartbeat?.(candidate.requestedBy!, candidate.id, workerId, 300).catch(() => {}), 60_000);
      heartbeat.unref?.();
      const inspection = await storage.inspectObject(upload.objectKey, { sizeBytes: upload.expectedSizeBytes, checksumSha256: upload.expectedChecksumSha256 });
      const succeeded = inspection.exists && inspection.integrity === "trusted_full_object" && inspection.sizeBytes === upload.expectedSizeBytes && inspection.checksumSha256 === upload.expectedChecksumSha256;
      await jobs.finish(candidate.requestedBy, candidate.id, workerId, { succeeded, sizeBytes: inspection.sizeBytes, checksumSha256: inspection.checksumSha256, failureCode: succeeded ? null : failureCode(inspection, upload.expectedSizeBytes, upload.expectedChecksumSha256) });
      processed++;
    } catch (error) {
      if (candidate.attempts >= 3) continue;
      try { await jobs.finish(candidate.requestedBy, candidate.id, workerId, { succeeded: false, sizeBytes: null, checksumSha256: null, failureCode: error instanceof Error && error.message.includes("timeout") ? "verification_timeout" : "storage_failure" }); } catch { /* lease or transient failure is retained for the next attempt */ }
    } finally {
      if (heartbeat) clearInterval(heartbeat);
    }
  }
  return processed;
}

function failureCode(inspection: { exists:boolean; sizeBytes:number|null; checksumSha256:string|null }, expectedSize:number, expectedHash:string) {
  if (!inspection.exists) return "object_missing" as const;
  if (inspection.sizeBytes !== expectedSize) return "size_mismatch" as const;
  if (inspection.checksumSha256 !== expectedHash) return "checksum_mismatch" as const;
  return "storage_failure" as const;
}
