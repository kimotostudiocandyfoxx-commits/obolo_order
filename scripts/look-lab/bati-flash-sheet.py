#!/usr/bin/env python3
"""
Bati gacha, kami touch: Seedream 5.0 Pro vs 5.0 Flash side by side (client 2026-12-01). For each of the 8 forms
(カレー×4, プリン×4) the Pro picture (design/look-lab/bati/kami-<form>.jpg, cut with its model mask
art/cut-masks/bati-kami-<form>.png) and the Flash picture (design/look-lab/bati-flash/kami-<form>.jpg, cut with the mask
the runner kept, design/look-lab/bati-flash/masks/) stood on the Moon bowl; the painting as it came is the small inset.
Below: the timing of a 4-pull (four at once + the cut) and the ¥ of both.

  python3 scripts/look-lab/bati-flash-sheet.py   → design/refs/2026-12-01-bati-gacha/kami-pro-vs-flash.jpg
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
_spec.loader.exec_module(G)  # font, backdrop (the Moon bowl), fix_overunmix, despill_edge, colours

PRO = os.path.join(ROOT, 'design', 'look-lab', 'bati')
FLASH = os.path.join(ROOT, 'design', 'look-lab', 'bati-flash')
DST = os.path.join(ROOT, 'design', 'refs', '2026-12-01-bati-gacha')
FORMS = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'bati-forms.json')))['foods']
PAINT = ['curry', 'pudding']
PRO_YEN = 7.22  # ¥ a picture, Seedream 5.0 Pro 1536², as the bati run of 2026-12-01 logged it (design/look-lab/bati/last-run.md)
BG, GOLD, INK, DIM = G.BG, G.GOLD, G.INK, G.DIM
font = G.font
PRO_C, FLASH_C = (120, 170, 255), (255, 160, 90)


def cutout(which, fid):
    src = os.path.join(PRO if which == 'pro' else FLASH, f'kami-{fid}.jpg')
    rgb = np.asarray(Image.open(src).convert('RGB'))
    if which == 'pro':
        rgba, _ = keying.cut(rgb, name=f'bati-kami-{fid}')
    else:
        mp = os.path.join(FLASH, 'masks', f'kami-{fid}.png')
        mask = np.asarray(Image.open(mp).convert('L').resize((rgb.shape[1], rgb.shape[0]), Image.BILINEAR), np.float32) if os.path.exists(mp) else None
        if mask is None:
            print('  (no model mask, colour cut):', fid)
        rgba, _ = keying.cut(rgb, mask=mask) if mask is not None else keying.cut(rgb)
    rgba = G.fix_overunmix(rgb, rgba)
    rgba = G.despill_edge(rgb, rgba)
    box = keying.trim_box(rgba[..., 3], pad=4)
    im = Image.fromarray(rgba, 'RGBA')
    return (im.crop(box) if box else im), Image.fromarray(rgb)


def fit(im, h, w):
    s = min(h / im.height, w / im.width)
    return im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)


def cell(which, fid, w, h):
    out = G.backdrop(w, h).convert('RGBA')
    d = ImageDraw.Draw(out)
    if not os.path.exists(os.path.join(PRO if which == 'pro' else FLASH, f'kami-{fid}.jpg')):
        d.rectangle((0, 0, w, h), fill=(30, 20, 30, 255))
        d.text((w // 2, h // 2), 'まだない', font=font(24), fill=(240, 120, 120), anchor='mm')
        return out.convert('RGB')
    fig, raw = cutout(which, fid)
    fig = fit(fig, h * 0.74, w * 0.92)
    base = int(h * 0.95)
    sh = Image.new('RGBA', out.size, (0, 0, 0, 0))
    sw = int(fig.width * 0.7)
    ImageDraw.Draw(sh).ellipse((w // 2 - sw // 2, base - 4 - sw // 9, w // 2 + sw // 2, base - 4 + sw // 9), fill=(0, 0, 20, 110))
    out.alpha_composite(sh)
    out.alpha_composite(fig, ((w - fig.width) // 2, max(0, base - fig.height)))
    iw = int(w * 0.22)
    d = ImageDraw.Draw(out)
    d.rectangle((5, 5, 8 + iw, 8 + iw), fill=GOLD + (255,))
    out.paste(raw.resize((iw, iw), Image.LANCZOS), (7, 7))
    c = PRO_C if which == 'pro' else FLASH_C
    tag = 'Pro' if which == 'pro' else 'Flash'
    d.rounded_rectangle((w - 96, 8, w - 8, 44), 8, fill=c + (235,))
    d.text((w - 52, 26), tag, font=font(22), fill=(10, 10, 20), anchor='mm')
    return out.convert('RGB')


def numbers():
    """(flash rows, pro rows) for the table: one row per 4-pull"""
    t = json.load(open(os.path.join(FLASH, 'timings.json'))) if os.path.exists(os.path.join(FLASH, 'timings.json')) else {'pulls': {}}
    fl = []
    for fid in PAINT:
        p = t['pulls'].get(fid)
        if not p or not p['pictures']:
            continue
        ja = next(f['ja'] for f in FORMS if f['id'] == fid)
        n = len(p['pictures'])
        fl.append((f'{ja}の4連', p['wall'], p['wallPaint'], p['yen'] + p['cutYen'], n, sorted(g['paintS'] for g in p['pictures'])))
    race = json.load(open(os.path.join(ROOT, 'design', 'look-lab', 'models', 'race.json')))
    pro = [(f'参考 {i + 1}', r['wall'], max(g['paintS'] for g in r['pictures']), len(r['pictures'])) for i, r in enumerate(race['seedream-5-pro']['pulls'])]
    frace = [r['wall'] for r in race['seedream-5-flash']['pulls']]
    return fl, pro, frace, t.get('size'), t.get('redos', [])


def main():
    CW, CH, GAP, PG = 300, 380, 6, 30
    PW = 2 * CW + GAP
    W = 40 + 4 * PW + 3 * PG + 40
    sheet = Image.new('RGB', (W, 3000), BG)
    d = ImageDraw.Draw(sheet)
    d.text((40, 28), 'バティ・ガチャ　神作画アニメ映画風：Seedream 5.0 Pro と Flash のくらべ', font=font(44), fill=GOLD)
    d.text((40, 90), '同じ8つのプロンプト（キー色・「文字なし」も同じ）　｜　左＝Pro（青）・右＝Flash（オレンジ）　｜　どちらも切り抜きモデルで切って月の水盤の上　｜　左上は描いたままの絵', font=font(21), fill=DIM)
    y = 140
    for fid in PAINT:
        food = next(f for f in FORMS if f['id'] == fid)
        d.text((40, y), f'好きな食べもの：{food["ja"]}', font=font(32), fill=INK)
        y += 52
        for i, fm in enumerate(food['forms']):
            x = 40 + i * (PW + PG)
            sheet.paste(cell('pro', fm['id'], CW, CH), (x, y))
            sheet.paste(cell('flash', fm['id'], CW, CH), (x + CW + GAP, y))
            d.text((x + 4, y + CH + 10), f'{i + 1}. {fm["ja"]}', font=font(26), fill=GOLD)
        y += CH + 62
    # the numbers
    fl, pro, frace, size, redos = numbers()
    y += 6
    d.rectangle((40, y, W - 40, y + 3), fill=GOLD)
    y += 18
    d.text((40, y), '4連ガチャ（4枚同時に描いて、すぐ切り抜き）の時間とお金', font=font(32), fill=INK)
    y += 54
    cols = [40, 330, 640, 900, 1180, 1500]
    for cx, h in zip(cols, ['', '4連の時間（描く＋切る）', 'いちばん遅い絵（描くだけ）', '4連のお金', '1枚あたり', '各絵の描く時間']):
        d.text((cx, y), h, font=font(21), fill=DIM)
    y += 36
    for name, wall, wp, yen, n, each in fl:
        d.text((cols[0], y), f'Flash　{name}', font=font(24), fill=FLASH_C)
        d.text((cols[1], y), f'{wall:.1f} 秒', font=font(26), fill=INK)
        d.text((cols[2], y), f'{wp:.1f} 秒', font=font(24), fill=INK)
        d.text((cols[3], y), f'約 {yen * 4 / max(n, 1):.1f} 円' + ('' if n == 4 else f'（{n}枚から）'), font=font(24), fill=INK)
        d.text((cols[4], y), f'約 {yen / max(n, 1):.2f} 円', font=font(24), fill=INK)
        d.text((cols[5], y), ' / '.join(f'{s:.1f}' for s in each) + ' 秒', font=font(21), fill=DIM)
        y += 40
    pro_pull = PRO_YEN * 4 + 4 * 0.09
    for name, wall, wp, n in pro:
        d.text((cols[0], y), f'Pro　{name}', font=font(24), fill=PRO_C)
        d.text((cols[1], y), f'{wall:.1f} 秒', font=font(26), fill=INK)
        d.text((cols[2], y), f'{wp:.1f} 秒', font=font(24), fill=INK)
        d.text((cols[3], y), f'約 {pro_pull:.1f} 円', font=font(24), fill=INK)
        d.text((cols[4], y), f'約 {PRO_YEN:.2f} 円', font=font(24), fill=INK)
        y += 40
    y += 8
    notes = [
        f'Flash：この8枚をこのラボで測った数字（{size[0]}×{size[1]}）。' if size else 'Flash：まだ描けていない。',
        f'Pro：お金はこの8枚を描いたときの記録（1枚 {PRO_YEN} 円・1536×1536）＋切り抜き。時間はこの8枚では測っていないので、11/30 のモデル比較で同じ Pro を4枚同時に測った数字（1248×1664・写真つき）を参考に。',
        f'（同じモデル比較での Flash は {" / ".join(f"{w:.1f}" for w in frace)} 秒 — この表の Flash と同じくらいなら、Pro もこのくらいと見てよい）',
    ]
    if redos:
        notes.append('描きなおし：' + '、'.join(p['id'] for r in redos for p in r['pictures']) + '（こわれた絵を1回だけ描きなおし。お金は上の表に入っていない）')
    for ln in notes:
        d.text((40, y), ln, font=font(20), fill=DIM)
        y += 30
    sheet = sheet.crop((0, 0, W, y + 24))
    os.makedirs(DST, exist_ok=True)
    p = os.path.join(DST, 'kami-pro-vs-flash.jpg')
    sheet.save(p, quality=86)
    print(p, sheet.size, os.path.getsize(p) // 1024, 'KB')


if __name__ == '__main__':
    main()
