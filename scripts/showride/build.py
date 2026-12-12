#!/usr/bin/env python3
"""Puts a planet's repainted show / ride / sky pictures (design/style-ac/showride/<planet>, painted from
design/style-ac-showride-<planet>-queue.json) back at the app's paths with the old sizes. Plates are cropped to the old
aspect; cut-outs fill the old picture's visible box ('fill': exactly, 'fit': same foot line); frames with a screen get
their screen punched out again at the box the show already uses (lib/player/marsShow.ts MARS_SCREENS), so no code
moves. The first build keeps the old picture in <dir>/old for the sheet. Usage: build.py mars [--sheet out.jpg]"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
planet = sys.argv[1]
Q = json.load(open(os.path.join(ROOT, f'design/style-ac-showride-{planet}-queue.json')))
OUT = os.path.join(ROOT, f'design/style-ac/showride/{planet}')
OLD = os.path.join(OUT, 'old')
SCREENS = {'mars-show__board-a': (0.0742, 0.2199, 0.8522, 0.4861), 'mars-show__board-b': (0.0755, 0.1759, 0.849, 0.537),
           'mars-show__board-c': (0.123, 0.2305, 0.7539, 0.4893), 'mars-show__screen-frame': (0.0977, 0.2303, 0.8047, 0.4688),
           'mars-show__sky-screen': (0.138, 0.2627, 0.724, 0.4595)}

def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if path.endswith('.webp'):
        im.save(path, 'WEBP', quality=86, method=4)
    else:
        im.convert('RGB').save(path, 'JPEG', quality=86, optimize=True, progressive=True)

def cover(im, w, h):
    r = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def build(it):
    tgt = os.path.join(PUB, it['target'])
    keep = os.path.join(OLD, it['target'].replace('/', '__'))
    if not os.path.exists(keep):
        os.makedirs(OLD, exist_ok=True)
        Image.open(tgt).save(keep)
    old = Image.open(keep)
    W, H = old.size
    if it['kind'] == 'cut':
        src = os.path.join(OUT, f"{it['id']}.alpha.png")
        if not os.path.exists(src):
            return False
        new = Image.open(src).convert('RGBA')
        nb = bbox(new)
        if not nb:
            return False
        new = new.crop(nb)
        ob = bbox(old.convert('RGBA')) or (0, 0, W, H)
        bw, bh = ob[2] - ob[0], ob[3] - ob[1]
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        if it.get('fit') == 'fill':
            canvas.alpha_composite(new.resize((bw, bh), Image.LANCZOS), (ob[0], ob[1]))
        else:
            r = min(bw / new.width, bh / new.height)
            new = new.resize((max(1, round(new.width * r)), max(1, round(new.height * r))), Image.LANCZOS)
            canvas.alpha_composite(new, (ob[0] + (bw - new.width) // 2, ob[3] - new.height))
        box = SCREENS.get(it['id'])
        if box:  # the screen stays exactly where the show draws the film
            x, y, w, h = box[0] * W, box[1] * H, box[2] * W, box[3] * H
            hole = Image.new('L', (W, H), 0)
            ImageDraw.Draw(hole).rectangle((x, y, x + w, y + h), fill=255)
            hole = hole.filter(ImageFilter.GaussianBlur(2))
            a = canvas.getchannel('A')
            a = Image.composite(Image.new('L', (W, H), 0), a, hole)
            canvas.putalpha(a)
        save(canvas, tgt)
    else:
        src = os.path.join(OUT, f"{it['id']}.jpg")
        if not os.path.exists(src):
            return False
        save(cover(Image.open(src).convert('RGB'), W, H), tgt)
    return True

def font(n):
    try:
        return ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', n)
    except OSError:
        return ImageFont.load_default()

def sheet(items, path):
    T = 170
    cells = []
    for it in items:
        keep = os.path.join(OLD, it['target'].replace('/', '__'))
        tgt = os.path.join(PUB, it['target'])
        if not os.path.exists(keep):
            continue
        pair = Image.new('RGB', (T * 2 + 6, T + 22), (22, 20, 34))
        for i, p in enumerate([keep, tgt]):
            im = Image.open(p).convert('RGBA')
            im.thumbnail((T, T))
            bg = Image.new('RGBA', (T, T), (52, 48, 72, 255))
            bg.alpha_composite(im, ((T - im.width) // 2, (T - im.height) // 2))
            pair.paste(bg.convert('RGB'), (i * (T + 6), 0))
        ImageDraw.Draw(pair).text((4, T + 4), it['id'].split('__')[-1] + '（左：いま／右：新しい）', fill=(235, 225, 200), font=font(12))
        cells.append(pair)
    cols = 5
    rows = (len(cells) + cols - 1) // cols
    cw, ch = T * 2 + 6, T + 22
    out = Image.new('RGB', (cols * (cw + 8), rows * (ch + 8) + 40), (12, 12, 20))
    ImageDraw.Draw(out).text((10, 12), f'{planet}：見て楽しむ・旅して楽しむ・上空の絵（いま → AC の新しい絵）', fill=(255, 230, 170), font=font(20))
    for i, c in enumerate(cells):
        out.paste(c, ((i % cols) * (cw + 8), 40 + (i // cols) * (ch + 8)))
    out.save(path, quality=82)

done = [it for it in Q['items'] if build(it)]
print(f'{len(done)}/{len(Q["items"])} built')
if '--sheet' in sys.argv:
    sheet(Q['items'], sys.argv[sys.argv.index('--sheet') + 1])
