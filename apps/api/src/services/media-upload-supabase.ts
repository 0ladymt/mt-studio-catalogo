import { createClient } from "@supabase/supabase-js";
import type { ApiEnvironment } from "../config/env.js";
import type { MediaUploadGateway, MediaUpload, ObjectInspection } from "../types/storage.js";
import { AdminOperationError } from "./admin-supabase.js";

type Rpc = (name: string, args: Record<string, unknown>) => { single<T>(): PromiseLike<{ data: T | null; error: { code?: string } | null }> };
type Row = { id: string; product_id: string; object_key: string; mime_type: string; expected_size_bytes: number; expected_checksum_sha256: string; status: MediaUpload["status"]; expires_at: string; media_id: string | null };
const map = (r: Row): MediaUpload => ({ id:r.id, productId:r.product_id, objectKey:r.object_key, mimeType:r.mime_type, expectedSizeBytes:Number(r.expected_size_bytes), expectedChecksumSha256:r.expected_checksum_sha256, status:r.status, expiresAt:r.expires_at, mediaId:r.media_id });

export function createMediaUploadSupabaseGateway(environment: ApiEnvironment): MediaUploadGateway {
  const key = environment.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return unavailableMediaUploadGateway();
  const client = createClient(environment.SUPABASE_URL, key, { auth:{autoRefreshToken:false,detectSessionInUrl:false,persistSession:false} });
  const rpc = client.rpc.bind(client) as unknown as Rpc;
  return {
    async begin(actor, requestId, input) { const {data,error}=await rpc("admin_begin_media_upload", {p_actor_user_id:actor,p_request_id:requestId,p_product_id:input.productId,p_object_key:input.objectKey,p_mime_type:input.mimeType,p_size_bytes:input.sizeBytes,p_checksum_sha256:input.checksumSha256,p_expires_at:input.expiresAt}).single<Row>(); if(error||!data) throw new AdminOperationError(error?.code); return map(data); },
    async get(id) { const {data,error}=await client.from("media_uploads").select("id,product_id,object_key,mime_type,expected_size_bytes,expected_checksum_sha256,status,expires_at,media_id").eq("id",id).maybeSingle<Row>(); if(error) throw new AdminOperationError(error.code); return data?map(data):null; },
    async confirm(actor, requestId, id, inspection: ObjectInspection) { const {data,error}=await rpc("admin_confirm_media_upload", {p_actor_user_id:actor,p_request_id:requestId,p_upload_id:id,p_observed_size_bytes:inspection.sizeBytes,p_observed_checksum_sha256:inspection.checksumSha256,p_observed_content_type:inspection.contentType??null,p_exists:inspection.exists,p_integrity:inspection.integrity}).single<Row>(); if(error||!data) throw new AdminOperationError(error?.code); return map(data); },
    async registerMedia(actor, requestId, id, input) { const {data,error}=await rpc("admin_register_verified_media_upload", {p_actor_user_id:actor,p_request_id:requestId,p_upload_id:id,p_media_type:input.mediaType,p_alt_text:input.altText,p_sort_order:input.sortOrder}).single<unknown>(); if(error||!data) throw new AdminOperationError(error?.code); return data; },
    async getPublicMedia(mediaId) { const {data,error}=await client.from("product_media").select("storage_key,alt_text,status").eq("id",mediaId).eq("status","active").maybeSingle<{storage_key:string;alt_text:string;status:string}>(); if(error) throw new AdminOperationError(error.code); return data?{objectKey:data.storage_key,altText:data.alt_text}:null; },
  };
}

export function unavailableMediaUploadGateway(): MediaUploadGateway {
  const unavailable = async (): Promise<never> => { throw new Error("media-upload-gateway-not-configured"); };
  return { begin:unavailable, get:unavailable, confirm:unavailable, registerMedia:unavailable, getPublicMedia:unavailable };
}
