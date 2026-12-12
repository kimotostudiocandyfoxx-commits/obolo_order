"""One sheet per planet: women's 8 on top, men's 8 below, each on the planet's own home stage (softened), the name and a
one-line description under each picture, reused ones marked. python3 sheet.py <repo root> <planet> <out.jpg> <stage image>"""
import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
root, planet, outp, stage = sys.argv[1:5]
F = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
f_t = ImageFont.truetype(F, 40); f_r = ImageFont.truetype(F, 30); f_n = ImageFont.truetype(F, 26); f_s = ImageFont.truetype(F, 19)
types = [t for t in json.load(open(f'{root}/design/style-ac/personas-v4/planets.json'))['types'] if t['planet'] == planet]
JA = {'mercury': '水星', 'venus': '金星', 'mars': '火星', 'jupiter': '木星', 'saturn': '土星', 'uranus': '天王星', 'neptune': '海王星', 'pluto': '冥王星'}
CW, CH = 330, 495; PAD = 8; CAP = 92; ROWH = 56 + CH + CAP
W = 20 + 8 * (CW + PAD) + 12; H = 90 + 2 * ROWH + 30
sheet = Image.new('RGB', (W, H), (16, 16, 22)); d = ImageDraw.Draw(sheet)
d.text((20, 22), f'{JA[planet]}のペルソナ（見た目がいいものだけ・女性8／男性8）', font=f_t, fill=(240, 225, 185))
st = Image.open(stage).convert('RGB')
st = ImageEnhance.Brightness(st.filter(ImageFilter.GaussianBlur(3))).enhance(0.8)


def bg_cell(i):
    # a different slice of the stage for each cell, so the row reads as one place
    bw, bh = st.size; s = CH / bh * 1.15; im = st.resize((int(bw * s), int(bh * s)))
    span = max(1, im.width - CW); l = int(span * (i % 8) / 7); t = (im.height - CH) // 2
    return im.crop((l, t, l + CW, t + CH)).convert('RGBA')


def comp(i, fgp):
    bg = bg_cell(i)
    fg = Image.open(fgp).convert('RGBA'); bb = fg.getbbox(); fg = fg.crop(bb)
    sc = min(CH * 0.92 / fg.height, CW * 0.94 / fg.width); fg = fg.resize((int(fg.width * sc), int(fg.height * sc)), Image.LANCZOS)
    x = (CW - fg.width) // 2; y = CH - fg.height - int(CH * 0.025)
    sh = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.ellipse((x + fg.width * 0.2, y + fg.height - 14, x + fg.width * 0.8, y + fg.height + 10), fill=(0, 0, 0, 120))
    bg = Image.alpha_composite(bg, sh.filter(ImageFilter.GaussianBlur(8)))
    a = fg.split()[3]; rim = Image.new('RGBA', fg.size, (255, 240, 220, 0)); rim.putalpha(a.filter(ImageFilter.MaxFilter(5)).point(lambda v: min(60, v)))
    bg.alpha_composite(rim, (x - 1, y)); bg.alpha_composite(fg, (x, y))
    return bg.convert('RGB')


def wrap(s, n):
    return [s[j:j + n] for j in range(0, len(s), n)]


for r, (g, lab) in enumerate((('f', '女性'), ('m', '男性'))):
    y0 = 90 + r * ROWH
    d.text((20, y0 + 10), lab, font=f_r, fill=(220, 220, 235))
    for i, t in enumerate([t for t in types if t['gender'] == g][:8]):
        x = 20 + i * (CW + PAD); y = y0 + 56
        alpha = t['sample'].replace('.jpg', '.alpha.png')
        try:
            sheet.paste(comp(i, f'{root}/{alpha}'), (x, y))
        except FileNotFoundError:
            d.rectangle((x, y, x + CW, y + CH), outline=(90, 90, 100)); d.text((x + 20, y + CH // 2), 'まだ', font=f_n, fill=(150, 150, 160))
        name = t['ja'] + ('（再利用）' if t.get('reused') else '')
        d.text((x, y + CH + 8), name, font=f_n if len(name) <= 12 else f_s, fill=(245, 235, 210))
        for k, ln in enumerate(wrap(t['desc'], 17)[:2]):
            d.text((x, y + CH + 44 + k * 23), ln, font=f_s, fill=(185, 185, 198))
sheet.save(outp, quality=86)
print(outp, sheet.size)
