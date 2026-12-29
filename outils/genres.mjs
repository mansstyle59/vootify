// Prépare www/genres.json : une playlist par genre, d'après les étiquettes de MusicBrainz et le nombre d'auditeurs de ListenBrainz.
// À lancer de temps en temps : node outils/genres.mjs. Services ouverts et sans clé ; une requête par seconde au plus, comme MusicBrainz le demande.
import fs from "node:fs";
// Pays de l'artiste principal, quand l'étiquette seule laisse passer des titres hors sujet
const FR = /France|Belgi|Switzerland|Qu[ée]bec|Canada|Paris|Marseille|Bruxelles|Brussels|Luxembourg/, LATIN = /Colombia|Puerto Rico|Dominican|Panama|Spain|Mexico|Argentina|Venezuela|Chile|Cuba|Medell/;
// [identifiant, nom affiché, étiquettes, popularité minimale, pays]
const GENRES = [["rap-fr", "Rap français", ["french hip hop", "french rap", "rap français"], 80, FR], ["chanson", "Chanson française", ["chanson française", "chanson", "variété française", "french pop"], 90, FR], ["pop", "Pop", ["pop", "dance-pop"], 99], ["rnb", "R&B", ["contemporary r&b"], 97], ["hip-hop", "Hip-hop", ["hip hop"], 99], ["rock", "Rock", ["rock", "alternative rock"], 99], ["electro", "Électro", ["electronic", "edm"], 99], ["house", "House", ["house", "french house"], 95], ["afro", "Afrobeats", ["afrobeats"], 80], ["reggaeton", "Reggaeton", ["reggaeton"], 90, LATIN], ["reggae", "Reggae", ["reggae"], 95], ["soul", "Soul", ["soul", "funk"], 98], ["jazz", "Jazz", ["jazz"], 95], ["metal", "Metal", ["metal", "heavy metal"], 98]];
const UA = { "User-Agent": "open-music-player/1.0", Accept: "application/json" }, wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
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
async function genre([id, name, tags, min, from]) {
  // Titres étiquetés parmi les plus écoutés, puis classés par nombre d'auditeurs
  const ids = new Set(); for (const t of tags) for (const x of (await get(`https://api.listenbrainz.org/1/lb-radio/tags?tag=${encodeURIComponent(t)}&operator=OR&pop_begin=${min}&pop_end=100&count=900`)) || []) if (x.recording_mbid) ids.add(x.recording_mbid);
  const all = []; const every = [...ids];
  for (let i = 0; i < every.length; i += 900) for (const x of (await get("https://api.listenbrainz.org/1/popularity/recording", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recording_mbids: every.slice(i, i + 900) }) })) || []) all.push(x);
  const pick = all.sort((x, y) => (y.total_user_count || 0) - (x.total_user_count || 0)).slice(0, from ? 400 : 160).map((x) => x.recording_mbid), users = new Map(all.map((x) => [x.recording_mbid, x.total_user_count])), info = {};
  for (let i = 0; i < pick.length; i += 40) Object.assign(info, (await get(`https://api.listenbrainz.org/1/metadata/recording/?recording_mbids=${pick.slice(i, i + 40).join(",")}&inc=artist%20release`)) || {});
  const once = new Set(), list = pick.filter((k) => info[k] && info[k].artist && (!from || from.test((info[k].artist.artists[0] || {}).area || ""))).map((k) => ({ id: k, title: info[k].recording.name, artist: info[k].artist.name, who: info[k].artist.artists.map((a) => a.artist_mbid), users: users.get(k) })).filter((t) => { const k = plain(t.title) + "|" + t.who[0]; return !once.has(k) && once.add(k); }), n = new Map();
  const best = list.filter((t) => { const w = t.who[0], c = n.get(w) || 0; n.set(w, c + 1); return c < 2; }).slice(0, 40);
  const tracks = best.map((t) => { const x = info[t.id], r = x.release || {}; return [t.id, t.title, t.artist, r.name || "", x.recording && x.recording.length ? Math.round(x.recording.length / 1000) : 0, r.caa_id && r.caa_release_mbid ? `${r.caa_release_mbid}/${r.caa_id}` : ""]; });
  console.error(name, ids.size, list.length, best.slice(0, 12).map((t) => `${t.artist} - ${t.title} (${t.users})`).join(" ; ")); return { id, name, tracks };
}
if (process.argv[2] === "voir") { for (const q of process.argv.slice(3)) { const l = await ranked(q, 2); console.error(q, l.length, l.slice(0, 15).map((t) => `${t.artist} - ${t.title} (${t.users})`).join(" ; ")); } process.exit(); }
const out = []; for (const g of GENRES) out.push(await genre(g));
if (out.some((g) => g.tracks.length < 15)) console.error("Genres trop courts :", out.filter((g) => g.tracks.length < 15).map((g) => g.name).join(", "));
fs.writeFileSync(new URL("../www/genres.json", import.meta.url), JSON.stringify({ at: new Date().toISOString().slice(0, 10), genres: out.filter((g) => g.tracks.length >= 15) }).replaceAll('],["', '],\n["') + "\n");
