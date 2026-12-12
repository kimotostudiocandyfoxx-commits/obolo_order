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
    hl = holes(o)
    nh = holes(new) if hl is not None else None
    if hl is not None and nh is not None:
        # a frame with a screen: the new screen opening is fitted exactly onto the old one, so the film still lands in it
        oy, ox = np.where(hl)
        ny, nx = np.where(nh)
        ob2 = (ox.min(), oy.min(), ox.max() + 1, oy.max() + 1)
        nb2 = (nx.min(), ny.min(), nx.max() + 1, ny.max() + 1)
        sx = (ob2[2] - ob2[0]) / (nb2[2] - nb2[0])
        sy = (ob2[3] - ob2[1]) / (nb2[3] - nb2[1])
        big = new.resize((max(1, round(new.width * sx)), max(1, round(new.height * sy))), Image.LANCZOS)
        canvas.alpha_composite(big, (round(ob2[0] - nb2[0] * sx), round(ob2[1] - nb2[1] * sy))) if False else canvas.paste(big, (round(ob2[0] - nb2[0] * sx), round(ob2[1] - nb2[1] * sy)), big)
    elif it.get('fit') == 'fill' or bw > W * 0.94:  # wide strips (cloud / skyline layers) keep their full width
        canvas.alpha_composite(new.resize((bw, bh), Image.LANCZOS), (ob[0], ob[1]))
    else:
        r = min(bw / new.width, bh / new.height)
        new = new.resize((max(1, round(new.width * r)), max(1, round(new.height * r))), Image.LANCZOS)
        canvas.alpha_composite(new, (ob[0] + (bw - new.width) // 2, ob[3] - new.height))
    if hl is None:
        # the old picture had no opening but the repaint left one (a scroll's paper, a board's face): the old inside comes back
        ch = holes(canvas)
        if ch is not None:
            fill = Image.composite(o, Image.new('RGBA', (W, H), (0, 0, 0, 0)), Image.fromarray((ch * 255).astype('uint8')))
            canvas = Image.alpha_composite(fill, canvas)
    if hl is not None:
        m = Image.fromarray((hl * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.5))
        a = np.array(canvas.getchannel('A')).astype(np.float32) * (1 - np.array(m).astype(np.float32) / 255)
        canvas.putalpha(Image.fromarray(a.clip(0, 255).astype('uint8')))
    return canvas

def lab(im):
    # PIL's LAB keeps a/b as signed bytes: read them as int8, not 0..255
    a = np.array(ImageCms.applyTransform(im.convert('RGB'), TO_LAB))
    out = a.astype(np.float32)
    out[..., 1:] = a[..., 1:].view(np.int8).astype(np.float32)
    return out

def unlab(f):
    a = np.empty(f.shape, np.uint8)
    a[..., 0] = f[..., 0].clip(0, 255).astype(np.uint8)
    a[..., 1:] = f[..., 1:].clip(-128, 127).astype(np.int8).view(np.uint8)
    return ImageCms.applyTransform(Image.fromarray(a, 'LAB'), TO_RGB)

def transfer(base, ref, k=1.0, mask=None):
    """the base painting moved toward the colours of ref by k (Reinhard on the colour channels a/b only, so the
    painting's light and brushwork — L — stay its own; mask: only the object's pixels count)"""
    b, r = lab(base), lab(ref.convert('RGB').resize(base.size))
    sel = (np.ones(b.shape[:2], bool) if mask is None else mask)
    if sel.sum() < 50:
        return base.convert('RGB')
    out = b.copy()
    for c in (1, 2):
        bm, bs = b[..., c][sel].mean(), b[..., c][sel].std() + 1e-3
        rm, rs = r[..., c][sel].mean(), r[..., c][sel].std() + 1e-3
        t = (b[..., c] - bm) / bs * rs + rm
        out[..., c] = b[..., c] * (1 - k) + t * k
    return unlab(out)

def accent(im):
    # the circular mean hue of the bright, saturated pixels (a room's neon / colour theme)
    h, s_, v = [np.array(c).astype(np.float32) for c in im.convert('RGB').convert('HSV').split()]
    w = ((s_ > 110) & (v > 120)).astype(np.float32) * s_
    if w.sum() < 1:
        return None
    ang = h / 255 * 2 * np.pi
    return np.arctan2((np.sin(ang) * w).sum(), (np.cos(ang) * w).sum())

def recolour(base, ref):
    # the room painted once, in the colour theme of the old picture of that colour: accents turned to its hue, then
    # the overall colour moved toward it (light and brushwork stay the painting's)
    a, b = accent(ref), accent(base)
    im = base.convert('RGB')
    if a is not None and b is not None:
        h, s_, v = [np.array(c).astype(np.float32) for c in im.convert('HSV').split()]
        d = (a - b) / (2 * np.pi) * 255
        k = np.clip((s_ - 40) / 120, 0, 1)
        h = (h + d * k) % 255
        im = Image.merge('HSV', [Image.fromarray(x.astype('uint8')) for x in (h, s_, v)]).convert('RGB')
    return transfer(im, ref, 0.7)

KEEP = 0.55  # how far each repaint is pulled back to its own old palette (the ① prompt's golden light took over, 2026-12-12)

def build(it):
    old = keep_old(it['target'])
    W, H = old.size
    if it['kind'] == 'cut':
        im = build_cut(it, old)
        if im is None:
            return False
        o = old.convert('RGBA')
        a = np.array(im.getchannel('A')) > 40
        rgb = transfer(im.convert('RGB'), o.convert('RGB'), KEEP, a & (np.array(o.getchannel('A')) > 40))
        rgb.putalpha(im.getchannel('A'))
        im = rgb
        save(im, os.path.join(PUB, it['target']))
        return True
    src = os.path.join(OUT, f"{it['id']}.jpg")
    if not os.path.exists(src):
        return False
    base = cover(Image.open(src).convert('RGB'), W, H)
    room = it.get('room')
    if not room:
        save(transfer(base, old, KEEP), os.path.join(PUB, it['target']))
        return True
    refs = {c: keep_old(f"{room['dir']}/{room['prefix']}{c}.webp").convert('RGB').resize(base.size) for c in room['colours']}
    labs = {c: lab(r) for c, r in refs.items()}
    # where the old colours differ from each other = the room's themable parts (rails, glow, trims)
    st = np.stack([l[..., 1:] for l in labs.values()]).std(0).sum(-1)
    m = np.clip((st - 4) / 14, 0, 1)
    m = np.array(Image.fromarray((m * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
    bl = lab(base)
    for c in room['colours']:
        tgt = f"{room['dir']}/{room['prefix']}{c}.webp"
        ol = labs[c].copy()
        for ch in (1, 2):
            ol[..., ch] = np.array(Image.fromarray(((ol[..., ch] + 128).clip(0, 255)).astype('uint8')).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) - 128
        out = bl.copy()
        for ch in (1, 2):
            out[..., ch] = bl[..., ch] * (1 - m) + ol[..., ch] * m
        save(transfer(unlab(out), refs[c], 0.35), os.path.join(PUB, tgt))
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
