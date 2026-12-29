// Base musicale ouverte : MusicBrainz (artistes, albums, titres), ListenBrainz (popularité) et Cover Art Archive (pochettes).
// Elle sert seulement à trouver : aucun son n'en vient. La lecture passe toujours par les add-ons installés (addons.js, match).
import { enc, getJson, norm } from "./core.js";
import { local, songKey, words } from "./addons.js";

const MB = "https://musicbrainz.org/ws/2/", LB = "https://api.listenbrainz.org/1/", CAA = "https://coverartarchive.org/";
export const isBase = (m) => /^mb-/.test(m.type);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const memo = new Map(), seen = new Map(); // réponses reçues ; artistes et albums déjà affichés
let last = 0, chain = Promise.resolve();
const GONE = "remplacé";

/** MusicBrainz demande une requête par seconde au plus : elles passent une par une, et celles d'une recherche abandonnée ne partent pas. */
function mb(path, still = () => true) {
  if (memo.has(path)) return Promise.resolve(memo.get(path));
  const job = chain.then(async () => {
    for (let n = 0; ; n++) {
      if (still()) await wait(Math.max(0, last + 1100 - Date.now()));
      if (!still()) throw new Error(GONE);
      last = Date.now();
      try { const r = await getJson(MB + path + "&fmt=json"); memo.set(path, r); return r; }
      catch (e) { if (n >= 2 || !navigator.onLine || /réponse 4(?!29)/.test(e.message)) throw e; await wait(1500 * (n + 1)); }
    }
  });
  chain = job.catch(() => {}); return job;
}
/** ListenBrainz ne sert qu'au classement et aux titres phares : s'il manque, on continue sans lui. */
async function lb(path, body) {
  const key = path + JSON.stringify(body || ""); if (memo.has(key)) return memo.get(key);
  try {
    const r = await getJson(LB + path, 12000, body && { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!Array.isArray(r)) return null; memo.set(key, r); return r;
  } catch { return null; }
}

const credits = (a) => [...new Set((a || []).map((x) => x && (x.name || x.artist_credit_name || (x.artist && x.artist.name))).filter(Boolean))].join(", ");
const year = (d) => String(d || "").slice(0, 4);
const front = (rg) => (rg ? `${CAA}release-group/${rg}/front-250` : null);
const item = (type, id, name, o) => ({ id, type: "mb-" + type, kind: type, name: String(name || "Sans titre"), artist: "", cover: null, year: "", duration: null, addon: null, users: 0, ...o });
const note = (m) => { seen.set(m.type + m.id, m); return m; };

const fromTop = (r) => item("track", r.recording_mbid, r.recording_name, { artist: credits(r.artists) || String(r.artist_name || ""), album: r.release_name || "", duration: r.length ? r.length / 1000 : null, users: r.total_user_count || 0,
  cover: r.caa_id && r.caa_release_mbid ? `${CAA}release/${r.caa_release_mbid}/${r.caa_id}-250.jpg` : null });
function fromRecording(r) {
  const rel = r.releases || [], own = (x) => x["release-group"] && x["release-group"]["primary-type"] === "Album" && !(x["release-group"]["secondary-types"] || []).length, best = rel.find(own) || rel[0] || {};
  return item("track", r.id, r.title, { artist: credits(r["artist-credit"]), album: best.title || "", duration: r.length ? r.length / 1000 : null, cover: front((best["release-group"] || {}).id), year: year(r["first-release-date"]) });
}
const fromGroup = (g, artist) => note(item("album", g.id, g.title, { artist: credits(g["artist-credit"]) || artist || "", cover: front(g.id), year: year(g["first-release-date"]), extra: !!(g["secondary-types"] || []).length }));

/** Le même titre existe en plusieurs exemplaires dans la base : on garde le plus écouté. */
function songs(list, max) {
  const by = new Map();
  for (const t of list.filter((t) => t.id && t.artist).sort((a, b) => b.users - a.users)) { const k = songKey(t.name, t.artist), x = by.get(k); if (!x) by.set(k, t); else { x.cover = x.cover || t.cover; x.duration = x.duration || t.duration; } }
  return [...by.values()].slice(0, max);
}
async function ranked(list) {
  const pop = list.length ? await lb("popularity/recording", { recording_mbids: list.map((t) => t.id) }) : null, by = new Map((pop || []).map((p) => [p.recording_mbid, p.total_user_count || 0]));
  return list.map((t) => ({ ...t, users: by.get(t.id) || 0 }));
}
const recordings = async (query, still) => ranked(((await mb(`recording?query=${enc(query)}&limit=100`, still)).recordings || []).map(fromRecording));
const topOf = async (id) => ((await lb("popularity/top-recordings-for-artist/" + enc(id))) || []).slice(0, 120).map(fromTop);

/** Chaque mot doit se trouver dans le titre ou dans le nom de l'artiste : « lean on major lazer » marche comme « lean on ». */
const every = (q, field) => q.split(/\s+/).filter(Boolean).slice(0, 10).map((w) => w.toLowerCase().replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, "\\$&")).map((w) => `(${field}:${w} OR artist:${w})`).join(" AND ");

/** Cherche dans la base. `step` reçoit les résultats au fur et à mesure, `still` dit si la recherche est toujours affichée. */
export async function find(q, step, still) {
  const n = norm(q), all = words(q).split(" "); let tracks = [], artists = [], albums = [];
  const show = () => still() && step([...tracks, ...artists, ...albums]);
  artists = ((await mb(`artist?query=${enc(q)}&dismax=true&limit=20`, still)).artists || []).map((a) => item("artist", a.id, a.name, { exact: norm(a.name) === n, about: a.disambiguation || "" })).filter((a) => a.exact || all.every((w) => ` ${words(a.name)} `.includes(` ${w} `)));
  const pop = artists.length > 1 ? await lb("popularity/artist", { artist_mbids: artists.map((a) => a.id) }) : null;
  if (pop) for (const p of pop) { const a = artists.find((x) => x.id === p.artist_mbid); if (a) a.users = p.total_user_count || 0; }
  artists = artists.sort((a, b) => b.exact - a.exact || b.users - a.users).slice(0, 8).map(note);
  const star = artists[0] && artists[0].exact ? artists[0] : null;
  if (star) { tracks = songs(await topOf(star.id), 40); star.cover = (tracks.find((t) => t.cover && words(t.artist).startsWith(words(star.name))) || {}).cover || null; }
  show();
  tracks = songs([...tracks, ...await recordings(`${every(q, "recording")} AND status:official`, still)], 40); show();
  const g = await mb(`release-group?query=${enc((star ? `arid:${star.id}` : every(q, "releasegroup")) + " AND (primarytype:album OR primarytype:ep)")}&limit=60`, still);
  const once = new Set(); albums = (g["release-groups"] || []).map((x) => fromGroup(x)).filter((a) => { const k = words(a.name) + "|" + words(a.artist); return !once.has(k) && once.add(k); });
  if (star) albums.sort((a, b) => a.extra - b.extra || b.year.localeCompare(a.year));
  albums = albums.slice(0, 40); show();
}
export const replaced = (e) => e.message === GONE;

const asTracks = (list, ctx) => list.map((m, i) => ({ id: m.id, type: m.type, title: m.name, artist: m.artist, album: m.album || "", cover: m.cover, duration: m.duration, n: m.n || i + 1, disc: m.disc || 1, ctx }));
const DOWN = "La base musicale ne répond pas. Réessaie dans un instant.";
const need = async (p) => { try { return await p; } catch { throw new Error(DOWN); } };
async function artistPage(id) {
  const known = seen.get("mb-artist" + id), top = topOf(id);
  const name = known ? known.name : (await need(mb(`artist/${enc(id)}?`))).name;
  const groups = (await need(mb(`release-group?artist=${enc(id)}&type=album%7Cep&limit=100`)))["release-groups"] || [];
  let tracks = songs(await top, 30); if (!tracks.length) tracks = songs(await recordings(`arid:${id} AND status:official`).catch(() => []), 30);
  const cover = (known && known.cover) || (tracks.find((t) => t.cover && words(t.artist).startsWith(words(name))) || {}).cover || null;
  const m = note(item("artist", id, name, { ...known, cover })), ctx = { type: m.type, id, name, cover, kind: "artist", artist: "" };
  const items = groups.map((g) => fromGroup(g, name)).sort((a, b) => a.extra - b.extra || b.year.localeCompare(a.year)).slice(0, 60);
  return { ...m, description: "", links: [], tracks: asTracks(tracks, ctx), items };
}
async function albumPage(id) {
  const known = seen.get("mb-album" + id), r = (await need(mb(`release?release-group=${enc(id)}&inc=recordings+artist-credits&limit=25`))).releases || [];
  const full = r.filter((x) => (x.media || []).some((d) => (d.tracks || []).length)), pick = (full.filter((x) => x.status === "Official").length ? full.filter((x) => x.status === "Official") : full).sort((a, b) => (a.date || "9").localeCompare(b.date || "9"))[0];
  if (!pick) throw new Error("La base musicale n'a pas la liste des titres de cet album.");
  const who = pick["artist-credit"] || [], artist = credits(who), name = known ? known.name : pick.title, cover = front(id), ctx = { type: "mb-album", id, name, cover, kind: "album", artist };
  const tracks = pick.media.flatMap((d, i) => (d.tracks || []).map((t) => item("track", (t.recording || t).id, t.title, { artist: credits(t["artist-credit"]) || artist, album: name, cover, duration: (t.length || (t.recording || {}).length || 0) / 1000 || null, n: t.position, disc: d.position || i + 1 })));
  const main = who[0] && who[0].artist;
  return { ...item("album", id, name, { ...known, artist, cover, year: known && known.year ? known.year : year(pick.date) }), description: "", tracks: asTracks(tracks, ctx),
    links: main && main.name !== "Various Artists" ? [{ type: "mb-artist", id: main.id, kind: "artist", name: main.name }] : [] };
}
local.base = (type, id) => { if (type === "mb-artist") return artistPage(id); if (type === "mb-album") return albumPage(id); throw new Error("Cette fiche n'existe pas."); };
