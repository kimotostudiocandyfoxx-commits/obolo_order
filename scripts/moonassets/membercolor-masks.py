#!/usr/bin/env python3
"""Member-colour masks (design/spec/moon-core/MEMBER-COLOR.md): for each baked GLB texture, a soft 0..1 mask of the LAVENDER regions
(the part that takes the member colour), found by OKLCH colour segmentation. Cream body, gold trims, pink patches, blue glass stay out.
Writes apps/web/public/lab/moon/mc/<name>.mask.png (8-bit grey, same UV layout / size as the baked texture).
Usage: python3 -I scripts/moonassets/membercolor-masks.py [sofa sofa_b rocket_door]      needs numpy + Pillow.
Future assets: if the generation prompt keeps the member-colour parts one flat soft lavender and the rest cream, this script works unchanged."""
import json, struct, sys, io, os
import numpy as np
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MOON = os.path.join(ROOT, 'apps/web/public/lab/moon')
def s2l(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def lch(rgb):
    r, g, b = [s2l(rgb[..., i].astype(float)) for i in range(3)]
    l = np.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b); m = np.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b); s = np.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b)
    L = 0.2104542553*l + 0.7936177850*m - 0.0040720468*s
    a = 1.9779984951*l - 2.4285922050*m + 0.4505937099*s; bb = 0.0259040371*l + 0.7827717662*m - 0.8086757660*s
    return L, np.hypot(a, bb), np.degrees(np.arctan2(bb, a)) % 360
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def texture_of(glb):
    b = open(glb, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); off = 20 + n + 8
    bv = j['bufferViews'][j['images'][0]['bufferView']]
    return Image.open(io.BytesIO(b[off + bv.get('byteOffset', 0): off + bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
def lavender_mask(im):
    L, C, H = lch(np.array(im))
    d = ((H - 320 + 180) % 360) - 180                       # signed hue distance from 320 (OKLCH purple)
    hue = ss(-48, -30, d) * (1 - ss(52, 72, d))               # lavender .. mauve (285..25 deg); cream/gold (60..100) and blue glass (230..280) are out
    chroma = ss(0.022, 0.045, C)                               # greys / creams have no chroma
    light = 1 - ss(0.88, 0.95, L)                              # near-white highlights stay
    pink = ss(0.075, 0.095, C) * ss(0.66, 0.74, L) * (1 - ss(0, 12, np.abs(((H - 352 + 180) % 360) - 180)))  # the saturated pink patches stay (fixed palette)
    return hue * chroma * light * (1 - pink)
if __name__ == '__main__':
    names = sys.argv[1:] or ['sofa', 'sofa_b', 'rocket_door']
    os.makedirs(os.path.join(MOON, 'mc'), exist_ok=True)
    for n in names:
        m = lavender_mask(texture_of(os.path.join(MOON, n + '.glb')))
        Image.fromarray((m * 255 + 0.5).astype(np.uint8), 'L').save(os.path.join(MOON, 'mc', n + '.mask.png'), optimize=True)
        print(n, 'coverage %.3f' % m.mean())
