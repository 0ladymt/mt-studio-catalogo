export type StorageUploadStatus = "initiated" | "verified" | "failed" | "expired";

export type StorageUpload = {
  id: string;
  productFileId: string;
  objectKey: string;
  provider: "s3";
  status: StorageUploadStatus;
  expectedSizeBytes: number;
  expectedChecksumSha256: string;
  observedSizeBytes: number | null;
  observedChecksumSha256: string | null;
  initiatedBy: string;
  requestId: string;
  expiresAt: string;
  verifiedAt: string | null;
  failureCode: string | null;
};

export type ObjectInspection = {
  exists: boolean;
  sizeBytes: number | null;
  checksumSha256: string | null;
  integrity: "trusted_full_object" | "unverified";
  contentType?: string | null;
};

export type MediaUpload = {
  id: string; productId: string; objectKey: string; mimeType: string; expectedSizeBytes: number;
  expectedChecksumSha256: string; status: "initiated" | "verified" | "failed" | "expired";
  expiresAt: string; mediaId: string | null;
};

export interface MediaUploadGateway {
  begin(actor: string, requestId: string, input: { productId: string; objectKey: string; mimeType: string; sizeBytes: number; checksumSha256: string; expiresAt: string }): Promise<MediaUpload>;
  get(id: string): Promise<MediaUpload | null>;
  confirm(actor: string, requestId: string, id: string, inspection: ObjectInspection): Promise<MediaUpload>;
  registerMedia(actor: string, requestId: string, id: string, input: { mediaType: "cover" | "gallery"; altText: string; sortOrder: number }): Promise<unknown>;
  getPublicMedia(mediaId: string): Promise<{ objectKey: string; altText: string } | null>;
}
export interface ObjectStorage {
  readonly provider: "s3";
  createPresignedPut(input: {
    objectKey: string;
    contentType: string;
    sizeBytes: number;
    expiresAt: Date;
  }): Promise<{ url: string; method: "PUT"; headers: Record<string, string>; expiresAt: string }>;
  createPresignedGet?(input: {
    objectKey: string;
    displayName: string;
    contentType?: string;
    contentDisposition?: "inline" | "attachment";
    expiresAt: Date;
  }): Promise<{ url: string; method: "GET"; expiresAt: string }>;
  inspectObject(
    objectKey: string,
    expected?: { sizeBytes: number; checksumSha256: string; contentType?: string },
  ): Promise<ObjectInspection>;
  inspectStagingObject?(objectKey:string):Promise<ObjectInspection>;
  beginMultipart?(input:{objectKey:string;contentType:string}):Promise<{providerUploadId:string}>;
  createMultipartPartUrl?(input:{objectKey:string;providerUploadId:string;partNumber:number;sizeBytes:number;expiresAt:Date}):Promise<{url:string;method:"PUT";headers:Record<string,string>;expiresAt:string}>;
  listMultipartParts?(input:{objectKey:string;providerUploadId:string}):Promise<Array<{partNumber:number;sizeBytes:number;etag:string}>>;
  completeMultipart?(input:{objectKey:string;providerUploadId:string;parts:Array<{partNumber:number;etag:string}>}):Promise<void>;
  abortMultipart?(input:{objectKey:string;providerUploadId:string}):Promise<void>;
  handleLocalMultipartRequest?(request:Request):Promise<Response>;
}

export interface StorageUploadGateway {
  beginUpload(actorUserId: string, requestId: string, productFileId: string, expiresAt: string): Promise<StorageUpload>;
  getUpload(uploadId: string): Promise<StorageUpload | null>;
  getLatestForFile?(productFileId: string): Promise<StorageUpload | null>;
  confirmUpload(
    actorUserId: string,
    requestId: string,
    uploadId: string,
    inspection: ObjectInspection,
  ): Promise<StorageUpload>;
}

export type MultipartSession={id:string;storageUploadId:string;providerUploadId:string;initiatedBy:string;status:"initiated"|"uploading"|"completed"|"cancelled"|"expired";partSizeBytes:number;totalParts:number;expiresAt:string};
export type MultipartPart={partNumber:number;sizeBytes:number;providerEtag:string};
export interface MultipartUploadGateway{
  begin(actor:string,requestId:string,storageUploadId:string,providerUploadId:string,partSizeBytes:number):Promise<MultipartSession>;
  get(id:string):Promise<MultipartSession|null>;
  getByUpload?(storageUploadId:string):Promise<MultipartSession|null>;
  listParts(id:string):Promise<MultipartPart[]>;
  recordPart(actor:string,id:string,part:MultipartPart):Promise<MultipartPart>;
  complete(actor:string,requestId:string,id:string):Promise<MultipartSession>;
  cancel(actor:string,requestId:string,id:string):Promise<MultipartSession>;
}

export type VerificationJob={id:string;storageUploadId:string;requestedBy?:string;status:"pending"|"verifying"|"completed"|"failed"|"expired";attempts:number;leaseOwner:string|null;leaseExpiresAt?:string|null;observedSizeBytes:number|null;observedChecksumSha256:string|null;failureCode:string|null};
export interface StorageVerificationGateway{
  create(actor:string,uploadId:string,idempotencyKey?:string):Promise<VerificationJob>;
  getByUpload(uploadId:string):Promise<VerificationJob|null>;
  listRunnable?(limit:number):Promise<VerificationJob[]>;
  recover?(actor:string,jobId:string,requestId:string):Promise<VerificationJob>;
  claim(actor:string,jobId:string,workerId:string,leaseSeconds:number):Promise<VerificationJob>;
  heartbeat(actor:string,jobId:string,workerId:string,leaseSeconds:number):Promise<VerificationJob>;
  finish(actor:string,jobId:string,workerId:string,input:{succeeded:boolean;sizeBytes:number|null;checksumSha256:string|null;failureCode:string|null},requestId?:string):Promise<VerificationJob>;
}
