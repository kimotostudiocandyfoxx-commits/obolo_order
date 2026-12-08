#!/usr/bin/env python3
"""Split a v3 8-up sheet (GPT pilot, client 2026-12-08) into its 8 figures, on the key colour.

  python3 scripts/look-lab/v3-split.py <sheet.jpg> <out dir>

The figures are found on the flat key (not on a fixed grid): the row cut is the emptiest line near the middle, and in each
row the three column cuts are the emptiest columns near ¼, ½ and ¾. Each figure is then cropped to its own pixels with a
margin and saved as <out dir>/<sheet name>-<n>.png (a 3:4 canvas on the key, like a Flash look). A figure whose pixels
reach a cut (it bled into its neighbour or was cut by the picture edge) is reported as `bleed`; the app would paint that
look once more on Flash (the fallback).
"""
import os
import sys
import numpy as np
from PIL import Image


def mask_of(rgb):
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    vals, counts = np.unique(border // 8, axis=0, return_counts=True)
    key = vals[counts.argmax()] * 8 + 4
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hi = [c > 160 for c in key]
    ch = (r, g, b)
    up = [ch[i] for i in range(3) if hi[i]]
    down = [ch[i] for i in range(3) if not hi[i]]
    bg = np.ones(r.shape, bool)
    for u in up:
        for d in down:
            bg &= (u - d) > 70
    return ~bg, tuple(int(x) for x in key)


def emptiest(profile, lo, hi):
    lo, hi = max(0, lo), min(len(profile), hi)
    sm = np.convolve(profile, np.ones(9) / 9, mode="same")
    return lo + int(np.argmin(sm[lo:hi]))


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    im = Image.open(src).convert("RGB")
    rgb = np.array(im).astype(int)
    fg, key = mask_of(rgb)
    H, W = fg.shape
    row_cut = emptiest(fg.sum(axis=1), int(H * 0.38), int(H * 0.62))
    name = os.path.splitext(os.path.basename(src))[0]
    n = 0
    report = []
    for (y0, y1) in ((0, row_cut), (row_cut, H)):
        band = fg[y0:y1]
        cols = band.sum(axis=0)
        cuts = [0] + [emptiest(cols, int(W * (k / 4 - 0.1)), int(W * (k / 4 + 0.1))) for k in (1, 2, 3)] + [W]
        for x0, x1 in zip(cuts, cuts[1:]):
            n += 1
            cell = fg[y0:y1, x0:x1]
            ys, xs = np.where(cell)
            if len(ys) < 500:
                report.append(f"{n}\tmissing")
                continue
            # a figure that touches a cut line (other than the picture's outer edge with clear margin) has bled
            touch = []
            if xs.min() <= 1 and x0 > 0: touch.append("left")
            if xs.max() >= cell.shape[1] - 2 and x1 < W: touch.append("right")
            if ys.max() >= cell.shape[0] - 2: touch.append("bottom")
            if ys.min() <= 1: touch.append("top")
            fx0, fx1, fy0, fy1 = x0 + xs.min(), x0 + xs.max(), y0 + ys.min(), y0 + ys.max()
            fh = fy1 - fy0
            pad = int(fh * 0.06)
            ch = fh + 2 * pad
            cw = int(ch * 3 / 4)
            cx = (fx0 + fx1) // 2
            canvas = Image.new("RGB", (cw, ch), key)
            crop = im.crop((max(x0, cx - cw // 2), fy0, min(x1, cx + cw // 2), fy1 + 1))
            # only the figure's own cell is copied (a neighbour's spill stays out)
            canvas.paste(crop, (max(x0, cx - cw // 2) - (cx - cw // 2), pad))
            canvas.save(os.path.join(out, f"{name}-{n}.png"))
            report.append(f"{n}\t{'bleed ' + ','.join(touch) if touch else 'ok'}\t{fx1 - fx0 + 1}×{fh + 1}px")
    print("\n".join(report))


if __name__ == "__main__":
    main()
