#!/usr/bin/env python3
"""Export 金星のショー's shared pictures (design/cast/venus-show, painted by the UI art workflow from
design/venus-show-art-queue.json) to apps/web/public/planets/venus-show as webp (client 2026-12-07).

  - backdrops (the skies, the mode cards): the painted jpg as it is (a card 960 px wide)
  - cut-outs: the cut png trimmed to what is drawn (a cloud strip keeps its full width so it still repeats sideways)
  - the radio: its magenta screen and green dial window made see-through (the show's picture and the dial's face are drawn
    behind it) and where they are measured — written to venus-show/radio.json (VenusShow.tsx reads it; RADIO_BOX in
    lib/player/venusShow.ts carries the same numbers as the fallback)

  python3 scripts/show-modes/venus-show-export.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/venus-show'
OUT = 'apps/web/public/planets/venus-show'
FLAT = ['dial-sky', 'dial-sky-wide', 'surf-sky', 'surf-sky-wide', 'card-dial', 'card-surf']
STRIPS = ['cloud-front', 'cloud-mid']
# the design picked of two painted (the rose-and-gold radio suits Venus's sunset; the clean board reads best from behind)
PICK = {'radio-b': 'radio', 'board-b': 'board'}
SKIP = {'radio-a', 'board-a'}
MAX = {'puff': 900, 'wave': 1300, 'isle': 560, 'balloon': 560, 'board': 900, 'radio': 1100, 'cloud': 1536}


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def trim(im: Image.Image, keep_width=False) -> Image.Image:
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 12)
    if not len(xs):
        return im
    pad = 4
    l, r = (0, im.width) if keep_width else (max(0, xs.min() - pad), min(im.width, xs.max() + 1 + pad))
    return im.crop((l, max(0, ys.min() - pad), r, min(im.height, ys.max() + 1 + pad)))


def save(im: Image.Image, name: str, q: int = 82):
    im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=q, method=6)


def radio(png: str) -> tuple[Image.Image, dict]:
    """the radio with its screen (magenta) and dial window (green) see-through, and where they are"""
    im = Image.open(png).convert('RGBA')
    jpg = np.asarray(Image.open(png.replace('.png', '.jpg')).convert('RGB')).astype(np.int16)
    a = np.asarray(im).astype(np.int16)
    r, g, b = jpg[..., 0], jpg[..., 1], jpg[..., 2]
    mag = (np.minimum(r, b) - g) > 110
    grn = (g - np.maximum(r, b)) > 110

    def box(m):
        cols = m.sum(axis=0)
        rows = m.sum(axis=1)
        xs = np.where(cols > cols.max() * 0.3)[0]
        ys = np.where(rows > rows.max() * 0.3)[0]
        return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1

    sx0, sy0, sx1, sy1 = box(mag)
    gx0, gy0, gx1, gy1 = box(grn)
    # the keyed areas grown by a couple of pixels (their soft rims too) go fully clear; the rest keeps the cut's alpha
    hole = Image.fromarray(((mag | grn) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))
    hole = np.asarray(hole) > 0
    out = a.copy()
    out[..., 3] = np.where(hole, 0, out[..., 3])
    # a pink / green fringe just outside the holes: pulled to the frame's own gold
    ring = (np.asarray(Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0) & ~hole
    rr, gg, bb = out[..., 0], out[..., 1], out[..., 2]
    pink = ring & ((np.minimum(rr, bb) - gg) > 40)
    green = ring & ((gg - np.maximum(rr, bb)) > 30)
    for m in (pink, green):
        out[..., 0] = np.where(m, 214, out[..., 0])
        out[..., 1] = np.where(m, 168, out[..., 1])
        out[..., 2] = np.where(m, 96, out[..., 2])
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')
    # trim to what is drawn, then measure in the trimmed picture's fractions
    al = np.asarray(img)[..., 3]
    ys, xs = np.where((al > 12) | hole)
    l, t, rgt, btm = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    img = img.crop((l, t, rgt, btm))
    W, H = img.size
    info = {
        'screen': [round((sx0 - l) / W, 4), round((sy0 - t) / H, 4), round((sx1 - sx0) / W, 4), round((sy1 - sy0) / H, 4)],
        'dial': [round(((gx0 + gx1) / 2 - l) / W, 4), round(((gy0 + gy1) / 2 - t) / H, 4), round(max(gx1 - gx0, gy1 - gy0) / 2 / W, 4)],
        'aspect': round(W / H, 4),
    }
    return img, info


def main():
    os.makedirs(OUT, exist_ok=True)
    names = sorted({f[:-4] for f in os.listdir(SRC) if f.endswith('.jpg')} - SKIP)
    for n in names:
        name = PICK.get(n, n)
        if n in FLAT:
            im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
            save(fit(im, 960) if n.startswith('card') else im, name, 80)
            continue
        png = os.path.join(SRC, f'{n}.png')
        if not os.path.exists(png):
            print('no cut-out:', n)
            continue
        if name == 'radio':
            img, info = radio(png)
            save(fit(img, MAX['radio']), name, 86)
            json.dump(info, open(os.path.join(OUT, 'radio.json'), 'w'))
            print('radio', info)
            continue
        im = trim(Image.open(png).convert('RGBA'), keep_width=n in STRIPS)
        save(fit(im, MAX.get(name.split('-')[0], 1200)), name)
    print('ok', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
