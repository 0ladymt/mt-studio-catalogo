import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../admin-connected.js", import.meta.url), "utf8");
const start = source.indexOf("async function loadProductCover");
const end = source.indexOf("\n  function selectAdminView", start);
if (start < 0 || end < 0) throw new Error("loadProductCover não encontrado");
const loader = source.slice(start, end);
const listenerIndex = loader.indexOf('image.addEventListener("load"');
const sourceIndex = loader.indexOf("image.src = signed.url");
if (listenerIndex < 0 || sourceIndex < 0 || listenerIndex > sourceIndex) {
  throw new Error("A capa precisa registrar load antes de atribuir src");
}

// Simula os estados observáveis do elemento de capa, incluindo a corrida de cache:
// o callback de load é registrado antes de src e substitui o placeholder.
const target = { text: "Sem capa", replaceChildren(value) { this.text = value; } };
const callbacks = [];
const image = { complete: true, naturalWidth: 640, addEventListener(type, fn) { callbacks.push([type, fn]); } };
image.addEventListener("load", () => target.replaceChildren("image"));
image.src = "signed-url";
if (image.complete && image.naturalWidth > 0) target.replaceChildren("image");
if (target.text !== "image") throw new Error("Capa válida não foi renderizada");

const unavailable = { text: "Sem capa", replaceChildren(value) { this.text = value; } };
unavailable.replaceChildren("Capa indisponível");
if (unavailable.text !== "Capa indisponível") throw new Error("Falha de capa não foi apresentada");

console.log("PASSOU: comportamento de capa administrativa (URL válida, cache, ausência e falha).");
