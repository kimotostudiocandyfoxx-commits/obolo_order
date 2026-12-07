#!/usr/bin/env python3
"""Export 冥王星のショー's shared pictures (design/cast/pluto-show, painted by the UI art workflow from
design/pluto-show-art-queue.json) to apps/web/public/planets/pluto-show as webp (client 2026-12-07).

  - backdrops (the starry sky, the aurora snowfield, the mode cards): the painted jpg as it is (a card 960 px wide)
  - cut-outs: the cut png trimmed to what is drawn
  - the open book: its two magenta pages made see-through (the paper and the words go behind them) and where they are
  - the closed book / the lantern post: their magenta cover made see-through (the book's own cover goes behind it) and where
  - the sled: where a rider sits (SLED_BACK_TOP: the backrest's top, measured by eye on the painted sled)
  The measured boxes go to pluto-show/boxes.json (PlutoShow.tsx reads it; PLUTO_BOXES in lib/player/plutoShow.ts carries
  the same numbers as the fallback).

  python3 scripts/show-modes/pluto-show-export.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/pluto-show'
OUT = 'apps/web/public/planets/pluto-show'
FLAT = ['sky', 'sky-wide', 'aurora', 'aurora-wide', 'card-meteor', 'card-sled']
MAX = {'book-open': 1200, 'book-closed': 640, 'post': 760, 'sled': 720, 'pine': 640, 'drift': 520, 'snowman': 520, 'star': 400}
# where the rider's hips go on the sled, as a share of the trimmed sled's height (the backrest's top edge)
SLED_BACK_TOP = 0.54


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def trim(im: Image.Image, extra=None) -> tuple[Image.Image, tuple[int, int]]:
    a = np.asarray(im)[..., 3] > 12
    if extra is not None:
        a = a | extra
    ys, xs = np.where(a)
    if not len(xs):
        return im, (0, 0)
    pad = 4
    l, r = max(0, xs.min() - pad), min(im.width, xs.max() + 1 + pad)
    t = max(0, ys.min() - pad)
    return im.crop((l, t, r, min(im.height, ys.max() + 1 + pad))), (l, t)


def save(im: Image.Image, name: str, q: int = 84):
    im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=q, method=6)


def magenta(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (np.minimum(r, b) - g) > 100


def box(m: np.ndarray):
    cols = m.sum(axis=0)
    rows = m.sum(axis=1)
    xs = np.where(cols > cols.max() * 0.3)[0]
    ys = np.where(rows > rows.max() * 0.3)[0]
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def holed(png: str, fringe=(236, 214, 160)):
    """the cut-out with its magenta made fully clear (grown a little), a pink fringe pulled to a warm gold rim"""
    im = Image.open(png).convert('RGBA')
    jpg = np.asarray(Image.open(png.replace('.png', '.jpg')).convert('RGB')).astype(np.int16)
    mag = magenta(jpg)
    hole = np.asarray(Image.fromarray((mag * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    out = np.asarray(im).astype(np.int16).copy()
    out[..., 3] = np.where(hole, 0, out[..., 3])
    ring = (np.asarray(Image.fromarray((hole * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9))) > 0) & ~hole
    rr, gg, bb = out[..., 0], out[..., 1], out[..., 2]
    pink = ring & ((np.minimum(rr, bb) - gg) > 40)
    for c in range(3):
        out[..., c] = np.where(pink, fringe[c], out[..., c])
    return Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA'), mag, hole


def frac(x0, y0, x1, y1, l, t, W, H):
    return [round((x0 - l) / W, 4), round((y0 - t) / H, 4), round((x1 - x0) / W, 4), round((y1 - y0) / H, 4)]


def main():
    os.makedirs(OUT, exist_ok=True)
    boxes = {}
    for n in FLAT:
        im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        save(fit(im, 960) if n.startswith('card') else im, n, 80)
    for n in ['book-open', 'book-closed', 'post']:
        img, mag, hole = holed(os.path.join(SRC, f'{n}.png'))
        img, (l, t) = trim(img, extra=hole)
        W, H = img.size
        if n == 'book-open':
            # the two pages: the magenta left and right of the gutter (the column with the least magenta in the middle)
            cols = mag.sum(axis=0)
            x0, y0, x1, y1 = box(mag)
            mid = x0 + (x1 - x0) // 4 + int(np.argmin(cols[x0 + (x1 - x0) // 4 : x1 - (x1 - x0) // 4]))
            left = mag.copy()
            left[:, mid:] = False
            right = mag.copy()
            right[:, :mid] = False
            boxes['open'] = {'left': frac(*box(left), l, t, W, H), 'right': frac(*box(right), l, t, W, H), 'aspect': round(W / H, 4)}
        else:
            key = 'closed' if n == 'book-closed' else 'post'
            boxes[key] = {'cover': frac(*box(mag), l, t, W, H), 'aspect': round(W / H, 4)}
        save(fit(img, MAX[n]), n, 86)
        print(n, img.size)
    for n in ['sled', 'pine-a', 'pine-b', 'drift', 'snowman', 'star']:
        im, _ = trim(Image.open(os.path.join(SRC, f'{n}.png')).convert('RGBA'))
        if n == 'sled':
            boxes['sled'] = {'seatX': 0.5, 'backTop': SLED_BACK_TOP, 'aspect': round(im.width / im.height, 4)}
        save(fit(im, MAX.get(n.split('-')[0], MAX.get(n, 700))), n)
    json.dump(boxes, open(os.path.join(OUT, 'boxes.json'), 'w'))
    print('boxes', json.dumps(boxes))
    print('ok', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
