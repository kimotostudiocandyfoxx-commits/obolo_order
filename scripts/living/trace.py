#!/usr/bin/env python3
"""
Living painting — trace a painted element into brush strokes (client 2026-12-14, 「あの形を真似て色も真似て」).

The element (an aurora, a light ray, a glow …) is in the original still and not in its clean plate (the mask edit).
This script finds where it is (brighter / more coloured than the clean plate there), follows the painting's own stroke
direction (a structure tensor on the original), and writes one brush stroke per few pixels: its place, its length and
angle, the colour sampled from the original, and how strong the element is there. The app redraws those strokes with
the WebGL brush (lib/brush/gl/traced.ts), so the code element has the painted one's shape and colours, and can move.

  python3 scripts/living/trace.py ORIGINAL CLEAN OUT.json [--rect x0,y0,x1,y1] [--step 7] [--lo 0.10 --hi 0.42]
                                  [--len 26] [--exclude x,y,r ...]

OUT.json: {"w":1024,"h":1536,"cols":[…],"d":[x,y,len,rot*100,r,g,b,strength*100,lum*100, …]} (flat ints).
"""
import argparse
import json

import numpy as np
from PIL import Image
from scipy import ndimage as nd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('orig')
    ap.add_argument('clean')
    ap.add_argument('out')
    ap.add_argument('--rect', default=None, help='x0,y0,x1,y1 in still px')
    ap.add_argument('--step', type=float, default=7.0)
    ap.add_argument('--lo', type=float, default=0.10)
    ap.add_argument('--hi', type=float, default=0.42)
    ap.add_argument('--len', type=float, default=26.0)
    ap.add_argument('--exclude', nargs='*', default=[], help='x,y,r circles to leave out (a moon)')
    ap.add_argument('--chroma', type=float, default=1.5, help='weight of colour (green / violet / warm) over the plate')
    ap.add_argument('--seed', type=int, default=7)
    ap.add_argument('--preview', default=None, help='write the strength map here')
    a = ap.parse_args()

    A = np.asarray(Image.open(a.orig).convert('RGB')).astype(np.float32) / 255
    B = np.asarray(Image.open(a.clean).convert('RGB')).astype(np.float32) / 255
    H, W, _ = A.shape
    lum = lambda x: x @ np.array([0.3, 0.59, 0.11], np.float32)
    La = lum(A)
    Bb = nd.gaussian_filter(B, (12, 12, 0))
    bright = np.clip(La - lum(Bb), 0, 1)
    # the element's colour over the plate's: green, violet/pink, or warm, whichever it is
    green = np.clip(A[..., 1] - np.maximum(A[..., 0], A[..., 2] * 0.85), 0, 1)
    violet = np.clip(np.minimum(A[..., 0], A[..., 2]) - A[..., 1] - 0.02, 0, 1) * (La > 0.3)
    warm = np.clip(A[..., 0] - A[..., 2] - 0.08, 0, 1) * (La > 0.45)
    same = np.sqrt(((A - B) ** 2).sum(2)) < 0.06
    raw = (bright * 1.6 + (green + violet + warm) * a.chroma) * (~same)
    raw = nd.gaussian_filter(raw, 1.5)
    t = np.clip((raw - a.lo) / (a.hi - a.lo), 0, 1)
    strength = t * t * (3 - 2 * t)
    if a.rect:
        x0, y0, x1, y1 = (int(v) for v in a.rect.split(','))
        m = np.zeros_like(strength)
        m[y0:y1, x0:x1] = 1
        strength *= nd.gaussian_filter(m, 6)
    yy, xx = np.mgrid[0:H, 0:W]
    for e in a.exclude:
        ex, ey, er = (float(v) for v in e.split(','))
        d = np.hypot(xx - ex, yy - ey)
        strength *= np.clip((d - er) / (er * 0.35), 0, 1)
    if a.preview:
        Image.fromarray((strength * 255).astype(np.uint8)).save(a.preview)

    # the painting's stroke direction: structure tensor of the original's light (strokes run across the gradient)
    gx = nd.sobel(nd.gaussian_filter(La, 1.2), 1)
    gy = nd.sobel(nd.gaussian_filter(La, 1.2), 0)
    s = 7
    jxx, jyy, jxy = (nd.gaussian_filter(v, s) for v in (gx * gx, gy * gy, gx * gy))
    theta = 0.5 * np.arctan2(2 * jxy, jxx - jyy) + np.pi / 2  # along the stroke
    tr = jxx + jyy + 1e-6
    coh = np.sqrt((jxx - jyy) ** 2 + 4 * jxy ** 2) / tr
    col = nd.uniform_filter(A, (5, 5, 1))

    R = np.random.default_rng(a.seed)
    out = []
    st = a.step
    for gy0 in np.arange(st / 2, H, st):
        for gx0 in np.arange(st / 2, W, st):
            x = gx0 + (R.random() - 0.5) * st
            y = gy0 + (R.random() - 0.5) * st
            xi, yi = int(min(W - 1, max(0, x))), int(min(H - 1, max(0, y)))
            sv = strength[yi, xi]
            if sv < 0.04 or R.random() > 0.35 + sv:
                continue
            ang = theta[yi, xi] + (R.random() - 0.5) * 0.12
            # a stroke points one way (the sprite's head): keep it pointing up-ish
            if np.sin(ang) > 0:
                ang += np.pi
            ln = a.len * (0.7 + 0.6 * R.random()) * (0.7 + 0.5 * coh[yi, xi])
            r, g, b = col[yi, xi]
            out += [round(x), round(y), round(ln), round(ang * 100), round(r * 255), round(g * 255), round(b * 255), round(sv * 100), round(La[yi, xi] * 100)]
    json.dump({'w': W, 'h': H, 'cols': ['x', 'y', 'len', 'rot100', 'r', 'g', 'b', 's100', 'lum100'], 'd': out}, open(a.out, 'w'), separators=(',', ':'))
    print(f'{len(out) // 9} strokes → {a.out}')


if __name__ == '__main__':
    main()
