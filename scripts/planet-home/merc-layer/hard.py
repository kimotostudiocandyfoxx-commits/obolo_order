"""hard.py rig.json out pair... (pair = design/char): full-res close-ups around the cut"""
import json, sys
sys.argv[0] = __file__
from compose import compose
from PIL import Image, ImageDraw, ImageFont
rigs = json.load(open(sys.argv[1]))
out = sys.argv[2]
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 18)
except Exception:
    font = None
tiles = []
for pair in sys.argv[3:]:
    dsg, k = pair.split('/')
    rig = rigs[dsg]
    img, char, (s, ox, oy) = compose(rig, k)
    e = rig['edge']
    x0 = max(0, e[0][0] - 30); x1 = min(1024, e[-1][0] + 30)
    a = char.split()[3].getbbox()
    y0 = max(0, (a[1] if a else 0) - 20); y1 = min(1024, max(p[1] for p in e) + 70)
    bg = Image.new('RGBA', img.size, (38, 44, 70, 255)); bg.alpha_composite(img)
    c = bg.crop((x0, y0, x1, y1))
    c.thumbnail((620, 520), Image.LANCZOS)
    t = Image.new('RGB', (630, 550), (16, 16, 24))
    t.paste(c.convert('RGB'), ((630 - c.size[0]) // 2, 28))
    ImageDraw.Draw(t).text((8, 4), pair, fill='yellow', font=font)
    tiles.append(t)
cols = 3
sheet = Image.new('RGB', (630 * cols, 550 * ((len(tiles) + cols - 1) // cols)), (16, 16, 24))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % cols) * 630, (i // cols) * 550))
sheet.save(out)
