#!/usr/bin/env python3
"""
Bati gacha prototype (client 2026-12-01): the comparison sheets of the four Japanese anime touches, from the pictures
the look lab painted (design/look-lab/bati/, scripts/look-lab/bati-queue.mjs). Each picture is cut model-first
(M-R370: art/cut-masks/bati-<id>.png, scripts/lib/keying.py) and stood on the Moon temple's bowl
(onboarding/s/moon-bowl.jpg); the painting as it came (on its key) is the small inset. KIMORIN stands in the scale cell.

  python3 scripts/look-lab/bati-sheets.py   → design/refs/2026-12-01-bati-gacha/touch-<id>.jpg + 00-overview.jpg
"""
from __future__ import annotations

import importlib.util
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'scripts', 'lib'))
import keying  # noqa: E402

_spec = importlib.util.spec_from_file_location('gacha_sheets', os.path.join(ROOT, 'scripts', 'look-lab', 'gacha-sheets.py'))
G = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(G)  # font, backdrop, despill_edge, colours

SRC = os.path.join(ROOT, 'design', 'look-lab', 'bati')
DST = os.path.join(ROOT, 'design', 'refs', '2026-12-01-bati-gacha')
CUTS = os.environ.get('BATI_CUTS') or os.path.join(__import__('tempfile').gettempdir(), 'bati-cuts')
KIMORIN = os.path.join(ROOT, 'apps', 'web', 'public', 'onboarding', 'kimorin-i-joy.webp')
FORMS = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'bati-forms.json')))['foods']
TOUCHES = [
    ('kami', '神作画アニメ映画風', 'ていねいな線・絵画のような塗り・光る色'),
    ('water', '水彩あったか手描き風', 'やわらかい鉛筆線・水彩のにじみ・あたたかい色'),
    ('cel', 'くっきりTVアニメセル風', 'きれいな線・フラットなセル塗り・影1段'),
    ('yuru', 'パステルゆるかわマスコット風', 'まるい形・太いやわらか線・パステル'),
]
PAINT = ['curry', 'pudding']
BG, GOLD, INK, DIM = G.BG, G.GOLD, G.INK, G.DIM
font, backdrop = G.font, G.backdrop
os.makedirs(DST, exist_ok=True)
os.makedirs(CUTS, exist_ok=True)
_cache: dict[str, Image.Image] = {}


def cutout(pid):
    if pid in _cache:
        return _cache[pid]
    cp = os.path.join(CUTS, pid + '.png')
    if os.path.exists(cp):
        im = Image.open(cp).convert('RGBA')
    else:
        rgb = np.asarray(Image.open(os.path.join(SRC, pid + '.jpg')).convert('RGB'))
        rgba, info = keying.cut(rgb, name='bati-' + pid)
        if not os.path.exists(os.path.join(ROOT, 'art', 'cut-masks', f'bati-{pid}.png')):
            print('  (no model mask yet, colour cut):', pid)
        rgba = G.despill_edge(rgb, rgba)
        box = keying.trim_box(rgba[..., 3], pad=4)
        im = Image.fromarray(rgba, 'RGBA')
        im = im.crop(box) if box else im
        im.save(cp, optimize=True)
    _cache[pid] = im
    return im


def fit(im, h, w):
    s = min(h / im.height, w / im.width)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)


def shadow(out, cx, y, w):
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse((cx - w // 2, y - w // 9, cx + w // 2, y + w // 9), fill=(0, 0, 20, 110))
    out.alpha_composite(sh)


def cell(pid, w, h, inset=True):
    out = backdrop(w, h).convert('RGBA')
    if not os.path.exists(os.path.join(SRC, pid + '.jpg')):
        d = ImageDraw.Draw(out)
        d.rectangle((0, 0, w, h), fill=(30, 20, 30, 255))
        d.text((w // 2, h // 2), 'できなかった', font=font(22), fill=(240, 120, 120), anchor='mm')
        return out.convert('RGB')
    fig = fit(cutout(pid), h * 0.70, w * 0.90)
    base = int(h * 0.95)
    shadow(out, w // 2, base - 4, int(fig.width * 0.7))
    out.alpha_composite(fig, ((w - fig.width) // 2, max(0, base - fig.height)))
    if inset:
        raw = Image.open(os.path.join(SRC, pid + '.jpg')).convert('RGB')
        iw = int(w * 0.24)
        raw = raw.resize((iw, iw), Image.LANCZOS)
        d = ImageDraw.Draw(out)
        d.rectangle((5, 5, 8 + iw, 8 + iw), fill=GOLD + (255,))
        out.paste(raw, (7, 7))
    return out.convert('RGB')


def scale_cell(pid, w, h):
    """KIMORIN and the bati side by side (bati ≈ KIMORIN's chest height: a small partner)"""
    out = backdrop(w, h).convert('RGBA')
    base = int(h * 0.95)
    k = Image.open(KIMORIN).convert('RGBA')
    k = k.crop(k.getbbox())
    k = fit(k, h * 0.78, w * 0.70)
    out.alpha_composite(k, (int(w * 0.02), base - k.height))
    if os.path.exists(os.path.join(SRC, pid + '.jpg')):
        b = fit(cutout(pid), k.height * 0.42, w * 0.45)
        shadow(out, int(w * 0.76), base - 3, int(b.width * 0.7))
        out.alpha_composite(b, (int(w * 0.76) - b.width // 2, base - b.height))
    d = ImageDraw.Draw(out)
    d.text((w // 2, 14), 'サイズ感（キモリンと）', font=font(20), fill=INK, anchor='mt', stroke_width=3, stroke_fill=(0, 0, 0))
    return out.convert('RGB')


def wrap(text, f, width):
    lines, cur = [], ''
    for ch in text:
        if f.getlength(cur + ch) > width:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    return lines + ([cur] if cur else [])


def touch_sheet(tid, tja, tsub):
    CW, CH, LH, SW = 380, 480, 96, 300
    W = 40 + SW + 4 * CW + 3 * 12 + 12 + 40
    H = 150 + len(PAINT) * (CH + LH + 70) + 30
    sheet = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((40, 30), f'バティ・ガチャ　タッチ：{tja}', font=font(46), fill=GOLD)
    d.text((40, 92), f'{tsub}　｜　好きな食べもの → 4つの姿から1つえらぶ（Seedream 5.0 Pro・月の水盤の上・左上は描いたままの絵）', font=font(22), fill=DIM)
    y = 150
    for fid in PAINT:
        food = next(f for f in FORMS if f['id'] == fid)
        d.text((40, y + 10), f'好きな食べもの：{food["ja"]}', font=font(32), fill=INK)
        y += 60
        x = 40
        sheet.paste(scale_cell(f'{tid}-{food["forms"][0]["id"]}', SW, CH), (x, y))
        x += SW + 12
        for i, fm in enumerate(food['forms']):
            pid = f'{tid}-{fm["id"]}'
            sheet.paste(cell(pid, CW, CH), (x, y))
            d.text((x + 6, y + CH + 10), f'{i + 1}. {fm["ja"]}', font=font(25), fill=GOLD)
            for j, ln in enumerate(wrap(fm['line'], font(19), CW - 12)[:2]):
                d.text((x + 6, y + CH + 46 + j * 24), ln, font=font(19), fill=INK)
            x += CW + 12
        y += CH + LH + 10
    p = os.path.join(DST, f'touch-{tid}.jpg')
    sheet.save(p, quality=88)
    print(p, sheet.size)


def overview():
    CW, CH = 230, 290
    cols = sum(len(next(f for f in FORMS if f['id'] == fid)['forms']) for fid in PAINT)
    LW = 250
    W = 30 + LW + cols * (CW + 6) + 24
    H = 200 + len(TOUCHES) * (CH + 10) + 260
    sheet = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((30, 26), 'バティ・ガチャ　4つのアニメタッチ（どれにしますか？）', font=font(44), fill=GOLD)
    d.text((30, 86), '好きな食べもの → たまごが水盤の上でわれる → 光の玉4つ → その食べものの4つの姿 → 1つえらぶ', font=font(22), fill=DIM)
    x = 30 + LW
    for fid in PAINT:
        food = next(f for f in FORMS if f['id'] == fid)
        n = len(food['forms'])
        d.rectangle((x, 124, x + n * (CW + 6) - 6, 128), fill=GOLD)
        d.text((x + 4, 134), food['ja'], font=font(26), fill=INK)
        for i, fm in enumerate(food['forms']):
            d.text((x + i * (CW + 6) + 4, 168), fm['ja'], font=font(15), fill=DIM)
        x += n * (CW + 6)
    y = 200
    for tid, tja, tsub in TOUCHES:
        for j, ln in enumerate(wrap(tja, font(26), LW - 16)):
            d.text((30, y + 90 + j * 32), ln, font=font(26), fill=GOLD)
        x = 30 + LW
        for fid in PAINT:
            for fm in next(f for f in FORMS if f['id'] == fid)['forms']:
                sheet.paste(cell(f'{tid}-{fm["id"]}', CW, CH, inset=False), (x, y))
                x += CW + 6
        y += CH + 10
    # the other two foods (names only, not painted yet)
    y += 16
    d.text((30, y), 'ほかの食べもの（名前だけ・まだ描いていない）', font=font(26), fill=INK)
    y += 44
    for fid in [f['id'] for f in FORMS if f['id'] not in PAINT]:
        food = next(f for f in FORMS if f['id'] == fid)
        d.text((30, y), food['ja'] + '：', font=font(22), fill=GOLD)
        d.text((180, y), '　／　'.join(fm['ja'] for fm in food['forms']), font=font(22), fill=INK)
        y += 36
    sheet = sheet.crop((0, 0, W, y + 30))
    p = os.path.join(DST, '00-overview.jpg')
    sheet.save(p, quality=88)
    print(p, sheet.size)


if __name__ == '__main__':
    only = sys.argv[1:]
    for t in TOUCHES:
        if not only or t[0] in only:
            touch_sheet(*t)
    if not only or 'overview' in only:
        overview()
