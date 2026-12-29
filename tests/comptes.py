"""Essai de l'import Spotify avec un faux Spotify (aucun vrai compte) : python tests/comptes.py chemin/vers/chrome dossier_captures   (serveur : node tests/serveur.mjs)"""
import sys, json, pathlib, re, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
chrome, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); U = "http://localhost:8123"; A = "https://api.spotify.com/v1"
bad = []; n = 0
def ok(c, name):
    global n; n += 1; print(("  ok  " if c else "ECHEC ")+name); (c or bad.append(name))
def tr(i, name, artist="Tanner Helland", ms=90000, **k): return {"id": i, "type": "track", "name": name, "artists": [{"name": artist}], "album": {"name": "Album"}, "duration_ms": ms, **k}
P1 = [tr("t1","Home"), tr("t2","Hidden Tears - Remastered 2011",ms=106400), tr("t3","Titre absent partout"), tr("t4","Home - Live"), tr("t5","Home","Quelqu'un d'autre"), tr("t6","Lost Islands (feat. Personne)",ms=94000)]
class Fake:
    def __init__(s): s.calls = []; s.status = 200; s.expired = False; s.limited = True; s.deny = False
    def handle(s, route):
        r = route.request; u = urlparse(r.url); q = parse_qs(u.query); H = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,content-type", "Access-Control-Expose-Headers": "Retry-After"}
        js = lambda o, st=200, **h: route.fulfill(status=st, headers={**H, **h, "Content-Type": "application/json"}, body=json.dumps(o))
        if r.method == "OPTIONS": return route.fulfill(status=204, headers=H)
        s.calls.append((u.path, q, r.post_data, r.headers.get("authorization")))
        if u.path == "/authorize":
            s.auth = q; back = q["redirect_uri"][0]
            return route.fulfill(status=302, headers={"Location": back+("?error=access_denied" if s.deny else "?code=CODE")+"&state="+q["state"][0]})
        if u.path == "/api/token":
            b = parse_qs(r.post_data)
            if b["grant_type"] == ["refresh_token"] and s.expired: return js({"error": "invalid_grant"}, 400)
            return js({"access_token": "ACCES", "refresh_token": "RENOUV", "expires_in": 3600})
        if s.status != 200: return js({}, s.status)
        p = u.path[3:]
        if p == "/me": return js({"id": "denis", "display_name": "Moi <b>"})
        if p == "/me/playlists":
            if "offset" not in q: return js({"items": [{"id": "p1", "name": "Ma route", "owner": {"id": "denis"}, "items": {"total": 6}}, {"id": "px", "name": "D'un autre", "owner": {"id": "x"}}, None], "next": A+"/me/playlists?limit=50&offset=50"})
            return js({"items": [{"id": "p2", "name": "Vide", "owner": {"id": "denis"}}], "next": None})
        if p == "/playlists/p1/items":
            if s.limited: s.limited = False; return js({}, 429, **{"Retry-After": "1"})
            if "offset" not in q: return js({"items": [{"item": x} for x in P1[:3]] + [{"item": None}, {"item": {**tr("e","Episode"), "type": "episode"}}], "next": A+"/playlists/p1/items?offset=50"})
            return js({"items": [{"track": x} for x in P1[3:]], "next": None})
        if p == "/playlists/p2/items": return js({"items": [], "next": None})
        if p == "/me/tracks": return js({"items": [{"track": tr("t7","Deeper",ms=258000)}], "next": None})
        if p == "/me/albums": return js({"items": [{"album": {"id": "a1", "name": "Mon album", "artists": [{"name": "Tanner Helland"}], "tracks": {"items": [tr("t8","Defiance",ms=165000)], "next": None}}}], "next": None})
        return js({}, 404)
WIDE = "[...document.querySelectorAll('.page *, .nav *, .bar *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+1&&!e.closest('.rail,.shelf,.chips,.sr')}).map(e=>e.className||e.tagName).slice(0,5)"
def playing(pg, title):
    try: pg.wait_for_function("t=>document.body.classList.contains('is-playing')&&document.querySelector('.bar .p-title').textContent===t", arg=title, timeout=15000); return True
    except Exception: return False
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome)
    for name, w, h, touch in (("telephone",390,844,True),("petit",320,568,True),("ordinateur",1440,900,False)):
        print("==", name); f = Fake(); cx = b.new_context(viewport={"width":w,"height":h}, has_touch=touch, is_mobile=touch, device_scale_factor=2 if touch else 1, locale="fr-FR"); [cx.route(u, lambda r: r.fulfill(json={}, headers={"Access-Control-Allow-Origin":"*"})) for u in ("https://musicbrainz.org/**","https://api.listenbrainz.org/**","https://labs.api.listenbrainz.org/**")]; cx.route("https://coverartarchive.org/**", lambda r: r.fulfill(path="www/icons/icon-192.png")); pg = cx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); cx.route(re.compile(r"https://(accounts|api)\.spotify\.com/.*"), f.handle)
        clean = lambda s: ok(not pg.evaluate(WIDE), f"{s} : rien ne déborde {pg.evaluate(WIDE) or ''}")
        shot = lambda s: (pg.wait_for_timeout(300), pg.screenshot(path=str(out/f"c-{name}-{s}.png"), full_page=False))
        pg.goto(U+"/#/sources"); pg.fill("#url", U+"/demo/manifest.json"); pg.click("#install .btn"); pg.wait_for_selector(".card.album"); pg.click(".nav-link[data-nav=sources]"); pg.wait_for_selector("#sp-id"); clean("réglage"); pg.locator(".setup").scroll_into_view_if_needed(); shot("1-reglage")
        pg.fill("#sp-client","abc"); pg.click("#sp-id .btn"); ok("32" in pg.inner_text("#sp-msg"), "identifiant faux refusé")
        f.deny = True; pg.fill("#sp-client","0123456789abcdef0123456789abcdef"); pg.click("#sp-id .btn"); pg.wait_for_function("(document.querySelector('#sp-msg')||{}).textContent?.includes('refusé')"); ok("code" not in pg.url and "error" not in pg.url, "refus expliqué, adresse nettoyée")
        f.deny = False; pg.click("[data-do=spLogin]"); pg.wait_for_selector("[data-do=spSync]:not([disabled])", timeout=15000); pg.wait_for_selector("text=2 playlists et 1 album")
        ok(f.auth["code_challenge_method"]==["S256"] and "client_secret" not in str(f.calls), "connexion PKCE, sans secret"); ok("?" not in pg.url, "code retiré de l'adresse")
        ok(all(c[3]=="Bearer ACCES" for c in f.calls if c[0].startswith("/v1")), "jeton envoyé seulement à l'API"); ok(not any("/px/" in c[0] for c in f.calls), "playlist d'un autre non lue"); ok("1 playlist d'autres" in pg.inner_text(".page"), "et signalée"); ok("Moi <b>" in pg.inner_text(".account"), "nom affiché sans danger"); clean("compte"); pg.locator(".account").scroll_into_view_if_needed(); shot("2-compte")
        pg.click(".nav-link[data-nav=home]"); pg.wait_for_selector("text=Importé de Spotify"); clean("accueil"); shot("3-accueil"); pg.click(".card:has-text('Ma route')"); pg.wait_for_selector(".head .btn"); ok(pg.locator(".track").count()==6, "6 titres, sans épisode ni titre retiré"); ok(pg.get_attribute(".sp","href")=="https://open.spotify.com/playlist/p1", "lien vers l'original")
        clean("fiche"); pg.click("[data-do=playSheet]"); ok(playing(pg,"Home"), "titre importé lu par l'add-on"); shot("4-fiche")
        nx = ".bar-m [data-do=next]" if touch else ".bar-c [data-do=next]"
        pg.click(nx); ok(playing(pg,"Hidden Tears - Remastered 2011"), "version remasterisée reconnue")
        pg.click(nx); ok(playing(pg,"Lost Islands (feat. Personne)"), "titre absent, version live et autre artiste passés, sans jouer un mauvais morceau")
        pg.wait_for_timeout(700); pg.reload(); pg.wait_for_selector(".track"); ok(pg.locator(".track .cover img").count()>=3, "pochettes de l'add-on gardées")
        pg.click(".track .icon-btn >> nth=0"); ok(pg.locator("#menu a[href='https://open.spotify.com/track/t1']").count()==1, "lien du titre"); pg.click("[data-do=mLike]")
        pg.evaluate("const t=JSON.parse(localStorage['om.spotify.tokens']);t.until=0;localStorage['om.spotify.tokens']=JSON.stringify(t)"); f.expired = True; pg.click(".nav-link[data-nav=sources]"); pg.click("[data-do=spSync]"); pg.wait_for_function("(document.querySelector('#sp-msg')||{}).textContent?.includes('expiré')"); ok(pg.locator("[data-do=spLogin]").count()==1, "connexion expirée : on propose de se reconnecter"); ok("2 playlists" in pg.inner_text(".account"), "l'import reste")
        f.expired = False; f.status = 403; pg.click("[data-do=spLogin]"); pg.wait_for_function("(document.querySelector('#sp-msg')||{}).textContent?.includes('User Management')", timeout=15000); ok(True, "compte non autorisé expliqué")
        pg.click("[data-do=spOut]"); pg.click("[data-do=spOutYes]"); pg.wait_for_selector("[data-do=spLogin]"); pg.wait_for_timeout(300)
        left = pg.evaluate("(async()=>{const d=await new Promise(r=>{const q=indexedDB.open('omusic',1);q.onsuccess=()=>r(q.result)});const v=await new Promise(r=>{const q=d.transaction('comptes').objectStore('comptes').getAll();q.onsuccess=()=>r(q.result.length)});return v+' '+Object.entries(localStorage).filter(([k,x])=>k!=='om.spotify.id'&&/spotify:|ACCES|RENOUV/.test(x)).map(x=>x[0])})()"); ok(left=="0 ", f"déconnexion : tout est effacé ({left})"); ok(not pg.is_visible(".bar"), "lecteur vidé")
        pg.click("text=Confidentialité"); pg.wait_for_selector(".prose"); clean("confidentialité"); shot("5-confidentialite"); ok(not errs, f"aucune erreur {errs[:3] or ''}"); cx.close()
    b.close()
print(f"\n{n-len(bad)}/{n} vérifications réussies"); sys.exit(bool(bad))
