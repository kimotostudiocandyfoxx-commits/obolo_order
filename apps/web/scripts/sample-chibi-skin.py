#!/usr/bin/env python3
"""Offline (no paid calls): the skin colour and lip colour of each lab chibi, sampled from the picture at the HAND-MEASURED face boxes
in lib/moonchat/faceBoxes.ts (eyes / mouth centres read off a 20-px grid on each 512x768 art). An automatic eye finder was tried
first (dark-blob pairs): it found the eyes on 7 of 12 and the wrong spots on 4 of those, so the boxes stay hand-checked.
Prints the table of {skin, lip}; paste into faceBoxes.ts. Usage: python3 scripts/sample-chibi-skin.py"""
import os, re, numpy as np
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..')
src = open(f'{ROOT}/lib/moonchat/faceBoxes.ts').read()
for m in re.finditer(r"(\w+): \{ eye: \[(\d+), (\d+), (\d+), (\d+)\], mouth: \[(\d+), (\d+), (\d+)\]", src):
    k, lx, ly, rx, ry, mx, my, mw = m.group(1), *map(int, m.groups()[1:])
    a = np.asarray(Image.open(f'{ROOT}/public/lab/chibi2d/{k}.webp').convert('RGB')).astype(float)
    # skin right around the smile (the patch has to match what is under the mouth, not the cheek's blush)
    g = mw // 2 + 8
    cheek = np.concatenate([a[my - 6:my + 6, mx - g - 14:mx - g].reshape(-1, 3), a[my - 6:my + 6, mx + g:mx + g + 14].reshape(-1, 3), a[my + 14:my + 24, mx - 10:mx + 10].reshape(-1, 3)])
    mskin = np.median(cheek, axis=0)
    eyes_a = np.concatenate([a[ly + 24:ly + 34, lx - 8:lx + 8].reshape(-1, 3), a[ry + 24:ry + 34, rx - 8:rx + 8].reshape(-1, 3)])
    skin = np.median(eyes_a, axis=0)
    mouth = a[my - 4:my + 5, mx - mw // 4:mx + mw // 4].reshape(-1, 3)
    d = np.linalg.norm(mouth - mskin, axis=1)
    lip = np.median(mouth[d >= np.percentile(d, 60)], axis=0)
    hx = lambda c: '#%02x%02x%02x' % tuple(int(v) for v in c)
    print(f"  {k}: skin '{hx(skin)}', mskin '{hx(mskin)}', lip '{hx(lip)}'")
