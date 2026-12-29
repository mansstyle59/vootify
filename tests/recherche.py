"""Recherche dans les add-ons installés, de la saisie au son : python tests/recherche.py <chrome>   (serveur : node tests/serveur.mjs, à relancer entre deux essais)"""
import sys
from playwright.sync_api import sync_playwright
U = "http://localhost:8123"; bad = 0
def ok(c, name):
    global bad; print(("  ok  " if c else "ECHEC ")+name); bad += not c
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=sys.argv[1]); pg = b.new_context(viewport={"width":390,"height":844}).new_page(); calls = []; pg.on("request", lambda r: "/varie/catalog/" in r.url and calls.append(r.url))
    pg.goto(U+"/#/sources"); pg.fill("#url", U+"/varie/manifest.json"); pg.click("#install .btn"); pg.wait_for_function("location.hash==='#/'")
    pg.click(".nav-link[data-nav=search]"); pg.fill("#q","Alon"); pg.wait_for_selector("#res .track:has-text('Titre ancien')"); t = pg.inner_text("#res")
    ok("Titre mots" in t, "format court interrogé"); ok("Album genre" in t, "réglage obligatoire rempli"); s = [c for c in calls if "search=Alon" in c]; ok(len(s)==4, f"les 4 catalogues sont interrogés {len(s)}"); ok("Titre lent" not in t, "première réponse vide")
    pg.fill("#q","Alo"); pg.wait_for_timeout(900); pg.fill("#q","Alon"); pg.wait_for_selector("#res .track:has-text('Titre lent')"); ok(True, "réponse vide redemandée, pas gardée en mémoire")
    pg.click("#res .track:has-text('Titre mots') .track-main"); pg.wait_for_function("document.body.classList.contains('is-playing')", timeout=9000); ok(pg.inner_text(".bar .p-title")=="Titre mots", "titre trouvé puis joué")
    pg.fill("#q","zzzz"); pg.wait_for_selector("text=n'a renvoyé aucun titre"); ok("Écritures variées" in pg.inner_text("#res"), "add-on sans résultat nommé"); pg.screenshot(path="/tmp/cap/recherche.png")
    pg.fill("#q","panne"); pg.wait_for_selector("text=n'a pas répondu"); ok(True, "add-on en panne nommé")
    b.close()
print("échecs :", bad); sys.exit(bool(bad))
