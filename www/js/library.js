// Favoris et historique, gardés sur l'appareil.
import { LS } from "./core.js";
import { tkey } from "./addons.js";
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
