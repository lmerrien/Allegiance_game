#!/usr/bin/env python3
"""Bake the Allegeance world map (no table/edge/lighting/pieces) into a WebP tile pyramid.
usage: bake_map.py <world.json> <render-bake.js.tpl> <outdir> [levels e.g. 5,10,20,40,80]
Tile (level L px/d, col i, row j) = pixels [i*512,(i+1)*512) x [j*512,(j+1)*512) of the (300*L)^2 px image, origin = world (0,0), y down.
Resumable: tiles already on disk are skipped. Needs: playwright (python), Pillow, google-chrome."""
import sys, os, json, math, io, time
from playwright.sync_api import sync_playwright
from PIL import Image
world, tpl, out = sys.argv[1:4]
levels = [int(x) for x in (sys.argv[4] if len(sys.argv) > 4 else '5,10,20,40,80').split(',')]
TILE, CH, M = 512, 4, 64
w = json.load(open(world)); WD = w['size'][0]
html = os.path.abspath(os.path.join(out, '_page.html'))
os.makedirs(out, exist_ok=True)
open(html, 'w').write('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:#fff}#b{position:absolute;left:0;top:0}</style><div id="b"></div><script>'
    + open(tpl).read().replace('__WORLD__', json.dumps(w, separators=(',', ':'))) + '</script>')
with sync_playwright() as p:
    br = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--disable-gpu'])
    pg = br.new_page()
    for L in levels:
        T = WD * L; n = math.ceil(T / TILE)
        os.makedirs(f'{out}/{L}', exist_ok=True)
        for cj in range(0, n, CH):
            for ci in range(0, n, CH):
                i1, j1 = min(ci + CH, n), min(cj + CH, n)
                if all(os.path.exists(f'{out}/{L}/{i}_{j}.webp') for i in range(ci, i1) for j in range(cj, j1)): continue
                x0, y0 = ci * TILE, cj * TILE; x1, y1 = min(i1 * TILE, T), min(j1 * TILE, T)
                wx0, wy0, ww, wh = x0 - M, y0 - M, x1 - x0 + 2 * M, y1 - y0 + 2 * M
                t0 = time.time()
                pg.set_viewport_size({'width': ww, 'height': wh})
                pg.goto(f'file://{html}?bake={L},{wx0},{wy0},{ww},{wh}')
                pg.wait_for_function("document.title==='ready'", timeout=300000)
                pg.wait_for_timeout(200)
                im = Image.open(io.BytesIO(pg.screenshot(clip={'x': 0, 'y': 0, 'width': ww, 'height': wh}))).convert('RGB')
                for j in range(cj, j1):
                    for i in range(ci, i1):
                        tx0, ty0 = i * TILE - wx0, j * TILE - wy0
                        tw, th = min(TILE, T - i * TILE), min(TILE, T - j * TILE)
                        im.crop((tx0, ty0, tx0 + tw, ty0 + th)).save(f'{out}/{L}/{i}_{j}.webp', 'WEBP', quality=82, method=4)
                print(L, ci, cj, f'{time.time()-t0:.1f}s', flush=True)
    br.close()
os.remove(html)
json.dump({'world': w.get('name'), 'size_d': WD, 'tile': TILE, 'levels': [{'px_per_d': L, 'px': WD * L, 'cols': math.ceil(WD * L / TILE)} for L in [5, 10, 20, 40, 80]],
           'format': 'webp', 'path': '{level}/{col}_{row}.webp', 'origin': 'world (0,0) top-left, y down', 'content': 'sheet only: no table, deckled edge, pins, lighting, shadows, pieces'}, open(f'{out}/manifest.json', 'w'), indent=1)
