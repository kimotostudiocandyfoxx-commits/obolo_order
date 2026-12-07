#!/usr/bin/env python3
"""Export 海王星のショー's shared pictures (design/cast/neptune-show, painted by the UI art workflow from
design/neptune-show-art-queue.json) to apps/web/public/planets/neptune-show as webp (client 2026-12-07).

  - backdrops (the deep water, the mode cards): the painted jpg as it is (a card 960 px wide)
  - the tunnel frames: their magenta glass made see-through (the water and the swimming cabinets show through)
  - cut-outs: the cut png trimmed to what is drawn (a seabed / reef strip keeps its full width so it repeats sideways)
  - the cabinets: their magenta screen made see-through (the game's cover and its demo go behind it) and where it is
  - the submarine: its magenta window made see-through (your figure sits behind it) and where it is
  The measured boxes go to neptune-show/boxes.json (NeptuneShow.tsx reads it; CABINET_BOX / SUB_BOX in
  lib/player/neptuneShow.ts carry the same numbers as the fallback).

  python3 scripts/show-modes/neptune-show-export.py
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/neptune-show'
OUT = 'apps/web/public/planets/neptune-show'
FLAT = ['deep', 'deep-wide', 'card-aquarium', 'card-dive']
TUNNEL = ['tunnel-v', 'tunnel-h']
STRIPS = ['seabed', 'reef']
LOOSE = ['jelly-b']
# the submarine picked of two painted (argv[1] may name the other: a / b)
SUB = sys.argv[1] if len(sys.argv) > 1 else 'a'
MAX = {'jelly': 520, 'fish': 900, 'manta': 900, 'whale': 1100, 'rock': 760, 'kelp': 700, 'angler': 520, 'cabinet': 900, 'sub': 900, 'seabed': 1536, 'reef': 1536}


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def trim(im: Image.Image, keep_width=False, extra=None) -> tuple[Image.Image, tuple[int, int]]:
    a = np.asarray(im)[..., 3] > 12
    if extra is not None:
        a = a | extra
    ys, xs = np.where(a)
    if not len(xs):
        return im, (0, 0)
    pad = 4
    l, r = (0, im.width) if keep_width else (max(0, xs.min() - pad), min(im.width, xs.max() + 1 + pad))
    t = max(0, ys.min() - pad)
    return im.crop((l, t, r, min(im.height, ys.max() + 1 + pad))), (l, t)


def save(im: Image.Image, name: str, q: int = 82):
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


def holed(png: str, fringe=(150, 210, 230)):
    """the cut-out with its magenta made fully clear (grown a little), a pink fringe pulled to a cool rim colour"""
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


def tunnel(jpg: str) -> Image.Image:
    """the tunnel frame from its painted jpg: the magenta glass clear, a soft edge"""
    rgb = np.asarray(Image.open(jpg).convert('RGB')).astype(np.int16)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    m = (np.minimum(r, b) - g).clip(0, 255).astype(np.float32)
    a = 1 - np.clip((m - 40) / 70, 0, 1)
    a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2)))
    out = rgb.copy()
    pinkish = (m > 20) & (a > 0)
    # the rims next to the glass: the magenta spill pulled to a pale aqua
    out[..., 0] = np.where(pinkish, (out[..., 0] * 0.4 + 120 * 0.6), out[..., 0])
    out[..., 1] = np.where(pinkish, (out[..., 1] * 0.4 + 200 * 0.6), out[..., 1])
    out[..., 2] = np.where(pinkish, (out[..., 2] * 0.4 + 230 * 0.6), out[..., 2])
    return Image.fromarray(np.dstack([out.clip(0, 255), a]).astype(np.uint8), 'RGBA')


def main():
    os.makedirs(OUT, exist_ok=True)
    boxes = {'cabinets': [], 'sub': None}
    names = sorted({f[:-4] for f in os.listdir(SRC) if f.endswith('.jpg')})
    for n in names:
        if n in FLAT:
            im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
            save(fit(im, 960) if n.startswith('card') else im, n, 80)
            continue
        if n in TUNNEL:
            save(fit(tunnel(os.path.join(SRC, f'{n}.jpg')), 1536), n, 84)
            continue
        png = os.path.join(SRC, f'{n}.png')
        if not os.path.exists(png):
            print('no cut-out:', n)
            continue
        if n.startswith('cabinet-') or n == f'sub-{SUB}':
            img, mag, hole = holed(png)
            x0, y0, x1, y1 = box(mag)
            img, (l, t) = trim(img, extra=hole)
            W, H = img.size
            k = min(1.0, MAX['cabinet'] / max(W, H))
            if n.startswith('cabinet-'):
                boxes['cabinets'].append({'screen': [round((x0 - l) / W, 4), round((y0 - t) / H, 4), round((x1 - x0) / W, 4), round((y1 - y0) / H, 4)], 'aspect': round(W / H, 4)})
                save(fit(img, MAX['cabinet']), n, 86)
            else:
                boxes['sub'] = {'window': [round(((x0 + x1) / 2 - l) / W, 4), round(((y0 + y1) / 2 - t) / H, 4), round(max(x1 - x0, y1 - y0) / 2 / W, 4)], 'aspect': round(W / H, 4)}
                save(fit(img, MAX['sub']), 'sub', 86)
            print(n, img.size, k)
            continue
        if n.startswith('sub-'):
            continue
        src = Image.open(png).convert('RGBA')
        if n in LOOSE:
            # stray faint bubbles around the creature: only its solid body sets the box, the rest goes
            a = np.asarray(src)[..., 3]
            ys, xs = np.where(a > 150)
            pad = 18
            box_ = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(src.width, xs.max() + 1 + pad), min(src.height, ys.max() + 1 + pad))
            src = src.crop(box_)
        im, _ = trim(src, keep_width=n in STRIPS)
        save(fit(im, MAX.get(n.split('-')[0], 1100)), n)
    json.dump(boxes, open(os.path.join(OUT, 'boxes.json'), 'w'))
    print('boxes', json.dumps(boxes))
    print('ok', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
