#!/usr/bin/env python3
"""The repainted story stills (design/style-ac/stills/<id>.jpg, scripts/stills/make-queue-ac.py) → the files the story
already shows: apps/web/public/onboarding/s/<id>.jpg at the old still's size (the 2:3 painting cropped to the middle 9:16),
and for the stills where KIMORIN talks (media.ts STILL_MOUTH) <id>-mouth.webp: the open mouth of <id>-o.jpg (the edit,
aligned with ECC) in a soft oval, the rest transparent. A talking still without a usable open-mouth edit loses its mouth
layer (listed at the end: take it out of STILL_MOUTH). The two fixed background plates go to design/style-ac/bg and
apps/web/public/onboarding/ac.
Run from the repo root: python3 scripts/stills/build-ac.py [--skip=id,id] [id …]
"""
import importlib.util
import os
import sys

import cv2
import numpy as np
from PIL import Image

# STILLS_SRC: the AC restyle pass (design/style-ac/rs/stills, scripts/style-ac/restyle.py)
SRC = os.environ.get('STILLS_SRC', 'design/style-ac/stills')
OUT = 'apps/web/public/onboarding/s'
spec = importlib.util.spec_from_file_location('q', 'scripts/stills/make-queue-ac.py')
Q = importlib.util.module_from_spec(spec)
sys.argv, argv = sys.argv[:1], sys.argv[1:]
spec.loader.exec_module(Q)
skip = set()
only = []
for a in argv:
    if a.startswith('--skip='):
        skip |= set(a[7:].split(','))
    else:
        only.append(a)


def crop916(im, size):
    w, h = im.size
    cw = round(h * 9 / 16)
    if cw < w:
        x0 = (w - cw) // 2
        im = im.crop((x0, 0, x0 + cw, h))
    return im.resize(size, Image.LANCZOS)


def mouth(closed, opened):
    """the open mouth: `opened` aligned onto `closed`, the biggest changed spot near the middle → RGBA in a soft oval"""
    g = lambda a: cv2.cvtColor(a, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
    warp = np.eye(2, 3, dtype=np.float32)
    try:
        _, warp = cv2.findTransformECC(g(closed), g(opened), warp, cv2.MOTION_AFFINE,
                                       (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 200, 1e-6), None, 5)
    except cv2.error:
        pass
    h, w = closed.shape[:2]
    al = cv2.warpAffine(opened, warp, (w, h), flags=cv2.INTER_LINEAR + cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT)
    d = np.abs(al.astype(np.int16) - closed.astype(np.int16)).max(axis=2)
    d = cv2.GaussianBlur(d.astype(np.float32), (0, 0), 1.5)
    ch = (d > 45).astype(np.uint8)
    ch = cv2.morphologyEx(ch, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, cent = cv2.connectedComponentsWithStats(ch, 8)
    if n < 2:
        return None
    # the largest compact spot (the mouth); a change bigger than 2.5% of the picture means the edit moved more than the mouth
    order = sorted(range(1, n), key=lambda i: -stats[i, cv2.CC_STAT_AREA])
    i = order[0]
    x, y, bw, bh = (int(v) for v in stats[i, :4])
    if bw * bh > w * h * 0.025 or stats[i, cv2.CC_STAT_AREA] < 20:
        return None
    cx, cy, rx, ry = x + bw / 2, y + bh / 2, bw * 0.85 + 6, bh * 0.85 + 6
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    a = np.clip((1.15 - r) / 0.35, 0, 1)
    return np.dstack([al, (a * 255).astype(np.uint8)])


def main():
    lost = []
    done = []
    for sid, v in Q.STILLS.items():
        if (only and sid not in only) or sid in skip or not os.path.exists(f'{SRC}/{sid}.jpg'):
            continue
        old = Image.open(f'{OUT}/{sid}.jpg')
        size = old.size
        new = crop916(Image.open(f'{SRC}/{sid}.jpg').convert('RGB'), size)
        new.save(f'{OUT}/{sid}.jpg', quality=88, optimize=True, progressive=True)
        done.append(sid)
        if v[3]:
            o = f'{SRC}/{sid}-o.jpg'
            m = None
            if os.path.exists(o):
                op = crop916(Image.open(o).convert('RGB'), size)
                m = mouth(np.asarray(new), np.asarray(op))
            if m is None:
                lost.append(sid)
                if os.path.exists(f'{OUT}/{sid}-mouth.webp'):
                    os.remove(f'{OUT}/{sid}-mouth.webp')
            else:
                Image.fromarray(m, 'RGBA').save(f'{OUT}/{sid}-mouth.webp', 'WEBP', quality=90, method=6, exact=True)
    for fid in Q.FIX:
        if (only and fid not in only) or fid in skip or not os.path.exists(f'{SRC}/{fid}.jpg'):
            continue
        im = Image.open(f'{SRC}/{fid}.jpg').convert('RGB')
        im.save(f'design/style-ac/bg/{fid}.jpg', quality=90)
        if im.width > 1024:
            im = im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)
        im.save(f'apps/web/public/onboarding/ac/{fid}.jpg', quality=84, optimize=True, progressive=True)
        done.append(fid)
    print('built', len(done), done)
    print('no mouth layer (take out of STILL_MOUTH):', lost)


main()
