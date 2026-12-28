"""Dessine les pochettes de l'add-on de démonstration. Usage : python covers.py chemin/vers/chrome"""
import sys, math, pathlib
from playwright.sync_api import sync_playwright
def rings(c, x, y, n=9, s=46): return "".join(f'<circle cx="{x}" cy="{y}" r="{(n-i)*s}" fill="{c[i%len(c)]}"/>' for i in range(n))
def waves(c): return "".join(f'<path d="M0 {120+i*62} C150 {40+i*62} 300 {220+i*62} 600 {90+i*62} V600 H0Z" fill="{k}"/>' for i, k in enumerate(c))
def bars(c): return "".join(f'<rect x="{i*50}" y="{300-120*abs(math.sin(i*.75+.6))-60}" width="38" height="{2*(120*abs(math.sin(i*.75+.6))+60)}" rx="19" fill="{c[i%len(c)]}"/>' for i in range(12))
def dunes(c): return f'<circle cx="430" cy="170" r="86" fill="{c[0]}"/>'+"".join(f'<path d="M0 {330+i*70} Q{160+i*90} {200+i*80} 600 {380+i*60} V600 H0Z" fill="{k}"/>' for i, k in enumerate(c[1:]))
A = {
 "jeu-video": ("#1b1147", bars(["#ff5d8f","#ffb03b","#36d6c3","#7a6bff"])), "dot-com": ("#0b3d4a", rings(["#0f5a66","#138a8a","#f4d35e","#ee964b"],600,600,12,58)),
 "clementi": ("#efe6d5", "".join(f'<rect x="{i*75}" y="0" width="73" height="600" fill="#fffaf0"/>' for i in range(8))+"".join(f'<rect x="{i*75-24}" y="0" width="48" height="370" fill="#1d2230"/>' for i in (1,2,4,5,6,8))),
 "se-poser": ("#22385f", waves(["#2f5486","#4478a8","#6ea3c4","#a4cbd9","#dbeaea","#f6efe2"])), "en-route": ("#d8432f", "".join(f'<path d="M{300-w} 600 L{300-w*.12} 210 H{300+w*.12} L{300+w} 600Z" fill="{k}"/>' for w,k in ((330,"#2a1a2e"),(26,"#ffd166")))+'<path d="M0 210 L140 90 L250 180 L390 60 L600 210Z" fill="#8d2436"/>'),
 "grands-espaces": ("#f3a55b", dunes(["#fff1c9","#d9703f","#a8433a","#5f2a3f"])), "tanner-helland": ("#123", rings(["#13213f","#25407a","#3f74c9","#8fc1ff"],300,300,10,44)), "aaron-dunn": ("#31402f", rings(["#31402f","#58724e","#94a972","#e6dfb8"],140,460,13,50)),
}
out = pathlib.Path(__file__).parent/"covers"; out.mkdir(exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=sys.argv[1]); pg = b.new_page(viewport={"width":600,"height":600})
    for n,(bg,body) in A.items():
        pg.set_content(f'<body style="margin:0"><svg width="600" height="600" viewBox="0 0 600 600" style="display:block"><rect width="600" height="600" fill="{bg}"/>{body}</svg>'); pg.screenshot(path=str(out/f"{n}.jpg"), type="jpeg", quality=88)
