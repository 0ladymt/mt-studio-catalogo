import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { loadPrivateEnvironmentFile, readEnvironment } from "./config/env.js";
import { createSupabaseAuthGateway } from "./services/supabase.js";
import { createAdminSupabaseGateway } from "./services/admin-supabase.js";
import { createStorageUploadSupabaseGateway } from "./services/storage-upload-supabase.js";
import { unavailableObjectStorage } from "./storage/object-storage.js";
import { createConfiguredObjectStorage } from "./storage/r2-s3-storage.js";
import { createVerifierAuthorizationGateway } from "./services/verifier-authorization-supabase.js";
import { createMultipartUploadGateway } from "./services/multipart-upload-supabase.js";
import { createStorageVerificationGateway } from "./services/storage-verification-supabase.js";
import { createCommerceSupabaseGateway } from "./services/commerce-supabase.js";
import { createPaymentPersistence } from "./services/payment-supabase.js";
import { createMercadoPagoGateway } from "./payments/mercado-pago.js";
import { createDeliveryGateway } from "./services/delivery-supabase.js";
import { createMediaUploadSupabaseGateway } from "./services/media-upload-supabase.js";
import { processStorageVerificationBatch } from "./services/storage-verification-worker.js";

loadPrivateEnvironmentFile();
const environment = readEnvironment();
const app = createApp(
  createSupabaseAuthGateway(environment),
  environment,
  createAdminSupabaseGateway(environment),
  createConfiguredObjectStorage(process.env) ?? unavailableObjectStorage(),
  createStorageUploadSupabaseGateway(environment),
  createVerifierAuthorizationGateway(environment),
  createMultipartUploadGateway(environment),
  createStorageVerificationGateway(environment),
  createCommerceSupabaseGateway(environment),
  createPaymentPersistence(environment),
  createMercadoPagoGateway(environment),
  createDeliveryGateway(environment),
  createMediaUploadSupabaseGateway(environment),
);

const objectStorage = createConfiguredObjectStorage(process.env) ?? unavailableObjectStorage();
const storageUploads = createStorageUploadSupabaseGateway(environment);
const verificationJobs = createStorageVerificationGateway(environment);
if (process.env.STORAGE_PROVIDER && process.env.STORAGE_PROVIDER !== "disabled") {
  const tick = () => void processStorageVerificationBatch(objectStorage, storageUploads, verificationJobs).catch(() => {});
  setInterval(tick, 10_000).unref();
  tick();
}

const listenPort = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : environment.API_PORT;
const listenHost = process.env.PORT ? "0.0.0.0" : environment.API_HOST;

serve({
  fetch: app.fetch,
  hostname: listenHost,
  port: listenPort,
});

console.info(`MT Studio API listening on http://${listenHost}:${listenPort}`);
