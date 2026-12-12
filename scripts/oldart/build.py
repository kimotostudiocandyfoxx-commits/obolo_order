#!/usr/bin/env python3
"""Puts the repainted old art (design/style-ac/oldart/out, from design/style-ac-oldart-queue.json) back at the app's
paths with the old sizes: cut-outs fill the old picture's visible area (same anchor), plates are cropped to the old
aspect. icon-512 also makes icon-192 and apple-touch-icon. Usage: build.py [--only id,id] [--sheet out.jpg]"""
import json, os, sys
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
OUT = os.path.join(ROOT, 'design/style-ac/oldart/out')
OLD = os.path.join(ROOT, 'design/style-ac/oldart/old')  # the old pictures, kept for the sheet

def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ext = path.rsplit('.', 1)[1]
    if ext == 'webp':
        im.save(path, 'WEBP', quality=86, method=4)
    elif ext == 'jpg':
        im.convert('RGB').save(path, 'JPEG', quality=86, optimize=True, progressive=True)
    else:
        im.convert('RGB').save(path, 'PNG', optimize=True)

def cover(im, w, h):
    r = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def build(it):
    tgt = os.path.join(PUB, it['target'])
    oldkeep = os.path.join(OLD, it['target'])
    if not os.path.exists(oldkeep):  # the first build keeps the old picture: later builds measure from it
        os.makedirs(os.path.dirname(oldkeep), exist_ok=True)
        Image.open(tgt).save(oldkeep)
    old = Image.open(oldkeep)
    W, H = old.size
    if it['kind'] == 'cut':
        src = os.path.join(OUT, f"{it['id']}.alpha.png")
        if not os.path.exists(src):
            return False
        new = Image.open(src).convert('RGBA')
        nb = bbox(new)
        new = new.crop(nb)
        ob = bbox(old.convert('RGBA')) or (0, 0, W, H)
        bw, bh = ob[2] - ob[0], ob[3] - ob[1]
        canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        if it['id'] == 'button':  # a border-image frame: fills its old box exactly
            new = new.resize((bw, bh), Image.LANCZOS)
            canvas.alpha_composite(new, (ob[0], ob[1]))
            # the middle (inside the 90/170 slice, stretched under the label) is made plain so the words read
            from PIL import ImageFilter
            box = (178, 52, W - 178, H - 52)
            mid = canvas.crop(box).filter(ImageFilter.GaussianBlur(26))
            mask = Image.new('L', mid.size, 0)
            ImageDraw.Draw(mask).rounded_rectangle((0, 0, mid.width - 1, mid.height - 1), radius=24, fill=255)
            mask = mask.filter(ImageFilter.GaussianBlur(10))
            canvas.paste(mid, box[:2], mask)
        else:
            r = min(bw / new.width, bh / new.height)
            new = new.resize((max(1, round(new.width * r)), max(1, round(new.height * r))), Image.LANCZOS)
            x = ob[0] + (bw - new.width) // 2
            y = ob[3] - new.height  # same foot line as before
            canvas.alpha_composite(new, (x, y))
        save(canvas, tgt)
    else:
        src = os.path.join(OUT, f"{it['id']}.jpg")
        if not os.path.exists(src):
            return False
        new = cover(Image.open(src).convert('RGB'), W, H)
        save(new, tgt)
        if it['id'] == 'icon':
            save(new.resize((192, 192), Image.LANCZOS), os.path.join(PUB, 'icon-192.png'))
            save(new.resize((180, 180), Image.LANCZOS), os.path.join(PUB, 'apple-touch-icon.png'))
    return True

def sheet(items, path):
    T = 150
    done = [it for it in items if os.path.exists(os.path.join(OLD, it['target']))]
    cols = 6
    rows = (len(done) + cols - 1) // cols
    S = Image.new('RGB', (cols * (2 * T + 12), rows * (T + 18) + 40), (18, 18, 26))
    d = ImageDraw.Draw(S)
    try:
        from PIL import ImageFont
        f = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 13)
        ft = ImageFont.truetype('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 22)
    except Exception:
        f = ft = None
    d.text((10, 8), '残っていた古い絵 → AC の絵のタッチ（各組：左＝いま／右＝新しい）', fill=(240, 220, 170), font=ft)
    for i, it in enumerate(done):
        x, y = (i % cols) * (2 * T + 12), 40 + (i // cols) * (T + 18)
        for j, p in enumerate([os.path.join(OLD, it['target']), os.path.join(PUB, it['target'])]):
            im = Image.open(p).convert('RGBA'); im.thumbnail((T, T))
            bg = Image.new('RGBA', (T, T), (60, 60, 72, 255)); bg.alpha_composite(im, ((T - im.width) // 2, (T - im.height) // 2))
            S.paste(bg.convert('RGB'), (x + j * T, y))
        d.text((x + 2, y + T), it['id'], fill=(220, 220, 220), font=f)
    S.save(path, quality=82)

def main():
    q = json.load(open(os.path.join(ROOT, 'design/style-ac-oldart-queue.json')))
    only = None
    if '--only' in sys.argv:
        only = set(sys.argv[sys.argv.index('--only') + 1].split(','))
    skip = set()
    if '--skip' in sys.argv:
        skip = set(sys.argv[sys.argv.index('--skip') + 1].split(','))
    n = 0
    for it in q['items']:
        if (only and it['id'] not in only) or it['id'] in skip:
            continue
        n += build(it)
    print('built', n)
    if '--sheet' in sys.argv:
        sheet(q['items'], sys.argv[sys.argv.index('--sheet') + 1])

main()
