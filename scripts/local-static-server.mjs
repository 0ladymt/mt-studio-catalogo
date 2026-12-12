import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(fileURLToPath(new URL("..", import.meta.url)), "dist");
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".css":"text/css; charset=utf-8", ".json":"application/json; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".webp":"image/webp", ".avif":"image/avif", ".glb":"model/gltf-binary", ".bin":"application/octet-stream" };
createServer(async (req, res) => { try { const pathname = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname); const relative = normalize(pathname === "/" ? "/index.html" : pathname).replace(/^[/\\]+/, ""); const file = join(root, relative); if (!file.startsWith(root)) throw new Error("invalid path"); const body = await readFile(file); res.writeHead(200, { "Content-Type": mime[extname(file).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-store" }); res.end(body); } catch { res.writeHead(404, { "Content-Type":"text/plain; charset=utf-8" }); res.end("Not found"); } }).listen(4173, "127.0.0.1", () => console.log("MT Studio frontend: http://127.0.0.1:4173"));
