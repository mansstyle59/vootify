// Écran verrouillé, casque et centre de contrôle.
// Android : la page web n'a pas de Media Session, un service natif prend le relais et garde la lecture en arrière-plan.
import * as P from "./player.js";
const cap = window.Capacitor;
const native = cap && cap.getPlatform && cap.getPlatform() === "android" && cap.Plugins && cap.Plugins.MediaSession;
const web = !native && "mediaSession" in navigator ? navigator.mediaSession : null;

const call = (name, arg) => { try { const p = native[name](arg); if (p && p.catch) p.catch(() => {}); } catch { /* service indisponible */ } };
const ACTIONS = {
  play: P.play, pause: P.pause, stop: P.pause, previoustrack: P.prev, nexttrack: P.next,
  seekto: (d) => { if (d && Number.isFinite(d.seekTime)) P.seek(d.seekTime); },
};
export function initMedia() {
  for (const [action, fn] of Object.entries(ACTIONS)) {
    if (native) { try { native.setActionHandler({ action }, (d) => fn(d)); } catch { /* action non prise en charge */ } }
    else if (web) { try { web.setActionHandler(action, fn); } catch { /* action non prise en charge */ } }
  }
  P.bus.addEventListener("track", () => {
    const t = P.current(); if (!t) return;
    const m = { title: t.title, artist: t.artist || "", album: t.album || (t.ctx && t.ctx.name) || "", artwork: t.cover ? [{ src: t.cover, sizes: "512x512" }] : [] };
    if (native) call("setMetadata", { ...m, artwork: [{ src: t.cover || "" }] }); // adresse vide : efface la pochette précédente
    else if (web) web.metadata = new MediaMetadata(m);
  });
  let started = false; // rien à l'écran verrouillé tant qu'on n'a pas lancé un titre
  const state = () => {
    started = started || P.playing() || P.S.loading; if (!started) return;
    // Pendant le chargement du titre suivant on reste « en lecture » : le système ne coupe pas l'appli
    const s = P.playing() || P.S.loading ? "playing" : P.current() ? "paused" : "none";
    if (native) call("setPlaybackState", { playbackState: s }); else if (web) web.playbackState = s;
    const d = P.duration(), pos = { duration: d, position: Math.min(P.position(), d), playbackRate: 1 };
    if (!d) return;
    if (native) call("setPositionState", pos); else if (web && web.setPositionState) { try { web.setPositionState(pos); } catch { /* valeurs refusées */ } }
  };
  P.bus.addEventListener("state", state);
}
