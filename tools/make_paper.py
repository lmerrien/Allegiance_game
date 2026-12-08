#!/usr/bin/env python3
"""Bake public/img/map-paper.jpg: the map's own land paper (same colour and filters as tools/render-bake.js.tpl at 40 px/d),
for the documents laid on the table. usage: make_paper.py [out.jpg]. Needs: playwright (python), Pillow."""
import sys, io, re, os
from playwright.sync_api import sync_playwright
from PIL import Image
W, H, S = 800, 1400, 40
tpl = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'render-bake.js.tpl'), encoding='utf-8').read()
NK = 3.1 / S
def filt(i):   # the filter exactly as the map defines it
    f = re.search(r'<filter id="%s".*?</filter>' % i, tpl, re.S).group(0)
    return re.sub(r'\$\{\(([\d.]+)\*NK\)\.toFixed\(6\)\}', lambda m: '%.6f' % (float(m.group(1)) * NK), f)
land = re.search(r"land:'(#[0-9A-Fa-f]{6})'", tpl).group(1)
def layer(i, op): return f'<rect width="{W}" height="{H}" filter="url(#{i})" opacity="{op}" style="mix-blend-mode:multiply"/>'
svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" style="display:block"><defs>'
       + ''.join(filt(i) for i in ('landblot', 'mott', 'fibre', 'fibre2', 'grain')) + '</defs>'
       + f'<rect width="{W}" height="{H}" fill="{land}"/>' + layer('landblot', .50) + layer('mott', .28) + layer('fibre', .11)
       + f'<g transform="rotate(90)"><rect x="0" y="{-W}" width="{H}" height="{W}" filter="url(#fibre2)" opacity="0.07" style="mix-blend-mode:multiply"/></g>'
       + layer('grain', .07) + '</svg>')
out = sys.argv[1] if len(sys.argv) > 1 else 'public/img/map-paper.jpg'
with sync_playwright() as p:
    br = p.chromium.launch(); pg = br.new_page(viewport={'width': W, 'height': H})
    pg.set_content('<style>body{margin:0}</style>' + svg); pg.wait_for_timeout(300)
    Image.open(io.BytesIO(pg.screenshot())).convert('RGB').save(out, quality=84, optimize=True)
    br.close()
print(out, os.path.getsize(out) // 1024, 'kB')
