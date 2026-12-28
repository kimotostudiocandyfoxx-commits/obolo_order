#!/usr/bin/env python3
"""Hair masks of an ANIMAL hair turnaround sheet (h3d-ah-<animal>-<style>.webp; chestnut-brown hair on the bald animal sheet's layout: ground row 940, 874 px per unit, centres 284 / 767.5 / 1247).
usage: ah_masks.py <sheet.webp> <outdir> [<bald.webp>]  -> outdir/mask{0,1,2}.png (front, side, back, 512x1024 each, 1 = hair), outdir/preview.jpg
Key: warm brown hue (10..52 deg), saturation > 38, not a bald-sheet brown (whiskers / glasses frame / gold tassels: thin or small), components touching the head zone only."""
import sys, os, colorsys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
def hsv(A):
    a = A / 255.0; mx = a.max(2); mn = a.min(2); d = mx - mn; h = np.zeros_like(mx)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; m = d > 1e-6
    h = np.where(m & (mx == r), ((g - b) / np.where(m, d, 1)) % 6, h); h = np.where(m & (mx == g), (b - r) / np.where(m, d, 1) + 2, h); h = np.where(m & (mx == b), (r - g) / np.where(m, d, 1) + 4, h)
    return h * 60, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0) * 255, mx * 255
def masks(path, bald=None):
    A = np.asarray(Image.open(path).convert('RGB')).astype(float); H, S, V = hsv(A)
    key = (H > 8) & (H < 54) & (S > 52) & (V > 55) & (V < 235)
    if bald:
        Bd = np.asarray(Image.open(bald).convert('RGB')).astype(float); bh, bs, bv = hsv(Bd); bkey = (bh > 8) & (bh < 54) & (bs > 52) & (bv > 55) & (bv < 235)
        key &= ~ndi.binary_dilation(bkey, iterations=3)   # whiskers / frames / tassels of the bald sheet itself
    rows = np.arange(A.shape[0])[:, None]; key &= rows < 540
    dark = np.zeros(A.shape[:2], bool)
    if bald:
        dark = ndi.binary_dilation((Bd.max(axis=2) < 95) & (rows < 400), iterations=4)   # the sunglasses lenses of the bald sheet (+ mouth): never hair (fill_holes below would otherwise merge them into the mask)
    out = []
    for v in range(3):
        m = key[:, v * 512:(v + 1) * 512]
        m = ndi.binary_opening(m, iterations=1); m = ndi.binary_closing(np.pad(m, 20), iterations=12)[20:-20, 20:-20]
        lab, n = ndi.label(m)
        if n:
            ids = []
            for i in range(1, n + 1):
                ys, xs = np.where(lab == i)
                if len(ys) > 700 and ys.min() < 330: ids.append(i)
            m = np.isin(lab, ids)
        m = ndi.binary_fill_holes(m); m = ndi.binary_dilation(m, iterations=2); m &= ~dark[:, v * 512:(v + 1) * 512]
        out.append(m)
    return A, out
if __name__ == '__main__':
    sheet, outd = sys.argv[1], sys.argv[2]; os.makedirs(outd, exist_ok=True)
    A, ms = masks(sheet, sys.argv[3] if len(sys.argv) > 3 else None); prev = A.copy()
    for v, m in enumerate(ms):
        Image.fromarray((m * 255).astype(np.uint8)).save(f'{outd}/mask{v}.png')
        full = np.zeros(A.shape[:2], bool); full[:, v * 512:(v + 1) * 512] = m; prev[full] = prev[full] * 0.5 + np.array([255, 0, 255]) * 0.5
    Image.fromarray(prev.astype(np.uint8)).save(f'{outd}/preview.jpg', quality=85); print('mask px', [int(m.sum()) for m in ms])
