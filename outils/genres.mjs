// Prépare www/genres.json : une playlist par genre, tirée de MusicBrainz (étiquettes) et classée par ListenBrainz (nombre d'auditeurs).
// À lancer de temps en temps : node outils/genres.mjs. Services ouverts et sans clé ; une requête par seconde au plus, comme MusicBrainz le demande.
import fs from "node:fs";
const GENRES = [["rap-fr", "Rap français", ["french hip hop", "rap français", "french rap"]], ["chanson", "Chanson française", ["chanson française", "chanson", "french pop", "variété française"]], ["pop", "Pop", ["pop", "dance-pop"]], ["rnb", "R&B", ["contemporary r&b", "r&b"]], ["hip-hop", "Hip-hop", ["hip hop"]], ["rock", "Rock", ["rock", "alternative rock"]], ["electro", "Électro", ["electronic", "edm", "electro house"]], ["house", "House", ["house", "deep house", "french house"]], ["afro", "Afrobeats", ["afrobeats", "afrobeat"]], ["reggaeton", "Reggaeton", ["reggaeton"]], ["reggae", "Reggae", ["reggae", "dancehall"]], ["soul", "Soul", ["soul", "funk"]], ["jazz", "Jazz", ["jazz", "vocal jazz"]], ["metal", "Metal", ["metal", "heavy metal"]]];
const UA = { "User-Agent": "OMusic/1.0 (https://github.com/mansstyle59/vootify)", Accept: "application/json" }, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function get(url, opt = {}) {
  for (let n = 0; n < 5; n++) { await wait(1200 * (n + 1)); try { const r = await fetch(url, { ...opt, headers: { ...UA, ...opt.headers } }); if (r.ok) return r.json(); console.error(r.status, url.slice(0, 120)); if (r.status < 500 && r.status !== 429) return null; } catch (e) { console.error(e.message); } }
  return null;
}
const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export async function ranked(query, pages) {
  const all = new Map();
  for (let p = 0; p < pages; p++) { const r = await get(`https://musicbrainz.org/ws/2/recording?query=${encodeURIComponent(query)}&limit=100&offset=${p * 100}&fmt=json`); if (!r) break; for (const x of r.recordings || []) all.set(x.id, { id: x.id, title: x.title, artist: (x["artist-credit"] || []).map((a) => a.name + (a.joinphrase || "")).join(""), who: (x["artist-credit"] || []).map((a) => a.artist.id) }); if ((r.recordings || []).length < 100) break; }
  const pop = await get("https://api.listenbrainz.org/1/popularity/recording", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recording_mbids: [...all.keys()] }) });
  for (const x of pop || []) if (all.has(x.recording_mbid)) all.get(x.recording_mbid).users = x.total_user_count || 0;
  const once = new Set(); return [...all.values()].sort((a, b) => (b.users || 0) - (a.users || 0)).filter((t) => { const k = plain(t.title) + "|" + t.who[0]; return !once.has(k) && once.add(k); });
}
async function genre([id, name, tags]) {
  const list = await ranked(`(${tags.map((t) => `tag:"${t}"`).join(" OR ")}) AND status:official AND video:false`, 6), n = new Map();
  const best = list.filter((t) => { const w = t.who[0], c = n.get(w) || 0; n.set(w, c + 1); return c < 2; }).slice(0, 40);
  const info = best.length ? await get(`https://api.listenbrainz.org/1/metadata/recording/?recording_mbids=${best.map((t) => t.id).join(",")}&inc=release`) : null;
  const tracks = best.map((t) => { const x = (info || {})[t.id] || {}, r = x.release || {}; return [t.id, t.title, t.artist, r.name || "", x.recording && x.recording.length ? Math.round(x.recording.length / 1000) : 0, r.caa_id && r.caa_release_mbid ? `${r.caa_release_mbid}/${r.caa_id}` : ""]; });
  console.error(name, list.length, best.slice(0, 12).map((t) => `${t.artist} - ${t.title} (${t.users})`).join(" ; ")); return { id, name, tracks };
}
if (process.argv[2] === "voir") { for (const q of process.argv.slice(3)) { const l = await ranked(q, 2); console.error(q, l.length, l.slice(0, 15).map((t) => `${t.artist} - ${t.title} (${t.users})`).join(" ; ")); } process.exit(); }
const out = []; for (const g of GENRES) out.push(await genre(g));
if (out.some((g) => g.tracks.length < 15)) console.error("Genres trop courts :", out.filter((g) => g.tracks.length < 15).map((g) => g.name).join(", "));
fs.writeFileSync(new URL("../www/genres.json", import.meta.url), JSON.stringify({ at: new Date().toISOString().slice(0, 10), genres: out.filter((g) => g.tracks.length >= 15) }).replaceAll('],["', '],\n["') + "\n");
