#!/usr/bin/env python3
"""Puts a planet's level-up repaints (design/style-ac/showride2/<planet>, from design/style-ac-showride2-<planet>-queue.json)
back at the app's paths with the old sizes (WebP q80). Plates are cropped to the old aspect. Cut-outs fill the old picture's
visible box ('fill' exactly, 'fit' on the same foot line); every hole the old picture had inside its silhouette (a film
screen, a window, a booth's glass) is punched out again at exactly the same place, so no show code moves; alpha is cleaned
(faint alpha and colour under transparent pixels zeroed). Rooms: the one painted base per type gives all ten colours —
each colour takes the old picture of that colour's LAB mean/spread (Reinhard colour transfer). The old pictures are kept
once in <dir>/old for the sheet. Usage: build2.py <planet> [--sheet out.jpg]"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageCms

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, 'apps/web/public')
planet = sys.argv[1]
Q = json.load(open(os.path.join(ROOT, f'design/style-ac-showride2-{planet}-queue.json')))
OUT = os.path.join(ROOT, f'design/style-ac/showride2/{planet}')
OLD = os.path.join(OUT, 'old')
SRGB = ImageCms.createProfile('sRGB')
LAB = ImageCms.createProfile('LAB')
TO_LAB = ImageCms.buildTransformFromOpenProfiles(SRGB, LAB, 'RGB', 'LAB')
TO_RGB = ImageCms.buildTransformFromOpenProfiles(LAB, SRGB, 'LAB', 'RGB')

def save(im, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if im.mode == 'RGBA':
        a = np.array(im)
        a[a[..., 3] < 14] = 0  # faint alpha + colour under it (the iPad box, homefix 2026-12-12)
        im = Image.fromarray(a, 'RGBA')
    im.save(path, 'WEBP', quality=80, method=5)

def keep_old(target):
    keep = os.path.join(OLD, target.replace('/', '__'))
    if not os.path.exists(keep):
        os.makedirs(OLD, exist_ok=True)
        Image.open(os.path.join(PUB, target)).save(keep)
    return Image.open(keep)

def cover(im, w, h):
    r = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * r), round(im.height * r)), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))

def holes(old):
    """transparent pixels of the old picture NOT connected to its border: the screens / windows inside the object"""
    a = np.array(old.getchannel('A')) < 40
    h, w = a.shape
    seen = np.zeros_like(a)
    stack = [(y, x) for x in range(w) for y in (0, h - 1) if a[y, x]] + [(y, x) for y in range(h) for x in (0, w - 1) if a[y, x]]
    for p in stack:
        seen[p] = True
    while stack:
        y, x = stack.pop()
        for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= yy < h and 0 <= xx < w and a[yy, xx] and not seen[yy, xx]:
                seen[yy, xx] = True
                stack.append((yy, xx))
    inner = a & ~seen
    # ignore specks: only holes that are a real part of the picture
    return inner if inner.sum() > h * w * 0.004 else None

def bbox(im):
    return im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()

def build_cut(it, old):
    src = os.path.join(OUT, f"{it['id']}.alpha.png")
    if not os.path.exists(src):
        return None
    new = Image.open(src).convert('RGBA')
    nb = bbox(new)
    if not nb:
        return None
    new = new.crop(nb)
    o = old.convert('RGBA')
    W, H = o.size
    ob = bbox(o) or (0, 0, W, H)
    bw, bh = ob[2] - ob[0], ob[3] - ob[1]
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    if it.get('fit') == 'fill':
        canvas.alpha_composite(new.resize((bw, bh), Image.LANCZOS), (ob[0], ob[1]))
    else:
        r = min(bw / new.width, bh / new.height)
        new = new.resize((max(1, round(new.width * r)), max(1, round(new.height * r))), Image.LANCZOS)
        canvas.alpha_composite(new, (ob[0] + (bw - new.width) // 2, ob[3] - new.height))
    hl = holes(o)
    if hl is not None:
        m = Image.fromarray((hl * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.5))
        a = np.array(canvas.getchannel('A')).astype(np.float32) * (1 - np.array(m).astype(np.float32) / 255)
        canvas.putalpha(Image.fromarray(a.clip(0, 255).astype('uint8')))
    return canvas

def lab(im):
    return np.array(ImageCms.applyTransform(im.convert('RGB'), TO_LAB)).astype(np.float32)

def transfer(base, ref):
    """the base painting in the colours of ref (Reinhard: LAB mean and spread per channel)"""
    b, r = lab(base), lab(ref.resize(base.size))
    out = (b - b.mean((0, 1))) / (b.std((0, 1)) + 1e-3) * r.std((0, 1)) + r.mean((0, 1))
    return ImageCms.applyTransform(Image.fromarray(out.clip(0, 255).astype('uint8'), 'LAB'), TO_RGB)

def build(it):
    old = keep_old(it['target'])
    W, H = old.size
    if it['kind'] == 'cut':
        im = build_cut(it, old)
        if im is None:
            return False
        save(im, os.path.join(PUB, it['target']))
        return True
    src = os.path.join(OUT, f"{it['id']}.jpg")
    if not os.path.exists(src):
        return False
    base = cover(Image.open(src).convert('RGB'), W, H)
    room = it.get('room')
    if not room:
        save(base, os.path.join(PUB, it['target']))
        return True
    for c in room['colours']:
        tgt = f"{room['dir']}/{room['prefix']}{c}.webp"
        ref = keep_old(tgt)
        save(base if tgt == it['target'] else transfer(base, ref), os.path.join(PUB, tgt))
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
        tg = [it['target']] + ([f"{it['room']['dir']}/{it['room']['prefix']}{c}.webp" for c in ('red', 'sky')] if it.get('room') else [])
        for t in tg:
            keep = os.path.join(OLD, t.replace('/', '__'))
            if not os.path.exists(keep):
                continue
            pair = Image.new('RGB', (T * 2 + 6, T + 22), (22, 20, 34))
            for i, p in enumerate([keep, os.path.join(PUB, t)]):
                im = Image.open(p).convert('RGBA')
                im.thumbnail((T, T))
                bg = Image.new('RGBA', (T, T), (52, 48, 72, 255))
                bg.alpha_composite(im, ((T - im.width) // 2, (T - im.height) // 2))
                pair.paste(bg.convert('RGB'), (i * (T + 6), 0))
            ImageDraw.Draw(pair).text((4, T + 4), os.path.basename(t).rsplit('.', 1)[0] + '（左：いま／右：新しい）', fill=(235, 225, 200), font=font(12))
            cells.append(pair)
    cols = 6
    rows = (len(cells) + cols - 1) // cols
    cw, ch = T * 2 + 6, T + 22
    out = Image.new('RGB', (cols * (cw + 8), rows * (ch + 8) + 40), (12, 12, 20))
    ImageDraw.Draw(out).text((10, 12), f'{planet}：見て楽しむ・旅して楽しむ・上空（いま → AC レベルアップ）', fill=(255, 230, 170), font=font(20))
    for i, c in enumerate(cells):
        out.paste(c, ((i % cols) * (cw + 8), 40 + (i // cols) * (ch + 8)))
    out.save(path, quality=80)

done = [it for it in Q['items'] if build(it)]
print(f'{planet}: {len(done)}/{len(Q["items"])} built')
if '--sheet' in sys.argv:
    sheet(Q['items'], sys.argv[sys.argv.index('--sheet') + 1])
