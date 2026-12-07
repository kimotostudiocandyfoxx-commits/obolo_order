#!/usr/bin/env python3
"""Export 天王星のショー's shared pictures (design/cast/uranus-show, painted by the UI art workflow from
design/uranus-show-art-queue.json) to apps/web/public/planets/uranus-show as webp (client 2026-12-07).

  - backdrops (the gacha corner, the mode cards): the painted jpg as it is (a card 960 px wide)
  - the runways: the big screen's magenta display measured and filled with a deep violet (the show's screen sits on it,
    so a pixel of edge never shows pink); where the catwalk runs is set by eye on the painted runways (RUN below)
  - the machine: its magenta knob socket and its green capsule exit made see-through (the dark socket and chute go
    behind them) and where they are; trimmed to what is drawn
  - the knob: trimmed, kept square round its centre (it turns about it)
  The boxes go to uranus-show/boxes.json (UranusShow.tsx reads it; URANUS_BOXES in lib/player/uranusShow.ts carries the
  same numbers as the fallback).

  python3 scripts/show-modes/uranus-show-export.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/uranus-show'
OUT = 'apps/web/public/planets/uranus-show'
FLAT = ['room', 'room-wide', 'card-runway', 'card-gacha']
# where a model steps out (feet at the entrance) and stops at the front, and their heights there — by eye on the paintings
RUN = {
    'runway': {'from': [0.5, 0.525], 'to': [0.5, 0.95], 'farH': 0.085, 'nearH': 0.36},
    'runway-wide': {'from': [0.5, 0.6], 'to': [0.5, 0.985], 'farH': 0.12, 'nearH': 0.5},
}


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def save(im: Image.Image, name: str, q: int = 84):
    im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=q, method=6)


def magenta(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (np.minimum(r, b) - g) > 100


def green(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    return (g - np.maximum(r, b)) > 90


def box(m: np.ndarray):
    cols = m.sum(axis=0)
    rows = m.sum(axis=1)
    xs = np.where(cols > cols.max() * 0.3)[0]
    ys = np.where(rows > rows.max() * 0.3)[0]
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def grow(m: np.ndarray, k: int) -> np.ndarray:
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k))) > 0


def frac(x0, y0, x1, y1, l, t, W, H):
    return [round((x0 - l) / W, 4), round((y0 - t) / H, 4), round((x1 - x0) / W, 4), round((y1 - y0) / H, 4)]


def main():
    os.makedirs(OUT, exist_ok=True)
    boxes = {}
    for n in FLAT:
        im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        save(fit(im, 960) if n.startswith('card') else im, n, 80)
    for n in ['runway', 'runway-wide']:
        im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        a = np.asarray(im).astype(np.int16)
        mag = magenta(a)
        x0, y0, x1, y1 = box(mag)
        hole = grow(mag, 7)
        out = a.copy()
        for c, v in enumerate((44, 22, 66)):
            out[..., c] = np.where(hole, v, out[..., c])
        save(Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGB'), n, 82)
        key = 'runway' if n == 'runway' else 'runwayWide'
        # the screen box a hair inside the magenta (the frame's bulbs overlap its edge a little)
        boxes[key] = {'screen': frac(x0 + 2, y0 + 2, x1 - 2, y1 - 2, 0, 0, im.width, im.height), **RUN[n], 'aspect': round(im.width / im.height, 4)}
        print(n, boxes[key])
    # the machine: the socket and the exit see-through
    im = Image.open(os.path.join(SRC, 'machine.png')).convert('RGBA')
    jpg = np.asarray(Image.open(os.path.join(SRC, 'machine.jpg')).convert('RGB')).astype(np.int16)
    mag = magenta(jpg)
    grn = green(jpg)
    out = np.asarray(im).astype(np.int16).copy()
    hole = grow(mag, 5) | grow(grn, 5)
    out[..., 3] = np.where(hole, 0, out[..., 3])
    # a pink / green fringe left round the holes pulled to the machine's warm cream
    ring = grow(hole, 9) & ~hole
    rr, gg, bb = out[..., 0], out[..., 1], out[..., 2]
    tinted = ring & (((np.minimum(rr, bb) - gg) > 40) | ((gg - np.maximum(rr, bb)) > 30))
    for c, v in enumerate((246, 222, 196)):
        out[..., c] = np.where(tinted, v, out[..., c])
    img = Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')
    al = np.asarray(img)[..., 3] > 12
    ys, xs = np.where(al | hole)
    l, t, r, b = max(0, xs.min() - 4), max(0, ys.min() - 4), min(img.width, xs.max() + 5), min(img.height, ys.max() + 5)
    img = img.crop((l, t, r, b))
    W, H = img.size
    boxes['machine'] = {'knob': frac(*box(mag), l, t, W, H), 'exit': frac(*box(grn), l, t, W, H), 'aspect': round(W / H, 4)}
    save(fit(img, 1100), 'machine', 86)
    print('machine', boxes['machine'])
    # the knob: square round its middle (it turns about the picture's centre)
    k = Image.open(os.path.join(SRC, 'knob.png')).convert('RGBA')
    a = np.asarray(k)[..., 3] > 12
    ys, xs = np.where(a)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    half = max(xs.max() - cx, cx - xs.min(), ys.max() - cy, cy - ys.min()) + 6
    k = k.crop((int(cx - half), int(cy - half), int(cx + half), int(cy + half)))
    save(fit(k, 520), 'knob', 88)
    json.dump(boxes, open(os.path.join(OUT, 'boxes.json'), 'w'))
    print('boxes', json.dumps(boxes))
    print('ok', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
