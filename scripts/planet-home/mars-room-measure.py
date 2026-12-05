#!/usr/bin/env python3
"""
Client 2026-12-05 (Mars theater rooms): find each room's blank square screen on its picture (the largest near-black
region in the upper part) and print it as fractions of the 9:16 picture (centre x, centre y, side as a fraction of
the width). The poster arc and the UFO spot are measured by eye on a gridded sheet (--sheet) and kept by hand in
apps/web/lib/player/marsRoom.ts.

  python3 scripts/planet-home/mars-room-measure.py            # screens
  python3 scripts/planet-home/mars-room-measure.py --sheet OUT # gridded sheet with the found screens drawn
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/cast/mars3'


def screen(path: Path):
    im = Image.open(path).convert('RGB').resize((360, 640))
    a = np.asarray(im).astype(int)
    lum = a.mean(axis=2)
    # the screen: a dark, very even region grown from the evenest dark spot in the middle of the picture (the night sky
    # is as dark, but its stars and haze stop the growing; the screen's bright frame closes it)
    mean = ndimage.uniform_filter(lum, 7)
    std = np.sqrt(np.maximum(ndimage.uniform_filter(lum * lum, 7) - mean * mean, 0))
    gx = ndimage.sobel(ndimage.gaussian_filter(lum, 1.0), 1)
    gy = ndimage.sobel(ndimage.gaussian_filter(lum, 1.0), 0)
    flat = (np.hypot(gx, gy) < 14) & (lum < 110)
    flat[int(640 * 0.75):] = False
    win = np.full(lum.shape, np.inf)
    win[int(640 * 0.25):int(640 * 0.55), int(360 * 0.3):int(360 * 0.7)] = std[int(640 * 0.25):int(640 * 0.55), int(360 * 0.3):int(360 * 0.7)] + lum[int(640 * 0.25):int(640 * 0.55), int(360 * 0.3):int(360 * 0.7)] * 0.05
    sy, sx = np.unravel_index(np.argmin(win), win.shape)
    lab, n = ndimage.label(flat)
    k = lab[sy, sx]
    if not k:
        return None
    m = ndimage.binary_fill_holes(lab == k)
    rows = np.where(m.sum(axis=1) > 0.6 * m.sum(axis=1).max())[0]
    cols = np.where(m.sum(axis=0) > 0.6 * m.sum(axis=0).max())[0]
    x0, x1, y0, y1 = cols.min(), cols.max(), rows.min(), rows.max()
    cx, cy = (x0 + x1) / 2 / 360, (y0 + y1) / 2 / 640
    side = ((x1 - x0) + (y1 - y0) * 1.0) / 2 / 360
    return round(cx, 3), round(cy, 3), round(side, 3)


def main():
    rooms = sorted(SRC.glob('room-*.jpg'))
    out = {}
    for p in rooms:
        out[p.stem[5:]] = screen(p)
        print(p.stem[5:], out[p.stem[5:]])
    if '--sheet' in sys.argv:
        dst = sys.argv[sys.argv.index('--sheet') + 1]
        W, H = 300, 533
        sheet = Image.new('RGB', (W * 6, H * 3), 'black')
        for i, p in enumerate(rooms):
            im = Image.open(p).convert('RGB').resize((W, H))
            d = ImageDraw.Draw(im)
            for g in range(1, 20):
                f = g / 20
                c = (255, 255, 0) if g % 2 == 0 else (90, 90, 0)
                d.line([(0, f * H), (W, f * H)], fill=c, width=1)
                if g < 20:
                    d.line([(f * W, 0), (f * W, H)], fill=c, width=1)
            s = out[p.stem[5:]]
            if s:
                cx, cy, sd = s
                hw = sd * W / 2
                d.rectangle([cx * W - hw, cy * H - hw, cx * W + hw, cy * H + hw], outline=(0, 255, 255), width=2)
            d.text((4, 4), p.stem[5:], fill='white')
            sheet.paste(im, ((i % 6) * W, (i // 6) * H))
        sheet.save(dst, quality=88)


if __name__ == '__main__':
    main()
