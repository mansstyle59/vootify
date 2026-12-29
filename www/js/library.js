// Favoris, historique et playlists personnelles, gardés sur l'appareil.
import { LS, norm, parseDuration } from "./core.js";
import { tkey, local } from "./addons.js";
import "./accounts.js"; // pose local.found en premier
import { bus, current } from "./player.js";
const slim = ({ q, ...t }) => t;
export const likedTracks = () => LS.get("likes", []);
export const likedItems = () => LS.get("saved", []);
export const recents = () => LS.get("recents", []);
export const recentTracks = () => LS.get("played", []);
export const isLiked = (t) => !!t && likedTracks().some((x) => tkey(x) === tkey(t));
export const isSaved = (m) => !!m && likedItems().some((x) => tkey(x) === tkey(m));
const flip = (key, list, o) => { const k = tkey(o), on = !list.some((x) => tkey(x) === k); LS.set(key, on ? [o, ...list].slice(0, 1000) : list.filter((x) => tkey(x) !== k)); return on; };
export const toggleLike = (t) => flip("likes", likedTracks(), slim(t));
export const toggleSave = (m) => flip("saved", likedItems(), { type: m.type, id: m.id, kind: m.kind, name: m.name, artist: m.artist, cover: m.cover });
const push = (key, o, max) => LS.set(key, [o, ...LS.get(key, []).filter((x) => tkey(x) !== tkey(o))].slice(0, max));
bus.addEventListener("listened", () => { const t = current(); push("played", slim(t), 60); if (t.ctx) push("recents", t.ctx, 12); });

// ------------------------------------------------------------------ playlists personnelles
const MAX = 1000;
const lists = () => LS.get("lists", []);
const write = (all) => { if (!LS.set("lists", all)) throw new Error("Il n'y a plus assez de place sur cet appareil."); };
const count = (n) => `${n} titre${n > 1 ? "s" : ""}`;
const card = (l) => ({ type: "mine", id: l.id, kind: "playlist", name: l.name, artist: count(l.tracks.length), cover: (l.tracks.find((t) => t.cover) || {}).cover || null, year: "" });
export const myLists = () => lists().map(card);
export const isMine = (m) => !!m && m.type === "mine" && m.id.startsWith("p");
export function createList(name, tracks = []) {
  name = String(name || "").trim().slice(0, 80); if (!name) throw new Error("Donne un nom à ta playlist.");
  const l = { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name, at: Date.now(), tracks: unique(tracks.map(slim)).slice(0, MAX) };
  write([l, ...lists()]); return card(l);
}
const unique = (tracks) => { const seen = new Set(); return tracks.filter((t) => !seen.has(tkey(t)) && seen.add(tkey(t))); };
const edit = (id, f) => { const all = lists(), l = all.find((x) => x.id === id); if (!l) throw new Error("Cette playlist n'existe plus."); const r = f(l); write(all); return r; };
export const renameList = (id, name) => edit(id, (l) => { name = String(name || "").trim().slice(0, 80); if (!name) throw new Error("Donne un nom à ta playlist."); l.name = name; });
export const deleteList = (id) => { write(lists().filter((l) => l.id !== id)); for (const k of ["recents", "saved"]) LS.set(k, LS.get(k, []).filter((x) => !(x.type === "mine" && x.id === id))); };
/** Ajoute des titres. Rend le nombre réellement ajouté : un titre déjà présent n'est pas doublé. */
export const addTo = (id, tracks) => edit(id, (l) => { const n = l.tracks.length; l.tracks = unique([...l.tracks, ...tracks.map(slim)]).slice(0, MAX); return l.tracks.length - n; });
export const removeFrom = (id, i) => edit(id, (l) => { l.tracks.splice(i, 1); });
export const moveIn = (id, from, to) => edit(id, (l) => { const [t] = l.tracks.splice(from, 1); l.tracks.splice(to, 0, t); });

// ------------------------------------------------------------------ mix : tes titres aimés et écoutés, mélangés une fois par jour
/** Chaque titre a un rang propre au jour : une nouvelle écoute s'insère sans bousculer les autres. */
function shuffleOfDay(tracks, salt) {
  const day = new Date().toDateString() + salt, rank = (t) => { let h = 2166136261; for (const c of day + tkey(t)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return (h ^ (h >>> 13)) >>> 0; };
  return tracks.map((t) => [rank(t), t]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
}
function mixes() {
  const seen = new Set(), name = (t) => norm(`${t.artist}|${t.title}`), pool = [...likedTracks(), ...lists().flatMap((l) => l.tracks), ...recentTracks()].filter((t) => !seen.has(name(t)) && seen.add(name(t))), by = new Map();
  for (const t of pool) { const a = String(t.artist || "").split(", ")[0]; if (a) by.set(a, [...(by.get(a) || []), t]); }
  const out = pool.length >= 6 ? [{ id: "mix", name: "Ton mix du jour", tracks: shuffleOfDay(pool, 1).slice(0, 50) }] : [];
  if (by.size > 1) [...by].filter(([, t]) => t.length >= 4).sort((x, y) => y[1].length - x[1].length).slice(0, 6).forEach(([a, t], i) => out.push({ id: "mix:" + norm(a), name: "Mix " + a, tracks: shuffleOfDay(t, i + 2).slice(0, 50) }));
  return out;
}
export const mixCards = () => mixes().map(card);
export const likesCard = () => ({ ...card({ id: "likes", name: "Titres aimés", tracks: likedTracks() }), cover: null });
local.mine = async (id) => {
  const l = id === "likes" ? { id, name: "Titres aimés", tracks: likedTracks() } : id.startsWith("mix") ? mixes().find((x) => x.id === id) : lists().find((x) => x.id === id);
  if (!l) throw new Error("Cette playlist n'existe plus.");
  const c = card(l), ctx = { type: "mine", id: l.id, name: l.name, cover: c.cover, kind: "playlist", artist: "" };
  return { ...c, artist: "", description: id.startsWith("mix") ? "Composé avec tes titres aimés, tes playlists et tes écoutes. Il change chaque jour." : "", links: [], tracks: l.tracks.map((t, i) => ({ ...t, n: i + 1, disc: 1, ctx })) };
};

// ------------------------------------------------------------------ import d'une liste de titres (texte, CSV ou M3U)
function csv(text) {
  const head = text.slice(0, (text + "\n").indexOf("\n")), sep = [";", "\t", ","].sort((a, b) => head.split(b).length - head.split(a).length)[0], out = [[""]]; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i], row = out[out.length - 1];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else if (c === '"') quoted = false; else row[row.length - 1] += c; }
    else if (c === '"' && !row[row.length - 1]) quoted = true; else if (c === sep) row.push(""); else if (c === "\n") out.push([""]); else row[row.length - 1] += c;
  }
  return out;
}
const HEAD = { title: /^(title|titre|track( name| title)?|song( name| title)?|nom du titre|name|nom|chanson|morceau)$/, artist: /^(artist|artiste|artists|artistes|artist name\(?s?\)?|track artist|nom de l'artiste|interprete)$/, album: /^(album|album name|album title|nom de l'album)$/, duration: /^(duration|duree|time|temps|track duration( \(ms\))?|duration \(ms\)|duration_ms|length)$/ };
/** Lit une liste de titres. Chaque titre est ensuite cherché dans les add-ons au moment de l'écoute. */
export function parseList(text) {
  text = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim(); if (!text) return [];
  const rows = []; const pair = (s, d) => { const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(s.replace(/^\s*\d{1,4}[.)]\s+/, "").trim()); if (m) rows.push({ artist: m[1], title: m[2], duration: d }); };
  if (/^#EXTM3U|^#EXTINF/m.test(text)) for (const m of text.matchAll(/^#EXTINF:\s*(-?[\d.]+)[^,\n]*,(.*)$/gm)) pair(m[2], Number(m[1]) > 0 ? Number(m[1]) : null);
  else {
    const t = csv(text), h = t[0].map(norm), at = Object.fromEntries(Object.entries(HEAD).map(([k, re]) => [k, h.findIndex((x) => re.test(x))]));
    if (at.title >= 0 && at.artist >= 0) for (const r of t.slice(1)) rows.push({ title: r[at.title], artist: r[at.artist], album: r[at.album], duration: parseDuration(r[at.duration]) });
    else for (const l of text.split("\n")) pair(l);
  }
  return unique(rows.map((r) => ({ title: String(r.title || "").trim(), artist: String(r.artist || "").trim(), album: String(r.album || "").trim(), duration: r.duration || null })).filter((r) => r.title && r.artist)
    .map((r) => ({ ...r, type: "import", id: "liste:" + norm(`${r.artist}|${r.title}`), cover: null }))).slice(0, MAX);
}
/** Pochette trouvée par un add-on pour un titre importé d'une liste : gardée pour la prochaine fois. */
const before = local.found;
local.found = (t, m) => {
  if (before) before(t, m); if (!m.cover || !String(t.id).startsWith("liste:")) return;
  const all = lists(); let hit = false; for (const l of all) for (const x of l.tracks) if (x.id === t.id && !x.cover) { x.cover = m.cover; hit = true; }
  if (hit) LS.set("lists", all);
};
