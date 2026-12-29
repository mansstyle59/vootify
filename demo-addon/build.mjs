// Écrit l'add-on de démonstration en fichiers fixes : node demo-addon/build.mjs <dossier> <adresse publique>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import * as D from "./data.mjs";
const [out, base] = process.argv.slice(2), here = path.dirname(fileURLToPath(import.meta.url));
if (!out || !base) throw new Error("Usage : build.mjs <dossier> <adresse publique>");
const put = (p, o) => { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
put("manifest.json", D.manifest(false));
for (const t of ["playlist", "album", "track", "artist"]) put(`catalog/${t}/demo.json`, D.catalog(base, t));
for (const g of Object.keys(D.GENRES)) put(`catalog/track/demo/genre=${g}.json`, D.genre(base, g));
// Le « : » des identifiants est encodé par l'appli (%3A) et décodé par le serveur
for (const x of [...D.ITEMS, ...D.ARTISTS]) put(`meta/${x.type}/${x.id}.json`, D.meta(base, x.id));
for (const x of D.TRACKS) { put(`meta/track/${x.id}.json`, D.meta(base, x.id)); for (const t of ["track", "album", "playlist", "artist"]) put(`stream/${t}/${x.id}.json`, D.stream(base, x.id)); }
for (const d of ["audio", "covers"]) fs.cpSync(path.join(here, d), path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(here, "LICENCES.md"), path.join(out, "LICENCES.md"));
