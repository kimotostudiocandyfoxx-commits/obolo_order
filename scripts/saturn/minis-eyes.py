#!/usr/bin/env python3
"""Client 2026-12-03 (「寿司モンの多くは目も一緒に背景とともに切り抜かれて目が透けている」): the Saturn minis (the 2D cast
with microphones shown when a kororin is opened — apps/web/public/planets/sample/mini-<key>.webp) cut again from their
paintings (design/cast/kororin-mini/mini-<key>.jpg, white ground) with the model's mask (art/cut-masks/kororin2-mini-<key>.png,
scripts/lib/modelcut.py), and the small holes the white ground took out INSIDE the figure filled back from the painting:
an enclosed transparent region under HOLE_MAX of the figure whose ring of pixels around it is dark (an eye's highlight or
white inside a dark iris) — a real gap (between a claw, an arm and the body) is larger or has the figure's own colours
round it and stays open. Trimmed and saved at the height they had (360).

Usage: python3 scripts/saturn/minis-eyes.py [key …]   (default: every mini with a painting and a mask)
"""
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'lib'))
import keying  # noqa: E402
import modelcut  # noqa: E402

SRC = 'design/cast/kororin-mini'
OUT = 'apps/web/public/planets/sample'
H = 360
HOLE_MAX = 0.006
RING_DARK = 0.6


def fill_eyes(rgb, rgba):
    a = rgba[..., 3].astype(np.float32) / 255.0
    gone = a < 0.5
    lab, n = nd.label(gone)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    body = max(int((~gone).sum()), 1)
    lum = (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]) / 255.0
    filled = 0
    for k in range(1, n + 1):
        if k in border:
            continue
        hole = lab == k
        if hole.sum() / body > HOLE_MAX:
            continue
        ring = nd.binary_dilation(hole, iterations=3) & ~hole
        if not ring.any() or float(lum[ring].mean()) > RING_DARK:
            continue
        grow = nd.binary_dilation(hole, iterations=1)
        rgba[grow, :3] = rgb[grow].round().clip(0, 255).astype(np.uint8)
        rgba[grow, 3] = 255
        filled += 1
    return rgba, filled


def one(k):
    src = f'{SRC}/mini-{k}.jpg'
    if not os.path.exists(src):
        return None
    im = Image.open(src).convert('RGB')
    m = modelcut.model_mask(f'kororin2-mini-{k}', im.size)
    if m is None:
        return None
    rgb = np.asarray(im, np.float32)
    rgba, _ = modelcut.cut(rgb, m)
    rgba, filled = fill_eyes(rgb, rgba)
    box = keying.trim_box(rgba[..., 3], pad=2)
    if box:
        x0, y0, x1, y1 = box
        rgba = rgba[y0:y1, x0:x1]
    out = Image.fromarray(rgba, 'RGBA')
    out = out.resize((max(1, round(out.width * H / out.height)), H), Image.LANCZOS)
    out.save(f'{OUT}/mini-{k}.webp', 'WEBP', quality=90, method=6, exact=True)
    return out, filled


def main():
    keys = sys.argv[1:] or sorted(f[5:-4] for f in os.listdir(SRC) if f.startswith('mini-') and f.endswith('.jpg'))
    sheet = []
    for k in keys:
        r = one(k)
        if not r:
            print(k, 'skipped (no painting or no mask)')
            continue
        im, filled = r
        print(k, im.size, 'holes filled:', filled, 'left:', modelcut.holes_inside(np.asarray(im)[..., 3], 0.0003)[:4])
        bg = Image.new('RGBA', im.size, (255, 0, 255, 255))
        bg.alpha_composite(im)
        sheet.append(bg.convert('RGB'))
    if sheet:
        w = sum(s.width for s in sheet) + 6 * len(sheet)
        S = Image.new('RGB', (w, H), 'white')
        x = 0
        for s in sheet:
            S.paste(s, (x, 0))
            x += s.width + 6
        p = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'minis-eyes.jpg')
        S.save(p, quality=88)
        print(p)


if __name__ == '__main__':
    main()
