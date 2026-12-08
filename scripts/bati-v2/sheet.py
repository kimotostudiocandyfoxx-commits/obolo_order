#!/usr/bin/env python3
"""Bati v2 contact sheet: per food, the v1 row (4 forms) then the two v2 rows (accent a / b, 4 vibes), then the
expression sheets. Usage: python3 -I scripts/bati-v2/sheet.py <pictures dir> <out.png>"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

src, out = sys.argv[1], sys.argv[2]
q = json.load(open('design/bati-v2-art-queue.json'))
ja = {i['id']: i.get('ja', i['id']) for i in q['items']}
FOODS = [('takoyaki', 'たこ焼き'), ('melonpan', 'メロンパン'), ('daifuku', 'いちご大福'), ('ramen', 'ラーメン')]
VIBES = [('kawaii', 'かわいい'), ('kakkoii', 'かっこいい'), ('fushigi', 'ふしぎ'), ('itazura', 'いたずら')]
CELL, PAD, LAB = 300, 16, 40
font_paths = ['/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc','/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc', '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc']
fp = next((p for p in font_paths if os.path.exists(p)), None)
F = ImageFont.truetype(fp, 22) if fp else ImageFont.load_default()
H = ImageFont.truetype(fp, 30) if fp else ImageFont.load_default()

def pic(name):
    for ext in ('.png', '.jpg'):
        p = os.path.join(src, name + ext)
        if os.path.exists(p):
            im = Image.open(p).convert('RGBA')
            im.thumbnail((CELL - 20, CELL - 20))
            return im
    return None

rows = []  # (title, [(label, image)])
for fid, fja in FOODS:
    v1 = sorted([i['id'] for i in q['items'] if i['id'].startswith(f'v1-{fid}-')])
    rows.append((f'{fja}　v1（いま）', [(ja[i].split(' ', 2)[-1], pic(i)) for i in v1]))
    for t, acc in (('a', 'コーラルピンク＋土星'), ('b', 'ティール＋海王星')):
        rows.append((f'{fja}　v2（{acc}）', [(vja, pic(f'v2-{fid}-{t}-{v}')) for v, vja in VIBES]))
names = [f[:-4] for f in os.listdir(src) if f.startswith('sheet-') and f.endswith('.png')]
sheets = sorted({n[len('sheet-'):n.rfind('-')] for n in names})
for s in sheets:
    faces = ['smile', 'sparkle', 'surprise', 'think', 'shy', 'talk']
    fj = {'smile': 'うれしい', 'sparkle': 'わくわく', 'surprise': 'びっくり', 'think': 'かんがえ中', 'shy': '照れ', 'talk': 'しゃべる'}
    rows.append((f'表情シート：{ja.get(s, s)}', [('もと', pic(s))] + [(fj[f], pic(f'sheet-{s}-{f}')) for f in faces]))

cols = max(len(r[1]) for r in rows)
W = PAD + cols * (CELL + PAD)
Ht = PAD + len(rows) * (LAB + CELL + 34 + PAD)
sheet = Image.new('RGB', (W, Ht), (24, 22, 40))
d = ImageDraw.Draw(sheet)
y = PAD
for title, cells in rows:
    d.text((PAD, y), title, font=H, fill=(240, 220, 160))
    y += LAB
    for k, (label, im) in enumerate(cells):
        x = PAD + k * (CELL + PAD)
        d.rounded_rectangle([x, y, x + CELL, y + CELL], 18, fill=(236, 232, 244))
        if im is not None:
            sheet.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2), im)
        else:
            d.text((x + 20, y + CELL // 2), '（なし）', font=F, fill=(120, 110, 140))
        d.text((x + 6, y + CELL + 4), label[:16], font=F, fill=(230, 230, 240))
    y += CELL + 34 + PAD
sheet.save(out, optimize=True)
print(out, sheet.size)
