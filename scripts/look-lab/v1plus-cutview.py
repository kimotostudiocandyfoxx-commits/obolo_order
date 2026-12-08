#!/usr/bin/env python3
"""The v1plus curation: what the app's background remover kept, side by side with the painting — the model's mask
applied over a grey checker, and in red what the flat key says is figure but the model dropped.

  python3 scripts/look-lab/v1plus-cutview.py <out.jpg> <picture name> [<picture name> …]   (names without .jpg)
"""
import sys

import numpy as np
from PIL import Image

D = "design/cast/look-v1plus"
KEYS = {"green": (0, 255, 0), "magenta": (255, 0, 255), "blue": (0, 0, 255)}
out, names = sys.argv[1], sys.argv[2:]
tiles = []
for n in names:
    im = Image.open(f"{D}/{n}.jpg").convert("RGB")
    m = Image.open(f"art/cut-masks/v1p-{n}.png").convert("L").resize(im.size)
    rgb = np.asarray(im).astype(np.int32)
    c = rgb[:20, :20].reshape(-1, 3).mean(0)
    k = np.array(min(KEYS.values(), key=lambda v: sum((c - np.array(v)) ** 2)))
    fig = np.sqrt(((rgb - k) ** 2).sum(-1)) > 120
    mm = np.asarray(m) > 127
    chk = np.indices(rgb.shape[:2]).sum(0) // 24 % 2
    bg = np.where(chk[..., None], 200, 150).astype(np.uint8).repeat(3, -1)
    cut = np.where(mm[..., None], rgb.astype(np.uint8), bg)
    cut[fig & ~mm] = (255, 0, 0)
    pair = Image.new("RGB", (im.size[0] * 2, im.size[1]))
    pair.paste(im, (0, 0))
    pair.paste(Image.fromarray(cut), (im.size[0], 0))
    pair.thumbnail((700, 500))
    tiles.append(pair)
W = max(t.size[0] for t in tiles)
sheet = Image.new("RGB", (W * 2, sum(t.size[1] for t in tiles[::2])), "white")
y = 0
for i in range(0, len(tiles), 2):
    sheet.paste(tiles[i], (0, y))
    if i + 1 < len(tiles):
        sheet.paste(tiles[i + 1], (W, y))
    y += tiles[i].size[1]
sheet.save(out, quality=88)
print(sheet.size)
