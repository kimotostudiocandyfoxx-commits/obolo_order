#!/usr/bin/env python3
"""
{bati}'s スペルブック pictures (client 2026-12-02, design/spellbook-art-queue.json → design/cast/spellbook/<id>.jpg) made
into what the app uses, apps/web/public/bati/spellbook/:
  page.webp          the grimoire page in its gold frame (the sheet's border-image), 720x1280
  book-closed.webp   the closed book, its black ground made transparent (by brightness, soft), 600x600
  book-open.webp     the open book with its rising light, the same way, 600x600
  m-<magic>.webp     each medallion cut round from its black ground (alpha: a soft circle), 320x320; m-sealed too

  python3 scripts/spellbook/build.py
"""
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SRC = os.path.join(ROOT, 'design/cast/spellbook')
OUT = os.path.join(ROOT, 'apps/web/public/bati/spellbook')
MEDALS = ['search', 'voice', 'art', 'song', 'movie', 'radio', 'book', 'game', 'craft', 'sealed']


def load(name):
    p = os.path.join(SRC, f'{name}.jpg')
    return Image.open(p).convert('RGB') if os.path.exists(p) else None


def page():
    im = load('page')
    if im is None:
        return
    im.resize((720, 1280), Image.LANCZOS).save(os.path.join(OUT, 'page.webp'), quality=84, method=6)


def on_black(name, size=600, lo=6, hi=46):
    """the black ground made transparent: alpha from the brightest channel (soft), and a soft edge to the frame"""
    im = load(name)
    if im is None:
        return
    im = im.resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    v = a.max(axis=2)
    alpha = np.clip((v - lo) / (hi - lo), 0, 1)
    alpha = alpha * alpha * (3 - 2 * alpha)
    yy, xx = np.mgrid[0:size, 0:size]
    d = np.maximum(np.abs(xx - size / 2), np.abs(yy - size / 2)) / (size / 2)
    alpha *= np.clip((1 - d) / 0.08, 0, 1)
    # un-premultiply a little so the dark edges do not go grey on the dark layer behind
    rgba = np.dstack([a, alpha * 255]).astype(np.uint8)
    out = Image.fromarray(rgba, 'RGBA').filter(ImageFilter.SMOOTH)
    out.save(os.path.join(OUT, f'{name}.webp'), quality=86, method=6)


def medal(name, size=320):
    """the round medallion found by its bright gold rim, cut as a soft circle"""
    im = load(f'm-{name}')
    if im is None:
        return False
    a = np.asarray(im).astype(np.float32)
    v = a.max(axis=2)
    h, w = v.shape
    thr = 70 if name != 'sealed' else 34
    mask = v > thr
    # the centre: the rows / columns with enough of the bright round thing
    rows = np.where(mask.sum(axis=1) > w * 0.08)[0]
    cols = np.where(mask.sum(axis=0) > h * 0.08)[0]
    if not len(rows) or not len(cols):
        print('no medallion found in', name)
        return False
    cy, cx = (rows[0] + rows[-1]) / 2, (cols[0] + cols[-1]) / 2
    # the gold rim's outer edge: the outermost ring that is still mostly gold (the halo of coloured light beyond it is
    # left out); the sealed one has no gold — its edge is where its brightness falls under 60%
    yy, xx = np.mgrid[0:h, 0:w]
    d = np.hypot(xx - cx, yy - cy).astype(int)
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    gold = (R > 100) & (G > 60) & (B < 0.72 * G) & (R >= G * 0.95) & (R < G * 1.9)
    frac = np.bincount(d.ravel(), gold.ravel()) / np.maximum(1, np.bincount(d.ravel()))
    ring = [k for k in range(int(w * 0.23), int(w * 0.47)) if frac[k] > 0.3]
    if ring:
        r = max(ring) + 2
    else:
        prof = np.bincount(d.ravel(), v.ravel()) / np.maximum(1, np.bincount(d.ravel()))
        lo, hi = int(w * 0.27), int(w * 0.39)
        k = lo + int(np.argmax(prof[lo:hi]))
        peak = prof[k]
        while k < len(prof) - 1 and prof[k] > peak * 0.6:
            k += 1
        r = k - 1
    box = (int(cx - r), int(cy - r), int(cx + r), int(cy + r))
    crop = im.crop(box).resize((size, size), Image.LANCZOS)
    yy, xx = np.mgrid[0:size, 0:size]
    d = np.hypot(xx - (size - 1) / 2, yy - (size - 1) / 2) / (size / 2)
    alpha = np.clip((1.0 - d) / 0.025, 0, 1) * 255
    rgba = np.dstack([np.asarray(crop), alpha]).astype(np.uint8)
    Image.fromarray(rgba, 'RGBA').save(os.path.join(OUT, f'm-{name}.webp'), quality=88, method=6)
    print(f'm-{name}: centre ({cx:.0f},{cy:.0f}) r {r:.0f} of {w}')
    return True


def main():
    os.makedirs(OUT, exist_ok=True)
    page()
    on_black('book-closed')
    on_black('book-open')
    for m in MEDALS:
        medal(m)
    print('->', OUT, sorted(os.listdir(OUT)))


if __name__ == '__main__':
    sys.exit(main())
