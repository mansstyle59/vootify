// Écrans, navigation et actions.
import { LS, $, $$, enc, esc, norm, fmtTime, fmtLong, toast } from "./core.js";
import * as A from "./addons.js";
import * as P from "./player.js";
import * as L from "./library.js";
import * as C from "./accounts.js";
import * as B from "./catalogue.js";
import { icon } from "./icons.js";
import { initMedia } from "./media.js";

const main = $("#main"), nowEl = $("#now"), bar = $("#bar"), menu = $("#menu");
const wide = window.matchMedia("(min-width: 960px)");
const DEMO = /^https?:$/.test(location.protocol) && !window.Capacitor ? new URL("demo/manifest.json", document.baseURI).href : "https://mansstyle59.github.io/vootify/demo/manifest.json";
const { S } = P;

// ------------------------------------------------------------------ briques
// Pochettes de la base musicale : 250 px en liste, 500 px dès qu'elles sont grandes à l'écran
const sharp = (u, cls) => (cls === "sm" ? u : u.replace(/(coverartarchive\.org\/.+)-250(\.jpg)?$/, "$1-500$2"));
const cover = (o, cls = "") => { const n = o.name || o.title || ""; if (o.type === "mine" && o.id === "likes") return `<span class="cover likes ${cls}">${icon("heart", "fill")}</span>`; return `<span class="cover ${cls}"><b aria-hidden="true">${esc([...n.trim()][0] || "O").toUpperCase()}</b>${o.cover ? `<img src="${esc(sharp(o.cover, cls))}" alt="" loading="lazy" decoding="async">` : ""}</span>`; };
// Pochette introuvable : l'initiale prend sa place
document.addEventListener("error", (e) => { if (e.target.tagName === "IMG" && e.target.closest(".cover")) e.target.remove(); }, true);
const href = (m) => `#/fiche/${enc(m.type)}/${enc(m.id)}`;
const lists = new Map(); let listN = 0; // titres affichés : une clé par liste, relue au clic
const keep = (tracks) => { const k = "l" + ++listN; lists.set(k, tracks); return k; };
const cards = new Map();
const card = (m) => { cards.set(A.tkey(m), m); return `<a class="card ${m.kind}" href="${esc(href(m))}">${cover(m, m.kind === "artist" ? "round" : "")}<span class="card-t">${esc(m.name)}</span><span class="card-s">${esc(m.kind === "artist" ? "Artiste" : [m.artist || A.KIND[m.kind], m.year].filter(Boolean).join(" · "))}</span></a>`; };
function rows(tracks, { numbers = false, artist = true, own = false } = {}) {
  const k = keep(tracks);
  return `<ol class="tracks${own ? " own" : ""}" data-list="${k}">${tracks.map((t, i) => `<li class="track" data-key="${esc(A.tkey(t))}">
    <button class="track-main" data-do="playAt" data-i="${i}">${numbers ? `<span class="track-n"><i>${t.n || i + 1}</i>${icon("play")}</span>` : cover(t, "sm")}
      <span class="track-x"><span class="track-t">${esc(t.title)}</span>${artist && t.artist ? `<span class="track-s">${esc(t.artist)}</span>` : ""}</span></button>
    ${own ? grip(t) : `<span class="track-d">${t.duration ? fmtTime(t.duration) : ""}</span>`}
    <button class="icon-btn" data-do="trackMenu" data-i="${i}" aria-label="Options pour ${esc(t.title)}">${icon("more")}</button></li>`).join("")}</ol>`;
}
const grip = (t) => `<button class="icon-btn grip" aria-label="Déplacer ${esc(t.title)} (flèches haut et bas)">${icon("grip")}</button>`;
const section = (title, body, more = "") => `<section class="row"><header class="row-h"><h2>${esc(title)}</h2>${more}</header>${body}</section>`;
const rail = (items) => `<div class="rail">${items.map(card).join("")}</div>`;
const railOf = (items) => { const t = items.filter((m) => m.kind === "track"), o = items.filter((m) => m.kind !== "track"); return (o.length ? rail(o) : "") + (t.length ? `<div class="shelf">${rows(t.map(A.asTrack))}</div>` : ""); };
const skeleton = `<div class="rail" aria-hidden="true">${'<span class="card ghost"><span class="cover"></span><span class="card-t"></span></span>'.repeat(6)}</div>`;
const empty = (title, text, actions = "") => `<div class="empty"><img src="icons/logo.svg" alt="" width="88" height="88"><h1>${title}</h1><p>${text}</p>${actions}</div>`;
const demoBtn = `<button class="btn ghost" data-do="demo">Essayer avec la musique de démonstration</button>`;

// ------------------------------------------------------------------ écrans
let view = 0; // chaque écran vérifie qu'il est toujours affiché avant d'écrire
function home() {
  const me = view, sources = A.homeRows();
  if (!A.addons().length) {
    main.innerHTML = `<div class="page">${empty("Bienvenue dans O Music", "Ajoute l'adresse d'un add-on de musique pour écouter tes titres. Tous les add-ons compatibles Stremio fonctionnent ici.", `<div class="btns"><a class="btn" href="#/sources">Ajouter un add-on</a>${demoBtn}</div>`)}${topRows()}</div>`;
    return fillTops(me);
  }
  const h = new Date().getHours(), likes = L.likedTracks().length, rec = [...(likes ? [L.likesCard()] : []), ...L.recents().filter((m) => m.id !== "likes")].slice(0, 6), mine = L.myLists(), mix = L.mixCards(), t = P.current(), resume = t && !P.playing() && !S.loading;
  main.innerHTML = `<div class="page"><header class="hello"><img src="icons/logo.svg" alt="" width="36" height="36"><h1>${h >= 5 && h < 18 ? "Bonjour" : "Bonsoir"}</h1></header>
    ${resume ? `<button class="resume" data-do="toggle">${cover(t)}<span class="resume-x"><small>Reprendre</small><strong>${esc(t.title)}</strong><span>${esc(t.artist)}</span></span><span class="resume-p">${icon("play", "fill")}</span></button>` : ""}
    ${rec.length ? `<h2 class="sr">Accès rapide</h2><div class="quick">${rec.map((m) => `<a href="${esc(href(m))}">${cover(m, m.kind === "artist" ? "round" : "")}<span>${esc(m.name)}</span></a>`).join("")}</div>` : ""}
    <div id="feature"></div>
    ${mix.length ? section("Pour toi", rail(mix)) : ""}
    ${mine.length ? section("Tes playlists", rail(mine.slice(0, 24)), `<a class="more" href="#/favoris">Tout voir</a>`) : ""}
    ${C.cards().length ? section("Importé de Spotify", rail(C.cards().slice(0, 24)), `<a class="more" href="#/favoris">Tout voir</a>`) : ""}
    ${sources.map((r, i) => `<div id="r${i}">${section(r.cat.name, skeleton)}</div>`).join("") || noRows()}${topRows()}</div>`;
  return Promise.all([fillTops(me), ...sources.map(async (r, i) => {
    let html = "";
    try { const items = await A.catalog(r.addon, r.cat); if (me === view) feature(items); if (items.length) html = section(r.cat.name, railOf(items.slice(0, 24)), items.length > 6 || A.canPage(r.cat) ? `<a class="more" href="#/catalogue/${A.addons().indexOf(r.addon)}/${enc(r.cat.type)}/${enc(r.cat.id)}">Tout voir</a>` : ""); }
    catch { html = section(r.cat.name, `<p class="note">« ${esc(r.addon.manifest.name)} » ne répond pas. <button class="link" data-do="reload">Réessayer</button></p>`); }
    if (me === view) { const box = $("#r" + i); if (box) box.innerHTML = html; mark(); }
  })]);
}
/** Tops et playlists de la base musicale ouverte, sous les catalogues des add-ons. */
const topRows = () => B.homeTops.map((r, i) => `<div id="t${i}">${section(r.name, skeleton)}</div>`).join("") + `<div id="t-end"></div>`;
async function fillTops(me) {
  const got = await Promise.all(B.homeTops.map(async (r, i) => {
    const items = await r.load().catch(() => []); if (me !== view) return 0;
    const box = $("#t" + i); if (box) box.innerHTML = items.length ? section(r.name, railOf(items), r.more ? `<a class="more" href="${r.more}">Tout voir</a>` : "") : ""; mark(); return items.length;
  }));
  if (me === view) $("#t-end").innerHTML = (got[1] || got[2] ? "" : `<p class="note">Les tops de la semaine ne répondent pas pour l'instant. <button class="link" data-do="reload">Réessayer</button></p>`) + (got.some(Boolean) ? credit : "");
}

const quoted = (names) => names.map((n) => `« ${esc(n)} »`).join(", ");
/** Add-ons qui ne donnent que des liens : dit la même chose sur l'accueil et dans la recherche. */
const linksNote = (names) => (names.length ? `<p class="note">${quoted(names)} ${names.length > 1 ? "donnent seulement des liens de lecture, sans catalogue ni recherche" : "donne seulement des liens de lecture, sans catalogue ni recherche"} : O Music ne peut pas y retrouver un titre. Il faut un add-on qui permet la recherche, à ajouter dans <a class="link" href="#/sources">Sources</a>.</p>` : "");
function noRows() {
  const list = A.addons(), ok = list.filter(A.canSearch).map((a) => a.manifest.name);
  return (ok.length ? `<p class="note">${quoted(ok)} ${ok.length > 1 ? "n'ont rien à afficher ici, mais leurs titres se trouvent" : "n'a rien à afficher ici, mais ses titres se trouvent"} depuis la <a class="link" href="#/recherche">recherche</a>.</p>` : "") + linksNote(list.filter(A.linkOnly).map((a) => a.manifest.name));
}

/** Mise en avant : une playlist ou un album de tes add-ons, un nouveau chaque jour. */
function feature(items) {
  const box = $("#feature"), pick = items.filter((m) => m.cover && (m.kind === "playlist" || m.kind === "album")); if (!box || box.innerHTML || !pick.length) return;
  const m = pick[Math.floor(Date.now() / 864e5) % pick.length]; cards.set(A.tkey(m), m);
  box.innerHTML = `<section class="feature" aria-label="À la une"><a href="${esc(href(m))}" tabindex="-1" aria-hidden="true">${cover(m)}</a><div><p class="kicker">À la une</p><h2><a href="${esc(href(m))}">${esc(m.name)}</a></h2><p class="facts">${esc(m.artist || A.KIND[m.kind])}</p><button class="btn" data-do="playCard" data-type="${esc(m.type)}" data-id="${esc(m.id)}">${icon("play", "fill")}Écouter</button></div></section>`;
}

async function catalogPage(ai, type, id, genre = "") {
  const me = view, a = A.addons()[ai], c = a && a.manifest.catalogs.find((x) => x.type === type && x.id === id);
  if (!c) { location.hash = "#/"; return; }
  main.innerHTML = `<div class="page">${backBtn}<h1 class="title">${esc(c.name)}</h1><div id="grid">${skeleton}</div></div>`;
  const all = [], seen = new Set(), genres = A.genresOf(c), base = `#/catalogue/${ai}/${enc(type)}/${enc(id)}`, need = c.extra.some((e) => e.name === "genre" && e.isRequired); if (need && !genre) genre = genres[0] || "";
  if (genres.length) $("#grid").insertAdjacentHTML("beforebegin", `<nav class="chips" aria-label="Genres">${need ? "" : `<a class="chip" href="${esc(base)}"${genre ? "" : ' aria-current="true"'}>Tout</a>`}${genres.map((g) => `<a class="chip" href="${esc(base)}/${enc(g)}"${g === genre ? ' aria-current="true"' : ""}>${esc(g)}</a>`).join("")}</nav>`);
  { const on = $(".chip[aria-current]"); if (on) on.scrollIntoView({ block: "nearest", inline: "center" }); }
  const more = async () => {
    try {
      const items = (await A.catalog(a, c, { ...(genre ? { genre } : {}), ...(all.length ? { skip: all.length } : {}) })).filter((m) => !seen.has(m.id) && seen.add(m.id));
      if (me !== view) return; all.push(...items);
      const t = all.filter((m) => m.kind === "track"), o = all.filter((m) => m.kind !== "track");
      $("#grid").innerHTML = (o.length ? `<div class="grid">${o.map(card).join("")}</div>` : "") + (t.length ? rows(t.map(A.asTrack)) : "") + (!all.length ? `<p class="note">Ce catalogue est vide.</p>` : A.canPage(c) && items.length >= 20 ? `<button class="btn ghost" id="more">Afficher la suite</button>` : "");
      const b = $("#more"); if (b) b.onclick = () => { b.disabled = true; more(); }; mark();
    } catch { if (me === view) $("#grid").innerHTML = `<p class="note">L'add-on ne répond pas. <button class="link" data-do="reload">Réessayer</button></p>`; }
  };
  return more();
}

const backBtn = `<button class="icon-btn back" data-do="back" aria-label="Retour">${icon("back")}</button>`;
let sheet = null; // fiche affichée
async function detail(type, id) {
  const me = view;
  const c = cards.get(type + "|" + id);
  main.innerHTML = `<div class="page">${backBtn}<header class="head">${cover(c || { name: "" }, "big " + (A.kindOf(type) === "artist" ? "round" : ""))}<div class="head-x"><p class="kicker">${A.KIND[A.kindOf(type)]}</p><h1>${c ? esc(c.name) : "Chargement…"}</h1></div></header></div>`;
  let m; try { m = await A.meta(type, id); } catch (e) {
    if (me === view) main.innerHTML = `<div class="page">${backBtn}${empty("Fiche indisponible", esc(e.message), `<button class="btn" data-do="reload">Réessayer</button>`)}</div>`; return;
  }
  if (me !== view) return; sheet = m;
  const total = m.tracks.reduce((s, t) => s + (t.duration || 0), 0), artistLink = m.links.find((l) => l.kind === "artist"), other = m.links.filter((l) => l.kind !== "artist");
  const facts = [m.kind === "artist" ? "" : m.year, m.kind !== "artist" && m.tracks.length ? `${m.tracks.length} titre${m.tracks.length > 1 ? "s" : ""}` : "", m.kind !== "artist" && total ? fmtLong(total) : ""].filter(Boolean).join(" · ");
  const own = L.isMine(m), likes = m.type === "mine" && m.id === "likes"; const sameArtist = m.kind === "album" && m.tracks.every((t) => t.artist === m.artist);
  main.innerHTML = `<div class="page">${backBtn}<header class="head">${cover(m, "big " + (m.kind === "artist" ? "round" : ""))}
    <div class="head-x"><p class="kicker">${A.KIND[m.kind]}</p><h1>${esc(m.name)}</h1>
      ${m.artist && m.kind !== "artist" ? `<p class="by">${artistLink ? `<a href="${esc(href(artistLink))}">${esc(m.artist)}</a>` : esc(m.artist)}</p>` : ""}${facts ? `<p class="facts">${esc(facts)}</p>` : ""}${m.link ? spotifyLink(m.link, "Importé de Spotify, voir l'original") : ""}
      <div class="btns">${m.tracks.length ? `<button class="btn" data-do="playSheet">${icon("play", "fill")}Écouter</button><button class="btn ghost" data-do="mixSheet">${icon("shuffle")}Aléatoire</button>` : ""}
        ${own ? `<button class="icon-btn ring" data-do="listMenu" aria-label="Options de la playlist">${icon("more")}</button>` : m.type === "mine" ? "" : `<button class="icon-btn ring" data-do="saveSheet" aria-pressed="${L.isSaved(m)}" aria-label="Ajouter aux favoris">${icon("heart")}</button>`}${m.tracks.length && !own ? `<button class="icon-btn ring" data-do="sheetTo" aria-label="Ajouter ces titres à une playlist">${icon("list")}</button>` : ""}</div></div></header>
    ${m.tracks.length ? (m.kind === "artist" ? "<h2 class=\"sub\">Titres</h2>" : "") + rows(m.tracks, { numbers: m.kind === "album", artist: !sameArtist, own }) : other.length ? "" : `<p class="note">${own ? "Cette playlist est vide. Ajoute des titres depuis leur menu." : likes ? "Touche le cœur sur un titre pour le retrouver ici." : "Aucun titre dans cette fiche."}</p>`}
    <div id="links"></div>${m.description ? `<p class="desc">${esc(m.description)}</p>` : ""}</div>`;
  mark();
  if (m.items && m.items.length) $("#links").innerHTML = section("Albums et EP", `<div class="grid">${m.items.map(card).join("")}</div>`);
  if (B.isBase(m)) $("#links").insertAdjacentHTML("beforeend", credit);
  if (other.length) {
    const items = await Promise.all(other.slice(0, 24).map((l) => A.meta(l.type, l.id).catch(() => ({ ...l, artist: "", cover: null, year: "" }))));
    if (me === view) $("#links").innerHTML = section(m.kind === "artist" ? "Albums et playlists" : "À écouter aussi", rail(items));
  }
}

// ---- recherche
const credit = `<p class="note credit">Informations et pochettes : <a class="link" href="https://musicbrainz.org" target="_blank" rel="noopener">MusicBrainz</a>, <a class="link" href="https://listenbrainz.org" target="_blank" rel="noopener">ListenBrainz</a> et Cover Art Archive. La lecture passe par tes add-ons.</p>`;
let q = "", tab = "all", found = null, qTimer, qTurn = 0;
const TABS = [["all", "Tout"], ["track", "Titres"], ["artist", "Artistes"], ["album", "Albums"], ["playlist", "Playlists"]];
function searchPage(ask) {
  if (ask && ask !== q) { q = ask; found = null; }
  main.innerHTML = `<div class="page"><h1 class="title">Recherche</h1><form class="search" role="search">${icon("search")}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Artiste, album ou titre" aria-label="Artiste, album ou titre" value="${esc(q)}"></form>
    <div class="chips" role="group" aria-label="Filtrer">${TABS.map(([k, n]) => `<button class="chip" data-do="tab" data-k="${k}" aria-pressed="${tab === k}">${n}</button>`).join("")}</div><div id="res" aria-live="polite"></div></div>`;
  const input = $("#q");
  input.oninput = () => { q = input.value.trim(); clearTimeout(qTimer); qTimer = setTimeout(runSearch, 350); };
  $(".search").onsubmit = (e) => { e.preventDefault(); clearTimeout(qTimer); input.blur(); runSearch(); };
  if (wide.matches) input.focus({ preventScroll: true });
  if (q && found && !found.wait) showResults(); else runSearch();
}
async function runSearch() {
  const box = $("#res"); if (!box) return; const me = ++qTurn;
  if (q.length < 2) {
    found = null; const last = LS.get("searches", []);
    box.innerHTML = last.length ? `<h2 class="sub">Recherches récentes</h2><div class="chips wrap">${last.map((x) => `<button class="chip" data-do="again" data-q="${esc(x)}">${esc(x)}</button>`).join("")}</div>` : `<p class="note">Tape au moins deux lettres.</p>`;
    const g = q ? [] : A.genreList(); if (g.length) box.innerHTML += `<h2 class="sub">Explorer par genre</h2><div class="genres">${g.map((x, i) => `<a class="genre g${i % 6}" href="${esc(`#/catalogue/${x.ai}/${enc(x.type)}/${enc(x.id)}/${enc(x.name)}`)}">${esc(x.name)}</a>`).join("")}</div>`;
    return;
  }
  box.innerHTML = `<p class="note">Recherche en cours…</p>`;
  // Les add-ons d'abord, puis la base musicale ouverte, qui complète au fur et à mesure
  const still = () => me === qTurn && !!$("#res"), now = { items: [], base: [], down: [], empty: [], mute: [], links: [], wait: 2, off: false }; found = now;
  const done = (o) => { Object.assign(now, o); now.wait--; if (still()) showResults(); };
  await Promise.all([A.search(q).then(done, () => done({})),
    new Promise((ok) => setTimeout(ok, 500)).then(() => still() && B.find(q, (base) => { now.base = base; showResults(); }, still)).then(() => done({}), (e) => { if (!B.replaced(e)) done({ off: true }); })]);
}
/** Résultats de la base que les add-ons n'ont pas déjà donnés. */
function extras() {
  const k = (m) => m.kind + (m.kind === "track" ? A.songKey(m.name, m.artist) : A.words(m.name) + (m.kind === "artist" ? "" : "|" + A.words(m.artist))), have = new Set(found.items.map(k));
  return found.base.filter((m) => !have.has(k(m)));
}
function showResults() {
  const box = $("#res"); if (!box || !found) return;
  const items = [...found.items, ...extras()], by = (k) => items.filter((m) => m.kind === k), busy = found.wait > 0;
  const part = { track: (m) => rows(m.map(A.asTrack)), artist: (m) => `<div class="grid">${m.map(card).join("")}</div>`, album: (m) => `<div class="grid">${m.map(card).join("")}</div>`, playlist: (m) => `<div class="grid">${m.map(card).join("")}</div>` };
  let html = "";
  // Un artiste qui porte exactement ce nom passe en tête
  const star = by("artist").some((m) => A.words(m.name) === A.words(q)), order = TABS.slice(1).sort((a, b) => (star ? (b[0] === "artist") - (a[0] === "artist") : 0));
  for (const [k, name] of order) { const items = by(k); if (!items.length || (tab !== "all" && tab !== k)) continue; html += tab === "all" ? section(name, k === "track" ? part.track(items.slice(0, 6)) : rail(items.slice(0, 18))) : part[k](items); }
  const say = (names, one, many) => (names.length ? `<p class="note">${quoted(names)} ${names.length > 1 ? many : one}</p>` : "");
  const retry = `<button class="link" data-do="retrySearch">Réessayer</button>`;
  const warn = say(found.down, `n'a pas répondu, la liste peut être incomplète. ${retry}`, `n'ont pas répondu, la liste peut être incomplète. ${retry}`)
    + (found.off ? `<p class="note">${found.base.length ? "La base musicale est très sollicitée, la liste est incomplète." : "La base musicale ne répond pas pour l'instant."} ${retry}</p>` : "")
    + (!A.addons().length ? `<p class="note">Pour écouter ces titres, ajoute un add-on dans <a class="link" href="#/sources">Sources</a>.</p>` : linksNote(found.links))
    + (html || busy ? "" : say(found.empty, `a bien reçu la recherche, mais n'a renvoyé aucun titre. Essaie le nom complet. ${retry}`, `ont bien reçu la recherche, mais n'ont renvoyé aucun titre. Essaie le nom complet. ${retry}`) + say(found.mute, "ne propose pas de recherche : ses titres se trouvent depuis l'accueil.", "ne proposent pas de recherche : leurs titres se trouvent depuis l'accueil."));
  const blind = A.addons().every(A.linkOnly); // rien ne pourra se lire : on le dit avant la liste, pas après
  box.innerHTML = (blind ? warn : "") + (html || (busy ? "" : `<p class="note">Rien trouvé pour « ${esc(q)} »${tab === "all" ? "" : " dans cette catégorie"}.</p>`)) + (busy ? `<p class="note">Recherche en cours…</p>` : "") + (blind ? "" : warn) + (extras().length ? credit : ""); mark();
  if (html && !busy) LS.set("searches", [q, ...LS.get("searches", []).filter((x) => norm(x) !== norm(q))].slice(0, 8));
}

function favorites() {
  const t = L.likedTracks(), m = L.likedItems(), r = L.recentTracks(), s = C.cards(), mine = [...(t.length ? [L.likesCard()] : []), ...L.myLists()];
  main.innerHTML = `<div class="page"><h1 class="title">Bibliothèque</h1><div class="btns start"><button class="btn" data-do="newEmpty">${icon("plus")}Nouvelle playlist</button><a class="btn ghost" href="#/importer">Importer une liste</a></div>
    ${mine.length ? section("Playlists", `<div class="grid">${mine.map(card).join("")}</div>`) : ""}${s.length ? section("Importé de Spotify", `<div class="grid">${s.map(card).join("")}</div>`) : ""}${m.length ? section("Albums, artistes et playlists aimés", rail(m)) : ""}
    ${t.length ? section("Titres aimés", rows(t.slice(0, 10)), `<a class="more" href="#/fiche/mine/likes">Tout voir</a>`) : ""}
    ${!m.length && !mine.length && !s.length ? `<p class="note">Touche le cœur sur un titre ou un album pour le retrouver ici, ou crée ta première playlist.</p>` : ""}
    ${r.length ? section("Derniers titres écoutés", rows(r.slice(0, 20))) : ""}</div>`; mark();
}

function importPage() {
  main.innerHTML = `<div class="page narrow">${backBtn}<h1 class="title">Importer une liste</h1><p class="lead">Choisis un fichier CSV, M3U ou texte, ou colle tes titres, un par ligne : « Artiste - Titre ». O Music les cherche ensuite dans tes add-ons quand tu les écoutes.</p>
    <form class="form" id="imp"><label for="imp-name">Nom de la playlist</label><input id="imp-name" type="text" maxlength="80" autocomplete="off" value="Ma liste">
      <label for="imp-text">Titres</label><textarea id="imp-text" rows="9" autocapitalize="off" spellcheck="false" placeholder="Artiste - Titre"></textarea><p class="note" id="imp-n" role="status">Aucun titre reconnu pour l'instant.</p>
      <div class="btns"><label class="btn ghost file">Choisir un fichier<input id="imp-file" type="file" accept=".csv,.txt,.m3u,.m3u8,.tsv,text/plain,text/csv"></label><button class="btn" type="submit" disabled>Créer la playlist</button></div></form></div>`;
  const text = $("#imp-text"), go = $("#imp [type=submit]"); let found = [];
  const read = () => { found = L.parseList(text.value); go.disabled = !found.length; $("#imp-n").textContent = found.length ? `${found.length} titre${found.length > 1 ? "s reconnus" : " reconnu"}, par exemple « ${found[0].title} » de ${found[0].artist}.` : "Aucun titre reconnu pour l'instant."; };
  text.oninput = read;
  $("#imp-file").onchange = async (e) => { const f = e.target.files[0]; if (!f) return; if (f.size > 5e6) return toast("Ce fichier est trop gros."); text.value = await f.text(); $("#imp-name").value = f.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Ma liste"; read(); };
  $("#imp").onsubmit = (e) => { e.preventDefault(); try { const l = L.createList($("#imp-name").value, found); toast(`${found.length} titre${found.length > 1 ? "s importés" : " importé"}.`); location.replace(href(l)); } catch (x) { toast(x.message); } };
}

function sourcesPage() {
  const list = A.addons();
  main.innerHTML = `<div class="page narrow"><h1 class="title">Sources</h1><p class="lead">Colle l'adresse d'un add-on de musique compatible Stremio. Elle se termine en général par manifest.json.</p>
    <form class="install" id="install"><label class="sr" for="url">Adresse de l'add-on</label><input id="url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://…/manifest.json"><button class="btn" type="submit">Installer</button></form>
    <p class="msg" id="msg" role="alert" hidden></p>
    ${list.length ? `<h2 class="sub">Add-ons installés</h2><ul class="addons">${list.map((a, i) => `<li>${cover({ name: a.manifest.name, cover: a.manifest.logo }, "sm")}<div class="addon-x"><strong>${esc(a.manifest.name)}</strong><span>${esc(a.manifest.description || new URL(a.url).host)}</span></div>
      ${i ? `<button class="icon-btn" data-do="addonUp" data-url="${esc(a.url)}" aria-label="Rendre ${esc(a.manifest.name)} plus prioritaire">${icon("up")}</button>` : ""}<button class="icon-btn" data-do="addonMenu" data-url="${esc(a.url)}" aria-label="Retirer ${esc(a.manifest.name)}">${icon("trash")}</button></li>`).join("")}</ul>${list.length > 1 ? `<p class="note">Le premier de la liste est essayé en priorité.</p>` : ""}` : `<div class="btns">${demoBtn}</div>`}
    ${accountsPart()}
    <p class="legal">O Music est un lecteur : il n'héberge aucune musique et n'en fournit pas. Tu choisis tes add-ons, et tu vérifies que tu as le droit d'écouter ce qu'ils proposent.</p><p class="legal"><a class="link" href="#/confidentialite">Confidentialité</a></p><p class="legal">Version ${esc((window.OM_VERSION || {}).name || "")}</p></div>`;
  $("#install").onsubmit = (e) => { e.preventDefault(); install($("#url").value, e.target.querySelector("button")); };
  const sp = $("#sp-id"); if (sp) sp.onsubmit = (e) => { e.preventDefault(); try { C.setClientId($("#sp-client").value); } catch (x) { return accountMsg(x.message); } connect(); };
}

// ---- comptes de musique
const spotifyLogo = `<img class="sp-logo" src="icons/spotify.svg" alt="" width="20" height="20">`;
const spotifyLink = (url, label) => `<p class="facts"><a class="sp" href="${esc(url)}" target="_blank" rel="noopener">${spotifyLogo}<span>${label}</span></a></p>`;
let accountNote = null; // dernier message : { text, busy }
function accountsPart() {
  const d = C.account(), on = C.connected(), busy = C.syncing(), n = (k) => d.lists.filter((l) => l.kind === k).length;
  const say = accountNote ? `<p class="msg ${accountNote.busy ? "info" : ""}" id="sp-msg" role="status">${esc(accountNote.text)}</p>` : `<p class="msg" id="sp-msg" role="status" hidden></p>`;
  const plural = (k, w) => `${k} ${w}${k > 1 ? "s" : ""}`;
  const state = d ? `${plural(n("playlist"), "playlist")} et ${plural(n("album"), "album")}, le ${new Date(d.at).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}` : on ? "Connecté, rien d'importé pour l'instant" : "Tes playlists, tes titres likés et tes albums";
  const setup = `<details class="setup"${C.clientId() ? "" : " open"}><summary>${C.clientId() ? "Changer l'identifiant Spotify" : "Réglage à faire une seule fois"}</summary><ol>
      <li>Avec un compte Spotify Premium, ouvre <a class="link" href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener">le tableau de bord Spotify</a> et crée une application (coche « Web API »).</li>
      <li>Dans « Redirect URIs », ajoute ces trois adresses :${Object.values(C.REDIRECTS).map((u) => `<span class="copy"><code>${esc(u)}</code><button class="link" type="button" data-do="copy" data-t="${esc(u)}">Copier</button></span>`).join("")}</li>
      <li>Copie le « Client ID » et colle-le ici.</li></ol>
      <form class="install" id="sp-id"><label class="sr" for="sp-client">Client ID Spotify</label><input id="sp-client" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Client ID" value="${esc(C.clientId())}"><button class="btn" type="submit">Connecter</button></form></details>`;
  return `<h2 class="sub">Mes comptes</h2><div class="account">${spotifyLogo}<div class="addon-x"><strong>Spotify${d ? ` (${esc(d.name)})` : ""}</strong><span>${state}</span></div></div>${say}
    ${on || d ? `<div class="btns">${on ? `<button class="btn" data-do="spSync"${busy ? " disabled" : ""}>${icon("refresh")}${d ? "Mettre à jour" : "Importer"}</button>` : `<button class="btn" data-do="spLogin">Me reconnecter</button>`}<button class="btn ghost" data-do="spOut">Déconnecter</button></div>
      <p class="note">Les titres importés se lisent avec tes add-ons, quand ils les ont.${d && d.followed ? ` Spotify n'autorise que l'import des playlists que tu as créées : ${plural(d.followed, "playlist")} d'autres personnes ${d.followed > 1 ? "restent" : "reste"} de côté.` : ""}</p>`
      : C.clientId() ? `<div class="btns"><button class="btn" data-do="spLogin">Connecter Spotify</button></div>${C.needsId ? setup : ""}` : setup}
    <p class="note">Deezer, Tidal, Amazon Music et Apple Music n'autorisent pas aujourd'hui cet import dans une appli comme O Music. Si tu as déjà une liste de tes titres dans un fichier, tu peux <a class="link" href="#/importer">l'importer ici</a>.</p>`;
}
function accountMsg(text, busy = false) { accountNote = text ? { text, busy } : null; const m = $("#sp-msg"); if (m) { m.textContent = text; m.hidden = !text; m.classList.toggle("info", busy); } }
const onSources = () => location.hash === "#/sources";
async function connect() {
  try { accountMsg("Termine la connexion sur la page de Spotify…", true); if ((await C.login()) !== null) await importAll(); }
  catch (e) { accountMsg(e.message); }
}
async function importAll() {
  try {
    const job = C.sync((t) => accountMsg(t, true)); if (onSources()) sourcesPage();
    const d = await job; accountNote = null; const n = d.lists.reduce((s, l) => s + l.tracks.length, 0);
    toast(n ? `${n} titres importés de Spotify.` : "Aucun titre à importer dans ce compte.");
  } catch (e) { accountMsg(e.message); }
  if (onSources() || ["", "#/", "#/favoris"].includes(location.hash)) route();
}
function privacyPage() {
  main.innerHTML = `<div class="page narrow">${backBtn}<h1 class="title">Confidentialité</h1><div class="prose">
    <p>O Music n'a pas de serveur et ne collecte rien. Tes add-ons, tes favoris, tes playlists, ton historique et ta file d'attente restent sur cet appareil.</p>
    <h2 class="sub">Tes add-ons</h2><p>Quand tu cherches ou écoutes un titre, l'appli interroge directement les add-ons que tu as installés. Ils voient ta demande, comme n'importe quel site.</p>
    <h2 class="sub">L'accueil et la recherche</h2><p>Pour afficher les tops, les playlists par genre, les titres, les artistes, les albums et les pochettes, l'appli interroge MusicBrainz et ListenBrainz, deux bases musicales ouvertes. Elles reçoivent ce que tu cherches. Les images viennent de Cover Art Archive. Aucun compte ni identifiant n'est transmis, mais ces sites voient ton adresse IP, comme n'importe quel site.</p>
    <h2 class="sub">Ton compte Spotify</h2><p>Si tu le connectes, tu saisis ton mot de passe chez Spotify, jamais dans O Music. L'appli lit seulement ton nom, tes playlists, tes titres likés et tes albums, pour les copier ici. Pour lire un titre importé, elle le cherche dans tes add-ons, par son nom et son artiste.</p>
    <p>« Déconnecter », dans Sources, efface aussitôt la connexion et tout ce qui venait de Spotify sur cet appareil. Tu peux aussi retirer l'accès depuis <a class="link" href="https://www.spotify.com/account/apps/" target="_blank" rel="noopener">ton compte Spotify</a>.</p></div></div>`;
}
async function install(url, btn) {
  const msg = $("#msg"), label = btn && btn.textContent;
  if (btn) { btn.disabled = true; btn.textContent = "Installation…"; } if (msg) msg.hidden = true;
  try { const r = await A.install(url); toast(`« ${r.addon.manifest.name} » est ${r.updated ? "à jour" : "installé"}.`); if (location.hash === "#/" || !location.hash) route(); else location.hash = "#/"; }
  catch (e) {
    if (msg) { msg.innerHTML = esc(e.message) + (e.configure ? ` <a class="link" href="${esc(e.configure)}" target="_blank" rel="noopener">Ouvrir la page de réglage</a>` : ""); msg.hidden = false; } else toast(e.message);
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}

// ------------------------------------------------------------------ navigation
const scrolls = new Map(); let here = "";
async function route() {
  const h = location.hash || "#/", p = h.slice(2).split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  if (here) scrolls.set(here, main.scrollTop);
  const same = here === h; here = h; view++; sheet = null; lists.clear();
  const nav = { "": "home", recherche: "search", favoris: "heart", importer: "heart", sources: "sources" }[p[0]];
  $$(".nav-link").forEach((a) => { if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  const me = view, y = same ? main.scrollTop : scrolls.get(h) || 0; main.scrollTop = 0;
  const job = p[0] === "fiche" ? detail(p[1], p[2]) : p[0] === "catalogue" ? catalogPage(Number(p[1]), p[2], p[3], p[4]) : p[0] === "recherche" ? searchPage(p[1]) : p[0] === "favoris" ? favorites() : p[0] === "importer" ? importPage() : p[0] === "sources" ? sourcesPage() : p[0] === "confidentialite" ? privacyPage() : home();
  main.scrollTop = y; await job; if (me === view && y && main.scrollTop < y) main.scrollTop = y;
}
window.addEventListener("hashchange", route);
const LABELS = { home: "Accueil", search: "Recherche", heart: "Bibliothèque", sources: "Sources" };
$$(".nav-link").forEach((a) => { a.innerHTML = icon(a.dataset.nav === "heart" ? "library" : a.dataset.nav) + `<span>${LABELS[a.dataset.nav]}</span>`; });

// ------------------------------------------------------------------ lecteur : barre et écran complet
const btn = (act, ic, label, cls = "") => `<button class="icon-btn ${cls}" data-do="${act}" aria-label="${label}">${icon(ic)}</button>`;
const controls = `<div class="ctrl">${btn("shuffle", "shuffle", "Lecture aléatoire", "opt")}${btn("prev", "prev", "Titre précédent", "solid")}<button class="play-btn" data-do="toggle"></button>${btn("next", "next", "Titre suivant", "solid")}${btn("repeat", "repeat", "Répéter", "opt")}</div>
  <div class="seek"><span class="t0">0:00</span><input class="range pos" type="range" min="0" max="1000" value="0" aria-label="Position dans le titre"><span class="t1">0:00</span></div>`;
function buildPlayer() {
  bar.innerHTML = `<button class="bar-x" data-do="openNow" aria-label="Ouvrir le lecteur"><span class="p-cover"></span><span class="bar-t"><strong class="p-title"></strong><span class="p-artist"></span></span></button>
    <button class="icon-btn like" data-do="like" aria-label="Aimer ce titre">${icon("heart")}</button><div class="bar-c">${controls}</div>
    <div class="bar-m"><button class="icon-btn solid" data-do="toggle"></button>${btn("next", "next", "Titre suivant", "solid")}</div>
    <div class="bar-v">${btn("nowMenu", "more", "Options du titre et minuterie")}${btn("toggleSide", "queue", "File d'attente")}${btn("mute", "vol", "Couper le son")}<input class="range vol" type="range" min="0" max="100" aria-label="Volume"></div><i class="thin"></i>`;
  nowEl.innerHTML = `<header class="now-h">${btn("closeNow", "down", "Fermer le lecteur")}<span class="now-from"></span>${btn("nowMenu", "more", "Options du titre")}</header>
    <div class="now-b"><div class="now-l"><span class="p-cover big"></span><div class="now-t"><div><strong class="p-title"></strong><span class="p-artist"></span></div><button class="icon-btn like" data-do="like" aria-label="Aimer ce titre">${icon("heart")}</button></div><p class="now-err" role="alert" hidden></p><div class="now-c">${controls}</div></div>
    <div class="now-q"><button class="q-tab" data-do="toggleQueue" aria-expanded="false">${icon("queue")}<span>À suivre</span></button><div class="q-top"><h2 class="q-h">File d'attente</h2><button class="link" data-do="queueSave">Enregistrer</button><button class="link" data-do="queueClear">Vider</button></div><ol class="queue"></ol></div></div>`;
  $$(".range.pos").forEach((r) => {
    r.addEventListener("input", () => { dragging = true; const v = (r.value / 1000) * P.duration(); r.style.setProperty("--p", r.value / 10 + "%"); r.parentNode.querySelector(".t0").textContent = fmtTime(v); });
    r.addEventListener("change", () => { dragging = false; P.seek((r.value / 1000) * P.duration()); });
  });
  const v = $(".range.vol"); v.addEventListener("input", () => P.setVolume(v.value / 100));
}
let dragging = false;
function drawTrack() {
  const t = P.current(), on = !!t; bar.hidden = !on; document.body.classList.toggle("has-bar", on);
  if (!on) { nowEl.hidden = true; return; }
  if (wide.matches) nowEl.hidden = !LS.get("side", true);
  $$(".p-cover").forEach((e) => { e.innerHTML = cover(t); }); $$(".p-title").forEach((e) => { e.textContent = t.title; }); $$(".p-artist").forEach((e) => { e.textContent = t.artist || (t.ctx && t.ctx.name) || ""; });
  $(".now-from").textContent = t.album || (t.ctx && t.ctx.name) || "En lecture";
  document.title = `${t.title}${t.artist ? " · " + t.artist : ""} · O Music`; drawLike(); drawQueue(); drawTime(); mark();
}
function drawLike() { const on = L.isLiked(P.current()); $$(".like").forEach((b) => b.setAttribute("aria-pressed", on)); }
function drawState() {
  const on = P.playing(), wait = S.loading;
  $$('[data-do="toggle"]').forEach((b) => { if (b.classList.contains("resume")) return; b.innerHTML = wait ? '<i class="spin"></i>' : icon(on ? "pause" : "play", "fill"); b.setAttribute("aria-label", on || wait ? "Pause" : "Lecture"); });
  $$('[data-do="shuffle"]').forEach((b) => b.setAttribute("aria-pressed", S.shuffle));
  $$('[data-do="repeat"]').forEach((b) => { b.innerHTML = icon(S.repeat === "one" ? "repeat1" : "repeat"); b.setAttribute("aria-pressed", S.repeat !== "off"); b.setAttribute("aria-label", { off: "Répéter", all: "Répéter : toute la file", one: "Répéter : ce titre" }[S.repeat]); });
  const err = $(".now-err"); err.textContent = S.error; err.hidden = !S.error; document.body.classList.toggle("is-playing", on);
  if (on) { const r = $(".resume"); if (r) r.remove(); } drawTime();
}
function drawTime() {
  const d = P.duration(), p = Math.min(P.position(), d || Infinity), pc = d ? (p / d) * 100 : 0; $(".thin").style.setProperty("--p", pc + "%"); if (dragging) return;
  $$(".range.pos").forEach((r) => { r.value = pc * 10; r.style.setProperty("--p", pc + "%"); r.setAttribute("aria-valuetext", `${fmtTime(p)} sur ${fmtTime(d)}`); }); $$(".t0").forEach((e) => { e.textContent = fmtTime(p); }); $$(".t1").forEach((e) => { e.textContent = fmtTime(d); });
}
function drawVolume() { const v = P.volume() * 100, r = $(".range.vol"); r.value = v; r.style.setProperty("--p", v + "%"); $('[data-do="mute"]').innerHTML = icon(v ? "vol" : "mute"); }
function drawQueue() {
  const from = S.i, items = S.queue.slice(from + 1, from + 101);
  $(".q-top").classList.toggle("none", !items.length); $(".queue").dataset.from = from + 1;
  $(".queue").innerHTML = items.length ? items.map((t, k) => `<li><button class="track-main" data-do="goto" data-i="${from + 1 + k}">${cover(t, "sm")}<span class="track-x"><span class="track-t">${esc(t.title)}</span><span class="track-s">${esc(t.artist)}</span></span></button>${grip(t)}<button class="icon-btn" data-do="unqueue" data-i="${from + 1 + k}" aria-label="Retirer ${esc(t.title)} de la file">${icon("x")}</button></li>`).join("") : `<li class="note">Rien d'autre à suivre. Ajoute des titres depuis leur menu.</li>`;
}
/** Repère le titre en cours dans les listes affichées. */
function mark() { const t = P.current(), k = t && A.tkey(t); $$(".track", main).forEach((e) => e.classList.toggle("on", e.dataset.key === k)); }

// Écran complet (téléphone) : une étape d'historique, pour que le bouton retour le ferme
const opened = () => !nowEl.hidden && !wide.matches;
function openNow() { if (wide.matches || !P.current() || opened()) return; nowEl.hidden = false; history.pushState({ now: 1 }, ""); $("[data-do=closeNow]").focus({ preventScroll: true }); }
function closeNow() { if (opened()) history.back(); }
window.addEventListener("popstate", () => { if (!wide.matches) { nowEl.hidden = true; nowEl.classList.remove("show-q"); } if (menu.open) menu.close(); });
wide.addEventListener("change", () => { nowEl.classList.remove("show-q"); nowEl.hidden = !(wide.matches && P.current() && LS.get("side", true)); });
{ // Glisser vers le bas pour fermer
  let y0 = null, dy = 0;
  nowEl.addEventListener("touchstart", (e) => { y0 = !wide.matches && !e.target.closest("input,.queue,.q-top") ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  nowEl.addEventListener("touchmove", (e) => { if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 8) nowEl.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const end = () => { if (y0 === null) return; y0 = null; nowEl.style.transform = ""; if (dy > 120) closeNow(); };
  nowEl.addEventListener("touchend", end); nowEl.addEventListener("touchcancel", () => { dy = 0; end(); });
}

// ------------------------------------------------------------------ menu d'un titre
let menuTrack = null;
const sleepText = () => (S.sleep === "end" ? "fin du titre" : `encore ${Math.max(1, Math.round((S.sleep - Date.now()) / 60000))} min`);
let ownAt = null; // place du titre quand le menu vient d'une playlist personnelle
function openMenu(t, inQueue, own = null) {
  ownAt = own;
  menuTrack = t; const item = (act, ic, label) => `<button class="menu-i" data-do="${act}">${icon(ic)}${label}</button>`;
  menu.innerHTML = `<header>${cover(t, "sm")}<div><strong>${esc(t.title)}</strong><span>${esc(t.artist)}</span></div></header>${inQueue ? "" : item("mNext", "after", "Écouter juste après") + item("mLast", "add", "Ajouter à la file d'attente")}${item("mList", "list", "Ajouter à une playlist")}${own !== null ? item("mOut", "trash", "Retirer de cette playlist") : ""}${inQueue ? item("mSleep", "moon", S.sleep ? `Minuterie : ${sleepText()}` : "Minuterie de sommeil") : ""}${item("mLike", "heart", L.isLiked(t) ? "Retirer des favoris" : "Ajouter aux favoris")}${t.ctx ? item("mCtx", "disc", { album: "Voir l'album", playlist: "Voir la playlist", artist: "Voir l'artiste" }[t.ctx.kind] || "Voir la fiche") : ""}${t.type === "import" && t.link && C.fromSpotify(t) ? `<a class="menu-i" href="${esc(t.link)}" target="_blank" rel="noopener">${icon("out")}Voir sur Spotify</a>` : ""}${item("mClose", "x", "Fermer")}`;
  menu.showModal();
}
menu.addEventListener("click", (e) => { if (e.target === menu) menu.close(); });

// ---- playlists : choix et nom
let picked = [];
function pickList(tracks) {
  picked = tracks; const mine = L.myLists();
  menu.innerHTML = `<header><div><strong>Ajouter à une playlist</strong><span>${tracks.length > 1 ? `${tracks.length} titres` : esc(tracks[0].title)}</span></div></header><button class="menu-i" data-do="newList">${icon("plus")}Nouvelle playlist</button><div class="menu-l">${mine.map((l) => `<button class="menu-i" data-do="toList" data-id="${esc(l.id)}">${cover(l, "sm")}<span class="track-x"><span class="track-t">${esc(l.name)}</span><span class="track-s">${esc(l.artist)}</span></span></button>`).join("")}</div><button class="menu-i" data-do="mClose">${icon("x")}Fermer</button>`;
  if (!menu.open) menu.showModal();
}
function askName(title, value, done) {
  menu.innerHTML = `<header><div><strong>${esc(title)}</strong></div></header><form class="name"><label class="sr" for="pl-name">Nom de la playlist</label><input id="pl-name" type="text" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="Nom de la playlist" value="${esc(value)}"><p class="msg" role="alert" hidden></p><div class="btns"><button class="btn ghost" type="button" data-do="mClose">Annuler</button><button class="btn" type="submit">Enregistrer</button></div></form>`;
  if (!menu.open) menu.showModal(); $("#pl-name").focus(); $("#pl-name").select();
  $(".name").onsubmit = (e) => { e.preventDefault(); try { done($("#pl-name").value.trim()); menu.close(); } catch (x) { const m = $(".name .msg"); m.textContent = x.message; m.hidden = false; } };
}
const onLibrary = () => location.hash === "#/favoris";

// ---- déplacer un titre : poignée au doigt ou à la souris, flèches au clavier
function drop(ol, from, to) {
  const n = ol.children.length; to = Math.max(0, Math.min(n - 1, to)); if (from === to) return;
  if (ol.classList.contains("queue")) { const f = Number(ol.dataset.from); P.move(f + from, f + to); } else { L.moveIn(sheet.id, from, to); ol.insertBefore(ol.children[from], ol.children[to + (to > from ? 1 : 0)] || null); const l = lists.get(ol.dataset.list), [t] = l.splice(from, 1); l.splice(to, 0, t); [...ol.children].forEach((li, i) => li.querySelectorAll("[data-i]").forEach((b) => { b.dataset.i = i; })); }
  const g = ol.children[to]; if (g) g.querySelector(".grip").focus({ preventScroll: true });
}
document.addEventListener("pointerdown", (e) => {
  const g = e.target.closest(".grip"); if (!g || e.button) return; e.preventDefault();
  const li = g.closest("li"), ol = li.parentNode, all = [...ol.children], from = all.indexOf(li), h = li.offsetHeight, y0 = e.clientY, box = ol.classList.contains("queue") ? ol : main, s0 = box.scrollTop; let to = from, y = y0, frame = 0;
  g.setPointerCapture(e.pointerId); li.classList.add("drag");
  const paint = () => { const dy = y - y0 + box.scrollTop - s0; li.style.transform = `translateY(${dy}px)`; to = Math.max(0, Math.min(all.length - 1, from + Math.round(dy / h))); all.forEach((x, i) => { if (x !== li) x.style.transform = i > from && i <= to ? `translateY(${-h}px)` : i < from && i >= to ? `translateY(${h}px)` : ""; }); };
  const edge = () => { const r = box.getBoundingClientRect(), v = y < r.top + 50 ? -8 : y > r.bottom - 50 ? 8 : 0; if (v) { box.scrollTop += v; paint(); } frame = requestAnimationFrame(edge); };
  const move = (x) => { y = x.clientY; paint(); }, end = (x) => { cancelAnimationFrame(frame); g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", end); g.removeEventListener("pointercancel", end); li.classList.remove("drag"); all.forEach((n) => { n.style.transform = ""; }); if (x.type === "pointerup") drop(ol, from, to); };
  frame = requestAnimationFrame(edge); g.addEventListener("pointermove", move); g.addEventListener("pointerup", end); g.addEventListener("pointercancel", end);
});
document.addEventListener("keydown", (e) => { const g = e.target.closest && e.target.closest(".grip"), d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !d) return; e.preventDefault(); const li = g.closest("li"), i = [...li.parentNode.children].indexOf(li); drop(li.parentNode, i, i + d); });

const listOf = (el) => lists.get(el.closest("[data-list]").dataset.list);
const DO = {
  playAt: (b) => { const l = listOf(b), i = Number(b.dataset.i), cur = P.current(); if (cur && A.tkey(cur) === A.tkey(l[i])) P.toggle(); else P.playList(l, i); },
  trackMenu: (b) => openMenu(listOf(b)[Number(b.dataset.i)], false, b.closest(".own") ? Number(b.dataset.i) : null), nowMenu: () => openMenu(P.current(), true),
  playSheet: () => P.playList(sheet.tracks), mixSheet: () => P.playList(sheet.tracks, 0, true),
  saveSheet: (b) => { const on = L.toggleSave(sheet); b.setAttribute("aria-pressed", on); toast(on ? "Ajouté à tes favoris." : "Retiré de tes favoris."); },
  playLikes: () => P.playList(L.likedTracks()),
  playCard: async (b) => { P.unlock(); b.disabled = true; try { const m = await A.meta(b.dataset.type, b.dataset.id); if (m.tracks.length) P.playList(m.tracks); else location.hash = href(m); } catch (e) { toast(e.message); } b.disabled = false; },
  queueClear: P.clearNext, queueSave: () => { const t = S.queue.slice(); askName("Enregistrer la file d'attente", "", (n) => { L.createList(n, t); toast(`Playlist « ${n} » créée.`); }); },
  mList: () => pickList([menuTrack]), sheetTo: () => pickList(sheet.tracks),
  toList: (b) => { menu.close(); try { const n = L.addTo(b.dataset.id, picked), l = L.myLists().find((x) => x.id === b.dataset.id); toast(n ? `Ajouté à « ${l.name} ».` : `Déjà dans « ${l.name} ».`); } catch (e) { toast(e.message); } },
  newList: () => { const t = picked; askName("Nouvelle playlist", "", (n) => { L.createList(n, t); toast(`Playlist « ${n} » créée.`); if (onLibrary()) route(); }); },
  newEmpty: () => { picked = []; DO.newList(); },
  mOut: () => { menu.close(); L.removeFrom(sheet.id, ownAt); route(); },
  listMenu: () => { menu.innerHTML = `<header><div><strong>${esc(sheet.name)}</strong><span>${esc(sheet.tracks.length)} titre${sheet.tracks.length > 1 ? "s" : ""}</span></div></header><button class="menu-i" data-do="listName">${icon("edit")}Renommer</button><button class="menu-i danger" data-do="listOut">${icon("trash")}Supprimer la playlist</button><button class="menu-i" data-do="mClose">${icon("x")}Fermer</button>`; menu.showModal(); },
  listName: () => { const m = sheet; askName("Renommer la playlist", m.name, (n) => { L.renameList(m.id, n); route(); }); },
  listOut: () => { menu.innerHTML = `<header><div><strong>Supprimer « ${esc(sheet.name)} » ?</strong><span>Les titres restent dans tes add-ons, seule la playlist disparaît.</span></div></header><button class="menu-i danger" data-do="listOutYes">${icon("trash")}Supprimer</button><button class="menu-i" data-do="mClose">${icon("x")}Annuler</button>`; },
  listOutYes: () => { menu.close(); L.deleteList(sheet.id); toast("Playlist supprimée."); location.replace("#/favoris"); },
  mSleep: () => { const o = (v, t) => `<button class="menu-i" data-do="sleepSet" data-v="${v}">${icon("moon")}${t}</button>`; menu.innerHTML = `<header><div><strong>Minuterie de sommeil</strong><span>La musique s'arrête toute seule${S.sleep ? `, ${sleepText()}` : ""}.</span></div></header>${o(15, "Dans 15 minutes")}${o(30, "Dans 30 minutes")}${o(60, "Dans 1 heure")}${o("end", "À la fin du titre")}${S.sleep ? `<button class="menu-i" data-do="sleepSet" data-v="">${icon("x")}Désactiver</button>` : ""}<button class="menu-i" data-do="mClose">${icon("x")}Fermer</button>`; },
  sleepSet: (b) => { menu.close(); const v = b.dataset.v; P.setSleep(v === "end" ? v : Number(v)); toast(!v ? "Minuterie désactivée." : v === "end" ? "Arrêt à la fin du titre." : `Arrêt dans ${v === "60" ? "1 heure" : v + " minutes"}.`); },
  toggle: P.toggle, next: P.next, prev: P.prev, shuffle: P.toggleShuffle, repeat: P.cycleRepeat,
  mute: () => { const v = P.volume(); if (v) { LS.set("lastVol", v); P.setVolume(0); } else P.setVolume(LS.get("lastVol", 1)); },
  like: () => { L.toggleLike(P.current()); drawLike(); if (onLibrary()) route(); },
  openNow, closeNow, goto: (b) => P.go(Number(b.dataset.i)), unqueue: (b) => P.removeAt(Number(b.dataset.i)),
  toggleQueue: (b) => { const on = nowEl.classList.toggle("show-q"); b.setAttribute("aria-expanded", on); },
  toggleSide: () => { LS.set("side", nowEl.hidden); nowEl.hidden = !nowEl.hidden; },
  mNext: () => { menu.close(); P.playNext(menuTrack); }, mLast: () => { menu.close(); P.addLast(menuTrack); }, mClose: () => menu.close(),
  mLike: () => { menu.close(); toast(L.toggleLike(menuTrack) ? "Ajouté à tes favoris." : "Retiré de tes favoris."); drawLike(); if (location.hash === "#/favoris") route(); },
  mCtx: () => { menu.close(); const to = href(menuTrack.ctx); if (opened()) { window.addEventListener("popstate", () => { location.hash = to; }, { once: true }); history.back(); } else location.hash = to; },
  back: () => { if (scrolls.size) history.back(); else location.hash = "#/"; }, reload: route, retrySearch: runSearch,
  tab: (b) => { tab = b.dataset.k; $$(".chip[data-k]").forEach((x) => x.setAttribute("aria-pressed", x === b)); showResults(); },
  again: (b) => { q = b.dataset.q; $("#q").value = q; runSearch(); },
  demo: (b) => install(DEMO, b), addonUp: (b) => { A.moveUp(b.dataset.url); sourcesPage(); },
  addonMenu: (b) => { const a = A.addons().find((x) => x.url === b.dataset.url); menu.innerHTML = `<header><div><strong>Retirer « ${esc(a.manifest.name)} » ?</strong><span>Tes favoris restent, mais ses titres ne se liront plus.</span></div></header><button class="menu-i danger" data-do="addonOut" data-url="${esc(a.url)}">${icon("trash")}Retirer</button><button class="menu-i" data-do="mClose">${icon("x")}Annuler</button>`; menu.showModal(); },
  copy: (b) => { navigator.clipboard.writeText(b.dataset.t).then(() => toast("Adresse copiée."), () => toast("Copie impossible, sélectionne l'adresse à la main.")); },
  spLogin: connect, spSync: importAll,
  spOut: () => { menu.innerHTML = `<header><div><strong>Déconnecter Spotify ?</strong><span>Les playlists, titres et albums importés seront effacés de cet appareil. Rien ne change dans ton compte Spotify.</span></div></header><button class="menu-i danger" data-do="spOutYes">${icon("trash")}Déconnecter et effacer</button><button class="menu-i" data-do="mClose">${icon("x")}Annuler</button>`; menu.showModal(); },
  spOutYes: async () => { menu.close(); if (S.queue.some(C.fromSpotify)) P.clear(); await C.logout().catch(() => {}); accountNote = null; toast("Spotify est déconnecté et effacé."); sourcesPage(); },
  addonOut: (b) => { A.remove(b.dataset.url); menu.close(); sourcesPage(); },
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b && DO[b.dataset.do]) DO[b.dataset.do](b); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !menu.open && opened()) return closeNow();
  if (e.code !== "Space" || e.target.closest("input,button,a,textarea,dialog")) return; e.preventDefault(); P.toggle();
});

// ------------------------------------------------------------------ démarrage
buildPlayer();
P.bus.addEventListener("track", drawTrack); P.bus.addEventListener("state", drawState); P.bus.addEventListener("queue", () => { if (P.current()) drawQueue(); }); P.bus.addEventListener("time", drawTime); P.bus.addEventListener("volume", drawVolume);
initMedia(); drawState(); drawVolume(); P.restore();
C.ready.then(() => { C.onReturn((s) => { location.hash = "#/sources"; accountMsg("Connexion à Spotify…", true); C.finish(s).then(importAll, (e) => { accountMsg(e.message); if (onSources()) sourcesPage(); }); }); route(); });
A.refresh().then((changed) => { if (changed && ["", "#/"].includes(location.hash)) route(); }).catch(() => {});
// Android : le bouton retour revient en arrière, et depuis l'accueil il réduit l'appli sans couper la musique
const App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
if (App && App.addListener && window.Capacitor.getPlatform() === "android") App.addListener("backButton", () => { if (menu.open) menu.close(); else if (opened()) closeNow(); else if (!["", "#/"].includes(location.hash)) history.back(); else App.minimizeApp(); });
