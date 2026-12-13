#!/usr/bin/env python3
"""
Brush sprites (client 2026-12-13): cut the GPT-painted white sheets (design/style-ac/brush/out/brush/<sheet>.alpha.png)
into single sprites, make them pure white with their own light and dark kept (the bristle ridges), and pack them into
WebP atlases for the app:
  apps/web/public/brush/brush-<n>.webp + atlas.json   (lib/brush/atlas.ts reads it)
  apps/web/public/brush/canvas.webp                    (the grade's painted-canvas texture, 512 square)
  design/style-ac/brush/sheet.jpg                      (every sprite, tinted, on a dark ground — to look at)

  python3 design/style-ac/brush/tools/pack.py
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
SRC = os.path.join(ROOT, 'design/style-ac/brush/out/brush')
PUB = os.path.join(ROOT, 'apps/web/public/brush')
SHEET = 2048
KIND = {'bold-long': 'bold', 'bold-mid': 'mid', 'thin': 'thin', 'dry': 'dry', 'glitter': 'glitter', 'motes': 'mote', 'bloom': 'bloom',
        'sweep': 'sweep', 'stars': 'star', 'rim': 'rim', 'knife': 'knife', 'trail': 'trail',
        # the three moods (client 2026-12-13): 神秘的 / 魔法的 / 神々しい
        'smoke': 'smoke', 'rune': 'rune', 'spiral': 'spiral', 'glyph': 'glyph', 'burst': 'burst', 'ray': 'ray', 'halo': 'halo', 'feather': 'feather',
        # the world's moving elements (client 2026-12-13): water, spray, flame, cloud, rain, snow, ember, ripple, sparkle, aurora, veil
        'water': 'water', 'spray': 'spray', 'flame': 'flame', 'cloud': 'cloud', 'rain': 'rain', 'snow': 'snow', 'ember': 'ember',
        'ripple': 'ripple', 'sparkle': 'sparkle', 'aurora': 'aurora', 'veil': 'veil'}
# the longest side a sprite keeps (CSS draws them smaller; 2× for sharp phones)
MAXSIDE = {'sweep': 768, 'bold': 400, 'trail': 400, 'bloom': 320, 'knife': 320, 'dry': 320, 'mid': 288, 'thin': 288, 'rim': 288,
           'glitter': 64, 'mote': 72, 'star': 96,
           'smoke': 320, 'rune': 96, 'spiral': 320, 'glyph': 448, 'burst': 224, 'ray': 448, 'halo': 320, 'feather': 160,
           'water': 320, 'spray': 160, 'flame': 192, 'cloud': 384, 'rain': 96, 'snow': 48, 'ember': 48, 'ripple': 256,
           'sparkle': 128, 'aurora': 448, 'veil': 448}
# how far apart broken bits of one stroke may be and still count as one (px at the painted size)
JOIN = {'glitter': 3, 'mote': 4, 'star': 6, 'sweep': 40, 'dry': 26, 'trail': 26, 'smoke': 24, 'rune': 10, 'glyph': 30, 'burst': 18, 'feather': 10, 'spiral': 22,
        'water': 24, 'spray': 14, 'flame': 14, 'cloud': 30, 'rain': 3, 'snow': 3, 'ember': 3, 'ripple': 18, 'sparkle': 8, 'aurora': 30, 'veil': 40}


# strokes painted on a slant are turned level (their length along +x), so code's rotation means the stroke's direction
LEVEL = {'bold', 'mid', 'thin', 'dry', 'sweep', 'trail', 'ray', 'knife', 'water', 'rain', 'flame'}


def level(im):
    a = np.array(im)[..., 3].astype(np.float64)
    ys, xs = np.nonzero(a > 40)
    if len(xs) < 50:
        return im
    w = a[ys, xs]
    mx, my = np.average(xs, weights=w), np.average(ys, weights=w)
    cov = np.cov(np.vstack([xs - mx, ys - my]), aweights=w)
    vals, vecs = np.linalg.eigh(cov)
    vx, vy = vecs[:, 1]
    ang = np.degrees(np.arctan2(vy, vx))
    # keep the head (heavier end) where it was: never flip by more than 90 degrees
    if ang > 90:
        ang -= 180
    if ang < -90:
        ang += 180
    out = im.rotate(ang, resample=Image.BICUBIC, expand=True)
    bb = out.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    return out.crop(bb) if bb else out


def whiten(rgba):
    """pure white paint, its own light and dark kept: grey from the painted colour, stretched so the paint body is white"""
    a = rgba[..., 3].astype(np.float32)
    lum = (rgba[..., :3].astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32))
    body = lum[a > 128]
    hi = np.percentile(body, 92) if body.size else 255.0
    lo = np.percentile(body, 5) if body.size else 0.0
    # keep some of the ridges' shading (never darker than ~55%) so a tint still reads as paint, not a flat shape
    v = np.clip((lum - lo) / max(1.0, hi - lo), 0, 1)
    v = 0.55 + 0.45 * v
    out = np.zeros_like(rgba)
    out[..., :3] = (v[..., None] * 255).astype(np.uint8)
    out[..., 3] = rgba[..., 3]
    return out


def cut(name):
    kind = KIND[name]
    im = np.array(Image.open(os.path.join(SRC, f'{name}.alpha.png')).convert('RGBA'))
    a = im[..., 3]
    mask = a > 10
    grown = ndimage.binary_dilation(mask, iterations=JOIN.get(kind, 14))
    lab, n = ndimage.label(grown)
    H, W = a.shape
    sprites = []
    for i, sl in enumerate(ndimage.find_objects(lab), 1):
        if sl is None:
            continue
        ys, xs = sl
        part = (lab[sl] == i) & mask[sl]
        if part.sum() < (60 if kind in ('glitter', 'mote', 'star', 'rune', 'feather') else 900):
            continue
        y0, y1 = max(0, ys.start - 6), min(H, ys.stop + 6)
        x0, x1 = max(0, xs.start - 6), min(W, xs.stop + 6)
        crop = im[y0:y1, x0:x1].copy()
        keep = ndimage.binary_dilation((lab[y0:y1, x0:x1] == i), iterations=2)
        crop[..., 3] = np.where(keep, crop[..., 3], 0)
        spr = Image.fromarray(whiten(crop), 'RGBA')
        if kind in LEVEL:
            spr = level(spr)
        m = MAXSIDE[kind]
        if max(spr.size) > m:
            s = m / max(spr.size)
            spr = spr.resize((max(1, round(spr.width * s)), max(1, round(spr.height * s))), Image.LANCZOS)
        sprites.append(spr)
    # big first: the reading order of a sheet is its left-to-right, top-to-bottom layout
    return kind, sprites


def pack(items):
    """shelf packer: (name, kind, image) → sheets of SHEET², frames"""
    items = sorted(items, key=lambda t: -t[2].height)
    sheets, frames = [], {}
    cur, x, y, shelf = None, 0, 0, 0
    for name, kind, im in items:
        w, h = im.size
        if cur is None or x + w > SHEET:
            x, y, shelf = 0, y + shelf + 2, 0
        if cur is None or y + h > SHEET:
            cur = Image.new('RGBA', (SHEET, SHEET), (0, 0, 0, 0))
            sheets.append(cur)
            x, y, shelf = 0, 0, 0
        cur.paste(im, (x, y))
        frames[name] = {'s': len(sheets) - 1, 'x': x, 'y': y, 'w': w, 'h': h, 'kind': kind}
        x += w + 2
        shelf = max(shelf, h)
    return sheets, frames


def main():
    os.makedirs(PUB, exist_ok=True)
    items = []
    for name in KIND:
        p = os.path.join(SRC, f'{name}.alpha.png')
        if not os.path.exists(p):
            print('missing', name)
            continue
        kind, sprites = cut(name)
        print(f'{name}: {len(sprites)} sprites')
        for j, s in enumerate(sprites):
            items.append((f'{kind}-{name}-{j}', kind, s))
    if not items:
        sys.exit('no sheets')
    sheets, frames = pack(items)
    out = []
    for i, sh in enumerate(sheets):
        # crop the empty bottom of the last sheet
        bb = sh.getbbox() or (0, 0, 1, 1)
        sh = sh.crop((0, 0, SHEET, min(SHEET, bb[3] + 2)))
        fn = f'brush-{i}.webp'
        sh.save(os.path.join(PUB, fn), 'WEBP', quality=74, method=6, alpha_quality=72)
        out.append({'src': fn, 'w': sh.width, 'h': sh.height})
    manifest = {'version': 1, 'sheets': out, 'frames': frames, 'canvas': 'canvas.webp'}
    can = os.path.join(SRC, 'canvas.jpg')
    if os.path.exists(can):
        Image.open(can).convert('L').resize((512, 512), Image.LANCZOS).convert('RGB').save(os.path.join(PUB, 'canvas.webp'), 'WEBP', quality=80)
    json.dump(manifest, open(os.path.join(PUB, 'atlas.json'), 'w'), indent=1)
    # the look sheet: every sprite tinted gold or violet on a dark ground, with its name
    cols, cell = 8, 220
    rows = (len(items) + cols - 1) // cols
    look = Image.new('RGB', (cols * cell, rows * cell + 40), (14, 12, 26))
    d = ImageDraw.Draw(look)
    try:
        font = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', 14)
    except OSError:
        font = ImageFont.load_default()
    d.text((10, 10), f'筆の素材 {len(items)}個（白で描いてコードで色付け）', fill=(240, 220, 170), font=font)
    for k, (name, kind, im) in enumerate(sorted(items)):
        r, c = divmod(k, cols)
        t = im.copy()
        t.thumbnail((cell - 20, cell - 40))
        col = (255, 196, 107) if k % 2 == 0 else (190, 170, 255)
        arr = np.array(t).astype(np.float32)
        arr[..., :3] = arr[..., :3] * np.array(col, np.float32) / 255
        t = Image.fromarray(arr.astype(np.uint8), 'RGBA')
        look.paste(t, (c * cell + (cell - t.width) // 2, 40 + r * cell + (cell - 30 - t.height) // 2), t)
        d.text((c * cell + 6, 40 + r * cell + cell - 22), name, fill=(150, 150, 170), font=font)
    look.save(os.path.join(ROOT, 'design/style-ac/brush/sheet.jpg'), quality=85)
    print(f'{len(items)} sprites, {len(sheets)} atlases', [o['src'] for o in out])


if __name__ == '__main__':
    main()
