"""Oshi-katsu uchiwa face, drawn in CODE (design/spec/planet-mini-redesign.md): the member's favourite-thing sticker
(one generated or library picture) + a short word lettered with a real font (image models garble Japanese text),
on a round fan face with a coloured rim, a ribbon and painted dabs (hearts, stars; no glow). In the app the same is a
canvas texture on one small quad with a stick (1 draw call). Font: Mochiy Pop One (OFL, @fontsource/mochiy-pop-one).
python3 uchiwa.py icon.png "たこ焼き" "#e0607e" out.png FONT.ttf"""
import sys, math, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
icon_f, word, rim, out, font_f = sys.argv[1:6]
S = 640
im = Image.new('RGBA', (S, S + 260), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
cx, cy, R = S // 2, S // 2, S // 2 - 14
# stick + ribbon
d.rounded_rectangle((cx - 16, cy + R - 30, cx + 16, S + 250), 14, fill='#c9935a', outline='#6b4426', width=5)
d.polygon([(cx, cy + R + 10), (cx - 70, cy + R + 70), (cx - 40, cy + R + 85)], fill=rim, outline='#6b4426')
d.polygon([(cx, cy + R + 10), (cx + 70, cy + R + 70), (cx + 40, cy + R + 85)], fill=rim, outline='#6b4426')
d.ellipse((cx - 22, cy + R - 2, cx + 22, cy + R + 32), fill=rim, outline='#6b4426', width=4)
# face: rim + paper
d.ellipse((cx - R, cy - R, cx + R, cy + R), fill=rim, outline='#5a3a2a', width=6)
r2 = R - 34
d.ellipse((cx - r2, cy - r2, cx + r2, cy + r2), fill='#fffaf2')
random.seed(len(word))
for i in range(28):  # painted paper grain
    a, rr = random.random() * 6.28, random.random() * r2 * 0.9
    x, y = cx + math.cos(a) * rr, cy + math.sin(a) * rr
    d.ellipse((x - 18, y - 6, x + 18, y + 6), fill=(255, 236, 214, 60))
# sticker icon, upper part
ic = Image.open(icon_f).convert('RGBA')
bb = ic.getbbox(); ic = ic.crop(bb); ic.thumbnail((int(r2 * 1.25), int(r2 * 0.95)))
im.alpha_composite(ic, (cx - ic.width // 2, cy - int(r2 * 0.88)))
# the word: big, bold, white outline + dark outline (concert-fan lettering)
size = 118 if len(word) <= 3 else 96 if len(word) <= 4 else 78
f = ImageFont.truetype(font_f, size)
tw = d.textbbox((0, 0), word, font=f)
w, h = tw[2] - tw[0], tw[3] - tw[1]
tx, ty = cx - w // 2 - tw[0], cy + int(r2 * 0.42) - h // 2 - tw[1]
d.text((tx, ty), word, font=f, fill=rim, stroke_width=14, stroke_fill='#ffffff')
d.text((tx, ty), word, font=f, fill=rim, stroke_width=4, stroke_fill='#4a2a22')
# painted dabs: little hearts and stars round the rim
def heart(x, y, s, c):
    d.ellipse((x - s, y - s, x, y), fill=c); d.ellipse((x, y - s, x + s, y), fill=c); d.polygon([(x - s, y - s // 3), (x + s, y - s // 3), (x, y + s)], fill=c)
for a, kind in ((-2.6, 'h'), (-0.5, 's'), (0.35, 'h'), (2.75, 's')):
    x, y = cx + math.cos(a) * (R - 20), cy + math.sin(a) * (R - 20)
    if kind == 'h': heart(x, y, 16, '#ffffff')
    else: d.regular_polygon((x, y, 16), 4, rotation=45, fill='#fff6c8', outline='#5a3a2a')
im.save(out)
