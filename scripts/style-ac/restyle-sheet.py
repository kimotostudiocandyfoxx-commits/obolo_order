#!/usr/bin/env python3
"""Old / new comparison sheet for one restyle area: python3 scripts/style-ac/restyle-sheet.py <area> <out.jpg> [old_rev]
Old = the area item's first ref at old_rev (default HEAD~0 of the base commit given), new = design/style-ac/rs/<area>/<id>."""
import io
import json
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

area, out = sys.argv[1], sys.argv[2]
rev = sys.argv[3] if len(sys.argv) > 3 else 'HEAD'
FONT = '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc'
f = ImageFont.truetype(FONT, 14)
ft = ImageFont.truetype(FONT, 24)
q = json.load(open(f'design/style-ac-rs-{area}-queue.json'))
T = 200
cells = []
for it in q['items']:
    iid = it['id']
    cut = it.get('background') == 'transparent'
    newp = f'design/style-ac/rs/{area}/{iid}.alpha.png' if cut else f'design/style-ac/rs/{area}/{iid}.jpg'
    if not os.path.exists(newp):
        continue
    try:
        b = subprocess.run(['git', 'show', f'{rev}:{it["refs"][0]}'], capture_output=True, check=True).stdout
        old = Image.open(io.BytesIO(b))
    except Exception:
        old = None
    cells.append((iid, old, Image.open(newp)))


def thumb(im):
    bg = Image.new('RGB', (T, T), (40, 40, 52))
    if im is None:
        return bg
    im = im.convert('RGBA')
    im.thumbnail((T, T))
    bg.paste(im, ((T - im.width) // 2, (T - im.height) // 2), im)
    return bg


cols = 4
rows = (len(cells) + cols - 1) // cols
W, H = cols * (2 * T + 16), 50 + rows * (T + 24)
sheet = Image.new('RGB', (W, max(H, 80)), (18, 18, 26))
d = ImageDraw.Draw(sheet)
d.text((12, 12), f'{area}：いまの絵（左）→ 塗りなおし（右）', font=ft, fill=(240, 220, 170))
for k, (iid, old, new) in enumerate(cells):
    x, y = (k % cols) * (2 * T + 16) + 8, 50 + (k // cols) * (T + 24)
    sheet.paste(thumb(old), (x, y))
    sheet.paste(thumb(new), (x + T, y))
    d.text((x, y + T + 3), iid[-40:], font=f, fill=(200, 200, 210))
sheet.save(out, quality=85)
print(out, len(cells))
