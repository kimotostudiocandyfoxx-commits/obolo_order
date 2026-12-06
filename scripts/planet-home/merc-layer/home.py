"""home.py rig.json out.png : phone-size Mercury home (390x844 @2x) with 8 layered boats at HARBOUR_SPOTS"""
import json, sys
sys.argv[0] = __file__
from compose import compose
from PIL import Image, ImageDraw, ImageFont, ImageOps
rigs = json.load(open(sys.argv[1]))
out = sys.argv[2]
Z = 2
W, H = 390 * Z, 844 * Z
bg = Image.open('apps/web/public/planets/bg-mercury.webp').convert('RGBA')
# cover
sc = max(W / bg.size[0], H / bg.size[1])
bg = bg.resize((round(bg.size[0] * sc), round(bg.size[1] * sc)), Image.LANCZOS)
bg = bg.crop(((bg.size[0] - W) // 2, (bg.size[1] - H) // 2, (bg.size[0] - W) // 2 + W, (bg.size[1] - H) // 2 + H))
SPOTS = [(0.5, 0.75, 0.78), (0.27, 0.905, 1), (0.73, 0.905, 1), (0.39, 0.615, 0.58), (0.66, 0.615, 0.58),
         (0.16, 0.75, 0.78), (0.84, 0.75, 0.78), (0.12, 0.615, 0.58)]
PEOPLE = [('09', 'misako', 'MISAKO', True), ('01', 'kimorin', 'KIMORIN★', False), ('08', 'mikie', 'MIKIE★DRILL', True),
          ('03', 'monban', 'MONBAN', False), ('07', 'hipokin', 'ヒポキン', True), ('06', 'bossg', 'ボスG', False),
          ('11', 'freezy', 'フリージー', True), ('12', 'gari', 'ガリみ♡', False)]
MINI_W = 104 * 1.6
font = ImageFont.truetype('/usr/share/fonts/truetype/fonts-japanese-gothic.ttf', 11 * Z)
items = []
for (x, bottom, size), (d, k, name, flip) in zip(SPOTS, PEOPLE):
    img, _, _ = compose(rigs[d], k)
    if flip:
        img = ImageOps.mirror(img)
    bb = img.split()[3].getbbox()
    w = MINI_W * size * Z
    s = w / 1024
    im = img.resize((round(1024 * s), round(1024 * s)), Image.LANCZOS)
    left = x * W - im.size[0] / 2
    top = bottom * H - bb[3] * s
    items.append((bottom, im, left, top, name, x * W, bottom * H))
for bottom, im, left, top, *_ in sorted(items, key=lambda t: t[0]):
    bg.alpha_composite(im, (int(left), int(top)))
d = ImageDraw.Draw(bg)
for bottom, im, left, top, name, cx, by in items:
    tw = d.textlength(name, font=font)
    pad = 6 * Z
    box = [cx - tw / 2 - pad, by + 2 * Z, cx + tw / 2 + pad, by + 2 * Z + 17 * Z]
    d.rounded_rectangle(box, radius=9 * Z, fill=(0, 0, 0, 170))
    d.text((cx - tw / 2, by + 4 * Z), name, font=font, fill='white')
bg.convert('RGB').save(out)
