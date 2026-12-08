#!/usr/bin/env python3
"""A quick review grid of v1plus candidates (client 2026-12-09 curation): every picture matching a glob, 6 to a row, with
its file name — for judging the paintings before review.json is written.

  python3 scripts/look-lab/v1plus-review-grid.py '<glob under design/cast/look-v1plus>' <out.jpg>
"""
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFont

D = "design/cast/look-v1plus"
pat, out = sys.argv[1], sys.argv[2]
fs = sorted(glob.glob(os.path.join(D, pat)))
f = ImageFont.truetype("/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf", 18)
TW, TH, cols = 300, 400, 6
rows = max(1, (len(fs) + cols - 1) // cols)
g = Image.new("RGB", (cols * TW, rows * (TH + 24)), "white")
d = ImageDraw.Draw(g)
for i, p in enumerate(fs):
    im = Image.open(p).convert("RGB")
    im.thumbnail((TW, TH))
    x, y = (i % cols) * TW, (i // cols) * (TH + 24)
    g.paste(im, (x, y))
    d.text((x + 4, y + TH + 2), os.path.basename(p).replace(".jpg", "")[:34], fill="black", font=f)
g.save(out, quality=88)
print(len(fs), g.size)
