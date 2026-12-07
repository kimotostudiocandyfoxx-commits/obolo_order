#!/usr/bin/env python3
"""Export 火星のショー's shared pictures (design/cast/mars-show, painted by the UI art workflow from
design/mars-show-art-queue.json) to apps/web/public/planets/mars-show as webp (client 2026-12-07).

  - backdrops (sky, drive-in deck, beams, haze): the painted jpg as it is
  - cut-outs: the cut png trimmed to what is drawn (a skyline keeps its full width so it still repeats sideways)
  - frames (board-*, screen-frame): the magenta screen made see-through (the digest is drawn behind the frame) and where
    it is measured — written to mars-show/screens.json (MarsShow.tsx's MARS_SCREENS carries the same numbers)

  python3 scripts/show-modes/mars-show-export.py [name …]   (names: only those pictures; screens.json keeps the rest)
"""
import json
import os
import sys

import numpy as np
from PIL import Image

SRC = 'design/cast/mars-show'
OUT = 'apps/web/public/planets/mars-show'
FLAT = ['sky-a', 'sky-b', 'drivein', 'drivein-wide', 'beams', 'neon-haze', 'card-chase', 'card-drive']
FRAMES = ['board-a', 'board-b', 'board-c', 'screen-frame', 'sky-screen-a']
# the design picked of two painted (audit 2026-12-07: the drive-in's own screen, not a billboard's) and the one left out
RENAME = {'sky-screen-a': 'sky-screen'}
SKIP = {'sky-screen-b'}
# the longest side kept (drawn small and often: smaller files decode quicker on a phone)
MAX = {'tower': 1100, 'disc': 512, 'skyline': 1536, 'arch': 1400, 'bridge': 1400, 'deck': 1536, 'board': 1200, 'screen': 1536}


def save(im: Image.Image, name: str, q: int = 82):
    im.save(os.path.join(OUT, f'{RENAME.get(name, name)}.webp'), 'WEBP', quality=q, method=6)


def fit(im: Image.Image, longest: int) -> Image.Image:
    k = min(1.0, longest / max(im.size))
    return im if k >= 1 else im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)


def main():
    os.makedirs(OUT, exist_ok=True)
    only = set(sys.argv[1:])
    sp = os.path.join(OUT, 'screens.json')
    screens = json.load(open(sp)) if only and os.path.exists(sp) else {}
    names = sorted({f[:-4] for f in os.listdir(SRC) if f.endswith('.jpg')} - SKIP)
    for n in names:
        if only and n not in only:
            continue
        if n == 'beams':
            # light on black → light with its own see-through (alpha = its brightness, colour = light ÷ alpha): laid over
            # the deck with plain alpha it looks as the 'screen' blend did, without a full-screen blend every frame
            # (audit 2026-12-07: the blend alone cost half the drive-in's frame rate on a big screen)
            rgb = np.asarray(Image.open(os.path.join(SRC, 'beams.jpg')).convert('RGB')).astype(np.float32) / 255
            al = rgb.max(axis=2, keepdims=True)
            # the near-black floor goes fully clear (its colour would be noise ÷ a tiny alpha: a heavy file)
            al = np.where(al < 0.05, 0, al)
            col = np.where(al > 0, rgb / np.maximum(al, 1e-3), 0)
            out = np.concatenate([col, al], axis=2)
            fit(Image.fromarray((out * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA'), 1280).save(
                os.path.join(OUT, 'beams.webp'), 'WEBP', quality=70, alpha_quality=55, method=6)
            continue
        if n in FLAT:
            im = Image.open(os.path.join(SRC, f'{n}.jpg')).convert('RGB')
            # a mode card is shown small: 960 px wide is plenty
            save(fit(im, 960) if n.startswith('card') else im, n, 80)
            continue
        png = os.path.join(SRC, f'{n}.png')
        if not os.path.exists(png):
            print('no cut-out:', n, file=sys.stderr)
            continue
        im = Image.open(png).convert('RGBA')
        kind = n.split('-')[0]
        if n in FRAMES:
            a = np.asarray(im).astype(np.int16)
            r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
            m = np.minimum(r, b) - g
            screen = m > 140
            # the screen: the rows and columns that are mostly solid magenta (stray pink glints elsewhere do not count)
            cols = screen.sum(axis=0)
            rows = screen.sum(axis=1)
            xs = np.where(cols > cols.max() * 0.5)[0]
            ys = np.where(rows > rows.max() * 0.5)[0]
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            alpha = np.clip((140 - m) / 50, 0, 1) * al
            # inside the screen box everything goes (the frame's glow over the picture stays as the frame's own pixels)
            alpha[y0:y1, x0:x1] = np.where(m[y0:y1, x0:x1] > 60, 0, alpha[y0:y1, x0:x1])
            a[..., 3] = alpha.astype(np.int16)
            out = Image.fromarray(a.astype(np.uint8), 'RGBA')
            W, H = out.size
            screens[RENAME.get(n, n)] = [round(x0 / W, 4), round(y0 / H, 4), round((x1 - x0) / W, 4), round((y1 - y0) / H, 4)]
            save(fit(out, MAX.get(kind, 1200)), n, 85)
            continue
        box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if box and kind == 'skyline':
            box = (0, box[1], im.width, im.height)
        elif box and kind == 'deck':
            box = (0, box[1], im.width, im.height)
        if box:
            im = im.crop(box)
        save(fit(im, MAX.get(kind, 1200)), n, 84)
    json.dump(screens, open(os.path.join(OUT, 'screens.json'), 'w'), indent=1)
    print(json.dumps(screens))


if __name__ == '__main__':
    main()
