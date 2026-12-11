import { createClient } from "@supabase/supabase-js";
import { createConfiguredObjectStorage } from "../.build/api/storage/r2-s3-storage.js";
import { readFileSync } from "node:fs";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";

function load(path) {
  try { for (const line of readFileSync(path, "utf8").split(/\r?\n/u)) { const m = line.match(/^\s*([^#=]+)=(.*)$/u); if (m) process.env[m[1].trim()] ??= m[2].trim().replace(/^['"]|['"]$/gu, ""); } } catch {}
}
load(".env.local"); load(".env.supabase.local");
process.env.SUPABASE_URL ??= "http://127.0.0.1:54321";
if (process.env.R2_ENDPOINT && process.env.R2_BUCKET && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY) process.env.STORAGE_PROVIDER = "r2";
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const report = { provider: process.env.STORAGE_PROVIDER || "disabled", endpointConfigured: Boolean(process.env.R2_ENDPOINT), endpointHost: process.env.R2_ENDPOINT ? new URL(process.env.R2_ENDPOINT).host : null, bucketConfigured: Boolean(process.env.R2_BUCKET), object: null, endpointConnectivity: null, s3Read: null, signedGet: null };
if (!key) { console.log(JSON.stringify({ ...report, error: "SUPABASE_SERVICE_ROLE_KEY ausente no ambiente local" }, null, 2)); process.exit(2); }
const db = createClient(process.env.SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data: product, error: productError } = await db.from("products").select("id,name").ilike("name", "%PACK ROUPAS BASE%").limit(1).maybeSingle();
if (productError || !product) { console.log(JSON.stringify({ ...report, error: productError?.code || "produto_nao_encontrado" }, null, 2)); process.exit(1); }
const { data: media, error: mediaError } = await db.from("product_media").select("id,storage_key,status,media_type").eq("product_id", product.id).eq("media_type", "cover").eq("status", "active").maybeSingle();
if (mediaError || !media) { console.log(JSON.stringify({ ...report, product: { found: true }, error: mediaError?.code || "capa_ativa_nao_encontrada" }, null, 2)); process.exit(1); }
report.object = { registered: true, prefixAllowed: String(media.storage_key).startsWith(`products/${product.id}/media/`), keySuffix: String(media.storage_key).split("/").slice(-1)[0], status: media.status };
const storage = createConfiguredObjectStorage(process.env);
if (!storage) { console.log(JSON.stringify({ ...report, error: "storage_nao_configurado" }, null, 2)); process.exit(1); }
try { const response = await fetch(process.env.R2_ENDPOINT, { method: "GET" }); report.endpointConnectivity = { status: response.status, category: response.ok ? "reachable" : "reachable_http_error" }; } catch (error) { report.endpointConnectivity = { category: error?.cause?.code || error?.name || "network_failure" }; }
try { const inspection = await storage.inspectObject(media.storage_key); report.s3Read = { exists: inspection.exists, sizeBytes: inspection.sizeBytes, contentType: inspection.contentType || null, integrity: inspection.integrity }; } catch (error) { report.s3Read = { ok: false, category: error?.code || error?.name || "storage_failure" }; }
try { const client = new S3Client({ endpoint: process.env.R2_ENDPOINT, region: process.env.R2_REGION || "auto", credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY } }); await client.send(new HeadObjectCommand({ Bucket: process.env.R2_BUCKET, Key: media.storage_key })); report.s3Read = { ok: true, operation: "HeadObject" }; } catch (error) { report.s3Read = { ok: false, operation: "HeadObject", code: error?.Code || error?.code || error?.name || "unknown", httpStatus: error?.$metadata?.httpStatusCode || null, requestIdPresent: Boolean(error?.$metadata?.requestId) }; }
try { const signed = await storage.createPresignedGet({ objectKey: media.storage_key, displayName: "media", contentType: "image/png", contentDisposition: "inline", expiresAt: new Date(Date.now() + 120000) }); const response = await fetch(signed.url); const body = response.status >= 400 ? await response.text() : ""; const code = body.match(/<Code>([^<]+)</u)?.[1] || null; const message = body.match(/<Message>([^<]+)</u)?.[1] || null; report.signedGet = { status: response.status, contentType: response.headers.get("content-type"), contentDisposition: response.headers.get("content-disposition"), expiresInSeconds: Math.max(0, Math.round((Date.parse(signed.expiresAt) - Date.now()) / 1000)), providerCode: code, providerMessage: message }; } catch (error) { report.signedGet = { ok: false, category: error?.cause?.code || error?.name || "signed_get_failure" }; }
console.log(JSON.stringify(report, null, 2));
