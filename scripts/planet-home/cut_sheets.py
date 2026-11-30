#!/usr/bin/env python3
"""M-R370: before / after close-ups of re-cut figures on a dark and a light background — for each name: the figure of
before (git ref, default HEAD) and the figure of now (the working tree), each on the night sky and on white, plus a
zoomed close-up of the region where the two differ most.
  python3 scripts/planet-home/cut_sheets.py <out dir> <name> [<name> …] [--before <dir with the webp of before>]
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLE = os.path.join(HERE, '../../apps/web/public/planets/sample')
DARK = (28, 22, 48)
LIGHT = (250, 250, 250)
T = 260


def tile(fig, bg, side=T):
    t = Image.new('RGBA', (side, side), bg + (255,))
    f = fig.copy()
    f.thumbnail((side - 10, side - 10), Image.LANCZOS)
    t.alpha_composite(f, ((side - f.width) // 2, (side - f.height) // 2))
    return t.convert('RGB')


def zoom(before, after, bg):
    """the 64 px window (of the after picture's frame) where the alpha differs most, ×4, before | after"""
    b = before.resize(after.size, Image.LANCZOS)
    da = np.abs(np.asarray(b)[..., 3].astype(np.int32) - np.asarray(after)[..., 3].astype(np.int32))
    w = 48
    best, at = -1, (0, 0)
    H, W = da.shape
    for y in range(0, max(1, H - w), 8):
        for x in range(0, max(1, W - w), 8):
            s = da[y:y + w, x:x + w].sum()
            if s > best:
                best, at = s, (x, y)
    x, y = at
    out = []
    for im in (b, after):
        c = im.crop((x, y, x + w, y + w)).resize((T // 2 * 2 // 2 * 2, T // 2 * 2 // 2 * 2), Image.NEAREST)
        t = Image.new('RGBA', c.size, bg + (255,))
        t.alpha_composite(c)
        out.append(t.convert('RGB'))
    return out


def sheet(name, before_dir, out):
    before = Image.open(os.path.join(before_dir, name + '.webp')).convert('RGBA')
    after = Image.open(os.path.join(SAMPLE, name + '.webp')).convert('RGBA')
    tiles = [tile(before, DARK), tile(after, DARK), tile(before, LIGHT), tile(after, LIGHT)]
    zd = zoom(before, after, DARK)
    zl = zoom(before, after, LIGHT)
    s = Image.new('RGB', (T * 4 + 50, T + 40 + T + 10), (40, 40, 40))
    d = ImageDraw.Draw(s)
    for i, (t, label) in enumerate(zip(tiles, ['before (dark)', 'after (dark)', 'before (light)', 'after (light)'])):
        s.paste(t, (10 + i * (T + 10), 30))
        d.text((14 + i * (T + 10), 10), label, fill=(230, 230, 230))
    for i, t in enumerate(zd + zl):
        s.paste(t.resize((T, T), Image.NEAREST), (10 + i * (T + 10), T + 40))
    d.text((10, T + 32), f'{name} — close-up of where the cut changed most (before | after on dark, before | after on light)', fill=(230, 230, 230))
    os.makedirs(out, exist_ok=True)
    s.save(os.path.join(out, name + '.jpg'), quality=88)


if __name__ == '__main__':
    out = sys.argv[1]
    bdir = sys.argv[sys.argv.index('--before') + 1] if '--before' in sys.argv else None
    names = [a for a in sys.argv[2:] if not a.startswith('--') and a != bdir]
    for n in names:
        sheet(n, bdir, out)
        print(n)
