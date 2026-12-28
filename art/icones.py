"""Convertit les logos SVG en PNG. Usage : python icones.py chemin/vers/chrome fichier.svg sortie.png:taille[:transparent] ..."""
import sys, pathlib
from playwright.sync_api import sync_playwright
chrome, svg, *outs = sys.argv[1:]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=chrome); pg = b.new_page()
    for o in outs:
        f, s, *t = o.split(":"); s = int(s); pg.set_viewport_size({"width": s, "height": s})
        pg.set_content(f'<style>body{{margin:0;background:transparent}}svg{{display:block;width:{s}px;height:{s}px}}</style>'+pathlib.Path(svg).read_text()); pathlib.Path(f).parent.mkdir(parents=True, exist_ok=True); pg.screenshot(path=f, omit_background=bool(t))
