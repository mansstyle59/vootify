// O Music pour Mac et Windows : la même appli que sur téléphone, dans sa fenêtre.
const { app, BrowserWindow, Menu, nativeTheme, net, protocol, session, shell } = require("electron");
const http = require("node:http");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const WWW = path.join(__dirname, "www"), HOME = "omusic://app/index.html";
let win = null;
protocol.registerSchemesAsPrivileged([{ scheme: "omusic", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required"); // enchaînement des titres en arrière-plan
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const external = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
/** Connexion à un compte : la page s'ouvre dans le navigateur, la réponse revient sur cette adresse locale, une seule fois. */
let waiting = null;
function waitLogin() {
  if (waiting) waiting({ error: "Une autre connexion a été lancée." });
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, "http://127.0.0.1:43821"); if (u.pathname !== "/spotify") { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", Connection: "close" });
      res.end('<!doctype html><html lang="fr"><title>O Music</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#060b1c;color:#f2f6ff;font:600 20px system-ui">Tu peux fermer cette page et revenir dans O Music.');
      done({ search: u.search }); if (win) { win.show(); win.focus(); }
    });
    const timer = setTimeout(() => done({ error: "La connexion a pris trop de temps. Recommence." }), 6e5);
    const done = (r) => { clearTimeout(timer); server.close(); if (waiting === done) waiting = null; resolve(r); };
    waiting = done;
    server.on("error", () => done({ error: "Le port de connexion est occupé. Ferme les autres fenêtres d'O Music et recommence." }));
    server.listen(43821, "127.0.0.1");
  });
}
function createWindow() {
  win = new BrowserWindow({ width: 1360, height: 860, minWidth: 420, minHeight: 600, backgroundColor: "#060b1c", title: "O Music", show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false, devTools: !app.isPackaged } });
  win.once("ready-to-show", () => win.show());
  win.on("closed", () => { win = null; });
  win.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("omusic://app/")) { e.preventDefault(); external(url); } });
  win.loadURL(HOME);
}

app.whenReady().then(() => {
  nativeTheme.themeSource = "dark";
  protocol.handle("omusic", async (req) => {
    if (new URL(req.url).pathname === "/__connexion") return Response.json(await waitLogin());
    const file = path.normalize(path.join(WWW, decodeURIComponent(new URL(req.url).pathname)));
    if (!file.startsWith(WWW + path.sep)) return new Response("", { status: 404 });
    const r = await net.fetch(pathToFileURL(file).href), h = new Headers(r.headers);
    h.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src * data:; media-src * data: blob:; connect-src *; worker-src blob:; object-src 'none'");
    return new Response(r.body, { status: r.status, headers: h });
  });
  // Certains add-ons n'autorisent pas les autres pages à les lire : on ajoute l'en-tête, comme le fait l'appli sur téléphone
  session.defaultSession.webRequest.onHeadersReceived({ urls: ["http://*/*", "https://*/*"] }, (d, cb) => {
    const h = d.responseHeaders || {};
    for (const k of Object.keys(h)) if (/^access-control-allow-(origin|headers)$/i.test(k)) delete h[k];
    h["Access-Control-Allow-Origin"] = ["*"]; h["Access-Control-Allow-Headers"] = ["Authorization, Content-Type, *"];
    cb({ responseHeaders: h });
  });
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(process.platform === "darwin" ? [{ role: "appMenu" }] : []), { role: "editMenu", label: "Édition" },
    { label: "Présentation", submenu: [{ role: "reload", label: "Recharger" }, { role: "togglefullscreen", label: "Plein écran" }, { type: "separator" }, { role: "resetZoom", label: "Taille normale" }, { role: "zoomIn", label: "Agrandir" }, { role: "zoomOut", label: "Réduire" }] }, { role: "windowMenu", label: "Fenêtre" }]));
  createWindow();
  app.on("activate", () => { if (!win) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
