import json, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
root = sys.argv[1]; outp = sys.argv[2]
F = '/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf'
f_t = ImageFont.truetype(F, 40); f_n = ImageFont.truetype(F, 30); f_s = ImageFont.truetype(F, 20); f_r = ImageFont.truetype(F, 24)
picks = json.load(open(f'{root}/design/style-ac/humor/picks.json'))
people = [('p1-teen-girl', '10代の女の子'), ('p4-man-20s', '20代の男性'), ('p7-woman-70s', '70代の女性')]
CW, CH = 330, 495; LW = 150; TOP = 170; PAD = 8
W = LW + len(picks) * (CW + PAD) + 20
H = TOP + len(people) * (CH + PAD) + 60 + 260 + 40
sheet = Image.new('RGB', (W, H), (16, 16, 22)); d = ImageDraw.Draw(sheet)
d.text((20, 18), '前のユーモアのあるペルソナを、新しい AC の絵のタッチで（試しの3人×8、背景つき）', font=f_t, fill=(240, 220, 170))
def comp(bgp, fgp):
    bg = Image.open(bgp).convert('RGB'); bw, bh = bg.size
    s = max(CW / bw, CH / bh); bg = bg.resize((int(bw * s) + 1, int(bh * s) + 1))
    l = (bg.width - CW) // 2; t = (bg.height - CH) // 2; bg = bg.crop((l, t, l + CW, t + CH)).convert('RGBA')
    fg = Image.open(fgp).convert('RGBA'); bb = fg.getbbox(); fg = fg.crop(bb)
    sc = min(CH * 0.9 / fg.height, CW * 0.92 / fg.width); fg = fg.resize((int(fg.width * sc), int(fg.height * sc)), Image.LANCZOS)
    x = (CW - fg.width) // 2; y = CH - fg.height - int(CH * 0.03)
    sh = Image.new('RGBA', (CW, CH), (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.ellipse((x + fg.width * 0.2, y + fg.height - 14, x + fg.width * 0.8, y + fg.height + 10), fill=(0, 0, 0, 110))
    sh = sh.filter(ImageFilter.GaussianBlur(8)); bg = Image.alpha_composite(bg, sh)
    a = fg.split()[3]; rim = Image.new('RGBA', fg.size, (255, 230, 180, 0)); rim.putalpha(a.filter(ImageFilter.MaxFilter(5)).point(lambda v: min(70, v)))
    bg.alpha_composite(rim, (x - 1, y)); bg.alpha_composite(fg, (x, y))
    return bg.convert('RGB')
for i, p in enumerate(picks):
    x = LW + i * (CW + PAD)
    d.text((x, 80), p['ja'], font=f_n if len(p['ja']) < 11 else f_r, fill=(245, 235, 210))
    desc = p['desc']; lines = [desc[j:j + 15] for j in range(0, len(desc), 15)]
    for k, ln in enumerate(lines[:2]): d.text((x, 120 + k * 24), ln, font=f_s, fill=(190, 190, 200))
    for r, (pid, lab) in enumerate(people):
        y = TOP + r * (CH + PAD)
        img = comp(f"{root}/{p['backdrop']}", f"{root}/design/style-ac/humor/out/{p['id']}/{pid}.alpha.png")
        sheet.paste(img, (x, y))
for r, (pid, lab) in enumerate(people):
    d.text((14, TOP + r * (CH + PAD) + 10), lab, font=f_s, fill=(220, 220, 230))
y0 = TOP + len(people) * (CH + PAD) + 20
d.text((14, y0 + 10), '筆あと（拡大）', font=f_s, fill=(220, 220, 230))
for i, p in enumerate(picks):
    im = Image.open(f"{root}/design/style-ac/humor/out/{p['id']}/p4-man-20s.jpg").convert('RGB')
    w, h = im.size; c = im.crop((int(w * 0.33), int(h * 0.42), int(w * 0.33) + 260, int(h * 0.42) + 260)).resize((CW, 260))
    sheet.paste(c, (LW + i * (CW + PAD), y0))
sheet.save(outp, quality=88)
print(outp, sheet.size)
