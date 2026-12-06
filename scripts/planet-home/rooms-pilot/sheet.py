"""Contact sheets for the rooms pilot: one per planet + an overview. Usage: python3 sheet.py <outdir>"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1]
D = 'design/cast/rooms-pilot'
names = json.load(open(f'{D}/names.json'))
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
font = lambda s: ImageFont.truetype(FONT, s) if os.path.exists(FONT) else ImageFont.load_default()
PL = [('saturn', '土星 マイレコード'), ('jupiter', '木星 ギャラリー'), ('uranus', '天王星 グッズ屋'),
      ('venus', '金星 マイラジオ局'), ('neptune', '海王星 マイゲームセンター'), ('pluto', '冥王星 マイ図書館')]
TW, TH = 270, 480


def tile(path, label):
    t = Image.new('RGB', (TW, TH + 34), (18, 18, 28))
    if os.path.exists(path):
        im = Image.open(path).convert('RGB').resize((TW, TH), Image.LANCZOS)
        t.paste(im, (0, 0))
    ImageDraw.Draw(t).text((6, TH + 6), label, fill=(240, 230, 200), font=font(17))
    return t


overview = []
for pl, title in PL:
    tiles = [tile(f'{D}/{pl}-{t}-sky.jpg', f'{t.upper()} {names.get(f"{pl}-{t}-sky", "")}') for t in 'abcdefgh']
    extra = [tile(f'{D}/{pl}-a-{c}.jpg', f'A {c}（色ちがい）') for c in ('pink', 'black') if os.path.exists(f'{D}/{pl}-a-{c}.jpg')]
    v2 = [tile(f'{D}/{pl}-{t}-v2-sky.jpg', f'{t.upper()} v2 {names.get(f"{pl}-{t}-sky", "")}') for t in 'abcdefgh' if os.path.exists(f'{D}/{pl}-{t}-v2-sky.jpg')]
    row1, row2, row3 = tiles[:4] + extra[:1], tiles[4:] + extra[1:], v2
    rows = [r for r in (row1, row2, row3) if r]
    cols = max(len(r) for r in rows)
    s = Image.new('RGB', (cols * (TW + 8) + 8, len(rows) * (TH + 42) + 56), (10, 10, 16))
    ImageDraw.Draw(s).text((10, 10), f'{title}：8タイプ（空色）＋色ちがい／下の段＝v2（場所を主役にした描き方）', fill=(255, 220, 120), font=font(26))
    for r, row in enumerate(rows):
        for c, t in enumerate(row):
            s.paste(t, (8 + c * (TW + 8), 56 + r * (TH + 42)))
    s.save(f'{OUT}/rooms-{pl}.png')
    overview.append((title, tiles))

# overview: one row per planet, 8 small tiles
sw, sh = 135, 240
ov = Image.new('RGB', (180 + 8 * (sw + 6), 40 + len(overview) * (sh + 12)), (10, 10, 16))
d = ImageDraw.Draw(ov)
d.text((10, 8), '各惑星の部屋 8タイプの試し（空色）', fill=(255, 220, 120), font=font(24))
for r, (title, tiles) in enumerate(overview):
    y = 40 + r * (sh + 12)
    d.text((10, y + sh // 2 - 12), title, fill=(230, 230, 240), font=font(17))
    for c, t in enumerate(tiles):
        ov.paste(t.crop((0, 0, TW, TH)).resize((sw, sh), Image.LANCZOS), (180 + c * (sw + 6), y))
ov.save(f'{OUT}/rooms-pilot.png')
print('ok')
