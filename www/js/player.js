// Lecteur : un seul élément audio, une file d'attente, reprise là où on s'était arrêté.
import { LS, toast } from "./core.js";
import { sources, readySources, dropSources, byName } from "./addons.js";

const audio = new Audio();
audio.preload = "auto";
export const bus = new EventTarget();
const emit = (n) => bus.dispatchEvent(new Event(n));
export const S = { queue: [], i: -1, shuffle: false, repeat: "off", loading: false, error: "", sleep: null };
let turn = 0, hls = null, startAt = 0, unlocked = false, failures = 0, seq = 0, loaded = false;

export const current = () => S.queue[S.i] || null;
export const playing = () => !audio.paused && !audio.ended && loaded;
export const position = () => (loaded ? audio.currentTime : startAt) || 0;
export const duration = () => (loaded && Number.isFinite(audio.duration) ? audio.duration : (current() && current().duration) || 0);

// ------------------------------------------------------------------ sauvegarde
function save() { LS.set("queue", { queue: S.queue.slice(0, 500), i: S.i, at: position(), shuffle: S.shuffle, repeat: S.repeat }); }
export function restore() {
  const q = LS.get("queue", null);
  if (!q || !Array.isArray(q.queue) || !q.queue[q.i]) return;
  Object.assign(S, { queue: q.queue, i: q.i, shuffle: !!q.shuffle, repeat: q.repeat || "off" });
  startAt = q.at || 0; seq = Math.max(0, ...q.queue.map((t) => t.q || 0)) + 1; emit("track"); emit("state");
}

// ------------------------------------------------------------------ chargement
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";
/** Safari n'autorise la lecture qu'à partir d'un geste : on « ouvre » l'élément audio pendant le geste, avant l'attente du réseau. */
export function unlock() { if (unlocked) return; unlocked = true; audio.src = SILENCE; const p = audio.play(); if (p) p.catch(() => {}); }

function attach(url) {
  if (hls) { hls.destroy(); hls = null; }
  const isHls = /\.m3u8(\?|$)/i.test(url);
  if (isHls && !audio.canPlayType("application/vnd.apple.mpegurl") && window.Hls && window.Hls.isSupported()) {
    hls = new window.Hls(); hls.loadSource(url); hls.attachMedia(audio);
    hls.on(window.Hls.Events.ERROR, (_e, d) => { if (d.fatal) audio.dispatchEvent(new Event("omfail")); });
  } else audio.src = url;
}
/** Essaie un lien : réussi dès que le son peut partir. */
function tryUrl(url, at, me) {
  return new Promise((ok, no) => {
    const end = (f, v) => { clearTimeout(timer); ["canplay", "error", "omfail"].forEach((n) => audio.removeEventListener(n, h)); f(v); };
    const h = (e) => { if (me !== turn) return end(no, new Error("remplacé")); if (e.type === "canplay") end(ok); else end(no, new Error("lien illisible")); };
    const timer = setTimeout(() => end(no, new Error("lien trop lent")), 25000);
    attach(url);
    ["canplay", "error", "omfail"].forEach((n) => audio.addEventListener(n, h));
    if (at > 1) audio.addEventListener("loadedmetadata", () => { if (me === turn && at < audio.duration - 3) audio.currentTime = at; }, { once: true });
    const p = audio.play(); // lancé tout de suite : garde le droit de jouer en arrière-plan
    if (p) p.catch((e) => { if (e.name === "NotAllowedError" && me === turn) { S.loading = false; emit("state"); } });
  });
}

async function load(at = 0) {
  const t = current(), me = ++turn; if (!t) return;
  loaded = false; startAt = at; S.loading = true; S.error = ""; emit("track"); emit("state"); save();
  let why = "", cost = 1;
  try {
    // Sources déjà prêtes : aucune attente, l'enchaînement tient écran verrouillé
    let items = readySources(t);
    if (!items) {
      audio.pause();
      const r = await sources(t); if (me !== turn) return;
      items = r.items;
      if (!items.length) { if (r.missing) cost = .2; if (r.blind) cost = 3; why = r.blind ? r.blind : r.missing ? "absent de tes add-ons" : r.indirect ? "les sources proposées ne sont pas des liens audio directs" : r.failed ? "l'add-on ne répond pas" : "aucune source trouvée"; }
    }
    for (const s of items) {
      try { await tryUrl(s.url, at, me); if (me !== turn) return; loaded = true; failures = 0; S.loading = false; emit("state"); if (byName(t)) emit("track"); prepareNext(); return; }
      catch (e) { if (me !== turn) return; why = e.message; }
    }
  } catch (e) { if (me !== turn) return; why = e.message; }
  dropSources(t); audio.pause(); S.loading = false; S.error = `Lecture impossible : ${why}.`; failures += cost; emit("state"); toast(`« ${t.title} » : ${why}.`);
  // Un titre en panne ne bloque pas la file, mais on s'arrête après trois échecs de suite (une quinzaine pour des titres importés absents des add-ons)
  if (failures < 3 && S.i < S.queue.length - 1) setTimeout(() => { if (me === turn) go(S.i + 1); }, 1200);
}
function prepareNext() { const t = S.queue[nextIndex(true)]; if (t && t !== current()) sources(t).catch(() => {}); }

// ------------------------------------------------------------------ commandes
const stamp = (t) => ({ ...t, q: seq++ });
export function playList(tracks, start = 0, shuffled = false) {
  if (!tracks.length) return;
  unlock(); failures = 0;
  S.queue = tracks.map(stamp); S.i = start; S.shuffle = shuffled;
  if (shuffled) { if (start === 0) S.i = Math.floor(Math.random() * S.queue.length); mixRest(); }
  emit("queue"); load();
}
function mixRest() {
  const cur = S.queue[S.i], rest = S.queue.filter((t) => t !== cur);
  for (let k = rest.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [rest[k], rest[j]] = [rest[j], rest[k]]; }
  S.queue = [cur, ...rest]; S.i = 0;
}
export function toggleShuffle() {
  S.shuffle = !S.shuffle; const cur = current();
  if (cur) { if (S.shuffle) mixRest(); else { S.queue.sort((a, b) => a.q - b.q); S.i = S.queue.indexOf(cur); } }
  save(); emit("queue"); emit("state"); prepareNext();
}
export function cycleRepeat() { S.repeat = { off: "all", all: "one", one: "off" }[S.repeat]; save(); emit("state"); }
function nextIndex(auto) {
  if (auto && S.repeat === "one") return S.i;
  if (S.i + 1 < S.queue.length) return S.i + 1;
  return S.repeat === "all" ? 0 : -1;
}
export function go(i) { if (!S.queue[i]) return; unlock(); S.i = i; load(); }
export function next() { const n = nextIndex(false); if (n >= 0) go(n); }
export function prev() { if (position() > 4 || S.i <= 0) seek(0); else go(S.i - 1); }
export function play() { if (!current()) return; if (loaded) audio.play().catch(() => {}); else if (!S.loading) { unlock(); failures = 0; load(startAt); } }
export function pause() { if (S.loading) { turn++; S.loading = false; loaded = false; } audio.pause(); emit("state"); save(); }
/** Vide la file (déconnexion d'un compte dont elle vient). */
export function clear() { pause(); turn++; loaded = false; startAt = 0; S.queue = []; S.i = -1; S.error = ""; LS.set("queue", null); emit("track"); emit("state"); }
export const toggle = () => (playing() || S.loading ? pause() : play());
export function seek(s) { s = Math.max(0, Math.min(s, duration() || s)); if (loaded) audio.currentTime = s; else startAt = s; emit("time"); save(); }
export function setVolume(v) { audio.volume = v; audio.muted = v === 0; LS.set("volume", v); emit("volume"); }
export const volume = () => audio.volume;

export function playNext(t) { if (!current()) return playList([t]); S.queue.splice(S.i + 1, 0, stamp(t)); save(); emit("queue"); prepareNext(); toast("Ce titre passe juste après."); }
export function addLast(t) { if (!current()) return playList([t]); S.queue.push(stamp(t)); save(); emit("queue"); prepareNext(); toast("Ajouté à la file d'attente."); }
export function removeAt(i) { if (i === S.i || !S.queue[i]) return; S.queue.splice(i, 1); if (i < S.i) S.i--; save(); emit("queue"); prepareNext(); }

/** Déplace un titre de la file. Le titre en cours ne bouge pas. */
export function move(from, to) { if (from <= S.i || to <= S.i || !S.queue[from] || !S.queue[to] || from === to) return; const [t] = S.queue.splice(from, 1); S.queue.splice(to, 0, t); save(); emit("queue"); prepareNext(); }
export function clearNext() { S.queue.length = S.i + 1; save(); emit("queue"); }
/** Minuterie de sommeil : un nombre de minutes, "end" (fin du titre) ou null. Vérifiée au rythme de la lecture, donc aussi écran éteint. */
export function setSleep(v) { S.sleep = v === "end" ? "end" : v ? Date.now() + v * 60000 : null; emit("state"); }
const asleep = () => typeof S.sleep === "number" && Date.now() >= S.sleep;

// ------------------------------------------------------------------ événements du son
let lastSave = 0, noted = null;
audio.addEventListener("timeupdate", () => {
  if (!loaded) return; if (asleep()) { S.sleep = null; pause(); return; } emit("time");
  if (Date.now() - lastSave > 5000) { lastSave = Date.now(); save(); }
  const t = current(); if (t && noted !== t && audio.currentTime > 5) { noted = t; emit("listened"); }
});
["play", "playing", "pause", "durationchange", "seeked"].forEach((n) => audio.addEventListener(n, () => { if (loaded) emit("state"); }));
audio.addEventListener("waiting", () => { if (loaded) emit("state"); });
// Coupure en cours de route : on redemande un lien et on reprend au même endroit
audio.addEventListener("error", () => { if (!loaded || !current()) return; const at = audio.currentTime || startAt; dropSources(current()); if (failures++ < 2) load(at); else { loaded = false; startAt = at; S.error = "La lecture a été coupée."; emit("state"); } });
audio.addEventListener("ended", () => {
  if (!loaded) return; const n = nextIndex(true);
  if (S.sleep === "end" || asleep()) { S.sleep = null; loaded = false; startAt = 0; if (n >= 0) S.i = n; noted = null; save(); emit("track"); emit("state"); return; }
  if (n === S.i) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  if (n >= 0) { S.i = n; noted = null; load(); } else { loaded = false; startAt = 0; save(); emit("state"); emit("time"); }
});
window.addEventListener("pagehide", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
audio.volume = LS.get("volume", 1);
