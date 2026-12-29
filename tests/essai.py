"""Essai de bout en bout : python tests/essai.py chemin/vers/chrome dossier_captures   (serveur : node tests/serveur.mjs)"""
import sys, pathlib
from playwright.sync_api import sync_playwright
chrome, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); U = "http://localhost:8123"
bad = []; n = 0
def ok(c, name):
    global n; n += 1; print(("  ok  " if c else "ECHEC ")+name); (c or bad.append(name))
WIDE = "[...document.querySelectorAll('.page *, .nav *, .bar *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&!e.closest('.rail,.shelf,.chips,.sr')}).map(e=>e.className||e.tagName).slice(0,5)"
SMALL = "[...document.querySelectorAll('main *,.nav *,.bar *')].filter(e=>e.childNodes.length&&[...e.childNodes].some(c=>c.nodeType==3&&c.data.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className).slice(0,5)"
def clean(pg, name): w = pg.evaluate(WIDE); s = pg.evaluate(SMALL); ok(not w, f"{name} : rien ne déborde {w or ''}"); ok(not s, f"{name} : textes lisibles {s or ''}")
def playing(pg, title):
    try: pg.wait_for_function("t=>document.body.classList.contains('is-playing')&&document.querySelector('.bar .p-title').textContent===t", arg=title, timeout=8000); return True
    except Exception: return False
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome, args=["--autoplay-policy=document-user-activation-required"])
    for name, w, h, touch in (("telephone",390,844,True),("ordinateur",1440,900,False)):
        print("==", name); cx = b.new_context(viewport={"width":w,"height":h}, has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1, locale="fr-FR"); [cx.route(u, lambda r: r.fulfill(json={}, headers={"Access-Control-Allow-Origin":"*"})) for u in ("https://musicbrainz.org/**","https://api.listenbrainz.org/**","https://labs.api.listenbrainz.org/**")]; cx.route("https://coverartarchive.org/**", lambda r: r.fulfill(path="www/icons/icon-192.png")); pg = cx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and "404" not in m.text and "ERR_CONNECTION" not in m.text and errs.append(m.text))
        shot = lambda s: (pg.wait_for_timeout(350), pg.screenshot(path=str(out/f"{name}-{s}.png")))
        pg.goto(U); pg.wait_for_selector(".empty"); clean(pg,"bienvenue"); shot("1-bienvenue")
        pg.click(".nav-link[data-nav=sources]"); pg.fill("#url", U+"/video/manifest.json"); pg.click("#install .btn"); pg.wait_for_selector("#msg:not([hidden])"); ok("pas de musique" in pg.inner_text("#msg"), "add-on vidéo refusé")
        pg.fill("#url", "localhost:8199/x"); pg.click("#install .btn"); pg.wait_for_function("document.querySelector('#msg').textContent.includes('injoignable')"); ok(True, "adresse injoignable signalée")
        pg.fill("#url", U+"/demo/manifest.json"); pg.click("#install .btn"); pg.wait_for_selector(".card.album"); pg.wait_for_selector(".shelf .track"); ok(True, "add-on installé, accueil rempli"); clean(pg,"accueil"); shot("2-accueil")
        pg.click(".card.playlist >> nth=0"); pg.wait_for_selector(".head .btn"); clean(pg,"playlist"); pg.click("[data-do=playSheet]")
        ok(playing(pg,"Leaving Millie"), "lecture d'un titre de bout en bout"); pg.wait_for_timeout(1500); ok(pg.inner_text(".bar .t0" if not touch else ".bar") != "0:00", "le temps avance"); shot("3-fiche")
        ok(pg.evaluate("navigator.mediaSession.metadata.title+navigator.mediaSession.playbackState")=="Leaving Millieplaying", "écran verrouillé informé")
        if touch: pg.click(".bar-x"); pg.wait_for_selector(".now-h"); shot("4-lecteur")
        box = ".now-c" if touch else ".bar-c"
        pg.click(box+" [data-do=next]"); ok(playing(pg,"Home"), "titre suivant")
        r = pg.locator(box+" .range.pos").bounding_box(); pg.mouse.click(r["x"]+r["width"]*.5, r["y"]+r["height"]/2); pg.wait_for_timeout(500); t0 = pg.inner_text(box+" .t0"); ok(t0 in ("0:44","0:45","0:46"), f"avance dans le titre ({t0})")
        r = pg.locator(box+" .range.pos").bounding_box(); pg.mouse.click(r["x"]+r["width"]*.985, r["y"]+r["height"]/2); ok(playing(pg,"Hidden Tears"), "enchaînement automatique en fin de titre")
        if touch:
            pg.click("[data-do=toggleQueue]"); ok(pg.locator(".queue li").count()==2, "file d'attente affichée"); shot("5-file"); pg.click("[data-do=toggleQueue]"); pg.go_back(); pg.wait_for_timeout(200); ok(not pg.is_visible(".now"), "le bouton retour ferme le lecteur"); ok("fiche" in pg.url, "et garde la page")
        else: ok(pg.locator(".queue li").count()==2, "file d'attente affichée")
        pg.click(".nav-link[data-nav=search]"); pg.fill("#q","helland"); pg.wait_for_selector("#res .card.artist"); ok(pg.locator("#res .row").count()>=3, "recherche : titres, artistes, albums"); clean(pg,"recherche"); shot("6-recherche")
        pg.fill("#q","deeper"); pg.wait_for_function("document.querySelectorAll('#res .track').length===1"); pg.click("#res .track .icon-btn"); pg.click("[data-do=mNext]"); ok(pg.evaluate("document.querySelector('.queue .track-t').textContent")=="Deeper", "écouter juste après")
        pg.click("#res .track-main"); ok(playing(pg,"Deeper"), "lecture depuis la recherche")
        pg.click(".bar .like"); pg.click(".nav-link[data-nav=heart]"); ok(pg.locator(".track").first.is_visible(), "favori retrouvé"); clean(pg,"favoris")
        pg.goto(U+"/#/fiche/artist/omdemo%3Ar%3Atanner-helland"); pg.wait_for_selector("#links .card"); clean(pg,"artiste"); shot("7-artiste")
        pg.wait_for_timeout(3500); pg.evaluate("window.dispatchEvent(new Event('pagehide'))"); pg.goto(U+"/#/"); pg.reload(); pg.wait_for_selector(".resume"); ok("Deeper" in pg.inner_text(".resume"), "reprise proposée après fermeture"); pg.wait_for_selector(".card.album"); shot("8-reprise"); clean(pg,"accueil avec reprise")
        at = pg.evaluate("JSON.parse(localStorage['om.queue']).at"); pg.click(".resume"); ok(playing(pg,"Deeper"), "reprise de la lecture"); ok(at > 1 and pg.evaluate("JSON.parse(localStorage['om.queue']).at") >= at-1, f"au bon endroit ({at:.0f} s)")
        pg.goto(U+"/#/sources"); pg.fill("#url", U+"/piege/manifest.json"); pg.click("#install .btn"); pg.wait_for_selector("text=Pièges <b>gras</b>"); ok(pg.evaluate("window.PIEGE===undefined"), "textes d'add-on sans danger")
        pg.goto(U+"/#/fiche/album/bad%3A1"); pg.wait_for_selector(".track"); pg.click(".track-main >> nth=0"); ok(playing(pg,"Lien mort puis bon"), "lien mort : le lien suivant prend le relais")
        pg.click(".track-main >> nth=1"); pg.wait_for_function("document.querySelector('.now-err').textContent.includes('liens audio directs')"); ok(True, "lien indirect expliqué")
        ok(not errs, f"aucune erreur console {errs[:3] or ''}"); cx.close()
    for w,h in ((320,568),(768,1024),(1024,768),(844,390),(2200,1200)):
        cx = b.new_context(viewport={"width":w,"height":h}); pg = cx.new_page(); pg.goto(U); pg.click("[data-do=demo]"); pg.wait_for_selector(".card.album"); pg.click(".shelf .track-main >> nth=0"); playing(pg,"A Memory Away"); clean(pg,f"{w}x{h}"); pg.screenshot(path=str(out/f"t{w}x{h}.png")); cx.close()
    b.close()
print(f"\n{n-len(bad)}/{n} vérifications réussies"); sys.exit(bool(bad))
