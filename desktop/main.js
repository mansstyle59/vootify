// O Music pour Mac et Windows : la même appli que sur téléphone, dans sa fenêtre.
const { app, BrowserWindow, Menu, nativeTheme, net, protocol, session, shell } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const WWW = path.join(__dirname, "www"), HOME = "omusic://app/index.html";
let win = null;
protocol.registerSchemesAsPrivileged([{ scheme: "omusic", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required"); // enchaînement des titres en arrière-plan
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

const external = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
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
    h["Access-Control-Allow-Origin"] = ["*"]; h["Access-Control-Allow-Headers"] = ["*"];
    cb({ responseHeaders: h });
  });
  session.defaultSession.setPermissionRequestHandler((_w, _p, cb) => cb(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(process.platform === "darwin" ? [{ role: "appMenu" }] : []), { role: "editMenu", label: "Édition" },
    { label: "Présentation", submenu: [{ role: "reload", label: "Recharger" }, { role: "togglefullscreen", label: "Plein écran" }, { type: "separator" }, { role: "resetZoom", label: "Taille normale" }, { role: "zoomIn", label: "Agrandir" }, { role: "zoomOut", label: "Réduire" }] }, { role: "windowMenu", label: "Fenêtre" }]));
  createWindow();
  app.on("activate", () => { if (!win) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
