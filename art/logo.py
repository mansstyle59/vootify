"""Fabrique le logo O Music : l'anneau de TVO (couleurs relevées sur son icône) avec une clé de sol à la place du « play ».
Usage : python logo.py icone-tvo.png noto-music.woff2 dossier_de_sortie"""
import sys, math
from PIL import Image
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
src, font, out = sys.argv[1:4]
im = Image.open(src).convert("RGB"); CX, CY, RM = 511, 507, 312
N, R, W = 180, 146, 42  # repère 0..400
def p(r, a): return f"{200+r*math.cos(a):.2f} {200+r*math.sin(a):.2f}"
def col(a):
    px = [im.getpixel((round(CX+(RM+d)*math.cos(a)), round(CY+(RM+d)*math.sin(a)))) for d in (-20,-10,0,10,20)]
    return "#%02x%02x%02x" % tuple(sum(c[i] for c in px)//5 for i in range(3))
seg = []
for k in range(N):
    a, b = 2*math.pi*k/N, 2*math.pi*(k+1)/N + .012
    seg.append(f'<path d="M{p(R-W/2,a)}L{p(R+W/2,a)}A{R+W/2} {R+W/2} 0 0 1 {p(R+W/2,b)}L{p(R-W/2,b)}A{R-W/2} {R-W/2} 0 0 0 {p(R-W/2,a)}" fill="{col((a+b)/2)}"/>')
f = TTFont(font); gs = f.getGlyphSet(); g = gs[f.getBestCmap()[0x1D11E]]
bp = BoundsPen(gs); g.draw(bp); x0, y0, x1, y1 = bp.bounds; sp = SVGPathPen(gs, ntos=lambda v: f"{v:.0f}"); g.draw(sp)
H = 206; s = H/(y1-y0); tx, ty = 200-(x0+x1)/2*s, 200+(y0+y1)/2*s
clef = f'<path transform="translate({tx:.2f} {ty:.2f}) scale({s:.5f} {-s:.5f})" d="{sp.getCommands()}" fill="url(#c)" stroke="url(#c)" stroke-width="{6/s:.0f}" stroke-linejoin="round"/>'
grad = f'<linearGradient id="c" gradientUnits="userSpaceOnUse" x1="{x0:.0f}" y1="{y1:.0f}" x2="{x1:.0f}" y2="{y0:.0f}"><stop offset="0" stop-color="#1ffcff"/><stop offset=".45" stop-color="#00b4ff"/><stop offset="1" stop-color="#0a50ff"/></linearGradient>'
mark = "".join(seg) + clef
open(out+"/logo.svg", "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="30 30 340 340" role="img" aria-label="O Music"><defs>{grad}</defs>{mark}</svg>')
def icon(vb, extra=""): return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"><defs>{grad}<radialGradient id="b" cx=".5" cy=".48" r=".72"><stop offset="0" stop-color="#0a1c4a"/><stop offset="1" stop-color="#020817"/></radialGradient>'
    f'<filter id="g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>{extra}<g filter="url(#g)" opacity=".6">{mark}</g>{mark}</svg>')
bg = lambda v: f'<rect x="{v}" y="{v}" width="{400-2*v}" height="{400-2*v}" fill="url(#b)"/>'
open(out+"/icone.svg", "w").write(icon("-34 -34 468 468", bg(-34)))          # icône pleine, coins gérés par le système
open(out+"/icone-avant.svg", "w").write(icon("-130 -130 660 660"))            # avant-plan Android (zone sûre)
