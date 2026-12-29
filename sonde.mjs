globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true });
const f = fetch; globalThis.fetch = (u, o = {}) => f(u, { ...o, headers: { ...(o.headers || {}), "User-Agent": "open-music-player/1.0" } });
const { find } = await import("./www/js/catalogue.js");
for (const q of ["akon", "dj snake"]) for (let k = 0; k < 9; k++) { let l = [], e0 = ""; const t = Date.now(); try { await find(q, (x) => { l = x; }, () => true); } catch (e) { e0 = e.message; }
  console.log("###", q, "essai", k, e0 || "complet", Date.now() - t + "ms", "=>", l.filter((m) => m.kind === "track").slice(0, 10).map((m) => `${m.name} ${m.users}${m.cover ? "*" : ""}`).join(" | ")); if (!e0) break; await new Promise((r) => setTimeout(r, 25000)); }
process.exit(0);
