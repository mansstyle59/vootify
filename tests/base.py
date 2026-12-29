"""Recherche « dj snake » dans la base musicale ouverte, de la saisie au son : python tests/base.py <chrome>   (serveur : node tests/serveur.mjs)
Les réponses viennent de tests/base-musicale.json : ListenBrainz réel et réduit, MusicBrainz au format de sa documentation."""
import json, os, sys, time
from playwright.sync_api import sync_playwright
U = "http://localhost:8123"; bad = 0; FX = json.load(open(os.path.join(os.path.dirname(__file__), "base-musicale.json")))
def ok(c, name):
    global bad; print(("  ok  " if c else "ECHEC ")+name); bad += not c
def page(b, w, h, mode={}):
    pg = b.new_context(viewport={"width":w,"height":h}).new_page(); log = []; errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    def mbz(r):
        u = r.request.url; log.append((time.time(), u)); out = lambda o: r.fulfill(json=o, headers={"Access-Control-Allow-Origin":"*"})
        if mode.get("off"): return r.abort()
        if mode.get("busy"): mode["busy"] -= 1; return r.fulfill(status=503, json={"error":"busy"}, headers={"Access-Control-Allow-Origin":"*"})
        q = u.split("query=")[-1].lower()
        if "/artist?" in u: return out(FX["artists"] if "snake" in q else {"artists":[]})
        if "/artist/" in u: return out(FX["artists"]["artists"][1])
        if "/recording?" in u: return out(FX["recordings"] if "snake" in q or "arid" in q else {"recordings":[]})
        if "/release?" in u: return out(FX["releases"])
        return out(FX["groups"] if "snake" in q or "artist=" in u or "arid" in q else {"release-groups":[]})
    def lbz(r):
        u = r.request.url; H = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type"}
        if r.request.method == "OPTIONS": return r.fulfill(status=200, headers=H)
        if mode.get("lb") == 401: return r.fulfill(status=401, json={"code":401}, headers=H)
        if "recording-search" in u: return r.fulfill(json=FX["secours"] if "snake" in u and not mode.get("off") == "tout" else [], headers=H)
        if "metadata/recording" in u: return r.fulfill(json=FX["details"], headers=H)
        if mode.get("lb") == 500: return r.fulfill(status=500, json={}, headers=H)
        if "stats/sitewide" in u: return r.fulfill(json=FX["titres" if "recordings" in u else "albums"], headers=H)
        ids = json.loads(r.request.post_data); k = "recording" if "recording_mbids" in ids else "artist"; pop = {t["recording_mbid"]: t["total_user_count"] for t in FX["top"]}
        return r.fulfill(json=[{k+"_mbid": i, "total_user_count": pop.get(i)} for i in ids[k+"_mbids"]], headers=H)
    pg.route("https://musicbrainz.org/**", mbz); pg.route("https://api.listenbrainz.org/**", lbz); pg.route("https://labs.api.listenbrainz.org/**", lbz); pg.route("https://coverartarchive.org/**", lambda r: r.fulfill(path="www/icons/icon-192.png") if os.path.exists("www/icons/icon-192.png") else r.abort())
    return pg, log, errs
def add(pg, name): pg.goto(U+"/#/sources"); pg.fill("#url", f"{U}/{name}/manifest.json"); pg.click("#install .btn"); pg.wait_for_function("location.hash==='#/'")
def ask(pg, q): pg.click(".nav-link[data-nav=search]"); pg.fill("#q", q)
done = "!document.querySelector('#res').innerText.includes('en cours')"
wide = "document.documentElement.scrollWidth<=innerWidth && document.querySelector('#main').scrollWidth<=document.querySelector('#main').clientWidth"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=sys.argv[1], args=["--autoplay-policy=no-user-gesture-required"])
    for w, h in ((390,844),(320,600),(820,1180),(1440,900)):
        print(f"-- {w} px"); pg, log, errs = page(b, w, h); add(pg, "cherche")
        pg.wait_for_selector("#t3 .card.artist"); pg.wait_for_selector("#t0 .card.playlist"); t = pg.inner_text("#main"); ok(all(x in t for x in ("Les titres de la semaine", "Playlists par genre", "Les albums de la semaine", "Les artistes de la semaine", "MusicBrainz")), "accueil rempli : tops et playlists")
        ok(pg.locator("#t0 .card").count()>=10 and pg.locator("#t2 .card").count()>=20 and pg.locator("#t1 .track").count()==24, "titres, albums et genres"); who = pg.eval_on_selector_all("#t1 .track-s", "e=>e.map(x=>x.textContent)"); ok(len(set(who))==len(who), "un titre par artiste"); ok(pg.evaluate(wide), "accueil sans débordement"); pg.screenshot(path=f"/tmp/cap/accueil-{w}.png"); pg.evaluate("document.querySelector('#t0').scrollIntoView()"); pg.wait_for_timeout(400); pg.screenshot(path=f"/tmp/cap/accueil2-{w}.png")
        pg.click("#t0 .card.playlist >> nth=0"); pg.wait_for_selector(".tracks .track"); ok("Rap français" in pg.inner_text(".head") and pg.locator(".tracks .track").count()>=15, "playlist par genre ouverte"); pg.screenshot(path=f"/tmp/cap/genre-{w}.png"); pg.click("[data-do=back]"); pg.wait_for_selector("#t1 .more"); pg.click("#t1 .more"); pg.wait_for_selector(".tracks .track >> nth=26"); ok(True, "top complet"); pg.click("[data-do=back]"); pg.wait_for_selector("#t1 .track")
        t = pg.inner_text("#main"); ok("Avec recherche" in t and "leurs titres" not in t and "ses titres se trouvent" in t, "accueil : renvoie vers la recherche")
        ask(pg, "dj snake"); pg.wait_for_selector("#res .track:has-text('Let Me Love You')"); pg.wait_for_function(done, timeout=20000); t = pg.inner_text("#res")
        ok(pg.inner_text("#res .row >> nth=0").startswith("Artistes"), "l'artiste exact passe en tête"); ok("Rien trouvé" not in t, "plus de « Rien trouvé »"); ok("Encore" in t and "Carte Blanche" in t, "albums affichés"); ok("DJ Shadow" not in t, "artiste hors sujet écarté")
        names = pg.eval_on_selector_all("#res .track-t", "e=>e.map(x=>x.textContent)"); ok(len(names)==6 and len(set(names))==6, f"titres sans doublon {names}"); ok(pg.locator("#res .track img").count()>=5, "pochettes"); src = pg.eval_on_selector_all("#res .card img, #res .track img", "e=>e.map(x=>(x.closest('.card')?'C':'T')+x.src)"); ok(src and all(("-500" in s)==(s[0]=="C") for s in src), "grandes pochettes nettes"); ok("Major Lazer, Major" not in t, "artiste cité une fois"); ok("MusicBrainz" in t, "source citée"); ok(pg.evaluate(wide), "aucun débordement")
        gaps = [y[0]-x[0] for x, y in zip(log, log[1:])]; ok(all(g>=1 for g in gaps), f"une requête par seconde au plus {[round(g,2) for g in gaps]}")
        pg.screenshot(path=f"/tmp/cap/base-{w}.png")
        pg.click("#res .card.artist:has-text('DJ Snake') >> nth=0"); pg.wait_for_selector(".tracks .track"); pg.wait_for_selector("#links .card"); t = pg.inner_text("#main"); ok("Albums et EP" in t and "Lean On" in t, "fiche artiste : titres et albums"); ok(pg.evaluate(wide), "fiche artiste sans débordement"); pg.screenshot(path=f"/tmp/cap/base-artiste-{w}.png")
        pg.click("#links .card:has-text('Encore')"); pg.wait_for_selector(".head .by"); ok(pg.locator(".tracks .track").count()>=4, "fiche album : liste des titres"); ok(pg.inner_text(".head .by")=="DJ Snake" and pg.locator(".head .by a").count()==1, "lien vers l'artiste"); pg.screenshot(path=f"/tmp/cap/base-album-{w}.png")
        pg.click(".tracks .track:has-text('Let Me Love You') .track-main"); pg.wait_for_function("document.body.classList.contains('is-playing')", timeout=12000); ok(pg.inner_text(".bar .p-title")=="Let Me Love You", "titre trouvé par la base, joué par l'add-on")
        ok(pg.evaluate("JSON.parse(localStorage['om.queue']).queue.length")>=4, "l'album est en file"); ok(not errs, f"aucune erreur {errs}")
    print("-- titre absent, add-on à liens seuls, sans add-on, pannes")
    pg, log, errs = page(b, 390, 844); add(pg, "cherche"); ask(pg, "dj snake"); pg.wait_for_function(done, timeout=20000); pg.click("#res .track:has-text('Lean On') .track-main"); pg.wait_for_selector("#toast:has-text('absent de tes add-ons')"); ok(True, "titre absent : dit clairement")
    pg, log, errs = page(b, 390, 844); add(pg, "liens"); home = pg.inner_text("#main"); ok("seulement des liens" in home and "Liens seuls" in home, "accueil : add-on à liens seuls expliqué"); pg.screenshot(path="/tmp/cap/base-liens-accueil.png")
    ask(pg, "dj snake"); pg.wait_for_function("document.querySelectorAll('#res .track').length>3"); pg.wait_for_function(done, timeout=20000); t = pg.inner_text("#res"); ok("depuis l'accueil" not in t and "seulement des liens" in t, "recherche : même explication, plus de contradiction"); pg.screenshot(path="/tmp/cap/base-liens.png")
    pg.click("#res .track-main >> nth=0"); pg.wait_for_selector("#toast:has-text('ne permettent pas de chercher')"); ok(True, "lecture impossible : raison donnée"); pg.wait_for_timeout(1800); ok(pg.evaluate("JSON.parse(localStorage['om.queue']).i")==0, "la file ne défile pas dans le vide")
    pg, log, errs = page(b, 390, 844); pg.goto(U+"/#/recherche/dj%20snake"); pg.wait_for_selector("#res .track"); pg.wait_for_function(done, timeout=20000); ok("ajoute un add-on" in pg.inner_text("#res"), "sans add-on : résultats et invitation"); pg.click("#res .track-main >> nth=0"); pg.wait_for_selector("#toast:has-text('aucun add-on installé')"); ok(True, "sans add-on : raison donnée")
    pg, log, errs = page(b, 390, 844); pg.goto(U); pg.wait_for_selector("#t1 .track"); ok("Bienvenue" in pg.inner_text("#main") and pg.locator("#t0 .card").count()>=10, "sans add-on : accueil rempli quand même"); pg.screenshot(path="/tmp/cap/accueil-sans.png")
    pg.click("#t1 .track-main >> nth=0"); pg.wait_for_selector("#toast:has-text('aucun add-on installé')"); ok(True, "top sans add-on : raison donnée"); pg.route("https://api.listenbrainz.org/**", lambda r: r.abort()); pg.reload(); pg.wait_for_selector("#t1 .track"); ok(True, "tops gardés sur l'appareil quand la base est coupée"); ok(not errs, f"aucune erreur {errs}")
    pg, log, errs = page(b, 390, 844, {"lb":500}); pg.goto(U); pg.wait_for_selector("text=Les tops de la semaine ne répondent pas", timeout=15000); ok(pg.locator("#t0 .card").count()>=10 and pg.locator("#main .card.ghost").count()==0, "tops en panne : playlists présentes, message clair")
    pg, log, errs = page(b, 390, 844, {"busy":1}); pg.goto(U+"/#/recherche/dj%20snake"); pg.wait_for_selector("#res .track", timeout=15000); ok(len(log)>=2, "base occupée (503) : nouvel essai réussi")
    pg, log, errs = page(b, 390, 844, {"lb":401}); pg.goto(U+"/#/recherche/dj%20snake"); pg.wait_for_selector("#res .track:has-text('Lean On')", timeout=15000); ok(True, "sans ListenBrainz : MusicBrainz suffit"); pg.wait_for_function(done, timeout=20000); pg.click("#res .card.artist >> nth=0"); pg.wait_for_selector(".tracks .track", timeout=15000); ok(True, "fiche artiste sans ListenBrainz")
    pg, log, errs = page(b, 390, 844, {"off":True}); add(pg, "cherche"); ask(pg, "dj snake"); pg.wait_for_selector("#res .card.artist", timeout=9000); ok(pg.locator("#res .track").count()>=4 and pg.locator("#res .card.artist:has-text('DJ Snake')").count()==1 and pg.locator("#res .card.album").count()==1, "MusicBrainz coupé : le secours donne titres, artiste et album"); pg.screenshot(path="/tmp/cap/base-secours.png"); pg.wait_for_selector("text=la liste est incomplète", timeout=30000); ok(True, "liste incomplète signalée")
    pg.click("#res .card.artist >> nth=0"); pg.wait_for_selector("#links .card", timeout=60000); ok(pg.locator("#links .card").count()==1, "fiche artiste par le secours"); pg.click(".track:has-text('Let Me Love You') .track-main"); pg.wait_for_function("document.body.classList.contains('is-playing')", timeout=12000); ok(not errs, f"lecture depuis le secours {errs}")
    pg, log, errs = page(b, 390, 844, {"off":True}); add(pg, "demo"); ask(pg, "deeper"); pg.wait_for_selector("#res .track"); ok(True, "base coupée : les add-ons répondent quand même"); pg.wait_for_selector("text=La base musicale ne répond pas", timeout=40000); ok(True, "base coupée : dit clairement")
    pg, log, errs = page(b, 390, 844); add(pg, "cherche"); ask(pg, "dj"); pg.wait_for_timeout(1000); pg.fill("#q","dj sn"); pg.wait_for_timeout(400); pg.fill("#q","dj snake"); pg.wait_for_selector("#res .card.artist"); pg.wait_for_function(done, timeout=20000); old=[u for _,u in log if "snake" not in u and "arid" not in u]; ok(len(old)<=2, f"recherches abandonnées non envoyées {len(old)}")
    pg.goto(U+"/#/fiche/mb-artist/31445b1e-96f3-4c7f-84ec-dd02e647e690"); pg.reload(); pg.wait_for_selector("h1:has-text('DJ Snake')"); ok(not errs, f"fiche ouverte directement {errs}")
    b.close()
print("échecs :", bad); sys.exit(bool(bad))
