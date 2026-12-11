import { readFile } from "node:fs/promises";

const [html, js, css] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../admin-connected.js", import.meta.url), "utf8"),
  readFile(new URL("../style.css", import.meta.url), "utf8"),
]);

const required = [
  [html.includes('id="admin-panel-overview"'), "Visão geral estruturada"],
  [html.includes('id="admin-panel-products"'), "Produtos estruturado"],
  [html.includes('id="adminDatabaseDetail"') && html.includes('id="adminDatabaseDetail" class="mt-admin-read-detail" aria-labelledby="adminDatabaseDetailTitle" hidden'), "Detalhes ocultos inicialmente"],
  [js.includes('productsNode.addEventListener("click"'), "Delegação de seleção de produtos"],
  [js.includes('target.closest("[data-product-id]")'), "Seleção por data-product-id"],
  [js.includes('detailNode.hidden = false'), "Detalhes visíveis após carregamento"],
  [js.includes("Voltar para produtos"), "Retorno à listagem"],
  [html.includes('class="mt-admin-products-hero"') && html.includes('Produtos comerciais'), "Cabeçalho comercial dedicado"],
  [js.includes('mt-admin-product-card') && js.includes('Sem capa'), "Cards com placeholder neutro"],
  [js.includes('admin-products-active'), "Estado visual da tela Produtos"],
  [/data-admin-panel="products"]\s*\.mt-admin-connected__layout\{display:block/.test(css), "Produtos em largura integral"],
  [css.includes('data-catalog-mode="categories"] #adminDatabaseCategories{display:grid;grid-template-columns:minmax(0,1fr)'), "Categorias em lista vertical"],
  [html.includes('id="adminProductStatusMenu"') && js.includes('setStatusFilter'), "Filtro de estado acessível"],
  [js.includes('data-catalog-mode',) && js.includes('selectCatalogMode("detail")'), "Detalhes em tela dedicada"],
  [js.includes('mt-admin-category-thumb') && js.includes('loadCategoryCover'), "Capas reais ou fallback nas categorias"],
  [css.includes('#page-admin .mt-overline::before{content:none;display:none}'), "Ornamentos de cabeçalho removidos no admin"],
];

const failed = required.filter(([ok]) => !ok).map(([, label]) => label);
if (failed.length) throw new Error(`Falhas: ${failed.join(", ")}`);
console.log(`PASSOU: ${required.length} verificações estruturais de navegação administrativa.`);
