#!/usr/bin/env python3
"""Hooded kororin trial (client 2026-12-16): the lab's pictures from the paintings in ../art.

  python3 design/style-ac/kororin/tools/build.py        (from the repository root)

- master.webp: the shared ball without a face (route a) cut to its own box, 512 px tall, and design.json with its
  measures (the ball's circle, where the hood starts, where the ears stand) for lib/kororin/hoodBall.ts
- b-m1..3.webp: the three members painted one by one (route b)
- ref.webp: the gatekeeper's ball of the satmer trial (the design's origin)
"""
import json, os
from PIL import Image
import numpy as np

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', '..', '..')
ART = os.path.join(ROOT, 'design/style-ac/kororin/art')
OUT = os.path.join(ROOT, 'apps/web/public/lab/kororin-slime')
H = 512
PICK = {'master': 'master/blank-b', 'b-m1': 'b/m1-b', 'b-m2': 'b/m2-b', 'b-m3': 'b/m3-b'}


def cut(path):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 24)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    w = round(im.width * H / im.height)
    return im.resize((w, H), Image.LANCZOS)


def measure(im):
    a = np.asarray(im)[..., 3] > 24
    widths = a.sum(axis=1)
    w = im.width
    # the ball: the widest rows; its radius is half that width, it stands on the picture's bottom
    r = widths.max() / 2
    cx = w / 2
    cy = H - r
    # the hood: from the top down to where the outline becomes the ball's circle again
    top_w = widths[: int(cy - r * 0.55)]
    hood_w = top_w[: max(4, int(len(top_w) * 0.75))].max()
    hood_y = cy - r * 0.9
    return {
        'src': 'master.webp', 'w': w, 'h': H,
        'face': [round(cx, 1), round(cy + r * 0.04, 1)],
        'ball': [round(cx, 1), round(cy, 1), round(r, 1)],
        'ears': {'l': [round(cx - hood_w * 0.27, 1), round(H * 0.075, 1)], 'r': [round(cx + hood_w * 0.27, 1), round(H * 0.075, 1)], 'size': round(r * 0.5, 1)},
        'hoodY': round(hood_y, 1),
    }


os.makedirs(OUT, exist_ok=True)
for name, src in PICK.items():
    im = cut(os.path.join(ART, src + '.png'))
    im.save(os.path.join(OUT, name + '.webp'), quality=88, method=6)
    if name == 'master':
        d = measure(im)
        json.dump(d, open(os.path.join(OUT, 'design.json'), 'w'))
        print(d)
cut(os.path.join(ROOT, 'design/style-ac/satmer/ball/cast-monban.png')).save(os.path.join(OUT, 'ref.webp'), quality=88, method=6)
print(sorted(os.listdir(OUT)))
