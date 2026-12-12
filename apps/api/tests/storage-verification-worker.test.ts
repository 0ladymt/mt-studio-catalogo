import { describe, expect, it, vi } from "vitest";
import { processStorageVerificationBatch } from "../src/services/storage-verification-worker.js";

const upload = { id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", productFileId:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", objectKey:"products/p/files/p.zip", provider:"s3", status:"initiated", expectedSizeBytes:4, expectedChecksumSha256:"a".repeat(64), observedSizeBytes:null, observedChecksumSha256:null, initiatedBy:"cccccccc-cccc-4ccc-8ccc-cccccccccccc", requestId:"dddddddd-dddd-4ddd-8ddd-dddddddddddd", expiresAt:new Date(Date.now()+600000).toISOString(), verifiedAt:null, failureCode:null } as const;

describe("durable storage verification worker", () => {
  it("claims, inspects and finishes a pending job without browser involvement", async () => {
    const jobs = { listRunnable: vi.fn(async () => [{ id:"eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", storageUploadId:upload.id, requestedBy:upload.initiatedBy, status:"pending", attempts:0, leaseOwner:null, observedSizeBytes:null, observedChecksumSha256:null, failureCode:null }]), claim:vi.fn(async (_actor:string,id:string,worker:string) => ({ id, storageUploadId:upload.id, requestedBy:upload.initiatedBy, status:"verifying" as const, attempts:1, leaseOwner:worker, observedSizeBytes:null, observedChecksumSha256:null, failureCode:null })), finish:vi.fn(async () => ({})) };
    const uploads = { getUpload: vi.fn(async () => upload) };
    const storage = { inspectObject: vi.fn(async () => ({ exists:true, integrity:"trusted_full_object" as const, sizeBytes:4, checksumSha256:"a".repeat(64) })) };
    expect(await processStorageVerificationBatch(storage as never, uploads as never, jobs as never)).toBe(1);
    expect(jobs.claim).toHaveBeenCalledTimes(1);
    expect(jobs.finish).toHaveBeenCalledWith(upload.initiatedBy, expect.any(String), expect.any(String), expect.objectContaining({ succeeded:true, sizeBytes:4, checksumSha256:"a".repeat(64) }));
  });
});
