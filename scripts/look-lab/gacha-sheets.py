#!/usr/bin/env python3
"""
Look gacha prototype (client 2026-11-30): the comparison sheets for the client, from the pictures the look lab painted
(design/look-lab/gacha/, scripts/look-lab/gacha-queue.mjs). Each picture is cut off its flat key colour
(scripts/lib/keying.py, the colour cut) and stood on the Moon temple's bowl (onboarding/s/moon-bowl.jpg, the day-2
backdrop) the way the app shows it; the painting as it came (on its key) is the small inset in the corner.

  python3 scripts/look-lab/gacha-sheets.py      → design/refs/2026-11-30-look-gacha/*.jpg
"""
from __future__ import annotations

import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'lib'))
import keying  # noqa: E402

SRC = os.path.join(ROOT, 'design', 'look-lab', 'gacha')
DST = os.path.join(ROOT, 'design', 'refs', '2026-11-30-look-gacha')
# cut-outs are a cache, never committed (redo: delete it)
CUTS = os.environ.get('GACHA_CUTS') or os.path.join(__import__('tempfile').gettempdir(), 'look-gacha-cuts')
BOWL = os.path.join(ROOT, 'apps', 'web', 'public', 'onboarding', 's', 'moon-bowl.jpg')
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
PLANETS = {p['id']: p for p in json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'archetypes.json')))['planets']}
SETUP = json.load(open(os.path.join(SRC, 'setup.json')))
HEADS = [3, 4, 5, 6]
TOUCH = ['3頭身・かわいい', '4頭身・バトル漫画', '5頭身・アニメ映画', '6頭身・セミリアル']
SAMPLE_JA = {'boy': 'サンプル写真①（男の子っぽい）', 'girl': 'サンプル写真②（女の子っぽい）', 'man': 'サンプル写真③（40代の男性）'}
BG = (14, 14, 26)
GOLD = (222, 190, 120)
INK = (236, 232, 222)
DIM = (150, 146, 160)
os.makedirs(DST, exist_ok=True)
os.makedirs(CUTS, exist_ok=True)


def font(px):
    return ImageFont.truetype(FONT, px)


_bowl = Image.open(BOWL).convert('RGB')


def backdrop(w, h):
    """the bowl backdrop cropped to w×h (the lower part of the 9:16 picture: the temple, the bowl and the star floor)"""
    W, H = _bowl.size
    ch = int(W * h / w)
    top = min(H - ch, int(H * 0.28))
    return _bowl.crop((0, top, W, top + ch)).resize((w, h), Image.LANCZOS)


_cut_cache: dict[str, tuple[Image.Image, dict]] = {}
KEYS_RGB = {'green': (0, 255, 0), 'magenta': (255, 0, 255), 'blue': (0, 0, 255), 'red': (255, 0, 0), 'cyan': (0, 255, 255)}
BAND = 28  # px inside the outline where a painted key-coloured glow can sit


KEY_CH = {'green': ([1], [0, 2]), 'magenta': ([0, 2], [1]), 'blue': ([2], [0, 1]), 'red': ([0], [1, 2]), 'cyan': ([1, 2], [0])}


def picture_key(rgb):
    """the key a picture was painted on (its border's median, nearest of KEYS_RGB), or None for no flat key"""
    border = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    med = np.median(border, axis=0)
    key = min(KEYS_RGB, key=lambda k: float(np.sum((np.array(KEYS_RGB[k]) - med) ** 2)))
    return key if float(np.sum((np.array(KEYS_RGB[key]) - med) ** 2)) <= 160 ** 2 else None


def fix_overunmix(rgb, rgba):
    """(2026-12-01) the model's mask leaves light fabric (a white robe, a pale bunny ear) partly transparent deep inside
    the figure, and un-mixing the key out of those pixels swings them to the key's opposite (green on a magenta key) —
    a green, see-through patch on the bowl. a) inside the figure (> 3 px from the outline) a pixel whose painted colour
    has none of the key in it is the figure: its own colour, solid. b) in the outline band the cut's colour may not
    swing further from the key than the body's own colour nearby (so a green costume on magenta stays green)."""
    import cv2
    key = picture_key(rgb)
    if key is None:
        return rgba
    hi, lo = KEY_CH[key]
    raw = rgb.astype(np.float32)
    out = rgba.astype(np.float32)
    kn = lambda x: x[..., hi].min(-1) - x[..., lo].max(-1)  # noqa: E731
    a = out[..., 3]
    dist = cv2.distanceTransform((a > 8).astype(np.uint8), cv2.DIST_L2, 5)
    rk = kn(raw)
    # a) solid again where the painting itself has no key
    deep = (dist > 3) & (a > 8) & (a < 255) & (rk < 12)
    out[deep, :3] = raw[deep]
    out[deep, 3] = 255
    # b) the body's own key-ness nearby (solid pixels well inside), the floor for the band
    sure = (out[..., 3] >= 254) & (dist > 4)
    wsum = cv2.GaussianBlur(sure.astype(np.float32), (0, 0), 6)
    ksum = cv2.GaussianBlur(np.where(sure, rk, 0).astype(np.float32), (0, 0), 6)
    ref = np.where(wsum > 1e-3, ksum / np.maximum(wsum, 1e-3), 0)
    floor = np.minimum(ref, 0) - 8
    k = kn(out[..., :3])
    under = (out[..., 3] > 8) & (dist <= 4) & (k < floor)
    deficit = np.where(under, floor - k, 0)
    for c in lo:
        out[..., c] -= deficit
    # c) the outermost pixels un-mixed off-hue (a dark-red or teal ink line on magenta, olive hair strands on green):
    # a pixel whose hue swings away from the body's colour just inside it (3–6 px in) takes that colour at its own
    # lightness, so an ink line stays dark but loses the key's leftover hue
    out = np.clip(out, 0, 255)
    alpha = out[..., 3]
    dist = cv2.distanceTransform((alpha > 8).astype(np.uint8), cv2.DIST_L2, 5)
    ring = (dist > 3) & (dist <= 6) & (alpha >= 254)
    col = out[..., :3]
    inner = np.zeros_like(col)
    got = np.zeros(alpha.shape, bool)
    for s in (2.0, 5.0):
        ws = cv2.GaussianBlur(ring.astype(np.float32), (0, 0), s)
        cs = np.stack([cv2.GaussianBlur((col[..., c] * ring).astype(np.float32), (0, 0), s) for c in range(3)], -1)
        ok = (ws > 1e-3) & ~got
        inner[ok] = cs[ok] / ws[ok][:, None]
        got |= ok
    edge = (alpha > 8) & (dist <= 2.5) & got
    if edge.any():
        L, R = keying.oklab(col[edge]), keying.oklab(inner[edge])
        cp, cr = np.hypot(L[:, 1], L[:, 2]), np.hypot(R[:, 1], R[:, 2])
        dh = np.abs((np.arctan2(L[:, 2], L[:, 1]) - np.arctan2(R[:, 2], R[:, 1]) + np.pi) % (2 * np.pi) - np.pi)
        off = (cp > 0.04) & ((dh > 0.6) | (cr < 0.03)) & (cp > cr * 0.6)
        # the inner colour at the pixel's lightness (OKLab L kept, a/b from the inside, scaled by the lightness ratio)
        Nw = R.copy()
        Nw[:, 0] = L[:, 0]
        Nw[:, 1:] *= np.clip(L[:, 0] / np.maximum(R[:, 0], 1e-3), 0, 1)[:, None]
        fixed = np.where(off[:, None], keying.srgb(Nw), col[edge])
        col[edge] = fixed
        out[..., :3] = col
    return np.clip(out, 0, 255).astype(np.uint8)


def despill_edge(rgb, rgba):
    """the key's own colour painted as a glow just inside the outline (a "rim light" in the key colour, client
    2026-11-30: the green halo around the ニート cut-outs) — the model keeps it as part of the figure. Within BAND px of
    the outline, a pixel whose key channel stands above the others loses that excess and fades by how much of it was
    key; deeper inside nothing changes (the costume never shares the key's hue: M-R370 chooses the key away from it)."""
    import cv2
    border = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    med = np.median(border, axis=0)
    key = min(KEYS_RGB, key=lambda k: float(np.sum((np.array(KEYS_RGB[k]) - med) ** 2)))
    if float(np.sum((np.array(KEYS_RGB[key]) - med) ** 2)) > 160 ** 2:
        return rgba
    out = rgba.astype(np.float32)
    r, g, b, a = out[..., 0], out[..., 1], out[..., 2], out[..., 3]
    if key == 'green':
        spill = g - np.maximum(r, b)
    elif key == 'blue':
        spill = b - np.maximum(r, g)
    elif key == 'red':
        spill = r - np.maximum(g, b)
    elif key == 'magenta':
        spill = np.minimum(r, b) - g
    else:
        spill = np.minimum(g, b) - r
    spill = np.clip(spill, 0, 255)
    dist = cv2.distanceTransform((a > 8).astype(np.uint8), cv2.DIST_L2, 5)
    w = np.clip(1 - dist / BAND, 0, 1)  # 1 at the outline, 0 from BAND px in
    k = spill * w
    if key == 'green':
        g -= k
    elif key == 'blue':
        b -= k
    elif key == 'red':
        r -= k
    elif key == 'magenta':
        r -= k
        b -= k
    else:
        g -= k
        b -= k
    a *= 1 - np.clip((spill - 6) / 40, 0, 1) * w
    return np.clip(out, 0, 255).astype(np.uint8)


MODELS = os.path.join(ROOT, 'design', 'look-lab', 'models')


def src_of(pid):
    """a picture id: 'c-boy-…' in design/look-lab/gacha, or 'm:<model slug>:<id>' in design/look-lab/models (the race)"""
    if pid.startswith('m:'):
        _, slug, i = pid.split(':')
        return os.path.join(MODELS, slug, i + '.jpg')
    return os.path.join(SRC, pid + '.jpg')


def mask_name(pid):
    """its mask in art/cut-masks (made by cut-masks.yml from design/cut-mask-queue.json, scripts/look-lab/gacha-masks.mjs)"""
    if pid.startswith('m:'):
        _, slug, i = pid.split(':')
        return f'gacha-m-{slug}-{i}'
    return 'gacha-' + pid


def cutout(pid):
    if pid in _cut_cache:
        return _cut_cache[pid]
    p = src_of(pid)
    cp = os.path.join(CUTS, pid.replace(':', '__') + '.png')
    if os.path.exists(cp):
        im, info = Image.open(cp).convert('RGBA'), {}
    else:
        rgb = np.asarray(Image.open(p).convert('RGB'))
        # M-R370: model first, like the app (the background-removal model's mask art/cut-masks/gacha-<id>.png, made by
        # .github/workflows/cut-masks.yml from design/cut-mask-queue.json); the colour cut only without one
        rgba, info = keying.cut(rgb, name=mask_name(pid))
        rgba = fix_overunmix(rgb, rgba)
        rgba = despill_edge(rgb, rgba)
        box = keying.trim_box(rgba[..., 3], pad=4)
        im = Image.fromarray(rgba, 'RGBA').crop(box) if box else Image.fromarray(rgba, 'RGBA')
        im.save(cp, optimize=True)
    _cut_cache[pid] = (im, info)
    return im, info


def cell(pid, w, h, inset=True):
    """one picture as the member would see it: the cut-out standing on the bowl, the raw painting inset"""
    out = backdrop(w, h).convert('RGBA')
    if not os.path.exists(src_of(pid)):
        d = ImageDraw.Draw(out)
        d.rectangle((0, 0, w, h), fill=(30, 20, 30, 255))
        d.text((w // 2, h // 2), 'できなかった', font=font(22), fill=(240, 120, 120), anchor='mm')
        return out.convert('RGB')
    fig, _ = cutout(pid)
    fw, fh = fig.size
    s = min(h * 0.82 / fh, w * 0.94 / fw)
    fig2 = fig.resize((max(1, int(fw * s)), max(1, int(fh * s))), Image.LANCZOS)
    x = (w - fig2.width) // 2
    y = int(h * 0.965) - fig2.height
    out.alpha_composite(fig2, (x, max(0, y)))
    if inset:
        raw = Image.open(src_of(pid)).convert('RGB')
        iw = int(w * 0.30)
        raw = raw.resize((iw, int(raw.height * iw / raw.width)), Image.LANCZOS)
        d = ImageDraw.Draw(out)
        d.rectangle((5, 5, 8 + raw.width, 8 + raw.height), fill=GOLD + (255,))
        out.paste(raw, (7, 7))
    return out.convert('RGB')


def photo_thumb(sample, size):
    im = Image.open(os.path.join(SRC, SETUP['samples'][sample]['photo'] + '.jpg')).convert('RGB')
    return im.resize((size, size), Image.LANCZOS)


def wrap(text, f, width):
    """Japanese text into lines that fit `width` (characters, no spaces needed)"""
    lines, cur = [], ''
    for ch in text:
        if f.getlength(cur + ch) > width:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    return lines + ([cur] if cur else [])


class Sheet:
    def __init__(self, w):
        self.w, self.parts, self.h = w, [], 0

    def add(self, im):
        self.parts.append(im)
        self.h += im.height

    def text(self, s, px=30, col=INK, h=None, pad=16, bg=BG, sub=None):
        sf = font(int(px * 0.62))
        sl = wrap(sub, sf, self.w - pad * 2) if sub else []
        h = h or px + pad * 2 + len(sl) * (int(px * 0.62) + 8) + (6 if sl else 0)
        im = Image.new('RGB', (self.w, h), bg)
        d = ImageDraw.Draw(im)
        d.text((pad, pad), s, font=font(px), fill=col)
        for k, line in enumerate(sl):
            d.text((pad, pad + px + 10 + k * (int(px * 0.62) + 8)), line, font=sf, fill=DIM)
        self.add(im)

    def row(self, pids, labels, cw, ch, inset=True):
        n = len(pids)
        gap = (self.w - n * cw) // (n + 1)
        lab = 40
        im = Image.new('RGB', (self.w, ch + lab + 10), BG)
        d = ImageDraw.Draw(im)
        for i, (pid, l) in enumerate(zip(pids, labels)):
            x = gap + i * (cw + gap)
            im.paste(cell(pid, cw, ch, inset), (x, 0))
            d.text((x + cw // 2, ch + 8), l, font=font(22), fill=GOLD, anchor='mt')
        self.add(im)

    def save(self, name):
        out = Image.new('RGB', (self.w, self.h), BG)
        y = 0
        for p in self.parts:
            out.paste(p, (0, y))
            y += p.height
        out.save(os.path.join(DST, name), quality=86, optimize=True, progressive=True)
        print(name, out.size)


def header_photo(sheet, sample, title, sub, extra=None):
    """the title, and the sample photo (with extra thumbnails beside it: the style references)"""
    sheet.text(title, px=34, col=GOLD, sub=sub)
    th = 230
    im = Image.new('RGB', (sheet.w, th + 46), BG)
    d = ImageDraw.Draw(im)
    im.paste(photo_thumb(sample, th), (16, 0))
    d.text((16 + th // 2, th + 8), '写真（合成のサンプル）', font=font(20), fill=DIM, anchor='mt')
    if extra:
        x = 16 + th + 24
        tw = (sheet.w - x - 16 - 12 * (len(extra) - 1)) // len(extra)
        for pid, l in extra:
            r = Image.open(os.path.join(SRC, pid + '.jpg')).convert('RGB').resize((tw, tw), Image.LANCZOS)
            im.paste(r, (x, (th - tw) // 2))
            d.text((x + tw // 2, (th - tw) // 2 + tw + 8), l, font=font(19), fill=DIM, anchor='mt')
            x += tw + 12
    sheet.add(im)


W, CW, CH = 1200, 282, 400


def sheet01(sample):
    s = Sheet(W)
    refs = [(SETUP['refs'][i], f'見本 {TOUCH[i]}') for i in range(4)]
    header_photo(s, sample, f'今のやり方 vs 見本つき — {SAMPLE_JA[sample]}',
                 '下の絵はすべて、切り抜いて月の神殿（水盤）に立たせた見え方。左上の小窓は描かれたままの絵（キー色の背景）。', refs)
    tl = [TOUCH[i] for i in range(4)]
    s.text('「今のやり方」 写真 → 4つのタッチ（今の命令文・今のモデル FLUX.2 klein）', px=26)
    s.row([f'a-{sample}-{h}h' for h in HEADS], tl, CW, CH)
    s.text('「見本つき」 写真＋タッチごとの見本の絵（同じモデル FLUX.2 klein）', px=26)
    s.row([f'b-{sample}-{h}h' for h in HEADS], tl, CW, CH)
    s.text('「見本つき」 写真＋見本の絵（高画質モデル Seedream 5.0 Pro）', px=26)
    s.row([f'b-{sample}-{h}h-sd' for h in HEADS], tl, CW, CH)
    s.save(f'01-current-vs-reference-{sample}.jpg')


TONE = {'cool': 'かっこいい＋ひとひねり', 'gag': 'ネタ'}


def legend(sheet, pl, archs=None, colours=None):
    """the planet's archetypes (four a row): name, cool / gag, the funny line — and the picture's colour (and its key)"""
    archs = archs if archs is not None else pl['archetypes'][:4]
    n = 4
    gap = (sheet.w - n * CW) // (n + 1)
    f1, f2, f3 = font(24), font(17), font(19)
    h = 150 + (30 if colours else 0)
    im = Image.new('RGB', (sheet.w, h), BG)
    d = ImageDraw.Draw(im)
    for i, a in enumerate(archs):
        x = gap + i * (CW + gap)
        name = a['ja']
        f = f1
        while f.size > 15 and f.getlength(name) > CW:
            f = font(f.size - 2)
        d.text((x, 4), name, font=f, fill=GOLD)
        d.text((x, 38), TONE[a['tone']], font=f2, fill=(150, 200, 235) if a['tone'] == 'cool' else (240, 170, 120))
        for k, line in enumerate(wrap(a['desc'], f3, CW)[:4]):
            d.text((x, 64 + k * 23), line, font=f3, fill=INK)
        if colours:
            colour_chip(d, x, 152, colours[i], a)
    sheet.add(im)


PALETTE = {c['id']: c for c in json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'archetypes.json')))['palette']}
KEY_JA = {'green': '緑', 'magenta': 'マゼンタ', 'blue': '青', 'red': '赤', 'cyan': 'シアン'}
KEY_RGB = {'green': (0, 255, 0), 'magenta': (255, 0, 255), 'blue': (0, 0, 255), 'red': (255, 0, 0), 'cyan': (0, 255, 255)}


def key_of(a, cid):
    """the picture's key (gacha-queue.mjs colourKey): the colour's first key the archetype doesn't avoid; おまかせ: its own"""
    if cid == 'omakase':
        return a['key']
    return next(k for k in PALETTE[cid]['keys'] if k not in a.get('avoidKeys', []))


def chip(d, x, y, cid, r=20):
    c = PALETTE[cid]
    if c['hex']:
        d.ellipse((x, y, x + r, y + r), fill=tuple(int(c['hex'][i:i + 2], 16) for i in (1, 3, 5)), outline=(200, 200, 210))
    else:
        for k, col in enumerate([(240, 90, 90), (240, 200, 80), (90, 200, 120), (90, 150, 240)]):
            d.pieslice((x, y, x + r, y + r), k * 90, k * 90 + 90, fill=col)


def colour_chip(d, x, y, cid, a):
    c = PALETTE[cid]
    chip(d, x, y, cid)
    txt = c['ja'] if c['hex'] else 'おまかせ（その姿の色）'
    d.text((x + 28, y + 10), txt, font=font(18), fill=INK, anchor='lm')
    k = key_of(a, cid)
    kx = x + 34 + font(18).getlength(txt) + 10
    d.rectangle((kx, y + 4, kx + 12, y + 16), fill=KEY_RGB[k])
    d.text((kx + 18, y + 10), f'キー{KEY_JA[k]}', font=font(15), fill=DIM, anchor='lm')


def planet_sheet(pid):
    """design/refs/…/planets/<planet>.jpg: the planet's four looks from both photos (Seedream, then klein)"""
    s = Sheet(W)
    pl = PLANETS[pid]
    name = pl['ja']
    s.text(f'{name}のガチャ', px=40, col=GOLD, sub=f'「{pl["desc"]}」 好きな星に{name}を選ぶと、この4つの姿が生まれる（写真からは髪・顔の雰囲気だけ）。')
    th = 150
    im = Image.new('RGB', (s.w, th + 12), BG)
    d = ImageDraw.Draw(im)
    for i, smp in enumerate(('boy', 'girl')):
        x = 16 + i * (th + 260)
        im.paste(photo_thumb(smp, th), (x, 0))
        d.text((x + th + 12, th // 2), SAMPLE_JA[smp].replace('サンプル写真', '写真'), font=font(21), fill=DIM, anchor='lm')
    s.add(im)
    legend(s, pl)
    ids = [a['id'] for a in pl['archetypes'][:4]]
    labels = [a['ja'] for a in pl['archetypes'][:4]]
    s.text('写真①から（高画質モデル Seedream 5.0 Pro）', px=24, pad=10)
    s.row([f'c-boy-{a}-sd' for a in ids], labels, CW, CH)
    s.text('写真②から（高画質モデル Seedream 5.0 Pro）', px=24, pad=10)
    s.row([f'c-girl-{a}-sd' for a in ids], labels, CW, CH)
    s.text('写真①から（今と同じモデル FLUX.2 klein・安い）', px=24, pad=10)
    s.row([f'c-boy-{a}' for a in ids], labels, CW, 330)
    s.text('写真②から（今と同じモデル FLUX.2 klein・安い）', px=24, pad=10)
    s.row([f'c-girl-{a}' for a in ids], labels, CW, 330)
    os.makedirs(os.path.join(DST, 'planets'), exist_ok=True)
    s.save(os.path.join('planets', f'{pid}.jpg'))


def overview():
    s = Sheet(W)
    s.text('自分の姿の作り方 — 3つのやり方の比べ（2026-11-30）', px=34, col=GOLD,
           sub='どれも同じ写真から。切り抜いて月の神殿（水盤）に立たせた見え方。くわしくは 01（今のやり方と見本つき）・planets/（星ごとのガチャ）。')
    cw, ch = 282, 380
    for sample in ('boy', 'girl'):
        header_photo(s, sample, SAMPLE_JA[sample], None)
        s.text('「今のやり方」（今の命令文・FLUX.2 klein）', px=24, pad=10)
        s.row([f'a-{sample}-{h}h' for h in HEADS], TOUCH, cw, ch, inset=False)
        s.text('「見本つき」（タッチごとの見本の絵・Seedream）', px=24, pad=10)
        s.row([f'b-{sample}-{h}h-sd' for h in HEADS], TOUCH, cw, ch, inset=False)
        for pid in (('earth', 'neptune') if sample == 'boy' else ('pluto', 'uranus')):
            pl = PLANETS[pid]
            s.text(f'「{pl["ja"]}のガチャ」（Seedream）', px=24, pad=10)
            s.row([f'c-{sample}-{a["id"]}-sd' for a in pl['archetypes'][:4]], [a['ja'] for a in pl['archetypes'][:4]], cw, ch, inset=False)
    s.save('00-overview.jpg')


def planet8_sheet(pid):
    """design/refs/…/planets8/<planet>.jpg: the planet's eight archetypes from the boyish photo (Seedream 5.0 Pro) —
    the first four as they were painted (their own colours), the four added in a palette colour each"""
    s = Sheet(W)
    pl = PLANETS[pid]
    name = pl['ja']
    old, new = pl['archetypes'][:4], pl['archetypes'][4:]
    cols = [SETUP['colours'][a['id']] for a in new]
    s.text(f'{name}のガチャ — 8つの姿', px=40, col=GOLD,
           sub=f'「{pl["desc"]}」 {name}を選ぶと、この8つから4つがランダムに生まれる。写真①から・Seedream 5.0 Pro。'
               '下の段の4つは、好きな色をパレットから1色ずつ変えて描いたもの（色の指定が効いているかの確認）。どれも前のアニメ映画タッチ（決まった半リアルのタッチは touch-semireal・heads のシート）。')
    th = 150
    im = Image.new('RGB', (s.w, th + 12), BG)
    d = ImageDraw.Draw(im)
    im.paste(photo_thumb('boy', th), (16, 0))
    d.text((16 + th + 12, th // 2), '写真①（男の子っぽい・合成のサンプル）', font=font(21), fill=DIM, anchor='lm')
    s.add(im)
    s.text('いままでの4つ（それぞれの色＝おまかせ）', px=24, pad=10)
    legend(s, pl, old, ['omakase'] * 4)
    s.row([f'c-boy-{a["id"]}-sd' for a in old], [a['ja'] for a in old], CW, CH)
    s.text('新しい4つ（好きな色をひとつずつ）', px=24, pad=10)
    legend(s, pl, new, cols)
    s.row([f'd-boy-{a["id"]}-{c}' for a, c in zip(new, cols)], [PALETTE[c]['ja'] for c in cols], CW, CH)
    os.makedirs(os.path.join(DST, 'planets8'), exist_ok=True)
    s.save(os.path.join('planets8', f'{pid}.jpg'))


def futon_colours():
    """colours-futon.jpg: お布団の守り神 in its own colours and in four palette colours"""
    s = Sheet(W)
    a = next(x for x in PLANETS['earth']['archetypes'] if x['id'] == 'earth-futon')
    s.text('好きな色 — お布団の守り神 × 4色', px=36, col=GOLD,
           sub='同じ姿・同じ写真①で、好きな色だけを変えた。服と小物がその色になり、金の縁取りや星（その姿の差し色）は残る。'
               '背景のキー色は色ごとに選び直す（服と同じ系統の色は使わない：M-R370）。左端は前回の絵（おまかせ）。')
    ids = ['c-boy-earth-futon-sd'] + [f'd-boy-earth-futon-{c}' for c in SETUP['futon']]
    cols = ['omakase'] + SETUP['futon']
    s.row(ids, [('おまかせ' if c == 'omakase' else PALETTE[c]['ja']) + f'（キー{KEY_JA[key_of(a, c)]}）' for c in cols], 220, 330)
    im = Image.new('RGB', (s.w, 60), BG)
    d = ImageDraw.Draw(im)
    x = 16
    d.text((x, 30), 'パレット：', font=font(20), fill=DIM, anchor='lm')
    x += 100
    for cid, c in PALETTE.items():
        chip(d, x, 18, cid, 24)
        d.text((x + 30, 30), c['ja'], font=font(18), fill=INK, anchor='lm')
        x += 30 + int(font(18).getlength(c['ja'])) + 16
    s.add(im)
    s.save('colours-futon.jpg')


RACE = os.path.join(ROOT, 'design', 'look-lab', 'model-race-queue.json')


def race_info():
    q = json.load(open(RACE))
    rp = os.path.join(MODELS, 'race.json')
    r = json.load(open(rp)) if os.path.exists(rp) else {}
    return q, r


def race_numbers(rr):
    """seconds a picture (paint), wall clock of a pull with the cut, yen a pull of four (paint + cut)"""
    pics = [g for p in rr.get('pulls', []) for g in p['pictures']]
    if not pics:
        return None
    paint = sum(g['paintS'] for g in pics) / len(pics)
    walls = [p['wall'] for p in rr['pulls'] if len(p['pictures']) == 4] or [p['wall'] for p in rr['pulls']]
    yen = sum(g['yen'] + g['cutYen'] for g in pics) / len(pics) * 4
    cuts = [g['cutS'] for g in pics if g['cutS']]
    return {'paint': paint, 'wall': sum(walls) / len(walls), 'walls': walls, 'yen': yen, 'n': len(pics),
            'cut': sum(cuts) / max(1, len(cuts))}


def model_sheets():
    """design/refs/…/models/<slug>.jpg (each candidate's eight) and 05-models-overview.jpg (all of them side by side)"""
    q, r = race_info()
    os.makedirs(os.path.join(DST, 'models'), exist_ok=True)
    arch = {a['id']: a for p in PLANETS.values() for a in p['archetypes']}

    def label(x):
        _, rest = x['id'].split('-', 1)
        aid, cid = rest.rsplit('-', 1)
        return f"{arch[aid]['ja']}・{PALETTE[cid]['ja']}"
    ov = Sheet(W)
    ov.text('安くて良い「まんなか」のモデル探し — 同じ8枚（4つの姿 × 写真2枚）', px=32, col=GOLD,
            sub='好きな色つき・3:4・全身の命令文はすべて同じ。1行＝1モデル（左4枚が写真①、右4枚が写真②）。切り抜きは背景除去モデルが先（M-R370）。'
                '「1枚」は本番の pick4 と同じく4枚同時に頼んだときの1枚の時間、「4枚＋切り抜き」は切り抜き（並列）まで含めた待ち時間、円は4枚1回ぶん。')
    for m in q['models']:
        rr = r.get(m['slug'], {})
        nb = race_numbers(rr)
        ids = [f"m:{m['slug']}:{x['id']}" for x in q['pulls'][0] + q['pulls'][1]]
        have = [i for i in ids if os.path.exists(src_of(i))]
        info = (f"1枚 {nb['paint']:.1f}秒 ・ 4枚＋切り抜き {nb['wall']:.0f}秒 ・ 1回(4枚) 約{nb['yen']:.1f}円" if nb else 'できなかった')
        if not have:
            info += '  ' + ((rr.get('errors') or ['（まだ）'])[0][:90])
        s = Sheet(W)
        s.text(f"{m['ja']}  ({m['model']})", px=34, col=GOLD, sub=info + (f"  ・ 大きさ {rr['size'][0]}×{rr['size'][1]}" if rr.get('size') else ''))
        for k, pull in enumerate(q['pulls']):
            s.text(f"写真{'①②'[k]}から", px=24, pad=10)
            s.row([f"m:{m['slug']}:{x['id']}" for x in pull], [label(x) for x in pull], CW, CH)
        if rr.get('errors'):
            s.text('エラー', px=20, pad=8, sub=' / '.join(e[:160] for e in rr['errors'][:4]))
        s.save(os.path.join('models', f"{m['slug']}.jpg"))
        ov.text(f"{m['ja']} — {info}", px=22, pad=8)
        ov.row(ids, ['' for _ in ids], 138, 210, inset=False)
    ov.save('05-models-overview.jpg')


def touch_sheets(cheap=None):
    """the touch (client 2026-11-30): touch-semireal-vs-anime.jpg (the four test looks × both photos: the anime-film
    touch, the semi-real touch on Seedream 5.0 Pro and on the cheaper candidate), touch-semireal-8.jpg (eight added
    archetypes in both touches) and heads-45-vs-5.jpg (6 / 5 / 4.5 heads)"""
    q, r = race_info()
    arch = {a['id']: a for p in PLANETS.values() for a in p['archetypes']}
    models = {m['slug']: m for m in q['models']}
    if cheap is None:
        # the cheaper candidate that got both pulls (the finalist)
        cheap = next((m['slug'] for m in q['models'] if m['slug'] != 'seedream-5-pro' and len(m.get('pulls') or [0, 1]) > 1), None)
    s = Sheet(W)
    s.text('タッチの比べ — アニメ映画 vs 半リアル（ややアニメ寄り）', px=34, col=GOLD,
           sub='同じ4つの姿・同じ写真。上：前のアニメ映画タッチ（Seedream 5.0 Pro）／中：半リアル（Seedream 5.0 Pro）'
               + (f'／下：半リアル（{models[cheap]["ja"]}・安いほう）' if cheap else '') + '。半リアルの絵はどれも6頭身で描いたもの（その後 5頭身に決定）。')
    for k, smp in enumerate(('boy', 'girl')):
        pull = q['pulls'][k]
        aids = [x['id'].split('-', 1)[1].rsplit('-', 1)[0] for x in pull]
        th = 120
        im = Image.new('RGB', (s.w, th + 10), BG)
        im.paste(photo_thumb(smp, th), (16, 0))
        ImageDraw.Draw(im).text((16 + th + 12, th // 2), SAMPLE_JA[smp], font=font(22), fill=DIM, anchor='lm')
        s.add(im)
        s.text('アニメ映画のタッチ（Seedream 5.0 Pro・色の指定なし）', px=22, pad=8)
        s.row([f'c-{smp}-{a}-sd' for a in aids], [arch[a]['ja'] for a in aids], CW, 360)
        s.text('半リアル・6頭身（Seedream 5.0 Pro・好きな色つき）', px=22, pad=8)
        s.row([f"m:seedream-5-pro:{x['id']}" for x in pull], [arch[a]['ja'] for a in aids], CW, 360)
        if cheap:
            s.text(f'半リアル・6頭身（{models[cheap]["ja"]}）', px=22, pad=8)
            s.row([f"m:{cheap}:{x['id']}" for x in pull], [arch[a]['ja'] for a in aids], CW, 360)
    s.save('touch-semireal-vs-anime.jpg')

    s = Sheet(W)
    s.text('決まったタッチ — 半リアル（ややアニメ寄り）で8つ', px=34, col=GOLD,
           sub='新しい姿8つを、上は前のアニメ映画タッチ、下は半リアルで（どちらも写真①・Seedream 5.0 Pro・同じ好きな色）。'
               '半リアルは6頭身で描いたもの（その後 5頭身に決定）。')
    semi = SETUP['semi']
    for half in (semi[:4], semi[4:]):
        s.text('アニメ映画のタッチ', px=22, pad=8)
        s.row([f"d-boy-{a}-{SETUP['colours'][a]}" for a in half], [arch[a]['ja'] for a in half], CW, 360)
        s.text('半リアル（6頭身）', px=22, pad=8)
        s.row([f"s-boy-{a}-{SETUP['colours'][a]}" for a in half], [arch[a]['ja'] for a in half], CW, 360)
    s.save('touch-semireal-8.jpg')

    s = Sheet(W)
    s.text('頭身の比べ — 6 / 5 / 4.5頭身（半リアル）※参考：取り下げ', px=34, col=GOLD,
           sub='一度「5頭身に」となって描いた比べ（同じ姿・同じ色・写真①・Seedream 5.0 Pro）。その後、頭身を下げると似なくなるので'
               '6頭身・軽いデフォルメに決定。記録として残す。')
    for a in SETUP['heads']:
        c = SETUP['colours'][a]
        s.text(arch[a]['ja'], px=24, pad=8)
        s.row([f's-boy-{a}-{c}', f'h5-boy-{a}-{c}', f'h45-boy-{a}-{c}'], ['6頭身（前の指定）', '5頭身', '4.5頭身'], 340, 470)
    s.save('heads-45-vs-5.jpg')


def semireal6_gacha():
    """semireal6-gacha.jpg (client 2026-11-30): a real gacha in the chosen touch — semi-real, about 6 heads, only lightly
    deformed, the favourite colour on — one pull of four from each photo (Seedream 5.0 Pro)"""
    s = Sheet(W)
    s.text('半リアル・6頭身のガチャ — 写真から本当に引いてみた', px=34, col=GOLD,
           sub='決まったタッチ（半リアル・ややアニメ寄り・6頭身・軽いデフォルメ）で、地球のガチャを1回ずつ（写真はどれも合成の架空の人）。1回＝その星の8つから4つ'
               '、色は1枚ずつ別の好きな色（名前の横）。Seedream 5.0 Pro。切り抜いて月の水盤に立たせた見え方（左上は描かれたまま）。')
    arch = {a['id']: (p, a) for p in PLANETS.values() for a in p['archetypes']}
    for smp, pulls in SETUP['gacha6'].items():
        th = 140
        im = Image.new('RGB', (s.w, th + 10), BG)
        im.paste(photo_thumb(smp, th), (16, 0))
        ImageDraw.Draw(im).text((16 + th + 14, th // 2), SAMPLE_JA[smp], font=font(24), fill=INK, anchor='lm')
        s.add(im)
        for n, pull in enumerate(pulls[:1]):
            aids = list(pull)
            pl = arch[aids[0]][0]
            s.text(f'{pl["ja"]}のガチャ（1回）', px=26, pad=10, col=GOLD)
            legend(s, pl, [arch[a][1] for a in aids], [pull[a] for a in aids])
            # client 2026-12-01: one pull of 4 per sample; the man's is the "own age" redo (the standard now)
            sfx = '-age' if smp == 'man' else ''
            if smp == 'man':
                s.text('「写真の年齢・ヒゲ・顔の形のまま」の指定で描いたもの（「15〜20歳」の指定だと若返ってヒゲが消えた）', px=20, pad=8)
            s.row([f'g-{smp}-{a}-{pull[a]}{sfx}' for a in aids],
                  [f"{arch[a][1]['ja']}・{PALETTE[pull[a]]['ja']}" for a in aids], CW, CH)
    s.save('semireal6-gacha.jpg')


def pro_vs_cheap(cheap='seedream-5-flash'):
    """05-models-pro-vs-flash.jpg (client 2026-12-01: short): Seedream 5.0 Pro against the most promising cheaper model
    on the same pulls (semi-real touch, the favourite colour on), and the speed / price table of every model tried"""
    q, r = race_info()
    models = {m['slug']: m for m in q['models']}
    arch = {a['id']: a for p in PLANETS.values() for a in p['archetypes']}
    s = Sheet(W)
    s.text(f'モデルの比べ — Seedream 5.0 Pro vs {models[cheap]["ja"]}', px=34, col=GOLD,
           sub='同じ命令文（半リアル・好きな色・3:4・全身）・同じ写真。秒数は本番の pick4 と同じく4枚を同時に頼んだときのもの、'
               '「4枚＋切り抜き」は背景除去モデルの切り抜き（同時）まで含めた待ち時間。円は4枚1回ぶん（切り抜き込み）。')
    # the table
    rows = []
    for m in q['models']:
        nb = race_numbers(r.get(m['slug'], {}))
        rows.append((m['ja'], nb))
    f = font(20)
    im = Image.new('RGB', (s.w, 40 + 34 * (len(rows) + 1)), BG)
    d = ImageDraw.Draw(im)
    cols = [24, 420, 640, 900]
    for x, t in zip(cols, ['モデル', '1枚の時間', '4枚＋切り抜き', '1回(4枚)']):
        d.text((x, 14), t, font=f, fill=DIM)
    for i, (name, nb) in enumerate(rows):
        y = 14 + 34 * (i + 1)
        hl = name.startswith('Seedream 5.0 Pro') or name == models[cheap]['ja']
        col = GOLD if hl else INK
        d.text((cols[0], y), name, font=f, fill=col)
        if nb:
            d.text((cols[1], y), f"{nb['paint']:.0f} 秒", font=f, fill=col)
            d.text((cols[2], y), f"{nb['wall']:.0f} 秒", font=f, fill=col)
            d.text((cols[3], y), f"約 {nb['yen']:.1f} 円", font=f, fill=col)
    s.add(im)
    for k, smp in enumerate(('boy', 'girl')):
        pull = q['pulls'][k]
        labels = []
        for x in pull:
            aid, cid = x['id'].split('-', 1)[1].rsplit('-', 1)
            labels.append(f"{arch[aid]['ja']}・{PALETTE[cid]['ja']}")
        th = 110
        im = Image.new('RGB', (s.w, th + 10), BG)
        im.paste(photo_thumb(smp, th), (16, 0))
        ImageDraw.Draw(im).text((16 + th + 12, th // 2), SAMPLE_JA[smp], font=font(22), fill=DIM, anchor='lm')
        s.add(im)
        for slug in ('seedream-5-pro', cheap):
            s.text(models[slug]['ja'], px=22, pad=8, col=GOLD)
            s.row([f"m:{slug}:{x['id']}" for x in pull], labels, CW, CH)
    s.save('05-models-pro-vs-flash.jpg')


PLANET_ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'pluto', 'neptune']
ICONS = os.path.join(ROOT, 'apps', 'web', 'public', 'planets')


def planet_icon(pid, d):
    p = os.path.join(ICONS, f'icon-{pid}.webp')
    if os.path.exists(p):
        return Image.open(p).convert('RGBA').resize((d, d), Image.LANCZOS)
    # no Earth icon in the app yet: a black and gold sphere (the secret society's colours)
    im = Image.new('RGBA', (d, d), (0, 0, 0, 0))
    yy, xx = np.mgrid[0:d, 0:d].astype(np.float32)
    r = np.hypot(xx - d * 0.4, yy - d * 0.38) / d
    inside = np.hypot(xx - d / 2, yy - d / 2) <= d / 2 - 1
    g = np.clip(1 - r * 1.6, 0, 1)
    rgb = np.dstack([40 + 180 * g, 32 + 150 * g, 18 + 80 * g])
    a = np.where(inside, 255, 0)
    im = Image.fromarray(np.dstack([rgb, a]).astype(np.uint8), 'RGBA')
    ImageDraw.Draw(im).ellipse((2, 2, d - 3, d - 3), outline=GOLD + (255,), width=max(2, d // 40))
    return im


def silhouette(pid, h, glow=(120, 210, 255)):
    """a generated look as a hint: a solid dark shape with a faint rim glow"""
    fig, _ = cutout(pid)
    s = h / fig.height
    fig = fig.resize((max(1, int(fig.width * s)), h), Image.LANCZOS)
    a = np.asarray(fig)[..., 3].astype(np.float32) / 255
    pad = 24
    A = np.pad(a, pad)
    import cv2
    halo = cv2.GaussianBlur(A, (0, 0), 9) * 0.55
    rim = np.clip(cv2.GaussianBlur(A, (0, 0), 2.2) - cv2.erode(A, np.ones((5, 5), np.uint8)), 0, 1)
    H, Wd = A.shape
    out = np.zeros((H, Wd, 4), np.float32)
    # the halo behind, the dark body, a thin light rim on top
    out[..., :3] = np.array(glow, np.float32)
    out[..., 3] = halo
    body = A
    dark = np.array((14, 18, 34), np.float32)
    out[..., :3] = out[..., :3] * (1 - body[..., None]) + dark * body[..., None]
    out[..., 3] = np.maximum(out[..., 3], body)
    r = np.clip(rim * 0.9, 0, 1)[..., None]
    out[..., :3] = out[..., :3] * (1 - r) + np.array(glow, np.float32) * r
    out[..., 3] = np.maximum(out[..., 3], r[..., 0] * 0.9)
    out[..., 3] *= 255
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), 'RGBA')


def selector8(pid='neptune'):
    """03 (round 2): the selector with the planet's eight archetypes as small silhouettes in two rows"""
    pl = PLANETS[pid]
    ids = [f'c-boy-{a["id"]}-sd' for a in pl['archetypes'][:4]] + [f'd-boy-{a["id"]}-{SETUP["colours"][a["id"]]}' for a in pl['archetypes'][4:]]
    selector(pid, 'boy', ids=ids, name=f'03-selector-{pid}-8.jpg')


def selector(pid='neptune', sample='boy', ids=None, name=None):
    """03: the planet selector mockup — a planet highlighted, its 4 archetypes above it as silhouettes"""
    Wp, Hp = 1080, 1920
    bg = Image.open(os.path.join(ICONS, f'hv-{pid}.webp')).convert('RGB') if os.path.exists(os.path.join(ICONS, f'hv-{pid}.webp')) else _bowl
    s = max(Wp / bg.width, Hp / bg.height)
    bg = bg.resize((int(bg.width * s), int(bg.height * s)), Image.LANCZOS)
    bg = bg.crop(((bg.width - Wp) // 2, (bg.height - Hp) // 2, (bg.width - Wp) // 2 + Wp, (bg.height - Hp) // 2 + Hp))
    from PIL import ImageEnhance
    bg = ImageEnhance.Brightness(bg).enhance(0.32).convert('RGBA')
    shade = Image.new('RGBA', (Wp, Hp), (8, 8, 20, 90))
    out = Image.alpha_composite(bg, shade)
    d = ImageDraw.Draw(out)
    d.text((Wp // 2, 120), '好きな星を、ひとつえらんで', font=font(54), fill=INK, anchor='mm')
    d.text((Wp // 2, 196), f'えらんだ星の{len(ids) if ids else 4}つの姿から、きみの姿が生まれる', font=font(32), fill=DIM, anchor='mm')
    pl = PLANETS[pid]
    glow = (255, 214, 140) if pid == 'earth' else (120, 210, 255)
    if ids:
        # eight small silhouettes in two rows of four (the back row a little smaller and dimmer)
        for row, (base, sh, dim) in enumerate(((600, 250, 0.72), (940, 280, 1.0))):
            xs = [Wp * (i + 0.5) / 4 for i in range(4)]
            for i, pid2 in enumerate(ids[row * 4:(row + 1) * 4]):
                sil = silhouette(pid2, sh, glow)
                cap = int(Wp / 4 * 0.78)
                k = sil.resize((cap, int(sil.height * cap / sil.width)), Image.LANCZOS) if sil.width > cap else sil
                if dim < 1:
                    k.putalpha(k.getchannel('A').point(lambda v, dim=dim: int(v * dim)))
                out.alpha_composite(k, (int(xs[i] - k.width / 2), int(base - k.height)))
        d.text((Wp // 2, 1010), '？ × 8', font=font(34), fill=glow, anchor='mm')
    else:
        # the four silhouettes (hint), on a soft arc
        sh = 420
        sils = [silhouette(f'c-{sample}-{a["id"]}-sd', sh, glow) for a in pl['archetypes'][:4]]
        xs = [Wp * (i + 0.5) / 4 for i in range(4)]
        base = 940
        for i, sil in enumerate(sils):
            cap = int(Wp / 4 * 0.98)
            k = sil.resize((cap, int(sil.height * cap / sil.width)), Image.LANCZOS) if sil.width > cap else sil
            y = base - k.height + (30 if i in (0, 3) else 0)
            out.alpha_composite(k, (int(xs[i] - k.width / 2), int(y)))
            d.text((int(xs[i]), base + 50 + (30 if i in (0, 3) else 0)), '？', font=font(40), fill=glow, anchor='mm')
    # the carousel of the nine planets, this one in the middle
    i0 = PLANET_ORDER.index(pid)
    cy = 1300
    for off, dsz, xc in [(-2, 120, 110), (-1, 170, 300), (0, 300, 540), (1, 170, 780), (2, 120, 970)]:
        p2 = PLANET_ORDER[(i0 + off) % 9]
        ic = planet_icon(p2, dsz)
        if off:
            ic.putalpha(ic.getchannel('A').point(lambda v: int(v * 0.55)))
        else:
            glow = Image.new('RGBA', (dsz + 120, dsz + 120), (0, 0, 0, 0))
            ImageDraw.Draw(glow).ellipse((20, 20, dsz + 100, dsz + 100), outline=GOLD + (255,), width=6)
            from PIL import ImageFilter
            g2 = glow.filter(ImageFilter.GaussianBlur(10))
            out.alpha_composite(g2, (xc - (dsz + 120) // 2, cy - (dsz + 120) // 2))
            out.alpha_composite(glow, (xc - (dsz + 120) // 2, cy - (dsz + 120) // 2))
        out.alpha_composite(ic, (xc - dsz // 2, cy - dsz // 2))
        d.text((xc, cy + dsz // 2 + (70 if not off else 34)), PLANETS[p2]['ja'], font=font(60 if not off else 30),
               fill=GOLD if not off else DIM, anchor='mm')
    d.text((Wp // 2, 1600), pl['desc'], font=font(36), fill=INK, anchor='mm')
    # dots: nine planets
    for k in range(9):
        x = Wp // 2 + (k - 4) * 34
        d.ellipse((x - 7, 1680 - 7, x + 7, 1680 + 7), fill=GOLD if k == i0 else (90, 90, 110))
    d.rounded_rectangle((Wp // 2 - 300, 1740, Wp // 2 + 300, 1840), radius=50, outline=GOLD, width=4, fill=(30, 26, 20))
    d.text((Wp // 2, 1790), f'〔{pl["ja"]}のガチャをひく〕', font=font(42), fill=GOLD, anchor='mm')
    name = name or f'03-selector-{pid}.jpg'
    out.convert('RGB').save(os.path.join(DST, name), quality=86, optimize=True, progressive=True)
    print(name)


if __name__ == '__main__':
    what = sys.argv[1:] or ['all']
    if 'all' in what or '01' in what:
        for sample in ('boy', 'girl'):
            sheet01(sample)
    if 'all' in what or 'planets' in what:
        for pid in PLANET_ORDER:
            planet_sheet(pid)
    if 'all' in what or '00' in what:
        overview()
    if 'all' in what or '03' in what:
        selector('neptune', 'boy')
        selector('earth', 'boy')
    # round 2 (2026-11-30): 8 archetypes a planet, the favourite colour, the model race (not in 'all')
    if 'planets8' in what:
        for pid in PLANET_ORDER:
            planet8_sheet(pid)
    if 'futon' in what:
        futon_colours()
    if '03-8' in what:
        selector8('neptune')
    if 'models' in what:
        model_sheets()
    if 'pro-vs' in what:
        pro_vs_cheap()
    if 'gacha6' in what:
        semireal6_gacha()
    if 'touch' in what:
        touch_sheets(os.environ.get('CHEAP') or None)
