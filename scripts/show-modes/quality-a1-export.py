#!/usr/bin/env python3
"""Export the quality-a1 pictures (design/cast/quality-a1, painted by the ui-art workflow from
design/quality-a1-art-queue.json) into the app: trimmed to what is drawn, sized for their use, webp.
A cut-out the workflow could not make (Runware's cut failed) is cut here from its flat grey background.

  python3 scripts/show-modes/quality-a1-export.py
"""
import os
from collections import deque

from PIL import Image, ImageFilter

SRC = 'design/cast/quality-a1'
PUB = 'apps/web/public/planets'


def cut_grey(jpg: str) -> Image.Image:
    """the flat light-grey (#C8C8C8) around the thing → transparent: flood from the edges over near-grey pixels, a soft edge"""
    im = Image.open(jpg).convert('RGB')
    w, h = im.size
    px = im.load()
    bg = (200, 200, 200)
    near = lambda c: sum((a - b) ** 2 for a, b in zip(c, bg)) < 22 ** 2 and max(c) - min(c) < 14
    mask = Image.new('L', (w, h), 255)
    m = mask.load()
    q = deque([(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)])
    seen = bytearray(w * h)
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        if not near(px[x, y]):
            continue
        m[x, y] = 0
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nx, ny = x + dx, y + dy
            if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx]:
                q.append((nx, ny))
    mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.2))
    out = im.convert('RGBA')
    out.putalpha(mask)
    return out


def src(id: str) -> Image.Image:
    png = f'{SRC}/{id}.png'
    return Image.open(png).convert('RGBA') if os.path.exists(png) else cut_grey(f'{SRC}/{id}.jpg')


def trim(im: Image.Image) -> Image.Image:
    a = im.getchannel('A').point(lambda v: 255 if v > 12 else 0)
    return im.crop(a.getbbox())


def fit(im: Image.Image, max_w: int, max_h: int) -> Image.Image:
    k = min(1.0, max_w / im.width, max_h / im.height)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def save(im: Image.Image, path: str, q: int = 88):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path, 'WEBP', quality=q, method=6)
    print(path, im.size, os.path.getsize(path) // 1024, 'KB')


# the kart: a square whose width is the kart's (the race's ride builder places the rider in a square kart picture)
k = trim(src('saturn-kart-back'))
side = k.width
sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
sq.paste(k, (0, side - k.height), k)
save(sq.resize((640, 640), Image.LANCZOS), f'{PUB}/saturn/race/kart-back.webp')
print('kart square: kart top at', round((side - k.height) / side, 4))

save(fit(trim(src('saturn-gate')), 1100, 900), f'{PUB}/saturn/race/gate.webp')
for s in 'abcd':
    save(fit(trim(src(f'saturn-side-{s}')), 600, 720), f'{PUB}/saturn/race/side-{s}.webp')
save(fit(trim(src('mars-ufo-back')), 1000, 700), f'{PUB}/mars-show/ufo-back.webp')
save(fit(trim(src('venus-board-back')), 560, 900), f'{PUB}/venus-show/board-back.webp')
for s in 'ab':
    save(fit(trim(src(f'venus-beacon-{s}')), 520, 760), f'{PUB}/venus-show/beacon-{s}.webp')
save(fit(trim(src('pluto-skijump')), 900, 900), f'{PUB}/sky-jump/pluto-skijump.webp')
