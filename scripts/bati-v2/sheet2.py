#!/usr/bin/env python3
"""Bati v2 round 2 contact sheet: per food, the round-1 v2 rows (before: accent a | b), then the round-2 rows
(after: moon egg a | b, sun egg a | b), then the expression sheets of the round-2 picks.
Usage: python3 -I scripts/bati-v2/sheet2.py <pictures dir> <out.png>"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1], sys.argv[2]
q = json.load(open('design/bati-v2-art-queue.json'))
ja = {i['id']: i.get('ja', i['id']) for i in q['items']}
FOODS = [('takoyaki', 'たこ焼き'), ('melonpan', 'メロンパン'), ('daifuku', 'いちご大福'), ('ramen', 'ラーメン')]
VIBES = [('kawaii', 'かわいい'), ('kakkoii', 'かっこいい'), ('fushigi', 'ふしぎ'), ('itazura', 'いたずら')]
CELL, PAD, LAB, GAP = 220, 12, 40, 28
font_paths = ['/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc']
fp = next((p for p in font_paths if os.path.exists(p)), None)
F = ImageFont.truetype(fp, 17) if fp else ImageFont.load_default()
H = ImageFont.truetype(fp, 26) if fp else ImageFont.load_default()


def pic(name):
    for ext in ('.png', '.jpg'):
        p = os.path.join(src, name + ext)
        if os.path.exists(p):
            im = Image.open(p).convert('RGBA')
            im.thumbnail((CELL - 14, CELL - 14))
            return im
    return None


def acc(i):
    # the accessory, last part of the ja label
    j = ja.get(i, '')
    return j[j.rfind('・') + 1:].rstrip('）').replace('a ', '').replace('an ', '')[:22] if '・' in j else ''


rows = []  # (title, [(label, image)])
for fid, fja in FOODS:
    rows.append((f'{fja}　まえ（第1回 v2）：赤系＋土星 ｜ 青系＋海王星', [(vja, pic(f'v2-{fid}-{t}-{v}')) for t in 'ab' for v, vja in VIBES]))
    for egg, eja in (('moon', '月の卵'), ('sun', '太陽の卵')):
        rows.append((f'{fja}　あと（第2回）{eja}：いちご赤＋土星 ｜ 空色＋海王星', [(f'{vja} {acc(f"v3-{fid}-{egg}-{t}-{v}")}', pic(f'v3-{fid}-{egg}-{t}-{v}')) for t in 'ab' for v, vja in VIBES]))
names = [f[:-4] for f in os.listdir(src) if f.startswith('sheet-v3-') and f.endswith('.png')]
sheets = sorted({n[len('sheet-'):n.rfind('-')] for n in names})
fj = {'smile': 'うれしい', 'sparkle': 'わくわく', 'surprise': 'びっくり', 'think': 'かんがえ中', 'shy': '照れ', 'talk': 'しゃべる'}
for s in sheets:
    rows.append((f'表情シート：{ja.get(s, s)[:60]}', [('もと', pic(s))] + [(fj[f], pic(f'sheet-{s}-{f}')) for f in fj]))

cols = max(len(r[1]) for r in rows)
W = PAD + cols * (CELL + PAD) + GAP
Ht = PAD + len(rows) * (LAB + CELL + 28 + PAD)
sheet = Image.new('RGB', (W, Ht), (24, 22, 40))
d = ImageDraw.Draw(sheet)
y = PAD
for title, cells in rows:
    d.text((PAD, y), title, font=H, fill=(240, 220, 160))
    y += LAB
    for k, (label, im) in enumerate(cells):
        x = PAD + k * (CELL + PAD) + (GAP if len(cells) == 8 and k >= 4 else 0)
        d.rounded_rectangle([x, y, x + CELL, y + CELL], 16, fill=(236, 232, 244))
        if im is not None:
            sheet.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2), im)
        else:
            d.text((x + 20, y + CELL // 2), '（なし）', font=F, fill=(120, 110, 140))
        d.text((x + 4, y + CELL + 4), label[:20], font=F, fill=(230, 230, 240))
    y += CELL + 28 + PAD
sheet.save(out, optimize=True)
print(out, sheet.size)
