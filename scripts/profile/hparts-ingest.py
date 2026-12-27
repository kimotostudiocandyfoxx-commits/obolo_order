#!/usr/bin/env python3
"""P1: extract raw model heads -> parts/<id>.webp + catalog entry.  usage: hparts-ingest.py id[:asym] ...   (free)
slot by prefix: hair-* hair, beard-* beard, cover-* cover; hidesHair default true (headband / skullcap: false, see HAIR_SHOWS); all P1 parts are contourOnly (baked in puffy*/ only)."""
import sys, json, subprocess, os
HP = 'design/concepts/moon/human-parts'; PA = 'design/concepts/moon/profile-art'
HAIR_SHOWS = {'cover-skullcap', 'cover-headband'}
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
def srgb2lin(c): c = c / 255.0; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def chroma_ok(rgb):
    r, g, b = [srgb2lin(rgb[..., i]) for i in range(3)]
    l = np.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); m = np.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); s_ = np.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s_; bb = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s_
    return np.hypot(a, bb)
def strip_skin_shadow(path, e):
    """covers are drawn in neutral grey: any clearly coloured (skin-shadow) pixel of the cut is skin the model shaded under the brim -> alpha 0 (smooth), stray specks removed"""
    im = np.asarray(Image.open(path).convert('RGBA')).copy(); C = chroma_ok(im[..., :3].astype(float)); a = im[..., 3].astype(float) / 255
    k = np.clip((C - 0.040) / 0.015, 0, 1); k = k * k * (3 - 2 * k); core = ndi.binary_erosion(a > 0.9, iterations=10)
    k[ndi.binary_dilation(core, iterations=1)] = 0                       # never inside the solid body of the cloth
    n = int(((k > 0.5) & (a > 0.5)).sum()); a2 = a * (1 - k)
    m = ndi.binary_opening(a2 > 0.5, iterations=1); lab, nl = ndi.label(m)
    if nl: sz = ndi.sum(m, lab, range(1, nl + 1)); keep = np.isin(lab, [i + 1 for i, v in enumerate(sz) if v >= 300]); a2 = a2 * ndi.binary_dilation(keep, iterations=2)
    im[..., 3] = (a2 * 255).round().astype(np.uint8); Image.fromarray(im, 'RGBA').save(path, quality=88, alpha_quality=92, method=6)
    import os; e['gates']['webpKB'] = round(os.path.getsize(path) / 1024, 1); return n
cat = json.load(open(f'{HP}/catalog.json'))
for arg in sys.argv[1:]:
    pid, _, asym = arg.partition(':')
    r = subprocess.run(['python3', 'scripts/profile/hparts-extract.py', pid, f'{PA}/hparts-{pid}.webp', f'{HP}/base.webp', f'{HP}/parts', '--sym', '0' if asym else '1'], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip().startswith('{'): print(pid, 'EXTRACT FAILED', r.stdout[-300:], r.stderr[-300:]); continue
    m = json.loads(r.stdout.strip().splitlines()[-1])
    if 'error' in m: print(pid, m); continue
    slot = 'hair' if pid.startswith('hair-') else 'beard' if pid.startswith('beard-') else 'cover'
    e = {'slot': slot, 'offset': m['offset'], 'size': m['size'], 'file': f'{pid}.webp', 'gates': m['gates'], 'sym': m['sym'], 'p1': True}
    if slot == 'cover': e['hidesHair'] = pid not in HAIR_SHOWS
    if slot == 'cover': e['gates']['shadowSkinPx'] = strip_skin_shadow(f'{HP}/parts/{pid}.webp', e)
    cat['parts'][pid] = e
    os.remove(f'{HP}/parts/{pid}.png')
    print(pid, json.dumps(m['gates']))
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1)
