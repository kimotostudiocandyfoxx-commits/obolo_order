#!/usr/bin/env python3
"""Put the restyled pictures (scripts/style-ac/restyle.py → design/style-ac/rs/<area>/) back where the app reads them,
at the same path, size and format, so nothing else in the app changes.

  scenes     centre-cropped to the old picture's aspect, resized to its size
  cut-outs   the painting's own alpha (<id>.alpha.png) cleaned (no colour under clear pixels), the figure scaled to the
             old figure's height and laid on the old figure's foot line and middle (anchors and hit areas stay right)
  icon-512   also writes icon-192.png and apple-touch-icon.png from it

Areas whose items name their app file as the first ref: homes objects plates oldart people figs bases moods.
(stills and chars are built by scripts/stills/build-ac.py and scripts/cast/build-ac.py with RS_* folders.)

  python3 scripts/style-ac/restyle-install.py homes objects …   [--skip=id,id]
"""
import json
import os
import sys

import numpy as np
from PIL import Image

AREAS = ['homes', 'objects', 'plates', 'oldart', 'people', 'figs', 'bases', 'moods']
args = [a for a in sys.argv[1:] if not a.startswith('--')]
skip = set()
for a in sys.argv[1:]:
    if a.startswith('--skip='):
        skip |= set(a[7:].split(','))


def save(im, path):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.webp':
        im.save(path, 'WEBP', quality=80, method=6)
    elif ext in ('.jpg', '.jpeg'):
        im.convert('RGB').save(path, 'JPEG', quality=88, optimize=True, progressive=True)
    else:
        im.save(path, 'PNG', optimize=True)


def scene(new, old_size):
    W, H = old_size
    w, h = new.size
    if w / h > W / H:
        cw = round(h * W / H)
        new = new.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else:
        ch = round(w * H / W)
        new = new.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
    return new.resize((W, H), Image.LANCZOS)


def bbox(a, t=24):
    ys, xs = np.where(a > t)
    if not len(ys):
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def cutout(new, old):
    """new RGBA painting → the old picture's canvas, the figure on the old figure's box (height, foot line, middle)"""
    a = np.asarray(new.convert('RGBA')).copy()
    a[a[..., 3] < 12] = 0
    new = Image.fromarray(a, 'RGBA')
    nb = bbox(a[..., 3])
    ob = bbox(np.asarray(old.convert('RGBA'))[..., 3])
    W, H = old.size
    if not nb or not ob:
        return new.resize((W, H), Image.LANCZOS)
    fig = new.crop(nb)
    ow, oh = ob[2] - ob[0], ob[3] - ob[1]
    s = min(oh / fig.height, ow * 1.15 / fig.width)
    fig = fig.resize((max(1, round(fig.width * s)), max(1, round(fig.height * s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    cx = (ob[0] + ob[2]) / 2
    canvas.alpha_composite(fig, (round(cx - fig.width / 2), ob[3] - fig.height))
    out = np.asarray(canvas).copy()
    out[out[..., 3] < 12] = 0
    return Image.fromarray(out, 'RGBA')


def install(area):
    q = json.load(open(f'design/style-ac-rs-{area}-queue.json'))
    src = f'design/style-ac/rs/{area}'
    done, missing = [], []
    for it in q['items']:
        iid, target = it['id'], it['refs'][0]
        if iid in skip:
            continue
        cut = it.get('background') == 'transparent'
        p = f'{src}/{iid}.alpha.png' if cut else f'{src}/{iid}.jpg'
        if not os.path.exists(p):
            missing.append(iid)
            continue
        old = Image.open(target)
        new = Image.open(p)
        im = cutout(new, old) if cut else scene(new.convert('RGB'), old.size)
        if not cut and old.mode == 'RGBA':
            im = im.convert('RGBA')
        save(im, target)
        if target.endswith('icon-512.png'):
            save(im.resize((192, 192), Image.LANCZOS), target.replace('icon-512', 'icon-192'))
            save(im.resize((180, 180), Image.LANCZOS).convert('RGB'), target.replace('icon-512.png', 'apple-touch-icon.png'))
        done.append(iid)
    print(f'{area}: {len(done)} installed, {len(missing)} missing {missing[:8]}')


for a in args or AREAS:
    install(a)
