import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { AdminOperationError } from "../src/services/admin-supabase.js";
import type { ApiEnvironment } from "../src/config/env.js";
import type { AdminGateway, DraftProduct, ProductCategory, ProductFile, ProductPrice, ProductVersion, StaffMember } from "../src/types/admin.js";
import type { AuthGateway, Profile } from "../src/types/auth.js";

const userId = "11111111-1111-4111-8111-111111111111";
const categoryId = "22222222-2222-4222-8222-222222222222";
const productId = "33333333-3333-4333-8333-333333333333";
const versionId = "44444444-4444-4444-8444-444444444444";
const priceId = "55555555-5555-4555-8555-555555555555";
const environment: ApiEnvironment = {
  APP_ENV: "test", API_HOST: "127.0.0.1", API_PORT: 8787,
  SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "test-key",
  ALLOWED_ORIGINS: "http://127.0.0.1:4173", SESSION_REFRESH_MAX_AGE: 2592000,
  GOOGLE_OAUTH_CALLBACK_URL: "http://127.0.0.1:8787/api/auth/google/callback",
  GOOGLE_IDENTITY_LINK_CALLBACK_URL: "http://127.0.0.1:8787/api/auth/google/link/callback",
  OAUTH_TRANSACTION_TTL_SECONDS: 600, SENSITIVE_AUTHORIZATION_TTL_SECONDS: 300,
  PUBLIC_SITE_URL: "http://127.0.0.1:4173",
};
const profile: Profile = { user_id: userId, display_name: "Gestor fictício", status: "active", created_at: "2026-10-19T00:00:00Z", updated_at: "2026-10-19T00:00:00Z" };
const category: ProductCategory = { id: categoryId, slug: "roupas", name: "Roupas", description: null, sortOrder: 0, status: "active", createdAt: "2026-10-19T00:00:00Z", updatedAt: "2026-10-19T00:00:00Z" };
const product: DraftProduct = { id: productId, categoryId, slug: "pack-teste", name: "Pack teste", description: "Descrição", status: "draft", isTest: false, featured: false, currentVersionId: null, publishedAt: null, createdAt: "2026-10-19T00:00:00Z", updatedAt: "2026-10-19T00:00:00Z", currentVersionLabel: "1.0", currentPriceCents: 100, currentPriceCurrency: "BRL", currentFileStatus: "ready", coverStatus: "active", coverMediaId: "media-cover-1" };
const version: ProductVersion = { id: versionId, productId, versionLabel: "1.0", releaseSequence: 1, releaseNotes: null, status: "draft", availableFrom: null, availableUntil: null, lockedAt: null, createdAt: "2026-10-19T00:00:00Z", updatedAt: "2026-10-19T00:00:00Z" };
const price: ProductPrice = { id: priceId, productVersionId: versionId, amountCents: 12990, currency: "BRL", status: "scheduled", validFrom: "2026-10-19T00:00:00Z", validUntil: null, lockedAt: null, createdAt: "2026-10-19T00:00:00Z", updatedAt: "2026-10-19T00:00:00Z" };
const file: ProductFile = { id:"66666666-6666-4666-8666-666666666666", productVersionId:versionId, displayName:"Pack.zip", storageKey:"private/final/pack.bin", mimeType:"application/zip", sizeBytes:100, checksumSha256:"a".repeat(64), sortOrder:0, status:"active", storageStatus:"ready", verifiedAt:"2026-10-19T00:00:00Z", createdAt:"2026-10-19T00:00:00Z", updatedAt:"2026-10-19T00:00:00Z" };

function authGateway(): AuthGateway {
  return {
    verifyAccessToken: vi.fn(async (token) => token === "valid" ? { id: userId } : null), refreshSession: vi.fn(async () => null), revokeSession: vi.fn(async () => undefined),
    signUpWithPassword: vi.fn(async () => undefined), confirmSignup: vi.fn(async () => true), resendSignupConfirmation: vi.fn(async () => undefined), signInWithPassword: vi.fn(async () => ({ status: "invalid_credentials" as const })),
    requestPasswordRecovery: vi.fn(async () => undefined), resetPasswordWithOtp: vi.fn(async () => false), beginGoogleOAuth: vi.fn(async () => ({ authorizationUrl: "https://example.invalid", pkceStorage: {} })), completeGoogleOAuth: vi.fn(async () => null),
    confirmCurrentPassword: vi.fn(async () => false), beginGoogleIdentityLink: vi.fn(async () => ({ authorizationUrl: "https://example.invalid", pkceStorage: {} })), completeGoogleIdentityLink: vi.fn(async () => null), hasPassword: vi.fn(async () => false),
    requestPasswordSetup: vi.fn(async () => true), setupPasswordWithOtp: vi.fn(async () => "invalid_or_expired" as const), getOwnProfile: vi.fn(async () => profile), updateOwnProfile: vi.fn(async () => profile),
  };
}

function gateway(role: StaffMember["role"] = "catalog_manager", status: StaffMember["status"] = "active", overrides: Partial<AdminGateway> = {}): AdminGateway {
  return {
    getStaffMember: vi.fn(async () => ({ userId, role, status })),
    listCategories: vi.fn(async () => ({ items: [category], total: 1 })), createCategory: vi.fn(async () => category), updateCategory: vi.fn(async () => category),
    listProducts: vi.fn(async () => ({ items: [product], total: 1 })), getProduct: vi.fn(async () => product), createDraftProduct: vi.fn(async () => product), updateDraftProduct: vi.fn(async () => product), archiveDraftProduct: vi.fn(async () => ({ ...product, status: "archived" } satisfies DraftProduct)), deleteDraftProduct: vi.fn(async () => product),
    listVersions: vi.fn(async () => ({ items: [version], total: 1 })), getVersion: vi.fn(async () => version), createVersion: vi.fn(async () => version), updateVersion: vi.fn(async () => version), retireVersion: vi.fn(async () => ({ ...version, status: "retired" } satisfies ProductVersion)),
    listPrices: vi.fn(async () => ({ items: [price], total: 1 })), getPrice: vi.fn(async () => price), createPrice: vi.fn(async () => price), activatePrice: vi.fn(async () => ({ ...price, status: "active" } satisfies ProductPrice)), retirePrice: vi.fn(async () => ({ ...price, status: "retired" } satisfies ProductPrice)),
    listMedia:vi.fn(async()=>({items:[],total:0})),createMedia:vi.fn(async()=>{throw new Error("unused");}),updateMedia:vi.fn(async()=>{throw new Error("unused");}),setCover:vi.fn(async()=>{throw new Error("unused");}),deactivateMedia:vi.fn(async()=>{throw new Error("unused");}),
    listFiles:vi.fn(async()=>({items:[],total:0})),getFile:vi.fn(async()=>null),createFile:vi.fn(async()=>{throw new Error("unused");}),updateFile:vi.fn(async()=>{throw new Error("unused");}),retireFile:vi.fn(async()=>{throw new Error("unused");}),approveFileForDelivery:vi.fn(async()=>file),getPublicationReadiness:vi.fn(async()=>({productId,ready:false,blockers:["active_cover_missing"]})),
    publishProduct:vi.fn(async()=>({...product,status:"published",currentVersionId:versionId,publishedAt:"2026-10-19T00:00:00Z"} satisfies DraftProduct)),unpublishProduct:vi.fn(async()=>({...product,status:"unpublished",currentVersionId:versionId} satisfies DraftProduct)),
    ...overrides,
  };
}

const mutationHeaders = { Origin: environment.PUBLIC_SITE_URL, Cookie: "mt_access=valid; mt_csrf=proof", "X-CSRF-Token": "proof", "Content-Type": "application/json" };
const readHeaders = { Cookie: "mt_access=valid" };
const categoryBody = { slug: "Roupás", name: "  Roupas  ", description: "", sortOrder: 0, status: "active" };
const productBody = { categoryId, slug: "Pack Teste", name: "Pack teste", description: "Descrição", featured: false };

describe("administrative draft catalog API", () => {
  it("denies customers, inactive staff, and support users", async () => {
    const noStaff = gateway(); noStaff.getStaffMember = vi.fn(async () => null);
    expect((await createApp(authGateway(), environment, noStaff).request("/api/admin/categories", { headers: readHeaders })).status).toBe(403);
    expect((await createApp(authGateway(), environment, gateway("admin", "disabled")).request("/api/admin/categories", { headers: readHeaders })).status).toBe(403);
    expect((await createApp(authGateway(), environment, gateway("support")).request("/api/admin/categories", { headers: readHeaders })).status).toBe(403);
  });

  it.each(["catalog_manager", "admin", "owner"] as const)("allows %s to create normalized categories", async (role) => {
    const admin = gateway(role);
    const response = await createApp(authGateway(), environment, admin).request("/api/admin/categories", { method: "POST", headers: mutationHeaders, body: JSON.stringify(categoryBody) });
    expect(response.status).toBe(201);
    expect(admin.createCategory).toHaveBeenCalledWith(userId, expect.any(String), { slug: "roupas", name: "Roupas", description: null, sortOrder: 0, status: "active" });
  });

  it("rejects CSRF and unauthorized origins before a mutation", async () => {
    const admin = gateway();
    const noCsrf = await createApp(authGateway(), environment, admin).request("/api/admin/categories", { method: "POST", headers: { ...mutationHeaders, "X-CSRF-Token": "wrong" }, body: JSON.stringify(categoryBody) });
    const badOrigin = await createApp(authGateway(), environment, admin).request("/api/admin/categories", { method: "POST", headers: { ...mutationHeaders, Origin: "https://evil.invalid" }, body: JSON.stringify(categoryBody) });
    expect(noCsrf.status).toBe(403); expect(badOrigin.status).toBe(403); expect(admin.createCategory).not.toHaveBeenCalled();
  });

  it("rejects extra fields and attempts to create a published product", async () => {
    const admin = gateway();
    const response = await createApp(authGateway(), environment, admin).request("/api/admin/products", { method: "POST", headers: mutationHeaders, body: JSON.stringify({ ...productBody, status: "published", role: "owner" }) });
    expect(response.status).toBe(400); expect(admin.createDraftProduct).not.toHaveBeenCalled();
  });

  it("creates products through the draft-only gateway and ignores no client identity", async () => {
    const admin = gateway();
    const response = await createApp(authGateway(), environment, admin).request("/api/admin/products", { method: "POST", headers: { ...mutationHeaders, "X-User-Id": "forged" }, body: JSON.stringify(productBody) });
    expect(response.status).toBe(201);
    expect(admin.createDraftProduct).toHaveBeenCalledWith(userId, expect.any(String), { ...productBody, slug: "pack-teste" });
  });

  it("uses predictable pagination and filters for administrative lists", async () => {
    const admin = gateway();
    const response = await createApp(authGateway(), environment, admin).request(`/api/admin/products?limit=20&offset=40&status=draft&categoryId=${categoryId}`, { headers: readHeaders });
    expect(response.status).toBe(200);
    expect(admin.listProducts).toHaveBeenCalledWith({ limit: 20, offset: 40, status: "draft", categoryId });
  });

  it("returns commercial summary fields without changing authorization", async () => {
    const response = await createApp(authGateway(), environment, gateway()).request("/api/admin/products?limit=20&offset=0", { headers: readHeaders });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ items: [expect.objectContaining({ currentVersionLabel: "1.0", currentPriceCents: 100, currentPriceCurrency: "BRL", currentFileStatus: "ready", coverStatus: "active", coverMediaId: "media-cover-1", isTest: false })] });
  });

  it("updates and archives only through the dedicated draft operations", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    expect((await app.request(`/api/admin/products/${productId}`, { method: "PATCH", headers: mutationHeaders, body: JSON.stringify(productBody) })).status).toBe(200);
    expect((await app.request(`/api/admin/products/${productId}/archive`, { method: "POST", headers: mutationHeaders, body: "{}" })).status).toBe(200);
    expect(admin.updateDraftProduct).toHaveBeenCalledWith(userId, expect.any(String), productId, { ...productBody, slug: "pack-teste" });
    expect(admin.archiveDraftProduct).toHaveBeenCalledWith(userId, expect.any(String), productId);
  });

  it("deletes only through the protected draft operation", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    const response = await app.request(`/api/admin/products/${productId}`, { method: "DELETE", headers: mutationHeaders, body: "{}" });
    expect(response.status).toBe(200);
    expect(admin.deleteDraftProduct).toHaveBeenCalledWith(userId, expect.any(String), productId);
  });

  it("maps database conflicts without exposing internal details", async () => {
    const admin = gateway("catalog_manager", "active", { createCategory: vi.fn(async () => { throw new AdminOperationError("23505"); }) });
    const response = await createApp(authGateway(), environment, admin).request("/api/admin/categories", { method: "POST", headers: mutationHeaders, body: JSON.stringify(categoryBody) });
    expect(response.status).toBe(409); await expect(response.json()).resolves.toEqual({ error: "admin_conflict" });
  });

  it("creates and updates versions without accepting a client-selected status", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    const body = { versionLabel: " 1.0 ", releaseSequence: 1, releaseNotes: "", availableFrom: null, availableUntil: null };
    expect((await app.request(`/api/admin/products/${productId}/versions`, { method: "POST", headers: mutationHeaders, body: JSON.stringify(body) })).status).toBe(201);
    expect(admin.createVersion).toHaveBeenCalledWith(userId, expect.any(String), productId, { ...body, versionLabel: "1.0", releaseNotes: null });
    const rejected = await app.request(`/api/admin/products/${productId}/versions`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ ...body, status: "published" }) });
    expect(rejected.status).toBe(400);
  });

  it("lists, reads and retires versions through dedicated routes", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    expect((await app.request(`/api/admin/products/${productId}/versions?limit=10&offset=0`, { headers: readHeaders })).status).toBe(200);
    expect((await app.request(`/api/admin/versions/${versionId}`, { headers: readHeaders })).status).toBe(200);
    expect((await app.request(`/api/admin/versions/${versionId}/retire`, { method: "POST", headers: mutationHeaders, body: "{}" })).status).toBe(200);
    expect(admin.retireVersion).toHaveBeenCalledWith(userId, expect.any(String), versionId);
  });

  it("accepts only integer cent prices in BRL controlled by the server", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    const body = { amountCents: 12990, validFrom: "2026-10-19T00:00:00Z", validUntil: null };
    expect((await app.request(`/api/admin/versions/${versionId}/prices`, { method: "POST", headers: mutationHeaders, body: JSON.stringify(body) })).status).toBe(201);
    expect(admin.createPrice).toHaveBeenCalledWith(userId, expect.any(String), versionId, body);
    for (const invalid of [-1, 12.5, Number.MAX_SAFE_INTEGER]) {
      expect((await app.request(`/api/admin/versions/${versionId}/prices`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ ...body, amountCents: invalid }) })).status).toBe(400);
    }
    expect((await app.request(`/api/admin/versions/${versionId}/prices`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ ...body, currency: "USD" }) })).status).toBe(400);
  });

  it("lists price history and uses explicit activation and retirement operations", async () => {
    const admin = gateway(); const app = createApp(authGateway(), environment, admin);
    expect((await app.request(`/api/admin/versions/${versionId}/prices`, { headers: readHeaders })).status).toBe(200);
    expect((await app.request(`/api/admin/prices/${priceId}`, { headers: readHeaders })).status).toBe(200);
    expect((await app.request(`/api/admin/prices/${priceId}/activate`, { method: "POST", headers: mutationHeaders, body: "{}" })).status).toBe(200);
    expect((await app.request(`/api/admin/prices/${priceId}/retire`, { method: "POST", headers: mutationHeaders, body: "{}" })).status).toBe(200);
  });

  it("keeps version and price mutations protected by CSRF, Origin and catalog permissions", async () => {
    const support = gateway("support");
    const deniedRole = await createApp(authGateway(), environment, support).request(`/api/admin/versions/${versionId}/prices`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ amountCents: 1000, validFrom: "2026-10-19T00:00:00Z", validUntil: null }) });
    const badOrigin = await createApp(authGateway(), environment, gateway()).request(`/api/admin/prices/${priceId}/activate`, { method: "POST", headers: { ...mutationHeaders, Origin: "https://evil.invalid" }, body: "{}" });
    expect(deniedRole.status).toBe(403); expect(badOrigin.status).toBe(403);
  });

  it("rejects unsafe media keys and client-controlled file verification", async () => {
    const admin=gateway();const app=createApp(authGateway(),environment,admin);
    const media=await app.request(`/api/admin/products/${productId}/media`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({storageKey:"https://evil.invalid/a.jpg",altText:"Capa",sortOrder:0})});
    const file=await app.request(`/api/admin/versions/${versionId}/files`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({storageKey:`products/${productId}/versions/${versionId}/files/a.zip`,displayName:"Pack.zip",mimeType:"application/zip",sizeBytes:100,checksumSha256:"a".repeat(64),sortOrder:0,storageStatus:"ready"})});
    expect(media.status).toBe(400);expect(file.status).toBe(400);expect(admin.createMedia).not.toHaveBeenCalled();expect(admin.createFile).not.toHaveBeenCalled();
  });

  it("accepts browser ZIP MIME variants but stores the canonical MIME", async () => {
    for (const mimeType of ["application/zip", "application/x-zip-compressed"]) {
      const admin = gateway("catalog_manager", "active", { createFile: vi.fn(async () => file) });
      const response = await createApp(authGateway(), environment, admin).request(`/api/admin/versions/${versionId}/files`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ sourceName: "PACK ROUPAS - BASE.zip", displayName: "PACK ROUPAS - BASE.zip", mimeType, sizeBytes: 67239, checksumSha256: "b".repeat(64), sortOrder: 0 }) });
      expect(response.status).toBe(201);
      expect(admin.createFile).toHaveBeenCalledWith(userId, expect.any(String), versionId, expect.objectContaining({ mimeType: "application/zip" }));
    }
    const invalid = gateway();
    const rejected = await createApp(authGateway(), environment, invalid).request(`/api/admin/versions/${versionId}/files`, { method: "POST", headers: mutationHeaders, body: JSON.stringify({ sourceName: "PACK ROUPAS - BASE.zip", displayName: "PACK ROUPAS - BASE.zip", mimeType: "application/octet-stream", sizeBytes: 67239, checksumSha256: "b".repeat(64), sortOrder: 0 }) });
    expect(rejected.status).toBe(400);
    expect(invalid.createFile).not.toHaveBeenCalled();
  });

  it("returns explicit publication blockers without changing product state",async()=>{const admin=gateway();const response=await createApp(authGateway(),environment,admin).request(`/api/admin/products/${productId}/readiness`,{headers:readHeaders});expect(response.status).toBe(200);await expect(response.json()).resolves.toEqual({readiness:{productId,ready:false,blockers:["active_cover_missing"]}});});

  it("keeps private file and readiness endpoints unavailable to support",async()=>{const app=createApp(authGateway(),environment,gateway("support"));expect((await app.request(`/api/admin/versions/${versionId}/files`,{headers:readHeaders})).status).toBe(403);expect((await app.request(`/api/admin/products/${productId}/readiness`,{headers:readHeaders})).status).toBe(403);});
  it("requires strict idempotency input and publish permission",async()=>{const admin=gateway();const app=createApp(authGateway(),environment,admin);const requestId="66666666-6666-4666-8666-666666666666";expect((await app.request(`/api/admin/products/${productId}/publish`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId,versionId})})).status).toBe(200);expect(admin.publishProduct).toHaveBeenCalledWith(userId,requestId,productId,versionId);expect((await app.request(`/api/admin/products/${productId}/publish`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId,versionId,status:"published"})})).status).toBe(400);expect((await createApp(authGateway(),environment,gateway("support")).request(`/api/admin/products/${productId}/publish`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId,versionId})})).status).toBe(403);expect((await createApp(authGateway(),environment,gateway("admin","disabled")).request(`/api/admin/products/${productId}/publish`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId,versionId})})).status).toBe(403);});
  it("validates unpublication reason, Origin and CSRF",async()=>{const app=createApp(authGateway(),environment,gateway());const body=JSON.stringify({requestId:"77777777-7777-4777-8777-777777777777",reason:"Correção temporária"});expect((await app.request(`/api/admin/products/${productId}/unpublish`,{method:"POST",headers:mutationHeaders,body})).status).toBe(200);expect((await app.request(`/api/admin/products/${productId}/unpublish`,{method:"POST",headers:{...mutationHeaders,"X-CSRF-Token":"bad"},body})).status).toBe(403);expect((await app.request(`/api/admin/products/${productId}/unpublish`,{method:"POST",headers:{...mutationHeaders,Origin:"https://evil.invalid"},body})).status).toBe(403);});
  it("approves delivery only with publish permission and strict idempotency input",async()=>{const requestId="88888888-8888-4888-8888-888888888888",admin=gateway(),app=createApp(authGateway(),environment,admin);const response=await app.request(`/api/admin/files/${file.id}/approve-delivery`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId})});expect(response.status).toBe(200);expect(admin.approveFileForDelivery).toHaveBeenCalledWith(userId,requestId,file.id);await expect(response.json()).resolves.toEqual({file});expect((await app.request(`/api/admin/files/${file.id}/approve-delivery`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId,storageStatus:"ready"})})).status).toBe(400);expect((await createApp(authGateway(),environment,gateway("support")).request(`/api/admin/files/${file.id}/approve-delivery`,{method:"POST",headers:mutationHeaders,body:JSON.stringify({requestId})})).status).toBe(403);});
  it("protects delivery approval with CSRF and Origin",async()=>{const path=`/api/admin/files/${file.id}/approve-delivery`,body=JSON.stringify({requestId:"99999999-9999-4999-8999-999999999999"}),app=createApp(authGateway(),environment,gateway());expect((await app.request(path,{method:"POST",headers:{...mutationHeaders,"X-CSRF-Token":"bad"},body})).status).toBe(403);expect((await app.request(path,{method:"POST",headers:{...mutationHeaders,Origin:"https://evil.invalid"},body})).status).toBe(403);});
});
