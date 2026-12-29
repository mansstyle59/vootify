// Lecteur d'add-ons compatible avec le protocole Stremio : manifest, catalog, meta, stream.
// O Music n'installe et ne recommande aucune source : c'est l'utilisateur qui ajoute l'adresse de ses add-ons.
import { LS, enc, getJson, httpUrl, norm, parseDuration } from "./core.js";

const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
let list = LS.get("addons", []);
export const addons = () => list;
const save = () => LS.set("addons", list);

export function normalize(input) {
  let u = String(input || "").trim();
  if (!u) throw new Error("Colle d'abord l'adresse de l'add-on.");
  u = u.replace(/^stremio:\/\//i, "https://");
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { u = new URL(u).href; } catch { throw new Error("Cette adresse n'est pas valide."); }
  return u.split("/manifest.json")[0].split("#")[0].replace(/\/configure\/?$/, "").replace(/\/+$/, "");
}

function parseManifest(o) {
  if (!o || typeof o !== "object" || !o.id || !o.resources) throw new Error("Cette adresse ne répond pas comme un add-on.");
  const h = o.behaviorHints || {};
  return {
    id: String(o.id), name: String(o.name || "Add-on"), version: String(o.version || ""), description: String(o.description || ""), logo: httpUrl(o.logo),
    types: arr(o.types).map(String),
    resources: arr(o.resources).map((r) => (typeof r === "string" ? { name: r } : r && r.name ? { name: r.name, types: r.types, idPrefixes: r.idPrefixes } : null)).filter(Boolean),
    catalogs: arr(o.catalogs).filter((c) => c && c.type && c.id).map((c) => {
      const extra = arr(c.extra).map((e) => (typeof e === "string" ? { name: e } : e)).filter((e) => e && e.name).map((e) => ({ name: e.name, isRequired: !!e.isRequired, options: arr(e.options).map(String).slice(0, 80) }));
      // Ancienne écriture du protocole : extraSupported / extraRequired
      for (const n of arr(c.extraSupported)) if (!extra.some((e) => e.name === n)) extra.push({ name: n, isRequired: false });
      for (const n of arr(c.extraRequired)) { const e = extra.find((x) => x.name === n); if (e) e.isRequired = true; else extra.push({ name: n, isRequired: true }); }
      return { type: String(c.type), id: String(c.id), name: String(c.name || c.id), extra };
    }),
    idPrefixes: arr(o.idPrefixes).length ? arr(o.idPrefixes) : null,
    mustConfigure: !!h.configurationRequired,
  };
}

const VIDEO = /^(movie|series|anime|tv|channel|events?)$/i;
const MUSIC = /music|musique|audio|album|artist|playlist|song|track|titre|radio|podcast/;
/** Add-on de musique : un type autre que vidéo, ou un nom / une description qui parle de musique. */
function isMusic(m) {
  const types = [...m.types, ...m.catalogs.map((c) => c.type)];
  return types.some((t) => MUSIC.test(norm(t))) || MUSIC.test(norm([m.id, m.name, m.description, ...m.catalogs.map((c) => c.name)].join(" ")));
}

export async function install(input) {
  const url = normalize(input);
  let raw;
  try { raw = await getJson(url + "/manifest.json"); } catch (e) {
    const mixed = location.protocol === "https:" && url.startsWith("http://");
    throw new Error(mixed ? "Le navigateur bloque les adresses en http://. Utilise une adresse en https://, ou l'appli installée." : `Add-on injoignable (${/réponse|délai/.test(e.message) ? e.message : "adresse ou connexion à vérifier"}).`);
  }
  const manifest = parseManifest(raw);
  if (manifest.mustConfigure) throw Object.assign(new Error("Cet add-on se règle d'abord sur sa page. Copie ensuite l'adresse obtenue ici."), { configure: url + "/configure" });
  if (!isMusic(manifest)) throw new Error(`« ${manifest.name} » propose de la vidéo, pas de musique.`);
  const at = list.findIndex((a) => a.url === url);
  const a = { url, manifest };
  if (at >= 0) list[at] = a; else list.push(a);
  save(); forget();
  return { addon: a, updated: at >= 0 };
}
export function remove(url) { list = list.filter((a) => a.url !== url); save(); forget(); }
export function moveUp(url) { const i = list.findIndex((a) => a.url === url); if (i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; save(); forget(); } }

function supports(a, resource, type, id) {
  const r = a.manifest.resources.find((x) => x.name === resource); if (!r) return false;
  const types = r.types || a.manifest.types;
  if (types && types.length && !types.includes(type)) return false;
  const pre = r.idPrefixes || a.manifest.idPrefixes;
  return !(id && pre && pre.length && !pre.some((p) => id.startsWith(p)));
}

// ------------------------------------------------------------------ éléments
/** Nature d'un élément, d'après son type (les add-ons musicaux n'utilisent pas tous les mêmes mots). */
export function kindOf(type) {
  const t = norm(type);
  if (/artist|singer|band/.test(t)) return "artist";
  if (/playlist|mix|^import$|^mine$/.test(t)) return "playlist";
  if (/track|song|title|titre|single/.test(t)) return "track";
  return "album";
}
export const KIND = { artist: "Artiste", playlist: "Playlist", track: "Titre", album: "Album" };

const linkName = (o, re) => { const l = arr(o.links).find((x) => x && re.test(norm(x.category))); return l ? l.name : null; };
const names = (v) => arr(v).map((x) => (x && typeof x === "object" ? x.name : x)).filter(Boolean).join(", ");
const artistOf = (o) => names(o.artist) || names(o.artists) || linkName(o, /artist/) || names(o.director) || names(o.cast) || "";

function preview(o, type, a) {
  if (!o || !(o.id || o.imdb_id)) return null;
  const t = String(o.type || type);
  return { id: String(o.id || o.imdb_id), type: t, kind: kindOf(t), name: String(o.name || o.title || "Sans titre"), artist: artistOf(o), cover: httpUrl(o.poster) || httpUrl(o.thumbnail),
    year: o.releaseInfo || o.year ? String(o.releaseInfo || o.year) : "", duration: parseDuration(o.duration ?? o.runtime), addon: a.url };
}

const cache = new Map(), previews = new Map(), known = new Map();
function forget() { cache.clear(); known.clear(); }
async function cached(url, ms = 6e5) {
  const c = cache.get(url); if (c && Date.now() - c.at < ms) return c.p;
  const p = getJson(url); cache.set(url, { at: Date.now(), p });
  p.catch(() => cache.delete(url)); return p;
}
const pkey = (type, id) => type + "|" + id;
/** Garde en mémoire les titres et albums déjà vus : la recherche les retrouve même si l'add-on n'a pas de recherche. */
function remember(items) { for (const m of items) { previews.set(pkey(m.type, m.id), m); known.set(pkey(m.type, m.id), m); } }

export async function catalog(a, c, extra = {}) {
  const ks = Object.keys(extra).filter((k) => extra[k]);
  const ex = ks.length ? "/" + ks.map((k) => `${enc(k)}=${enc(extra[k])}`).join("&") : "";
  const url = `${a.url}/catalog/${enc(c.type)}/${enc(c.id)}${ex}.json`, d = await cached(url) || {};
  if (!arr(d.metas).length) cache.delete(url); // une réponse vide peut venir d'un add-on qui démarre : on redemandera
  const seen = new Set();
  const items = arr(d.metas).map((m) => preview(m, c.type, a)).filter((m) => m && !seen.has(m.id) && seen.add(m.id));
  remember(items); return items;
}
/** Rangées de l'accueil : les catalogues qui se chargent sans rien demander. */
export const homeRows = () => list.flatMap((a) => a.manifest.catalogs.filter((c) => !c.extra.some((e) => e.isRequired)).map((c) => ({ addon: a, cat: c })));
/** Genres proposés par les catalogues (option « genre » du protocole). */
export const genresOf = (c) => (c.extra.find((e) => e.name === "genre") || {}).options || [];
export function genreList() {
  const out = new Map();
  list.forEach((a, ai) => a.manifest.catalogs.forEach((c) => { if (c.extra.every((e) => !e.isRequired || e.name === "genre")) for (const g of genresOf(c)) if (!out.has(norm(g))) out.set(norm(g), { name: g, ai, type: c.type, id: c.id }); }));
  return [...out.values()].slice(0, 40);
}
/** Relit une fois par jour la description des add-ons : leurs nouveaux catalogues arrivent sans réinstallation. */
export async function refresh() {
  if (Date.now() - LS.get("addonsAt", 0) < 864e5 || !list.length) return false;
  const got = await Promise.allSettled(list.map(async (a) => [a.url, parseManifest(await getJson(a.url + "/manifest.json"))]));
  let changed = false;
  for (const r of got) if (r.status === "fulfilled") { const a = list.find((x) => x.url === r.value[0]); if (a && JSON.stringify(a.manifest) !== JSON.stringify(r.value[1])) { a.manifest = r.value[1]; changed = true; } }
  LS.set("addonsAt", Date.now()); if (changed) { save(); forget(); } return changed;
}
export const canPage = (c) => c.extra.some((e) => e.name === "skip");

/** Catalogues où l'on peut chercher. Un autre réglage obligatoire (genre…) prend sa première valeur. */
const searchable = (a) => a.manifest.catalogs.filter((c) => c.extra.some((e) => e.name === "search") && c.extra.every((e) => !e.isRequired || e.name === "search" || (e.options || []).length));
const searchExtra = (c, q) => ({ ...Object.fromEntries(c.extra.filter((e) => e.isRequired && e.name !== "search").map((e) => [e.name, e.options[0]])), search: q });
export async function search(q) {
  const hits = [], jobs = list.flatMap((a) => searchable(a).map((c) => { hits.push(a.manifest.name); return catalog(a, c, searchExtra(c, q)); }));
  const n = norm(q).split(/\s+/);
  const local = [...known.values()].filter((m) => { const t = norm(`${m.name} ${m.artist}`); return n.every((w) => t.includes(w)); });
  const res = await Promise.allSettled(jobs);
  const seen = new Set();
  return { items: [...res.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), ...local].filter((m) => !seen.has(pkey(m.type, m.id)) && seen.add(pkey(m.type, m.id))),
    failed: res.filter((r) => r.status === "rejected").length, asked: jobs.length,
    down: [...new Set(hits.filter((_, i) => res[i].status === "rejected"))], empty: [...new Set(hits)].filter((n) => hits.every((h, i) => h !== n || (res[i].status === "fulfilled" && !res[i].value.length))), mute: list.filter((a) => !canSearch(a) && canBrowse(a)).map((a) => a.manifest.name), links: list.filter(linkOnly).map((a) => a.manifest.name) };
}

/** Ce que l'on peut faire avec un add-on : parcourir ses rangées sur l'accueil, y chercher, ou seulement lui demander un lien. */
export const canBrowse = (a) => a.manifest.catalogs.some((c) => !c.extra.some((e) => e.isRequired));
export const canSearch = (a) => searchable(a).length > 0;
export const linkOnly = (a) => !canBrowse(a) && !canSearch(a);

/** Fiches qui n'appartiennent à aucun add-on : compte importé (accounts.js), playlists (library.js), base musicale (catalogue.js). */
export const local = { meta: null, found: null, mine: null, base: null };
/** Fiche complète d'un album, d'une playlist ou d'un artiste, avec ses titres. */
export async function meta(type, id) {
  if (type === "import") return local.meta(id);
  if (type === "mine") return local.mine(id);
  if (type.startsWith("mb-")) return local.base(type, id);
  const hits = list.filter((a) => supports(a, "meta", type, id));
  let failed = 0;
  for (const a of hits) {
    let o; try { o = (await cached(`${a.url}/meta/${enc(type)}/${enc(id)}.json`)).meta; } catch { failed++; continue; }
    const p = preview(o, type, a); if (!p) continue;
    const prev = previews.get(pkey(type, id));
    if (!p.cover && prev) p.cover = prev.cover;
    const vids = arr(o.videos).filter((v) => v && v.id);
    let tracks = vids.map((v, i) => ({ id: String(v.id), type, title: String(v.title || v.name || `Titre ${i + 1}`), artist: artistOf(v) || (p.kind === "artist" ? p.name : p.artist),
      album: v.album ? names(v.album) : p.kind === "album" ? p.name : "", cover: httpUrl(v.thumbnail) || p.cover, duration: parseDuration(v.duration ?? v.runtime),
      n: Number(v.episode ?? v.number ?? v.track) || i + 1, disc: Number(v.season ?? v.disc) || 1 }));
    if (p.kind === "album") tracks.sort((x, y) => x.disc - y.disc || x.n - y.n);
    if (!tracks.length && p.kind !== "artist") tracks = [{ ...asTrack(p), id: String((o.behaviorHints && o.behaviorHints.defaultVideoId) || p.id) }];
    const ctx = { type: p.type, id: p.id, name: p.name, cover: p.cover, kind: p.kind, artist: p.artist };
    tracks = tracks.map((t) => ({ ...t, ctx }));
    // Liens internes du protocole (stremio:///detail/type/id) : discographie, artiste…
    const links = arr(o.links).map((l) => { const m = /^stremio:\/\/\/detail\/([^/]+)\/([^/?]+)/.exec((l && l.url) || ""); if (!m) return null;
      const lt = decodeURIComponent(m[1]), li = decodeURIComponent(m[2]); return { type: lt, id: li, kind: kindOf(lt), name: String(l.name || "") }; }).filter(Boolean);
    return { ...p, description: typeof o.description === "string" ? o.description : "", tracks, links };
  }
  const p = previews.get(pkey(type, id));
  if (p) { const t = asTrack(p); return { ...p, description: "", tracks: p.kind === "artist" ? [] : [t], links: [] }; }
  throw new Error(hits.length ? "L'add-on ne répond pas." : "Aucun add-on installé ne connaît cette fiche.");
}
/** Carte de type « titre » : lisible directement. */
export const asTrack = (m) => ({ id: m.id, type: m.type, title: m.name, artist: m.artist, album: m.album || "", cover: m.cover, duration: m.duration, n: 1, disc: 1, ctx: null });
export const tkey = (t) => pkey(t.type, t.id);

// ------------------------------------------------------------------ sources audio
const ready = new Map();
export const readySources = (t) => { const r = ready.get(tkey(t)); return r && Date.now() - r.at < 6e5 ? r.items : null; };
export const dropSources = (t) => ready.delete(tkey(t));
/** Titre réduit à l'essentiel : sans « feat. », « Remastered 2011 », ponctuation ni accents. */
const bare = (s) => norm(s).replace(/[([][^)\]]*[)\]]/g, " ").replace(/\s-\s.*$/, " ").replace(/\b(feat|ft)\b.*$/, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const words = (s) => norm(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const VERSION = /\b(live|remix|karaoke|instrumental|acoustic|acoustique|cover|sped up|slowed)\b/g;
const version = (s) => [...new Set(norm(s).match(VERSION) || [])].sort().join();
/** Clé d'un morceau, pour ne pas l'afficher deux fois : titre réduit, version et premier artiste. */
export const songKey = (name, artist) => `${bare(name)}|${version(name)}|${words(String(artist).split(/, | feat\.? | ft\.? | & /i)[0])}`;
/** Titre connu par son nom seulement (liste importée, base musicale) : ce sont les add-ons qui le trouvent. */
export const byName = (t) => t.type === "import" || t.type === "mb-track";
/** Même titre, même artiste, même version et durée proche. Dans le doute, on ne joue rien plutôt qu'un autre morceau. */
function same(t, m) {
  if (m.kind !== "track" || !bare(t.title) || bare(m.name) !== bare(t.title) || version(m.name) !== version(t.title)) return 0;
  const gap = t.duration && m.duration ? Math.abs(t.duration - m.duration) : null, a = ` ${words(m.artist)} `;
  const artist = String(t.artist).split(", ").some((n) => words(n) && (a.includes(` ${words(n)} `) || (a.trim() && ` ${words(t.artist)} `.includes(a))));
  if (gap !== null && gap > 12) return 0;
  if (!artist && (a.trim() || gap === null || gap > 3)) return 0;
  return 100 + (words(m.name) === words(t.title) ? 10 : 0) - (gap ?? 6);
}
async function match(t) {
  const best = (items) => items.map((m) => [same(t, m), m]).filter((x) => x[0]).sort((x, y) => y[0] - x[0]).map((x) => x[1])[0];
  const first = String(t.artist).split(", ")[0], title = t.title.replace(/\s*[([][^)\]]*[)\]]/g, "").replace(/\s-\s.*$/, "") || t.title;
  let failed = 0;
  for (const q of [`${title} ${first}`.trim(), title]) { const r = await search(q), m = best(r.items); if (m) return { m }; failed += r.failed; }
  // Add-ons sans recherche : on regarde dans leurs catalogues d'accueil
  const rest = await Promise.allSettled(homeRows().filter((r) => !r.cat.extra.some((e) => e.name === "search")).map((r) => catalog(r.addon, r.cat)));
  return { m: best(rest.flatMap((r) => (r.status === "fulfilled" ? r.value : []))), failed: failed + rest.filter((r) => r.status === "rejected").length };
}
/** Liens audio directs d'un titre, par ordre de priorité des add-ons. */
export async function sources(t) {
  const hit = readySources(t); if (hit) return { items: hit, indirect: 0 };
  if (byName(t)) {
    if (!list.length) return { items: [], blind: "aucun add-on installé" };
    if (list.every(linkOnly)) return { items: [], blind: "tes add-ons ne permettent pas de chercher un titre" };
    const { m, failed: ko } = await match(t); if (!m) return { items: [], indirect: 0, failed: ko, missing: !ko };
    const found = asTrack(m); dropSources(found); const r = await sources(found);
    if (r.items.length) ready.set(tkey(t), { at: Date.now(), items: r.items });
    if (m.cover && !t.cover) t.cover = m.cover;
    local.found(t, m); return r;
  }
  let indirect = 0, failed = 0;
  const ask = async (type, id) => (await Promise.all(list.filter((a) => supports(a, "stream", type, id)).map(async (a) => {
    try {
      return arr((await getJson(`${a.url}/stream/${enc(type)}/${enc(id)}.json`, 30000)).streams).map((s) => {
        const url = s && httpUrl(s.url); if (!url) { if (s) indirect++; return null; }
        const h = s.behaviorHints || {};
        // Un lien qui exige des en-têtes spéciaux passe en dernier : un lecteur audio ne peut pas les envoyer
        return { url, label: String(s.name || s.title || a.manifest.name), addon: a.manifest.name, late: !!(h.proxyHeaders && h.proxyHeaders.request) };
      }).filter(Boolean);
    } catch { failed++; return []; }
  }))).flat();
  let items = await ask(t.type, t.id);
  if (!items.length && (!t.ctx || t.ctx.type === "mine")) { // carte « titre » dont le lien porte un autre identifiant
    const m = await meta(t.type, t.id).catch(() => null), v = m && m.tracks[0];
    if (v && v.id !== t.id) items = await ask(v.type, v.id);
  }
  items.sort((a, b) => a.late - b.late);
  if (items.length) ready.set(tkey(t), { at: Date.now(), items });
  return { items, indirect, failed };
}
