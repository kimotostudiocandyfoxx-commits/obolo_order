#!/usr/bin/env python3
"""Sheets for the GPT-Image-2.5 vs Seedream Flash lab (client 2026-12-05) + how much each picture changed OUTSIDE its
mask (mean absolute difference against the base, 0-255; the Flash pictures are compared on the same area).

  python3 scripts/planet-home/gpt-test-sheet.py <out dir>
"""
import re
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

OUT = sys.argv[1]
D = 'design/cast/gpt-test'
S = f'{D}/src'
cost = {m.group(1): m.group(2) for m in re.finditer(r'\| (\S+) \| 約([\d.]+)円', open(f'{D}/costs.md').read())}
try:
    F = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 20)
except OSError:
    F = ImageFont.load_default()


def outside(img, base, mask):
    img = img.convert('RGB').resize(base.size)
    inv = ImageChops.invert(mask.convert('L').resize(base.size))
    d = ImageChops.difference(img, base).convert('L')
    return ImageStat.Stat(d, inv).mean[0]


def sheet(kind, ids, flash, size, name):
    cols = ['GPT 2.5 Flare（部分の描き直し）', 'GPT 2.5 Sunburst（部分の描き直し）', 'Seedream Flash（今のやり方）']
    cw, ch = size
    rows = []
    stats = []
    for n, k in ids:
        base = Image.open(f'{S}/{kind}-base-{n}.jpg').convert('RGB')
        mask = Image.open(f'{S}/{kind}-mask-{n}.png')
        row = []
        for p, c in [(f'{D}/{kind}-flare-{n}-{k}.jpg', cost.get(f'{kind}-flare-{n}-{k}')), (f'{D}/{kind}-sunburst-{n}-{k}.jpg', cost.get(f'{kind}-sunburst-{n}-{k}')), (flash(n, k), '3.0' if kind == 'mars' else '2.9')]:
            im = Image.open(p).convert('RGB')
            o = outside(im, base, mask) if kind == 'merc' or 'gpt-test' in p else None
            stats.append((p, o))
            row.append((im.resize((cw, ch)), f'約{c}円' + (f'・枠の外の変化 {o:.1f}' if o is not None else '')))
        rows.append((f'{n} × {k}', row))
    W = 140 + 3 * (cw + 10)
    H = 50 + len(rows) * (ch + 46)
    o = Image.new('RGB', (W, H), (16, 16, 24))
    d = ImageDraw.Draw(o)
    for i, c in enumerate(cols):
        d.text((140 + i * (cw + 10), 12), c, fill=(240, 230, 200), font=F)
    for r, (lab, row) in enumerate(rows):
        y = 50 + r * (ch + 46)
        d.text((8, y + ch // 2), lab, fill=(220, 220, 220), font=F)
        for i, (im, cap) in enumerate(row):
            x = 140 + i * (cw + 10)
            o.paste(im, (x, y))
            d.text((x, y + ch + 8), cap, fill=(200, 220, 255), font=F)
    o.save(f'{OUT}/{name}')
    o.save(f'{D}/{name}')
    return stats


ids = [(n, k) for n in ['02', '03', '04'] for k in ['fox', 'rabbit']]
s1 = sheet('mars', ids, lambda n, k: f'design/cast/mars3/real-{n}-{k}.jpg', (360, 360), 'gpt-vs-flash.png')
ids = [(n, k) for n in ['09', '11', '19'] for k in ['fox', 'rabbit']]
s2 = sheet('merc', ids, lambda n, k: f'design/cast/ship-sea/test-{n}-{k}.jpg', (243, 432), 'gpt-vs-flash-mercury.png')
for p, v in s1 + s2:
    if v is not None:
        print(f'{p}: outside-mask change {v:.1f}')
