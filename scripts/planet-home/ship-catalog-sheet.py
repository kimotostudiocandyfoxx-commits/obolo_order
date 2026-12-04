"""Build numbered catalog sheets of the ship concepts: each green-key ship cut out and set on the Mercury night sea."""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

root, out_prefix = sys.argv[1], sys.argv[2]
q = json.load(open(os.path.join(root, 'design/ship-catalog-art-queue.json'), encoding='utf-8'))
art = os.path.join(root, 'design/cast/ship-catalog')
bg = Image.open(os.path.join(root, 'apps/web/public/planets/bg-mercury.webp')).convert('RGB')
font = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 34)
TW, TH = 480, 640


def cut(im):
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # green dominance → transparency (soft edge), then remove the green spill
    d = g - np.maximum(r, b)
    alpha = np.clip(1 - (d - 30) / 70, 0, 1)
    spill = g > np.maximum(r, b)
    a[..., 1] = np.where(spill, np.maximum(r, b) + (g - np.maximum(r, b)) * 0.15, g)
    rgba = np.dstack([a, alpha * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA').filter(ImageFilter.SMOOTH)


def tile(item, n):
    p = os.path.join(art, f"{item['id']}.jpg")
    t = bg.resize((TW, int(bg.height * TW / bg.width))).crop((0, 0, TW, TH)) if bg.height * TW / bg.width >= TH else bg.resize((TW, TH))
    t = t.copy()
    if os.path.exists(p):
        s = cut(Image.open(p))
        s.thumbnail((TW - 20, TH - 70))
        t.paste(s, ((TW - s.width) // 2, 10 + (TH - 70 - s.height) // 2), s)
    else:
        ImageDraw.Draw(t).text((20, TH // 2), '（まだ）', font=font, fill='white')
    d = ImageDraw.Draw(t)
    d.rectangle((0, TH - 58, TW, TH), fill=(10, 14, 30))
    d.text((14, TH - 52), f"{n}  {item['ja']}", font=font, fill=(255, 236, 190))
    return t


items = [x for x in q['items'] if not x.get('drop')]
per = 12
for s in range(0, len(items), per):
    chunk = items[s:s + per]
    cols = 4
    rows = (len(chunk) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * TW + (cols + 1) * 12, rows * TH + (rows + 1) * 12), (6, 8, 18))
    for i, it in enumerate(chunk):
        n = int(it['id'].split('-')[1])
        sheet.paste(tile(it, n), (12 + (i % cols) * (TW + 12), 12 + (i // cols) * (TH + 12)))
    name = f"{out_prefix}.png" if s == 0 else f"{out_prefix}-{s // per + 1}.png"
    sheet.save(name)
    print(name)
