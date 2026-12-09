#!/usr/bin/env python3
"""
The talk art pack: the painted pictures (design/cast/talk-pack, scripts/talk-pack/mk-queue.py) → the app's files.

- sfx/ink-*, marks/*: painted on flat light grey → keyed here (distance from the background colour, a soft edge, the
  background only where it touches the border, so the white outline inside a letter stays) → trimmed WebP with alpha.
- sfx/magic-*: painted on pure black, used with a screen blend → trimmed WebP on black (no alpha needed).
- poses/<who>/*: cut by Runware (<id>.png) → trimmed so the feet sit on the bottom edge, scaled to the character's stand
  height, WebP with alpha.
Writes apps/web/public/talk/{sfx,poses}/… and apps/web/public/talk/art-pack.json (id, file, size, anchor, blend).
Only the ids listed in KEEP (curated by eye) are built.

  python3 -I scripts/talk-pack/build.py
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

SRC = 'design/cast/talk-pack'
OUT = 'apps/web/public/talk'
MANIFEST = os.path.join(OUT, 'art-pack.json')
KEEP = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'keep.json')))
STAND_H = {'kimorin': 900, 'mikie': 1021, 'misako': 1021}


def key_grey(path: str) -> Image.Image:
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    border = np.concatenate([im[0], im[-1], im[:, 0], im[:, -1]])
    bg = np.median(border, axis=0)
    d = np.sqrt(((im - bg) ** 2).sum(axis=2))
    # every pixel of the background grey goes (also the pockets between letters and speed strokes and inside counters):
    # the letters are black ink with a white outline, both far from the grey, so nothing of them is near it
    near = d < 26
    outside = ndimage.binary_opening(near, iterations=1) | (near & ndimage.binary_erosion(near, iterations=1))
    alpha = np.where(outside, 0.0, 1.0)
    # a soft 1–2px edge where the colour is between background and ink
    soft = np.clip((d - 10) / 30, 0, 1)
    ring = ndimage.binary_dilation(outside, iterations=2) & ~ndimage.binary_erosion(outside, iterations=1)
    alpha = np.where(ring, np.minimum(alpha + soft, 1.0) * soft, alpha)
    # despill: edge pixels pulled away from the grey
    rgb = im.copy()
    a3 = alpha[..., None]
    with np.errstate(invalid='ignore', divide='ignore'):
        un = np.where(a3 > 0.02, (im - bg * (1 - a3)) / np.maximum(a3, 0.02), im)
    rgb = np.where(ring[..., None], np.clip(un, 0, 255), rgb)
    out = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def trim(im: Image.Image, pad: int = 8) -> Image.Image:
    bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    if not bb:
        return im
    l, t, r, b = bb
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def trim_black(im: Image.Image, pad: int = 16) -> Image.Image:
    g = im.convert('L').point(lambda v: 255 if v > 18 else 0)
    bb = g.getbbox()
    if not bb:
        return im
    l, t, r, b = bb
    return im.crop((max(0, l - pad), max(0, t - pad), min(im.width, r + pad), min(im.height, b + pad)))


def main() -> None:
    entries = []
    for sid in KEEP.get('sfx', []):
        for style in ('ink', 'magic'):
            src = os.path.join(SRC, 'sfx', f'{style}-{sid}.jpg')
            if not os.path.exists(src) or f'{style}-{sid}' in KEEP.get('drop', []):
                continue
            if style == 'ink':
                im = trim(key_grey(src))
                blend = 'normal'
            else:
                im = trim_black(Image.open(src).convert('RGB'))
                blend = 'screen'
            im.thumbnail((900, 600))
            dst = os.path.join(OUT, 'sfx', f'{style}-{sid}.webp')
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            im.save(dst, 'WEBP', quality=88, method=6)
            entries.append({'id': f'sfx/{style}-{sid}', 'kind': 'sfx', 'style': style, 'text': KEEP['text'][sid],
                            'file': f'/talk/sfx/{style}-{sid}.webp', 'size': list(im.size), 'anchor': [0.5, 0.5], 'blend': blend})
    for mid in KEEP.get('marks', []):
        src = os.path.join(SRC, 'marks', f'{mid}.jpg')
        if not os.path.exists(src):
            continue
        if mid == 'focus-burst':
            # the burst's lines as black ink, everything light see-through (the centre stays open over the scene)
            g = np.asarray(Image.open(src).convert('L')).astype(np.float32)
            a = np.clip((200 - g) / 160, 0, 1) * 255
            im = Image.fromarray(np.dstack([np.zeros_like(g), np.zeros_like(g), np.zeros_like(g), a]).astype(np.uint8), 'RGBA')
            im = im.resize((720, 720), Image.LANCZOS)
        else:
            im = trim(key_grey(src))
            im.thumbnail((480, 480))
        dst = os.path.join(OUT, 'sfx', f'mark-{mid}.webp')
        im.save(dst, 'WEBP', quality=88, method=6)
        entries.append({'id': f'marks/{mid}', 'kind': 'mark', 'file': f'/talk/sfx/mark-{mid}.webp', 'size': list(im.size), 'anchor': [0.5, 0.5], 'blend': 'normal'})
    for who, poses in KEEP.get('poses', {}).items():
        for pid in poses:
            src = os.path.join(SRC, 'poses', who, f'{pid}.png')
            again = os.path.join(SRC, 'poses', who, f'{pid}-c.png')
            if os.path.exists(again):
                src = again
            if not os.path.exists(src):
                print('missing cut', src, file=sys.stderr)
                continue
            im = trim(Image.open(src).convert('RGBA'), pad=4)
            # feet on the bottom edge, the same height as the character's stand art
            k = STAND_H[who] / im.height
            im = im.resize((max(1, round(im.width * k)), STAND_H[who]), Image.LANCZOS)
            dst = os.path.join(OUT, 'poses', who, f'{pid}.webp')
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            im.save(dst, 'WEBP', quality=86, method=6)
            entries.append({'id': f'poses/{who}/{pid}', 'kind': 'pose', 'who': who, 'pose': pid,
                            'file': f'/talk/poses/{who}/{pid}.webp', 'size': list(im.size), 'anchor': [0.5, 1.0], 'baseline': 'feet'})
    json.dump({'note': 'talk art pack (scripts/talk-pack/build.py); anchor = [x, y] of the image used as its point; '
               'blend screen = painted on black, add it with mix-blend-mode: screen', 'items': entries},
              open(MANIFEST, 'w'), ensure_ascii=False, indent=1)
    print(len(entries), 'entries')


if __name__ == '__main__':
    main()
