"""Round 3 sheets: (1) the starter line-up — men 4/8/15 + 5 new, women's 8 with the hood up; (2) the angled head-swap test."""
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
C = Path('design/style-ac/persona-system/concepts3'); C2 = Path('design/style-ac/persona-system/concepts2')
F = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', 30); FS = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', 24)
names = {c['n']: c['ja'] for c in json.load(open(C2 / 'concepts.json'))}
names.update({17: '黒曜の祭服パーカー', 18: '夜行テックポンチョ', 19: '影の巡礼者', 20: '深淵のスタジャン', 21: '月蝕の修道服'})
def pic(n, g):
    p = C / f'out/c{n:02d}-{g}.jpg'
    return Image.open(p if p.exists() else C2 / f'out/c{n:02d}-{g}.jpg').convert('RGB'), p.exists()
BG = (16, 15, 26); GOLD = (240, 220, 170); NEWC = (150, 220, 255)
W, H, TOP = 300, 450, 70
rows = [('男性', 'm', [4, 8, 15, 17, 18, 19, 20, 21]), ('女性（全員フードをかぶる）', 'f', [1, 3, 5, 7, 9, 11, 13, 16])]
s = Image.new('RGB', (W * 8, 70 + (H + TOP + 20) * 2), BG); d = ImageDraw.Draw(s)
d.text((14, 16), '秘密結社スターター 第3回　男性：4・8・15を残して新案5つ／女性：8つ全部フードをかぶる', fill=GOLD, font=F)
for r, (label, g, ns) in enumerate(rows):
    y = 70 + r * (H + TOP + 20)
    for i, n in enumerate(ns):
        im, new = pic(n, g); im.thumbnail((W - 8, H)); s.paste(im, (i * W + (W - im.width) // 2, y + TOP))
        d.text((i * W + 8, y + 6), f'{n}. {names[n]}', fill=NEWC if new else GOLD, font=FS)
        d.text((i * W + 8, y + 36), ('新しい' if new else '前回から') + ('（フードを直した）' if new and g == 'f' else ''), fill=(170, 170, 190), font=FS)
s.save(C / 'sheets/lineup3.jpg', quality=88)
# head-swap test: per body the painted head, then 2 test people (heads cropped big) and one full body
bodies = ['c04-m', 'c08-m', 'c15-m', 'c01-f', 'c03-f', 'c13-f', 'c16-f']
cw, ch = 260, 300; fw = 230
t = Image.new('RGB', (cw * 3 + fw + 20, 70 + len(bodies) * (ch + 40)), BG); d = ImageDraw.Draw(t)
d.text((14, 16), 'ななめのポーズで顔をはめ込んだ試し（左：元の絵／中・右：架空の2人／一番右：全身）', fill=GOLD, font=FS)
for r, b in enumerate(bodies):
    y = 70 + r * (ch + 40)
    x0, y0, x1, y1 = json.load(open(C / f'heads/crops/{b}.json'))['box']
    box = (x0 + 96, y0 + 40, x1 - 96, y1 - 40)
    srcs = [C / f'heads/bodies/{b}.png'] + sorted((C / 'final').glob(f'{b}-p*.png'))
    n = int(b[1:3]); d.text((8, y + 4), f'{n}. {names[n]}', fill=GOLD, font=FS)
    for i, p in enumerate(srcs[:3]):
        im = Image.open(p).convert('RGB').crop(box).resize((cw - 10, ch - 10)); t.paste(im, (i * cw + 5, y + 34))
    full = Image.open(srcs[1]).convert('RGB'); full.thumbnail((fw, ch)); t.paste(full, (cw * 3 + 10 + (fw - full.width) // 2, y + 34))
t.save(C / 'sheets/headswap3.jpg', quality=88)
print(s.size, t.size)
