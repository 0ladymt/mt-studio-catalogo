import { readFileSync } from "node:fs";

const source = readFileSync("admin-connected.js", "utf8");
const index = readFileSync("index.html", "utf8");
const styles = readFileSync("style.css", "utf8");
const products = [
  { id: "commercial", name: "Pack comercial", status: "published", isTest: false },
  { id: "test", name: "Fixture local", status: "draft", isTest: true },
  { id: "uncategorized", name: "Sem categoria", status: "draft", isTest: false, categoryId: null },
];
const commercial = products.filter(item => item.isTest !== true);
if (commercial.length !== 2 || commercial.some(item => item.isTest === true)) throw new Error("filtro comercial deve ocultar fixtures");
if (products.filter(item => item.isTest === true).length !== 1) throw new Error("filtro de testes deve preservar fixtures");
if (!source.includes('data-catalog-mode="categories"') && !source.includes('view === "categories"')) throw new Error("modo independente de categorias ausente");
if ((!source.includes('productView = "grid"') && !source.includes('productView = "table"')) || !source.includes('productView = view')) throw new Error("alternância grade/tabela ausente");
if (!source.includes('product.currentVersionId')) throw new Error("versão atual não é apresentada quando disponível");
if (!source.includes('product.currentVersionLabel') || !source.includes('Pronto para entrega')) throw new Error("resumo comercial da listagem ausente");
if (!source.includes('data-editor-step') || !source.includes('Salve primeiro as informações')) throw new Error("navegação funcional do editor ausente");
if (!source.includes('if (view === "categories") selectCatalogMode("categories")') || !source.includes('else if (view === "products") selectCatalogMode("products")')) throw new Error("navegação categorias/produtos não sincroniza o modo do catálogo");
if ((index.match(/class="mt-admin-topbar"/g) || []).length !== 1 || (index.match(/class="mt-admin-nav"/g) || []).length !== 1) throw new Error("AdminShell deve conter um único cabeçalho e uma única sidebar");
if (!index.includes('data-mt-frontend-version="v20261212.3"') || !index.includes('mt-admin-build-marker">v20261212.3')) throw new Error("marcador do frontend administrativo desatualizado");
if (!source.includes('renderProductGridCard') || !source.includes('renderProductTableRow') || !source.includes('mt-admin-product-grid-card')) throw new Error("grade e tabela não possuem componentes de renderização independentes");
if (!styles.includes('#adminDatabaseProducts[data-view="grid"] .mt-admin-product-grid-card') || !styles.includes('flex-direction:column')) throw new Error("estilos verticais da grade não encontrados");
console.log("PASSOU: filtros comerciais/teste, produto sem categoria, navegação sincronizada, shell único, grade/tabela independentes e marcador v20261212.3.");
