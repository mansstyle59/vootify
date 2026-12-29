// Serveur local : O Music sur /, add-on de démonstration avec recherche sur /demo, et des add-ons en panne pour les essais.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as D from "../demo-addon/data.mjs";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), port = Number(process.env.PORT || 8123), base = `http://localhost:${port}/demo`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
function file(req, res, f) {
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(f).size, h = { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Accept-Ranges": "bytes" }, m = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
  if (!m) { res.writeHead(200, { ...h, "Content-Length": size }); return fs.createReadStream(f).pipe(res); }
  const a = Number(m[1]), z = m[2] ? Number(m[2]) : size - 1; res.writeHead(206, { ...h, "Content-Range": `bytes ${a}-${z}/${size}`, "Content-Length": z - a + 1 }); fs.createReadStream(f, { start: a, end: z }).pipe(res);
}
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, base).pathname);
  const json = (o) => { res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" }); res.end(JSON.stringify(o)); };
  let m;
  if (p === "/demo/manifest.json") return json(D.manifest(true));
  if ((m = /^\/demo\/catalog\/(\w+)\/demo(?:\/search=(.*))?\.json$/.exec(p))) return json(D.catalog(base, m[1], m[2]));
  if ((m = /^\/demo\/catalog\/track\/demo\/genre=(.*)\.json$/.exec(p))) return json(D.genre(base, m[1]));
  if ((m = /^\/demo\/meta\/\w+\/(.+)\.json$/.exec(p))) return json(D.meta(base, m[1]));
  if ((m = /^\/demo\/stream\/\w+\/(.+)\.json$/.exec(p))) return json(D.stream(base, m[1]));
  if ((m = /^\/demo\/(audio|covers)\/(.+)$/.exec(p))) return file(req, res, path.join(root, "demo-addon", m[1], path.normalize(m[2])));
  // Add-on piégé : balises dans les textes, lien mort, puis seulement un lien indirect
  if (p === "/piege/manifest.json") return json({ id: "piege", name: "<img src=x onerror=window.PIEGE=1>", types: ["album"], resources: ["catalog", "meta", "stream"], idPrefixes: ["bad:"], catalogs: [{ type: "album", id: "x", name: "Pièges <b>gras</b>" }] });
  if (p.startsWith("/piege/catalog/")) return json({ metas: [{ id: "bad:1", name: '"><img src=x onerror=window.PIEGE=1>', poster: "javascript:window.PIEGE=1" }] });
  if (p.startsWith("/piege/meta/")) return json({ meta: { id: "bad:1", name: "Album en panne", videos: [{ id: "bad:mort", title: "Lien mort puis bon" }, { id: "bad:indirect", title: "Lien indirect" }] } });
  if (p.startsWith("/piege/stream/")) return json({ streams: p.includes("mort") ? [{ url: base + "/audio/rien.mp3" }, { url: base + "/audio/home.mp3" }] : [{ infoHash: "0".repeat(40) }] });
  if (p === "/video/manifest.json") return json({ id: "films", name: "Films", types: ["movie", "series"], resources: ["catalog"], catalogs: [{ type: "movie", id: "top", name: "Populaires" }] });
  file(req, res, path.join(root, "www", path.normalize(p === "/" ? "/index.html" : p)));
}).listen(port, () => console.log("http://localhost:" + port));
