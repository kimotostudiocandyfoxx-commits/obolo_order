#!/usr/bin/env python3
"""Export the home's three things (design/cast/home-objects/<planet>-<kind>.png, cut out by the UI art workflow from
design/home-objects-art-queue.json) to apps/web/public/planets/home-objects/<planet>-<kind>.webp (client 2026-12-08).

  - trimmed to what is drawn (a faint fringe under 10 % alpha dropped), so the bottom of the picture is where it stands
  - the edge's grey fringe from the flat background pulled in (the colour of a half-see-through edge pixel is taken from
    its solid neighbours, so no light-grey halo shows on a dark home)
  - at most 860 px tall (client 2026-12-08 polish: the things are drawn up to ~400 css px on an iPad sideways), WebP with alpha
  - boxes.json: each one's width and height (lib/planetTemplate/homeObjects.ts reads the aspect)

  python3 scripts/home-objects/export.py
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

SRC = 'design/cast/home-objects'
OUT = 'apps/web/public/planets/home-objects'
MAX_H = 860
os.makedirs(OUT, exist_ok=True)


def defringe(im: Image.Image) -> Image.Image:
    a = np.asarray(im).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:4] / 255.0
    # drop the faint haze the cut leaves on the flat ground
    al[al < 0.1] = 0
    solid = (al[..., 0] > 0.92).astype(np.float32)
    # the colour of the nearest solid pixels, spread outwards a few times
    col = rgb * solid[..., None]
    w = solid.copy()
    img_c = Image.fromarray(np.uint8(np.clip(col, 0, 255)))
    for _ in range(4):
        blur_c = np.asarray(Image.fromarray(np.uint8(np.clip(col, 0, 255))).filter(ImageFilter.BoxBlur(2))).astype(np.float32)
        blur_w = np.asarray(Image.fromarray(np.uint8(w * 255)).filter(ImageFilter.BoxBlur(2))).astype(np.float32) / 255.0
        fill = blur_c / np.maximum(blur_w[..., None], 1e-3)
        grow = (blur_w > 0.01) & (w < 0.5)
        col = np.where(grow[..., None], fill * blur_w[..., None], col)
        w = np.where(grow, blur_w, w)
    spread = col / np.maximum(w[..., None], 1e-3)
    edge = (al[..., 0] > 0) & (al[..., 0] <= 0.92)
    out = rgb.copy()
    k = al[..., 0][..., None]
    # an edge pixel: mostly its solid neighbours' colour (the grey of the ground mixed into it taken out)
    out = np.where(edge[..., None] & (w[..., None] > 0.05), spread * (1 - k) * 0.85 + rgb * (k + (1 - k) * 0.15), out)
    del img_c
    return Image.fromarray(np.uint8(np.clip(np.concatenate([out, al * 255], axis=-1), 0, 255)), 'RGBA')


boxes = {}
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'):
        continue
    name = f[:-4]
    im = Image.open(os.path.join(SRC, f)).convert('RGBA')
    im = defringe(im)
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 25)
    if not len(xs):
        continue
    pad = 2
    box = (max(0, xs.min() - pad), max(0, ys.min() - pad), min(im.width, xs.max() + 1 + pad), min(im.height, ys.max() + 1))
    im = im.crop(box)
    if im.height > MAX_H:
        im = im.resize((round(im.width * MAX_H / im.height), MAX_H), Image.LANCZOS)
    im.save(os.path.join(OUT, f'{name}.webp'), 'WEBP', quality=86, method=6)
    boxes[name] = {'w': im.width, 'h': im.height}
    print(name, im.size, os.path.getsize(os.path.join(OUT, f'{name}.webp')) // 1024, 'KB')

json.dump(boxes, open(os.path.join(OUT, 'boxes.json'), 'w'), indent=1)
print(len(boxes), 'exported')
