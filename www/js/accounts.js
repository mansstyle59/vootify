// Comptes de musique : l'utilisateur se connecte chez Spotify et rapatrie SES playlists, titres likés et albums (API officielle, sans mot de passe).
// Seules les informations des titres sont copiées (titre, artiste, album, durée), sur cet appareil. Aucun son ne vient de Spotify.
// Règles suivies : https://developer.spotify.com/policy (III.9 : transfert de ses propres playlists ; I.2 : déconnexion et effacement ; II.4 : mention et lien).
import { LS, enc } from "./core.js";
import { local } from "./addons.js";

/** Identifiant public de l'application Spotify de l'éditeur (ce n'est pas un secret). Vide : l'utilisateur colle le sien dans Sources. */
const SPOTIFY_ID = "";
const cap = window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor : null;
const desktop = location.protocol === "omusic:";
export const REDIRECTS = { web: "https://mansstyle59.github.io/vootify/", mobile: "omusic-connexion://spotify", desktop: "http://127.0.0.1:43821/spotify" };
const redirect = () => (cap ? REDIRECTS.mobile : desktop ? REDIRECTS.desktop : location.origin + location.pathname.replace(/index\.html$/, ""));
const SCOPES = "playlist-read-private playlist-read-collaborative user-library-read";
export const clientId = () => SPOTIFY_ID || LS.get("spotify.id", "");
export const needsId = !SPOTIFY_ID;
export function setClientId(v) { v = String(v || "").trim(); if (!/^[0-9a-f]{32}$/i.test(v)) throw new Error("L'identifiant (Client ID) contient 32 lettres et chiffres."); LS.set("spotify.id", v); }

// ------------------------------------------------------------------ rangement (IndexedDB : une grande bibliothèque dépasse la place de localStorage)
const db = new Promise((ok, no) => { const r = indexedDB.open("omusic", 1); r.onupgradeneeded = () => r.result.createObjectStore("comptes"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
db.catch(() => {});
const store = async (mode, act) => { const d = await db; return new Promise((ok, no) => { const tx = d.transaction("comptes", mode), r = act(tx.objectStore("comptes")); tx.oncomplete = () => ok(r.result); tx.onerror = tx.onabort = () => no(tx.error); }); };
let data = null;
export const ready = store("readonly", (s) => s.get("spotify")).then((d) => { data = d || null; }).catch(() => {});
export const account = () => data;
export const connected = () => !!LS.get("spotify.tokens", null);

const card = (l) => ({ type: "import", id: l.id, kind: l.kind, name: l.name, artist: l.kind === "album" ? l.artist : "Importée de Spotify", cover: (l.tracks.find((t) => t.cover) || {}).cover || null, year: "" });
export const cards = () => (data ? data.lists.map(card) : []);
local.meta = async (id) => {
  await ready; const l = data && data.lists.find((x) => x.id === id);
  if (!l) throw new Error("Cette playlist n'est plus importée.");
  const c = card(l), ctx = { type: c.type, id: c.id, name: c.name, cover: c.cover, kind: c.kind, artist: c.artist };
  return { ...c, artist: l.kind === "album" ? l.artist : "", description: "", links: [], link: l.link, tracks: l.tracks.map((t, i) => ({ ...t, type: "import", n: i + 1, disc: 1, ctx })) };
};
/** Pochette fournie par l'add-on qui a trouvé le titre : gardée pour la prochaine fois. */
let coverTimer;
local.found = (t, m) => {
  if (!m.cover || !data) return;
  let changed = false; for (const l of data.lists) for (const x of l.tracks) if (x.id === t.id && !x.cover) { x.cover = m.cover; changed = true; }
  if (changed) { clearTimeout(coverTimer); coverTimer = setTimeout(() => { if (data) store("readwrite", (s) => s.put(data, "spotify")).catch(() => {}); }, 400); }
};

// ------------------------------------------------------------------ connexion (OAuth avec PKCE)
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));
/** Ouvre la page de connexion de Spotify. Sur ordinateur installé, renvoie la réponse ; ailleurs, elle revient par l'adresse de retour. */
export async function login() {
  const verifier = random(48), state = random(16);
  const challenge = b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  LS.set("spotify.wait", { verifier, state, redirect: redirect(), at: Date.now() });
  const url = "https://accounts.spotify.com/authorize?" + new URLSearchParams({ client_id: clientId(), response_type: "code", redirect_uri: redirect(), scope: SCOPES, state, code_challenge_method: "S256", code_challenge: challenge });
  if (!desktop) { location.assign(url); return null; }
  const back = fetch("omusic://app/__connexion").then((r) => r.json());
  setTimeout(() => window.open(url), 300); // s'ouvre dans le navigateur de l'ordinateur
  const r = await back; if (r.error) throw new Error(r.error);
  return finish(r.search);
}
export async function finish(search) {
  const p = new URLSearchParams(search), wait = LS.get("spotify.wait", null);
  if (!wait || p.get("state") !== wait.state || Date.now() - wait.at > 9e5) throw new Error("Cette connexion a expiré. Recommence.");
  LS.set("spotify.wait", null);
  if (p.get("error")) throw new Error(p.get("error") === "access_denied" ? "Tu as refusé l'accès, rien n'a été importé." : "Spotify a refusé la connexion.");
  await token({ grant_type: "authorization_code", code: p.get("code") || "", redirect_uri: wait.redirect, code_verifier: wait.verifier });
}
const isBack = (s) => { const p = new URLSearchParams(s), w = LS.get("spotify.wait", null); return !!w && p.get("state") === w.state && (p.has("code") || p.has("error")); };
/** Surveille le retour de Spotify, sur le web (adresse de la page) comme sur téléphone (lien de l'appli). */
export function onReturn(cb) {
  if (!cap && isBack(location.search)) { const s = location.search; history.replaceState(null, "", location.pathname + "#/sources"); cb(s); }
  const App = cap && cap.Plugins && cap.Plugins.App;
  if (App) App.addListener("appUrlOpen", ({ url }) => { const i = String(url).indexOf("?"); if (String(url).startsWith(REDIRECTS.mobile) && i > 0 && isBack(url.slice(i))) cb(url.slice(i)); });
}

async function token(body) {
  let r; try { r = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ ...body, client_id: clientId() }).toString() }); } catch { throw new Error("Spotify est injoignable. Vérifie ta connexion."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "invalid_grant") { LS.set("spotify.tokens", null); throw new Error("Ta connexion à Spotify a expiré. Reconnecte-toi."); }
    throw new Error(j.error === "invalid_client" ? "Spotify ne reconnaît pas l'identifiant (Client ID)." : `Spotify ne répond pas (${r.status}).`);
  }
  const old = LS.get("spotify.tokens", null) || {};
  LS.set("spotify.tokens", { access: j.access_token, refresh: j.refresh_token || old.refresh, until: Date.now() + (j.expires_in - 60) * 1000 });
  return j.access_token;
}
let renewing = null;
const renew = () => (renewing = renewing || token({ grant_type: "refresh_token", refresh_token: LS.get("spotify.tokens", {}).refresh }).finally(() => { renewing = null; }));
async function api(url, tries = 0) {
  const t = LS.get("spotify.tokens", null); if (!t) throw new Error("Reconnecte-toi à Spotify.");
  const access = Date.now() < t.until ? t.access : await renew();
  let r; try { r = await fetch(url, { headers: { Authorization: "Bearer " + access } }); } catch { throw new Error("Spotify est injoignable. Vérifie ta connexion."); }
  if (r.ok) return r.json();
  if (r.status === 401 && !tries) { await renew(); return api(url, 1); }
  const pause = Number(r.headers.get("Retry-After")) || 2;
  if (r.status === 429 && tries < 4 && pause <= 30) { await new Promise((ok) => setTimeout(ok, pause * 1000)); return api(url, tries + 1); }
  throw Object.assign(new Error(r.status === 403 ? "Spotify refuse l'accès : ton compte doit être ajouté à l'application Spotify (User Management), et son propriétaire doit avoir Premium." : r.status === 429 ? "Spotify limite les demandes pour l'instant. Réessaie plus tard." : `Spotify ne répond pas (${r.status}).`), { status: r.status });
}
const API = "https://api.spotify.com/v1";
async function all(url) { const out = []; while (url && url.startsWith(API + "/")) { const p = await api(url); out.push(...(p.items || [])); url = p.next; } return out; }

const names = (a) => (a || []).map((x) => x && x.name).filter(Boolean).join(", ");
const track = (x, album) => (x && x.id && x.type !== "episode" && !x.is_local ? { id: "spotify:" + x.id, title: String(x.name || "Titre"), artist: names(x.artists), album: String(album || (x.album && x.album.name) || ""), duration: x.duration_ms ? Math.round(x.duration_ms / 1000) : null, cover: null, link: `https://open.spotify.com/track/${enc(x.id)}` } : null);

let running = null;
/** Copie les playlists créées par l'utilisateur, ses titres likés et ses albums. L'ancienne copie reste en place tant que la nouvelle n'est pas complète. */
export function sync(step = () => {}) { return (running = running || run(step).finally(() => { running = null; })); }
export const syncing = () => !!running;
async function run(step) {
  await ready; step("Lecture de ton compte…");
  const me = await api(API + "/me"), lists = [];
  const mine = (await all(API + "/me/playlists?limit=50")).filter(Boolean), own = mine.filter((p) => p.owner && p.owner.id === me.id);
  let skipped = 0;
  for (const [i, p] of own.entries()) {
    step(`Playlist ${i + 1} sur ${own.length} : ${p.name}`);
    let items; try { items = await all(`${API}/playlists/${enc(p.id)}/items?limit=50`); } catch (e) { if (e.status === 403 || e.status === 404) { skipped++; continue; } throw e; }
    const tracks = items.map((x) => x && track(x.item || x.track)).filter(Boolean);
    if (tracks.length) lists.push({ id: "spotify:playlist:" + p.id, kind: "playlist", name: String(p.name || "Playlist"), artist: "", link: `https://open.spotify.com/playlist/${enc(p.id)}`, tracks });
  }
  step("Titres likés…");
  const liked = (await all(API + "/me/tracks?limit=50")).map((x) => x && track(x.track || x.item)).filter(Boolean);
  if (liked.length) lists.unshift({ id: "spotify:liked", kind: "playlist", name: "Titres likés", artist: "", link: "https://open.spotify.com/collection/tracks", tracks: liked });
  step("Albums…");
  for (const x of await all(API + "/me/albums?limit=50")) {
    const a = x && x.album; if (!a || !a.id) continue;
    const page = a.tracks || {}, tracks = [...(page.items || []), ...(page.next ? await all(page.next) : [])].map((y) => track(y, a.name)).filter(Boolean);
    if (tracks.length) lists.push({ id: "spotify:album:" + a.id, kind: "album", name: String(a.name || "Album"), artist: names(a.artists), link: `https://open.spotify.com/album/${enc(a.id)}`, tracks });
  }
  if (!connected()) throw new Error("Import arrêté.");
  const covers = new Map((data ? data.lists : []).flatMap((l) => l.tracks.filter((t) => t.cover).map((t) => [t.id, t.cover])));
  for (const l of lists) for (const t of l.tracks) t.cover = covers.get(t.id) || null;
  const d = { name: String(me.display_name || "Spotify"), at: Date.now(), lists, followed: mine.length - own.length, skipped };
  await store("readwrite", (s) => s.put(d, "spotify")).catch(() => { throw new Error("Il n'y a plus assez de place sur cet appareil."); });
  data = d; return d;
}
export const fromSpotify = (x) => String(x.id).startsWith("spotify:") || !!(x.ctx && String(x.ctx.id).startsWith("spotify:"));
/** Déconnexion : la connexion et tout ce qui venait de Spotify sont effacés de l'appareil. */
export async function logout() {
  LS.set("spotify.tokens", null); LS.set("spotify.wait", null); clearTimeout(coverTimer); data = null;
  const out = (x) => !fromSpotify(x);
  for (const k of ["likes", "saved", "recents", "played"]) LS.set(k, LS.get(k, []).filter(out));
  LS.set("lists", LS.get("lists", []).map((l) => ({ ...l, tracks: l.tracks.filter(out) })));
  await store("readwrite", (s) => s.delete("spotify"));
}
