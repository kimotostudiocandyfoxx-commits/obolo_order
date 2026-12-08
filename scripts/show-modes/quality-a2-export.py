#!/usr/bin/env python3
"""Export the quality-A2 pictures (design/cast/quality-a2/*.png, cut out by the paint workflow) into the app:

  - jupiter-plane-side / -rear → public/planets/jupiter/show/plane-side.webp / plane-rear.webp (square, 640: the show
    draws the plane in a square and puts your figure in at the measured seat, SEATS in components/player/jupiterDraw.ts)
  - neptune-sub-side → public/planets/neptune-show/sub.webp, its magenta window made see-through and measured into
    neptune-show/boxes.json ("sub": window centre x, y and radius as fractions, and the aspect)
  - mercury-boat-side → public/planets/mercury-ship/hop-boat.webp (your boat in 島めぐり)
  - jupiter-gift → public/planets/jupiter/show/gift.webp (the party's surprise box)
  - uranus-walker-a…d → public/planets/uranus-walk/walker-a…d.webp (passers-by on the street)

  python3 scripts/show-modes/quality-a2-export.py
"""
import json
import os

import numpy as np
from PIL import Image

SRC = 'design/cast/quality-a2'
PUB = 'apps/web/public/planets'


def load(name):
    p = os.path.join(SRC, f'{name}.png')
    if not os.path.exists(p):
        print('missing', p)
        return None
    return Image.open(p).convert('RGBA')


def trim(im, pad=4):
    a = np.array(im)[:, :, 3]
    ys, xs = np.where(a > 12)
    if not len(xs):
        return im
    x0, x1, y0, y1 = max(0, xs.min() - pad), min(im.width, xs.max() + 1 + pad), max(0, ys.min() - pad), min(im.height, ys.max() + 1 + pad)
    return im.crop((x0, y0, x1, y1))


def fit(im, w=None, h=None):
    k = min((w or 1e9) / im.width, (h or 1e9) / im.height, 1.0)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def square(im, size):
    s = max(im.width, im.height)
    c = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    c.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    return c.resize((size, size), Image.LANCZOS)


def save(im, path, q=90):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=6)
    print('wrote', path, im.size)


for name, out in [('jupiter-plane-side', 'plane-side'), ('jupiter-plane-rear', 'plane-rear')]:
    im = load(name)
    if im:
        save(square(trim(im, 2), 640), f'{PUB}/jupiter/show/{out}.webp')

im = load('neptune-sub-side')
if im:
    # the magenta window: pure-ish magenta pixels (the cut-out may have left it opaque) → see-through, measured
    a = np.array(im).astype(np.int32)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    mag = (r > 170) & (b > 150) & (g < 110) & (np.abs(r - b) < 90)
    ys, xs = np.where(mag)
    a[mag, 3] = 0
    im2 = Image.fromarray(a.astype(np.uint8), 'RGBA')
    # trim by the opaque hull (the window hole stays inside)
    al = np.array(im2)[:, :, 3]
    oy, ox = np.where(al > 12)
    l, t, rr, bb = ox.min(), oy.min(), ox.max() + 1, oy.max() + 1
    im2 = im2.crop((l, t, rr, bb))
    W, H = im2.size
    k = min(1.0, 723 / W)
    im3 = im2.resize((round(W * k), round(H * k)), Image.LANCZOS)
    save(im3, f'{PUB}/neptune-show/sub.webp')
    bp = f'{PUB}/neptune-show/boxes.json'
    boxes = json.load(open(bp))
    if len(xs):
        x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
        boxes['sub'] = {'window': [round(((x0 + x1) / 2 - l) / W, 4), round(((y0 + y1) / 2 - t) / H, 4), round(max(x1 - x0, y1 - y0) / 2 / W, 4)], 'aspect': round(W / H, 4)}
        json.dump(boxes, open(bp, 'w'))
        print('sub window', boxes['sub'])
    else:
        print('!! no magenta window found')

im = load('mercury-boat-side')
if im:
    save(fit(trim(im), 520, 520), f'{PUB}/mercury-ship/hop-boat.webp')

im = load('jupiter-gift')
if im:
    save(fit(trim(im), 560, 560), f'{PUB}/jupiter/show/gift.webp')

for k in 'abcd':
    im = load(f'uranus-walker-{k}')
    if im:
        save(fit(trim(im), h=420), f'{PUB}/uranus-walk/walker-{k}.webp')
