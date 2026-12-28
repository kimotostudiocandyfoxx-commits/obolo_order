#!/usr/bin/env python3
"""Threshold calibration sheet: for sliver patches of growing size (area bins) crop the render (no overlay | overlay) 150x150 around the biggest red patch, shown 2x (= 1 css px of the 390x844 'close' framing at dsf 2).
usage: ah_calib.py <out.jpg> <dir> [<dir>...]   (dirs hold the *_rgb.png / *_ov.png of ah_qa.py --overlay)"""
import sys, glob, os, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
out, dirs = sys.argv[1], sys.argv[2:]; BINS = [(25, 60), (60, 110), (110, 150), (150, 250), (250, 600)]; best = {b: [] for b in BINS}
for d in dirs:
    for ov in glob.glob(f'{d}/*_ov.png'):
        o = np.asarray(Image.open(ov).convert('RGB')); red = (o[..., 0] == 255) & (o[..., 1] == 0) & (o[..., 2] == 0); lab, n = ndi.label(red)
        if not n: continue
        sz = ndi.sum(red, lab, range(1, n + 1)); i = int(np.argmax(sz)) + 1; a = sz[i - 1]
        for b in BINS:
            if b[0] <= a < b[1]: cy, cx = ndi.center_of_mass(lab == i); best[b].append((a, ov, int(cx), int(cy)))
tiles = []
for b in BINS:
    c = sorted(best[b], key=lambda t: t[1])[:: max(1, len(best[b]) // 2)][:2]
    for a, ov, cx, cy in c:
        rgb = Image.open(ov.replace('_ov.png', '_rgb.png')).convert('RGB'); box = (max(0, min(520 - 150, cx - 75)), max(0, min(520 - 150, cy - 75))); box = box + (box[0] + 150, box[1] + 150)
        t = Image.new('RGB', (600, 330), 'white'); t.paste(rgb.crop(box).resize((300, 300), Image.LANCZOS), (0, 30)); t.paste(Image.open(ov).convert('RGB').crop(box).resize((300, 300), Image.LANCZOS), (300, 30)); ImageDraw.Draw(t).text((6, 8), f'sliver patch {int(a)} px (bin {b[0]}-{b[1]}) {os.path.basename(ov)[:34]}', fill='black'); tiles.append(t)
W = 2; H = (len(tiles) + 1) // 2; sheet = Image.new('RGB', (600 * W, 330 * H), 'white')
for i, t in enumerate(tiles): sheet.paste(t, ((i % W) * 600, (i // W) * 330))
sheet.save(out, quality=86); print(len(tiles), 'tiles', {f'{b[0]}-{b[1]}': len(v) for b, v in best.items()})
