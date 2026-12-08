#!/usr/bin/env python3
"""Export 天王星の「風船さんぽ」's shared pictures (design/cast/uranus-walk, painted by the UI art workflow from
design/uranus-walk-art-queue.json) to apps/web/public/planets/uranus-walk as webp (client 2026-12-08).

  - the streets: the painted jpg as it is; where its vanishing point is (set by eye: HZ below)
  - the booths: their magenta display window made see-through (the goods and its light go behind it) and where it is;
    trimmed to what is drawn. A cut-out that failed on the workflow (a .jpg only) is cut here from its flat grey
  - the lamp and the candy tree: trimmed
  - the mode card: 960 px wide
  The boxes go to uranus-walk/boxes.json (UranusWalk.tsx reads it; WALK_BOXES there carries the fallbacks).

  python3 scripts/show-modes/uranus-walk-export.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/uranus-walk'
OUT = 'apps/web/public/planets/uranus-walk'
# the painted streets' vanishing point (share of the height), by eye
HZ = {'street': 0.56, 'street-wide': 0.6}


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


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


def grow(m: np.ndarray, k: int) -> np.ndarray:
    return np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(k))) > 0


def frac(x0, y0, x1, y1, l, t, W, H):
    return [round((x0 - l) / W, 4), round((y0 - t) / H, 4), round((x1 - x0) / W, 4), round((y1 - y0) / H, 4)]


def cut_grey(jpg: Image.Image) -> Image.Image:
    """the flat light-grey (#C8C8C8) round the thing made see-through: what touches the edges and is near that grey"""
    a = np.asarray(jpg.convert('RGB')).astype(np.int16)
    near = (np.abs(a - 200).max(axis=2) < 22) & ((a.max(axis=2) - a.min(axis=2)) < 14)
    # flood from the edges through the near-grey only
    from collections import deque

    H, W = near.shape
    bg = np.zeros_like(near)
    q = deque()
    for x in range(W):
        for y in (0, H - 1):
            if near[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    for y in range(H):
        for x in (0, W - 1):
            if near[y, x] and not bg[y, x]:
                bg[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            yy, xx = y + dy, x + dx
            if 0 <= yy < H and 0 <= xx < W and near[yy, xx] and not bg[yy, xx]:
                bg[yy, xx] = True
                q.append((yy, xx))
    alpha = np.where(bg, 0, 255).astype(np.uint8)
    # a soft edge
    alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.GaussianBlur(0.8)))
    rgba = np.dstack([a.clip(0, 255).astype(np.uint8), alpha])
    return Image.fromarray(rgba, 'RGBA')


def trim(img: Image.Image, extra=None, pad=4):
    al = np.asarray(img)[..., 3] > 12
    if extra is not None:
        al = al | extra
    ys, xs = np.where(al)
    l, t, r, b = max(0, xs.min() - pad), max(0, ys.min() - pad), min(img.width, xs.max() + pad + 1), min(img.height, ys.max() + pad + 1)
    return img.crop((l, t, r, b)), (l, t)


def main():
    os.makedirs(OUT, exist_ok=True)
    boxes = {}
    for n in ['street', 'street-wide']:
        im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        save(im, n, 82)
        boxes['street' if n == 'street' else 'streetWide'] = {'hz': HZ[n], 'aspect': round(im.width / im.height, 4)}
    save(fit(Image.open(os.path.join(SRC, 'card-walk.jpg')).convert('RGB'), 960), 'card-walk', 80)
    for n in ['booth-a', 'booth-b']:
        jpg = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        png = os.path.join(SRC, f'{n}.png')
        im = Image.open(png).convert('RGBA') if os.path.exists(png) else cut_grey(jpg)
        a = np.asarray(jpg).astype(np.int16)
        mag = magenta(a)
        hole = grow(mag, 5)
        out = np.asarray(im).astype(np.int16).copy()
        out[..., 3] = np.where(hole, 0, out[..., 3])
        # a pink fringe left round the window pulled to the booth's cream
        ring = grow(hole, 9) & ~hole
        rr, gg, bb = out[..., 0], out[..., 1], out[..., 2]
        tinted = ring & ((np.minimum(rr, bb) - gg) > 40)
        for c, v in enumerate((250, 232, 214)):
            out[..., c] = np.where(tinted, v, out[..., c])
        img = Image.fromarray(out.clip(0, 255).astype(np.uint8), 'RGBA')
        img, (l, t) = trim(img, hole)
        W, H = img.size
        key = 'boothA' if n == 'booth-a' else 'boothB'
        boxes[key] = {'win': frac(*box(mag), l, t, W, H), 'aspect': round(W / H, 4)}
        save(fit(img, 760), n, 86)
        print(n, boxes[key])
    for n, size in [('lamp', 720), ('tree', 520)]:
        jpg = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
        png = os.path.join(SRC, f'{n}.png')
        im = Image.open(png).convert('RGBA') if os.path.exists(png) else cut_grey(jpg)
        img, _ = trim(im)
        save(fit(img, size), n, 86)
    json.dump(boxes, open(os.path.join(OUT, 'boxes.json'), 'w'))
    print('boxes', json.dumps(boxes))
    print('ok', sorted(os.listdir(OUT)))


if __name__ == '__main__':
    main()
