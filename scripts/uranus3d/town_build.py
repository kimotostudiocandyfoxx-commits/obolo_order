"""
天王星の街 lab (client 2026-12-14, /lab/uranus-town): the painted pictures in design/style-ac/uranus-town/art/utown/ →
apps/web/public/lab/uranus-town (webp) and layout.json. The model painted a grey/white checkerboard where the background
should be transparent, so the shop fronts and the fountain are cut here: the checkerboard is the low-saturation, light
region connected to the picture's border (its two tones), removed with a soft 2 px edge. Run from the repo root.
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ART = 'design/style-ac/uranus-town/art/utown'
OUT = 'apps/web/public/lab/uranus-town'
WALK = '/lab/uranus-walk3d/'
os.makedirs(OUT, exist_ok=True)


def cut(name):
    im = Image.open(os.path.join(ART, name + '.jpg')).convert('RGB')
    px = np.asarray(im).astype(np.float32)
    mx, mn = px.max(2), px.min(2)
    sat = (mx - mn) / np.maximum(mx, 1)
    # the checker's two tones, read off the picture's border (they differ from picture to picture)
    edge = np.concatenate([px[:4].reshape(-1, 3), px[-4:].reshape(-1, 3), px[:, :4].reshape(-1, 3), px[:, -4:].reshape(-1, 3)])
    es = (edge.max(1) - edge.min(1)) / np.maximum(edge.max(1), 1)
    edge = edge[es < 0.1]
    lum = edge.mean(1)
    lo, hi = np.percentile(lum, 20), np.percentile(lum, 80)
    tones = [edge[lum <= (lo + hi) / 2].mean(0), edge[lum > (lo + hi) / 2].mean(0)]
    d = np.min([np.abs(px - t).max(2) for t in tones], axis=0)
    bg = (sat < 0.1) & (d < 20)
    bg = ndimage.binary_opening(bg, iterations=1)
    lab, n = ndimage.label(bg)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    out = np.isin(lab, list(border))
    # checker trapped inside (between balloons, under a sign): a sizeable region holding BOTH tones
    near0 = np.abs(px - tones[0]).max(2) < 20
    near1 = np.abs(px - tones[1]).max(2) < 20
    sizes = ndimage.sum(np.ones_like(bg), lab, range(1, n + 1))
    f0 = ndimage.sum(near0, lab, range(1, n + 1))
    f1 = ndimage.sum(near1, lab, range(1, n + 1))
    trapped = [k + 1 for k in range(n) if sizes[k] > 250 and f0[k] > 0.2 * sizes[k] and f1[k] > 0.2 * sizes[k]]
    out |= np.isin(lab, trapped)
    # close little islands of checker trapped between strokes near the edge
    out = ndimage.binary_closing(out, iterations=2) & bg | out
    a = (~out).astype(np.uint8) * 255
    al = Image.fromarray(a).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.1))
    rgba = im.copy()
    rgba.putalpha(al)
    # trim to the painted area
    arr = np.asarray(al)
    ys, xs = np.where(arr > 10)
    box = (max(0, xs.min() - 4), max(0, ys.min() - 4), min(im.width, xs.max() + 5), min(im.height, ys.max() + 5))
    return rgba.crop(box)


def save(im, name, q=86):
    im.save(os.path.join(OUT, name), 'WEBP', quality=q, method=6)


# where the shop's floor (door sill) is, as a fraction of the trimmed card's height from the top: the part below
# (rock island / steps) sinks under the street (measured by eye on the cut-outs)
SILL = {'a': 0.78, 'b': 0.94, 'c': 0.94, 'd': 0.93, 'e': 0.94, 'f': 0.8}
shops = []
for k in 'abcdef':
    im = cut(f'shop-{k}')
    save(im, f'shop-{k}.webp')
    shops.append({'src': f'shop-{k}.webp', 'aspect': round(im.width / im.height, 4), 'door': [0.38, 0.55, 0.24, 0.3], 'sill': SILL[k]})
f = cut('fountain')
save(f, 'fountain.webp')
inter = Image.open(os.path.join(ART, 'interior.jpg')).convert('RGB')
save(inter, 'interior.webp', 84)

walk = json.load(open('apps/web/public/lab/uranus-walk3d/layout.json'))
lay = {
    'sky': WALK + walk['sky'],
    'floor': WALK + walk['floor'],
    'haze': walk['haze'],
    'fountain': {'src': 'fountain.webp', 'aspect': round(f.width / f.height, 4), 'sill': 0.95},
    'lamp': {'src': WALK + walk['lamp']['src'], 'aspect': walk['lamp']['aspect']},
    'planter': {'src': WALK + walk['planter']['src'], 'aspect': walk['planter']['aspect']},
    'bunting': {'src': WALK + walk['bunting']['src'], 'aspect': walk['bunting']['aspect']},
    'shops': shops,
    'minis': walk['minis'],
    'clouds': walk['clouds'],
    'interior': {
        'src': 'interior.webp',
        'aspect': round(inter.width / inter.height, 4),
        # the shelves' top surfaces (x centre, y of the surface, width — fractions of the picture) and the table
        'slots': [{'x': x, 'y': y, 'w': 0.062} for y in (0.327, 0.396, 0.468) for x in (0.37, 0.53, 0.69)]
        + [{'x': 0.43, 'y': 0.574, 'w': 0.075}, {'x': 0.57, 'y': 0.574, 'w': 0.075}],
        # the maker's mini on the floor beside the counter (the counter itself is cut off on a phone)
        'keeper': {'x': 0.72, 'y': 0.87, 'h': 0.24},
    },
}
json.dump(lay, open(os.path.join(OUT, 'layout.json'), 'w'), ensure_ascii=False, indent=1)
print('ok', [s['aspect'] for s in shops])
