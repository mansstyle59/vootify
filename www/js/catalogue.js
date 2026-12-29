// Base musicale ouverte : MusicBrainz (artistes, albums, titres), ListenBrainz (popularité) et Cover Art Archive (pochettes).
// Elle sert seulement à trouver : aucun son n'en vient. La lecture passe toujours par les add-ons installés (addons.js, match).
import { LS, enc, getJson, norm } from "./core.js";
import { local, songKey, words } from "./addons.js";

const MB = "https://musicbrainz.org/ws/2/", LB = "https://api.listenbrainz.org/1/", LABS = "https://labs.api.listenbrainz.org/recording-search/json?query=", CAA = "https://coverartarchive.org/";
export const isBase = (m) => /^mb-/.test(m.type);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const memo = new Map(), seen = new Map(); // réponses reçues ; artistes et albums déjà affichés
let last = 0, busy = 0, chain = Promise.resolve();
const GONE = "remplacé";

/** MusicBrainz demande une requête par seconde au plus : elles passent une par une, et celles d'une recherche abandonnée ne partent pas. Base saturée : cinq essais, puis un seul par requête pendant une minute, le secours prend le relais. */
function mb(path, still = () => true) {
  if (memo.has(path)) return Promise.resolve(memo.get(path));
  const job = chain.then(async () => {
    for (let n = 0; ; n++) {
      if (still()) await wait(Math.max(0, last + 1100 - Date.now()));
      if (!still()) throw new Error(GONE);
      last = Date.now();
      try { const r = await getJson(MB + path + "&fmt=json"); memo.set(path, r); return r; }
      catch (e) { if (n >= (Date.now() < busy ? 0 : 4) || !navigator.onLine || /réponse 4(?!29)/.test(e.message)) { if (n >= 4) busy = Date.now() + 60000; throw e; } await wait(1500 * (n + 1)); }
    }
  });
  chain = job.catch(() => {}); return job;
}
/** ListenBrainz classe et remplit l'accueil : un nouvel essai, puis on continue sans lui. */
async function lb(path, body) {
  const key = path + JSON.stringify(body || ""); if (memo.has(key)) return memo.get(key);
  for (let n = 0; ; n++) {
    try { const r = await getJson(/^https:/.test(path) ? path : LB + path, 20000, body && { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) }); if (!r || r.error) return null; memo.set(key, r); return r; }
    catch (e) { if (n || !navigator.onLine || /réponse 4(?!29)/.test(e.message)) return null; await wait(1500); }
  }
}
const listOf = (r) => (Array.isArray(r) ? r : []);

const credits = (a) => [...new Set((a || []).map((x) => x && (x.name || x.artist_credit_name || (x.artist && x.artist.name))).filter(Boolean))].join(", ");
const year = (d) => String(d || "").slice(0, 4);
const front = (rg) => (rg ? `${CAA}release-group/${rg}/front-250` : null);
const item = (type, id, name, o) => ({ id, type: "mb-" + type, kind: type, name: String(name || "Sans titre"), artist: "", cover: null, year: "", duration: null, addon: null, users: 0, ...o });
const note = (m) => { seen.set(m.type + m.id, m); return m; };

const art = (r) => (r && r.caa_id && r.caa_release_mbid ? `${CAA}release/${r.caa_release_mbid}/${r.caa_id}-250.jpg` : null);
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
  const pop = list.length ? await lb("popularity/recording", { recording_mbids: list.map((t) => t.id) }) : null, by = new Map(listOf(pop).map((p) => [p.recording_mbid, p.total_user_count || 0]));
  return list.map((t) => ({ ...t, users: by.get(t.id) || 0 }));
}
const recordings = async (query, still) => ranked(((await mb(`recording?query=${enc(query)}&limit=100`, still)).recordings || []).map(fromRecording));
/** Titres phares d'un artiste : ses singles, classés par nombre d'auditeurs. La base les donne par cent, dans le désordre : on lit jusqu'à quatre pages, sinon des tubes manquent. */
async function topOf(id, still, step = () => {}) {
  const query = enc(`arid:${id} AND primarytype:single AND status:official`); let all = [];
  for (let from = 0, count = 1; from < Math.min(count, 400); from += 100) {
    let r; try { r = await mb(`recording?query=${query}&limit=100${from ? `&offset=${from}` : ""}`, still); } catch (e) { if (!from || replaced(e)) throw e; break; }
    count = r.count || 0; all = [...all, ...await ranked((r.recordings || []).map(fromRecording))]; step(all);
  }
  return all;
}

/** Chaque mot doit se trouver dans le titre ou dans le nom de l'artiste : « lean on major lazer » marche comme « lean on ». */
const every = (q, field) => q.split(/\s+/).filter(Boolean).slice(0, 10).map((w) => w.toLowerCase().replace(/[+\-!(){}[\]^"~*?:\\/&|]/g, "\\$&")).map((w) => `(${field}:${w} OR artist:${w})`).join(" AND ");

/** Secours quand MusicBrainz est saturé : la recherche de ListenBrainz, plus courte (dix titres), d'où l'on tire aussi artistes et albums. */
async function rescue(q) {
  const ids = listOf(await lb(LABS + enc(q))).map((r) => r.recording_mbid).filter(Boolean), info = ids.length ? await lb(`metadata/recording/?recording_mbids=${ids.join(",")}&inc=artist%20release`) : null;
  const all = ids.map((id) => ({ id, ...(info && info[id]) })).filter((x) => x.recording && x.artist), n = words(q).split(" "), has = (s) => n.every((w) => ` ${words(s)} `.includes(` ${w} `)), artists = new Map(), albums = new Map();
  for (const x of all) {
    const r = x.release || {}; for (const a of x.artist.artists || []) if (has(a.name)) { const m = artists.get(a.artist_mbid) || item("artist", a.artist_mbid, a.name, { exact: norm(a.name) === norm(q), cover: null, seen: 0 }); m.seen++; m.cover = m.cover || (words(x.artist.name).startsWith(words(a.name)) ? art(r) : null); artists.set(m.id, m); }
    if (r.release_group_mbid && r.album_artist_name && has(`${r.name} ${r.album_artist_name}`) && !albums.has(r.release_group_mbid)) albums.set(r.release_group_mbid, note(item("album", r.release_group_mbid, r.name, { artist: r.album_artist_name, cover: art(r), year: String(r.year || "") })));
  }
  const tracks = await ranked(all.filter((x) => has(`${x.recording.name} ${x.artist.name}`)).map((x) => item("track", x.id, x.recording.name, { artist: String(x.artist.name || ""), album: (x.release || {}).name || "", duration: x.recording.length ? x.recording.length / 1000 : null, cover: art(x.release), who: (x.artist.artists || []).map((a) => a.artist_mbid) })));
  // la base décale parfois les noms d'un titre à plusieurs : pour un même nom, on garde l'identifiant le plus fréquent
  const once = new Set(), people = [...artists.values()].sort((a, b) => b.exact - a.exact || b.seen - a.seen).filter((m) => { const k = norm(m.name); return !once.has(k) && once.add(k); });
  return { tracks: songs(tracks, 40), artists: people.map(note), albums: [...albums.values()] };
}

/** Cherche dans la base. `step` reçoit les résultats au fur et à mesure, `still` dit si la recherche est toujours affichée. */
export async function find(q, step, still) {
  const n = norm(q), all = words(q).split(" "); let tracks = [], artists = [], albums = [], spare = null, ready = false;
  const show = () => { if (!still()) return; const s = spare || { tracks: [], artists: [], albums: [] }, not = (list, more) => { const have = new Set(list.map((m) => m.id)); return [...list, ...more.filter((m) => !have.has(m.id))]; };
    step([...songs([...tracks, ...s.tracks], 40), ...(ready ? artists : not(artists, s.artists)), ...(albums.length ? albums : s.albums)]); };
  // MusicBrainz met trop de temps : on montre déjà ce que le secours connaît
  let help = null; const call = () => (help = help || rescue(q).then((r) => { spare = r; show(); }).catch(() => {})), timer = setTimeout(() => still() && call(), 3500);
  try {
    const found = (await mb(`artist?query=${enc(q)}&dismax=true&limit=20`, still)).artists || []; clearTimeout(timer);
    artists = found.map((a) => item("artist", a.id, a.name, { exact: norm(a.name) === n, about: a.disambiguation || "" })).filter((a) => a.exact || all.every((w) => ` ${words(a.name)} `.includes(` ${w} `)));
    const pop = artists.length > 1 ? await lb("popularity/artist", { artist_mbids: artists.map((a) => a.id) }) : null;
    for (const p of listOf(pop)) { const a = artists.find((x) => x.id === p.artist_mbid); if (a) a.users = p.total_user_count || 0; }
    artists = artists.sort((a, b) => b.exact - a.exact || b.users - a.users).slice(0, 8).map(note); ready = true;
    const star = artists[0] && artists[0].exact ? artists[0] : null;
    show();
    if (star) { tracks = songs(await topOf(star.id, still, (l) => { tracks = songs(l, 40); show(); }), 40); star.cover = (tracks.find((t) => t.cover && words(t.artist).startsWith(words(star.name))) || {}).cover || null; show(); }
    tracks = songs([...tracks, ...await recordings(`${every(q, "recording")} AND status:official`, still)], 40); show();
    const g = await mb(`release-group?query=${enc((star ? `arid:${star.id}` : every(q, "releasegroup")) + " AND (primarytype:album OR primarytype:ep)")}&limit=60`, still);
    const once = new Set(); albums = (g["release-groups"] || []).map((x) => fromGroup(x)).filter((a) => { const k = words(a.name) + "|" + words(a.artist); return !once.has(k) && once.add(k); });
    if (star) albums.sort((a, b) => a.extra - b.extra || b.year.localeCompare(a.year));
    albums = albums.slice(0, 40); show();
  } catch (e) { clearTimeout(timer); if (still() && !replaced(e)) await call(); throw e; }
}
export const replaced = (e) => e.message === GONE;

const asTracks = (list, ctx) => list.map((m, i) => ({ id: m.id, type: m.type, title: m.name, artist: m.artist, album: m.album || "", cover: m.cover, duration: m.duration, n: m.n || i + 1, disc: m.disc || 1, ctx }));
const DOWN = "La base musicale ne répond pas. Réessaie dans un instant.";
const need = async (p) => { try { return await p; } catch { throw new Error(DOWN); } };
async function artistPage(id) {
  const known = seen.get("mb-artist" + id), top = topOf(id).catch(() => []);
  const name = known ? known.name : (await need(mb(`artist/${enc(id)}?`))).name;
  let items = [], down = false; try { items = ((await mb(`release-group?artist=${enc(id)}&type=album%7Cep&limit=100`))["release-groups"] || []).map((g) => fromGroup(g, name)).sort((a, b) => a.extra - b.extra || b.year.localeCompare(a.year)).slice(0, 60); } catch { down = true; }
  let tracks = songs(await top, 30); if (!tracks.length && !down) tracks = songs(await recordings(`arid:${id} AND status:official`).catch(() => []), 30);
  if (down) { const r = await rescue(name.toLowerCase()).catch(() => null); if (r) { if (!tracks.length) tracks = r.tracks.filter((t) => t.who.includes(id)); items = r.albums; } if (!tracks.length && !items.length) throw new Error(DOWN); }
  const cover = (known && known.cover) || (tracks.find((t) => t.cover && words(t.artist).startsWith(words(name))) || {}).cover || null;
  const m = note(item("artist", id, name, { ...known, cover })), ctx = { type: m.type, id, name, cover, kind: "artist", artist: "" };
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

// ------------------------------------------------------------------ accueil
const mixItem = (id, name, cover, artist) => note(item("mix", id, name, { kind: "playlist", cover: cover || null, artist }));
/** Une seule entrée par artiste : sans cela, un seul groupe remplit tout le classement. */
function spread(list, ids, max, per = 1) {
  const n = new Map(), out = [];
  for (const x of list) { const who = ids(x).filter(Boolean); if (!who.length || who.some((w) => (n.get(w) || 0) >= per)) continue; who.forEach((w) => n.set(w, (n.get(w) || 0) + 1)); out.push(x); if (out.length >= max) break; }
  return out;
}
const stats = async (what, count) => { const r = await lb(`stats/sitewide/${what}?count=${count}&range=week`); return listOf(r && r.payload && r.payload[what.replace("-", "_")]); };
const topTracks = async () => spread((await stats("recordings", 300)).filter((r) => r.recording_mbid), (r) => r.artist_mbids || [], 50).map((r) => item("track", r.recording_mbid, r.track_name, { artist: String(r.artist_name || ""), album: r.release_name || "", cover: art(r) }));
async function topAlbums() {
  const all = (await stats("release-groups", 200)).filter((g) => g.release_group_mbid && (g.artist_mbids || []).length);
  const albums = spread(all, (g) => g.artist_mbids, 24).map((g) => item("album", g.release_group_mbid, g.release_group_name, { artist: String(g.artist_name || ""), cover: art(g) || front(g.release_group_mbid) }));
  // Pas de photo d'artiste dans la base : la pochette de son album le plus écouté la remplace
  const artists = spread(all.filter((g) => g.artist_mbids.length === 1), (g) => g.artist_mbids, 18).map((g) => item("artist", g.artist_mbids[0], g.artist_name, { cover: art(g) }));
  return { albums, artists };
}
/** Playlists par genre : préparées d'avance par outils/genres.mjs, livrées avec l'appli. */
let genreFile = null;
const genres = () => (genreFile = genreFile || getJson("genres.json").then((r) => r.genres).catch((e) => { genreFile = null; throw e; }));
const genreTracks = (g) => g.tracks.map(([id, title, artist, album, duration, c]) => item("track", id, title, { artist, album, duration: duration || null, cover: c ? `${CAA}release/${c}-250.jpg` : null }));
async function genreCards() {
  const used = new Set();
  return (await genres()).map((g) => { const c = genreTracks(g).find((t) => t.cover && !used.has(t.cover)); if (c) used.add(c.cover); return mixItem(g.id, g.name, c && c.cover, "Sélection par genre"); });
}
/** Rangées de l'accueil. Gardées douze heures sur l'appareil ; hors connexion, les dernières reçues servent encore. */
async function kept(key, load) {
  const old = LS.get("top", {})[key]; if (old && Date.now() - old.at < 432e5) return old.v;
  const v = await load(), full = Array.isArray(v) ? v.length : v.albums.length; if (!full) return old ? old.v : v;
  LS.set("top", { ...LS.get("top", {}), [key]: { at: Date.now(), v } }); return v;
}
const best = () => kept("albums", topAlbums);
export const homeTops = [
  { name: "Playlists par genre", load: genreCards },
  { name: "Les titres de la semaine", more: "#/fiche/mb-mix/top", load: async () => (await kept("tracks", topTracks)).slice(0, 24) },
  { name: "Les albums de la semaine", load: async () => (await best()).albums.map(note) },
  { name: "Les artistes de la semaine", load: async () => (await best()).artists },
];
async function mixPage(id) {
  const g = id === "top" ? null : (await need(genres())).find((x) => x.id === id); if (!g && id !== "top") throw new Error("Cette playlist n'existe pas.");
  const tracks = g ? genreTracks(g) : await kept("tracks", topTracks); if (!tracks.length) throw new Error(DOWN);
  const old = seen.get("mb-mix" + id), m = mixItem(id, g ? g.name : "Les titres de la semaine", (old && old.cover) || (tracks.find((t) => t.cover) || {}).cover, g ? "Sélection par genre" : "Les plus écoutés");
  return { ...m, description: "", links: [], tracks: asTracks(tracks, { type: m.type, id, name: m.name, cover: m.cover, kind: "playlist", artist: "" }) };
}
local.base = (type, id) => { if (type === "mb-artist") return artistPage(id); if (type === "mb-album") return albumPage(id); if (type === "mb-mix") return mixPage(id); throw new Error("Cette fiche n'existe pas."); };
