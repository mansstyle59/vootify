"""Playlists personnelles, mix, genres, file d'attente, minuterie et import d'une liste : python tests/bibliotheque.py <chrome> <captures>   (serveur : node tests/serveur.mjs)"""
import sys, pathlib
from playwright.sync_api import sync_playwright
chrome, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True); U = "http://localhost:8123"; bad = []; n = 0
def ok(c, name):
    global n; n += 1; print(("  ok  " if c else "ECHEC ")+name); (c or bad.append(name))
WIDE = "[...document.querySelectorAll('.page *, .nav *, .bar *, .menu[open] *, .now:not([hidden]) *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.rail,.shelf,.chips,.sr')}).map(e=>e.className||e.tagName).slice(0,5)"
def playing(pg, title):
    try: pg.wait_for_function("t=>document.body.classList.contains('is-playing')&&document.querySelector('.bar .p-title').textContent===t", arg=title, timeout=9000); return True
    except Exception: return False
titles = lambda pg, s=".own .track-t": pg.evaluate("s=>[...document.querySelectorAll(s)].map(e=>e.textContent)", s)
def drag(pg, sel, a, b):
    x = pg.locator(sel).nth(a); x.scroll_into_view_if_needed(); p, q = x.bounding_box(), pg.locator(sel).nth(b).bounding_box()
    pg.mouse.move(p["x"]+20, p["y"]+20); pg.mouse.down(); pg.mouse.move(p["x"]+20, (p["y"]+q["y"])/2+20, steps=4); pg.mouse.move(q["x"]+20, q["y"]+22, steps=4); pg.mouse.up(); pg.wait_for_timeout(150)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome)
    for name, w, h, touch in (("telephone",390,844,True),("petit",320,568,True),("tablette",820,1180,True),("ordinateur",1440,900,False)):
        print("==", name); cx = b.new_context(viewport={"width":w,"height":h}, has_touch=touch, is_mobile=touch, locale="fr-FR"); [cx.route(u, lambda r: r.fulfill(json={}, headers={"Access-Control-Allow-Origin":"*"})) for u in ("https://musicbrainz.org/**","https://api.listenbrainz.org/**","https://labs.api.listenbrainz.org/**")]; cx.route("https://coverartarchive.org/**", lambda r: r.fulfill(path="www/icons/icon-192.png")); pg = cx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
        clean = lambda s: ok(not pg.evaluate(WIDE), f"{s} : rien ne déborde {pg.evaluate(WIDE) or ''}")
        shot = lambda s: (pg.wait_for_timeout(300), pg.screenshot(path=str(out/f"b-{name}-{s}.png")))
        pg.goto(U+"/#/sources"); pg.fill("#url", U+"/demo/manifest.json"); pg.click("#install .btn"); pg.wait_for_selector(".feature .btn"); pg.wait_for_selector(".card.artist"); clean("accueil"); shot("1-accueil")
        pg.click(".feature .btn"); pg.wait_for_function("document.body.classList.contains('is-playing')", timeout=9000); ok(True, "mise en avant : lecture directe")
        pg.click(".nav-link[data-nav=search]"); pg.wait_for_selector(".genre"); ok(pg.locator(".genre").count()==3, "genres proposés"); clean("genres"); shot("2-genres")
        pg.click(".genre:has-text('Énergie')"); pg.wait_for_selector(".track"); ok(titles(pg,".track-t")[:2]==["Crossroads","Defiance"], "titres du genre"); clean("catalogue"); ok(pg.inner_text(".chip[aria-current]")=="Énergie", "genre repéré")
        pg.click(".chip:has-text('Calme')"); pg.wait_for_selector(".track:has-text('Home')"); ok(True, "changement de genre")
        # créer depuis le menu d'un titre
        pg.click(".track:has-text('Home') .icon-btn"); pg.click("[data-do=mList]"); pg.click("[data-do=newList]"); clean("nom"); pg.fill("#pl-name","  "); pg.click(".name [type=submit]"); ok("nom" in pg.inner_text(".name .msg"), "nom vide refusé")
        pg.fill("#pl-name","Soir <b>d'été</b>"); pg.click(".name [type=submit]"); pg.wait_for_function("!document.querySelector('#menu').open")
        for t in ("Leaving Millie","Hidden Tears","Home"): pg.click(f".track:has-text('{t}') .icon-btn"); pg.click("[data-do=mList]"); pg.click("[data-do=toList]")
        ok("Déjà" in pg.inner_text("#toast"), "un titre n'est pas doublé")
        pg.click(".nav-link[data-nav=heart]"); pg.wait_for_selector(".card:has-text('Soir <b>')"); clean("bibliothèque"); shot("3-bibliotheque"); pg.click(".card:has-text('Soir')"); pg.wait_for_selector(".own .track")
        ok(titles(pg)==["Home","Leaving Millie","Hidden Tears"], "playlist remplie"); clean("playlist"); drag(pg,".own .grip",0,2); ok(titles(pg)==["Leaving Millie","Hidden Tears","Home"], f"titre déplacé {titles(pg)}")
        pg.locator(".own .grip").nth(1).focus(); pg.keyboard.press("ArrowUp"); ok(titles(pg)[0]=="Hidden Tears", "déplacé au clavier"); shot("4-playlist")
        pg.click(".own .track-main >> nth=0"); ok(playing(pg,"Hidden Tears"), "lecture dans le nouvel ordre"); pg.reload(); pg.wait_for_selector(".own .track"); ok(titles(pg)==["Hidden Tears","Leaving Millie","Home"], "ordre gardé après fermeture")
        pg.click(".own .track:has-text('Leaving') [data-do=trackMenu]"); shot("5-menu"); pg.click("[data-do=mOut]"); pg.wait_for_function("document.querySelectorAll('.own .track').length===2"); ok(True, "titre retiré")
        pg.click("[data-do=listMenu]"); pg.click("[data-do=listName]"); pg.fill("#pl-name","Nuit"); pg.keyboard.press("Enter"); pg.wait_for_selector("h1:has-text('Nuit')"); ok(True, "playlist renommée")
        # file d'attente
        pg.goto(U+"/#/fiche/playlist/omdemo%3Ap%3Ase-poser"); pg.wait_for_selector("[data-do=playSheet]"); pg.click("[data-do=playSheet]"); ok(playing(pg,"Leaving Millie"), "lecture")
        if w < 960: pg.click(".bar-x"); pg.click("[data-do=toggleQueue]")
        q = lambda: titles(pg,".queue .track-t")
        pg.wait_for_timeout(300); clean("file"); drag(pg,".queue .grip",0,2); ok(q()==["Hidden Tears","A Memory Away","Home","Familiar Roads"], f"file réordonnée {q()}"); shot("6-file")
        pg.click("[data-do=queueSave]"); pg.fill("#pl-name","File"); pg.click(".name [type=submit]"); pg.click("[data-do=queueClear]"); ok(q()==[], "file vidée, titre en cours gardé"); ok(playing(pg,"Leaving Millie"), "et toujours en lecture")
        ok(pg.evaluate("JSON.parse(localStorage['om.lists'])[0].tracks.length")==5, "file enregistrée en playlist")
        # minuterie
        if w < 960:
            pg.click("[data-do=nowMenu]"); pg.click("[data-do=mSleep]"); clean("minuterie"); shot("7-minuterie"); pg.click("[data-v='end']")
            pg.evaluate("import('./js/player.js').then(P=>{P.addLast({id:'omdemo:t:home',type:'track',title:'Home',artist:'Tanner Helland',ctx:null});P.seek(P.duration()-1.5)})"); pg.wait_for_timeout(3500); ok(not pg.evaluate("document.body.classList.contains('is-playing')"), "arrêt à la fin du titre"); ok(pg.inner_text(".now .p-title")=="Home", "titre suivant prêt")
            pg.evaluate("import('./js/player.js').then(P=>{P.play();P.setSleep(.03)})"); ok(playing(pg,"Home"), "reprise"); pg.wait_for_timeout(3000); ok(not pg.evaluate("document.body.classList.contains('is-playing')"), "arrêt après le délai")
            pg.go_back()
        else: pg.click(".bar-v [data-do=nowMenu]"); pg.click("[data-do=mSleep]"); clean("minuterie"); shot("7-minuterie"); pg.click("[data-v='30']"); pg.click(".bar-v [data-do=nowMenu]"); ok("30 min" in pg.inner_text("[data-do=mSleep]"), "minuterie sur ordinateur"); pg.click("[data-do=mClose]")
        # import d'une liste
        pg.goto(U+"/#/importer"); pg.wait_for_selector("#imp-text"); ok(pg.is_disabled("#imp [type=submit]"), "rien à importer au départ"); pg.fill("#imp-text","1. Tanner Helland - Deeper\nTanner Helland – Wild Waters\nn'importe quoi"); ok("2 titres" in pg.inner_text("#imp-n"), "texte reconnu"); clean("import"); shot("8-import")
        pg.set_input_files("#imp-file",[{"name":"Mes titres.csv","mimeType":"text/csv","buffer":'\ufeff"Track Name","Artist Name(s)","Album Name","Duration (ms)"\r\n"Defiance","Tanner Helland","X, ""Y""",165000\r\n"Home","Tanner Helland","",90000\r\n"Absent","Personne","",1000000\r\n'.encode()}]); pg.wait_for_function("document.querySelector('#imp-n').textContent.includes('3 titres')"); ok(pg.input_value("#imp-name")=="Mes titres", "fichier CSV lu")
        pg.click("#imp [type=submit]"); pg.wait_for_selector(".own .track"); pg.click("[data-do=playSheet]"); ok(playing(pg,"Defiance"), "titre de la liste trouvé dans l'add-on et lu")
        r = pg.evaluate("import('./js/library.js').then(L=>[L.parseList('#EXTM3U\\n#EXTINF:90,Tanner Helland - Home\\na.mp3'),L.parseList('Titre;Artiste\\nLa vie; Moi\\n'),L.parseList('')])"); ok(r[0][0]["duration"]==90 and r[1][0]["title"]=="La vie" and r[1][0]["artist"]=="Moi" and r[2]==[], "M3U, CSV français et vide")
        # mix
        pg.wait_for_timeout(5600); pg.evaluate("import('./js/player.js').then(P=>P.pause())"); pg.goto(U+"/#/"); pg.wait_for_selector(".card:has-text('Ton mix du jour')"); clean("accueil rempli"); shot("9-accueil"); pg.click(".card:has-text('Ton mix du jour')"); pg.wait_for_selector("h1:has-text('Ton mix')"); pg.wait_for_selector(".track"); a = titles(pg,".page .track-t"); ok(len(a)==len(set(a)), "mix sans doublon"); pg.reload(); pg.wait_for_selector("h1:has-text('Ton mix')"); pg.wait_for_selector(".track"); ok(len(a)>=6 and a==titles(pg,".page .track-t"), "mix stable dans la journée"); pg.click("[data-do=playSheet]"); pg.wait_for_function("document.body.classList.contains('is-playing')", timeout=15000); ok(True, "mix lu")
        pg.click(".nav-link[data-nav=heart]"); pg.click(".card:has-text('Nuit')"); pg.click("[data-do=listMenu]"); pg.click("[data-do=listOut]"); pg.click("[data-do=listOutYes]"); pg.wait_for_selector("h1:has-text('Bibliothèque')"); ok(pg.locator(".card:has-text('Nuit')").count()==0, "playlist supprimée")
        ok(not errs, f"aucune erreur {errs[:3] or ''}"); cx.close()
    b.close()
print(f"\n{n-len(bad)}/{n} vérifications réussies"); sys.exit(bool(bad))
