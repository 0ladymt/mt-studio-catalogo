import { readFile, writeFile } from "node:fs/promises";

const source = await readFile("dist/index.html", "utf8");
const fixture = `<script>
window.__MT_ADMIN_FIXTURE__ = true;
const __fixtureCategories = { total: 3, items: [
  { id: "cat-1", name: "Roupas", slug: "roupas", status: "active", sortOrder: 1 },
  { id: "cat-2", name: "Acessórios", slug: "acessorios", status: "active", sortOrder: 2 },
  { id: "cat-3", name: "Packs", slug: "packs", status: "active", sortOrder: 3 }
] };
const __fixtureProducts = { total: 3, items: [
  { id: "p-1", name: "MT STUDIO — TESTE DE CADASTRO", slug: "mt-studio-teste-de-cadastro", description: "Produto sintético com nome longo para testar quebra natural.", categoryId: "cat-1", status: "draft", isTest: true, currentVersionLabel: "1.0", currentPriceCents: 100, currentPriceCurrency: "BRL", currentFileStatus: "ready", coverStatus: "missing" },
  { id: "p-2", name: "Pack comercial", slug: "pack-comercial", description: "Descrição curta.", categoryId: "cat-3", status: "published", isTest: false, currentVersionLabel: "2.1", currentPriceCents: 4990, currentPriceCurrency: "BRL", currentFileStatus: "ready", coverStatus: "missing" },
  { id: "p-3", name: "Produto sem capa", slug: "produto-sem-capa", description: "Sem imagem para validar estado vazio.", categoryId: "cat-2", status: "draft", isTest: false, currentVersionLabel: null, currentPriceCents: null, currentPriceCurrency: null, currentFileStatus: "metadata_only", coverStatus: "missing" }
] };
const __realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => { const url = typeof input === "string" ? input : input.url; const path = new URL(url, location.href).pathname; const body = path === "/api/admin/access" ? { authorized: true, role: "owner", permissions: ["catalog:read", "catalog:write", "catalog:publish"] } : path === "/api/admin/categories" ? __fixtureCategories : path === "/api/admin/products" ? __fixtureProducts : /^\\/api\\/admin\\/products\\/[^/]+\\/media$/.test(path) ? { total: 0, items: [] } : path === "/api/auth/session" ? { authenticated: false } : null; if (body !== null) return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }); return __realFetch(input, init); };
</script>`;
await writeFile("dist/admin-integration-fixture.html", source.replace("</head>", `${fixture}</head>`), "utf8");
console.log("Admin integration fixture written to dist/admin-integration-fixture.html");
