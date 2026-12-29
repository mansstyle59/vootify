// Petites fonctions communes : stockage, réseau, texte.
export const LS = {
  get(k, d) { try { const v = localStorage.getItem("om." + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem("om." + k, JSON.stringify(v)); return true; } catch { return false; /* mémoire pleine */ } },
};
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];
export const enc = encodeURIComponent;
/** Tout ce qui vient d'un add-on passe par ici avant d'être affiché. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const httpUrl = (u) => (typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export async function getJson(url, ms = 20000, opt = null) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error("délai dépassé")), ms); });
  try {
    const r = await Promise.race([fetch(url, opt || { headers: { Accept: "application/json" } }), late]);
    if (!r.ok) throw new Error("réponse " + r.status);
    return await Promise.race([r.json(), late]);
  } finally { clearTimeout(timer); }
}

export function fmtTime(s) {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
}
export function fmtLong(s) {
  const m = Math.round(s / 60); if (!m) return "";
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}
/** Durée d'un titre : secondes, millisecondes, « 3:45 », « 1:02:03 » ou « 4 min ». */
export function parseDuration(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v > 0 ? (v > 20000 ? v / 1000 : v) : null;
  const t = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(t)) return parseDuration(Number(t));
  if (/^\d+(:\d{1,2}){1,2}$/.test(t)) return t.split(":").reduce((a, x) => a * 60 + Number(x), 0);
  const h = /(\d+)\s*h/i.exec(t), m = /(\d+)\s*m/i.exec(t), s = /(\d+)\s*s/i.exec(t);
  return h || m || s ? (h ? h[1] * 3600 : 0) + (m ? m[1] * 60 : 0) + (s ? Number(s[1]) : 0) : null;
}

let toastTimer;
export function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3600);
}
