#!/usr/bin/env python3
"""Cut 14 real painted book spines out of a Pluto room painting (plutoR1 / plutoR2) into one atlas strip (cells 24 x 64, the book stretched to the cell) so the works on the shelves look like the painted books next to them.
usage: pluto-spines.py <room.webp> <out.webp> x0 x1 foot,foot,...   (x range and the feet-lines y of a shelf bay with standing books)"""
import sys
import numpy as np
from PIL import Image
src, out, x0, x1, feet = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), [int(v) for v in sys.argv[5].split(',')]
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(float)
cands = []
for foot in feet:
    band = a[foot - 50:foot - 6, x0:x1]; col = band.mean(axis=1); d = np.abs(np.diff(col, axis=0)).sum(axis=1)
    for w in (13, 15, 17, 19):
        for e in range(2, len(col) - w - 2, 2):
            inner = d[e + 2:e + w - 2].mean(); edge = d[e - 1:e + 2].max() + d[e + w - 2:e + w + 1].max()
            cands.append((inner - 0.35 * edge, foot, x0 + e, x0 + e + w, col[e:e + w].mean(axis=0)))
cands.sort(key=lambda c: c[0]); chosen = []
for c in cands:
    if all(not (c[1] == o[1] and abs(c[2] - o[2]) < 17) and np.abs(c[4] - o[4]).sum() > 4 for o in chosen): chosen.append(c)
    if len(chosen) == 14: break
print(len(cands), 'candidates,', len(chosen), 'chosen')
atlas = Image.new('RGB', (24 * len(chosen), 64), (240, 225, 210))
for i, (_, foot, xa, xb, _c) in enumerate(chosen):
    crop = im.crop((xa, foot - 60, xb, foot - 2)).resize((24, 64), Image.LANCZOS); atlas.paste(crop, (i * 24, 0))
atlas.save(out, quality=92); print('wrote', out, atlas.size)
