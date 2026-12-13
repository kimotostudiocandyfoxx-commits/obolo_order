"""Concept sheet (16 numbered thumbnails with Japanese names) + eyewear row (front views cut from the 3-angle sheets,
placed on persona5 head composites by eye landmarks). Writes sheets/concepts2.jpg and eyewear/*.png.
Usage: sheet.py <scratch dir>   (run from the repo root)"""
import json, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from compose_head import compose  # noqa: E402

D = 'design/style-ac/persona-system/concepts2'
OUT = f'{D}/out'
S = sys.argv[1]
FONT = '/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf'
f_big, f_small = ImageFont.truetype(FONT, 30), ImageFont.truetype(FONT, 22)
C = json.load(open(f'{D}/concepts.json'))
EYE = [('round', '丸縁メガネ'), ('roundsun', '丸サングラス'), ('shades', 'スリムシェード'), ('visor', 'カラーバイザー'), ('monocle', '神秘のモノクル')]
# eye landmarks (body pixel coords, left eye / right eye as seen) for the test composites — in the product these are
# measured once per head when the head set is made (in head coords) and carried through headPlacement
TESTS = {'p2': ('stand-moonshade-m', 'neutral', (319, 107), (352.5, 107)), 'p8': ('stand-starreader-f', 'neutral', (280, 80), (314, 80))}


def cut_views(eid):
    """split the 3-angle sheet into its 3 pieces by transparent gaps; returns [front, left34, right34] trimmed RGBA"""
    im = Image.open(f'{OUT}/e-{eid}.alpha.png').convert('RGBA')
    a = np.array(im.split()[3]) > 20
    cols = a.any(axis=0)
    runs, x = [], 0
    while x < len(cols):
        if cols[x]:
            s = x
            while x < len(cols) and cols[x]:
                x += 1
            runs.append((s, x))
        x += 1
    # merge small gaps until 3 runs
    while len(runs) > 3:
        gaps = [(runs[i + 1][0] - runs[i][1], i) for i in range(len(runs) - 1)]
        _, i = min(gaps)
        runs[i:i + 2] = [(runs[i][0], runs[i + 1][1])]
    pieces = []
    for s, e in runs:
        p = im.crop((s, 0, e, im.height))
        pieces.append(p.crop(p.getbbox()))
    os.makedirs(f'{D}/eyewear', exist_ok=True)
    for name, p in zip(['front', 'left34', 'right34'], pieces):
        p.save(f'{D}/eyewear/{eid}-{name}.png')
    return pieces


def place(fig, front, le, re_, eid):
    """scale the front view so its lens centres span the eye distance (the frame is ~2.2× the eye distance wide)"""
    dist = re_[0] - le[0]
    w = dist * (2.35 if eid != 'monocle' else 1.0)
    g = front.resize((max(1, round(w)), max(1, round(front.height * w / front.width))), Image.LANCZOS)
    if eid == 'monocle':
        cx, cy = re_
    else:
        cx, cy = (le[0] + re_[0]) / 2, (le[1] + re_[1]) / 2
    out = fig.copy()
    out.alpha_composite(g, (round(cx - g.width / 2), round(cy - g.height * 0.5)))
    return out


def main():
    TW, TH = 300, 450
    rows_c = 2
    W = TW * 8
    H = (TH + 60) * rows_c + 70 + 360 + 70
    sheet = Image.new('RGB', (W, H), (16, 14, 26))
    d = ImageDraw.Draw(sheet)
    d.text((14, 14), '秘密結社コンセプト 第2回（16案）　気に入ったものを8つくらい選んでください', fill=(240, 220, 170), font=f_big)
    for i, c in enumerate(C):
        r, k = divmod(i, 8)
        x, y = k * TW, 70 + r * (TH + 60)
        p = f"{OUT}/c{c['n']:02d}-{c['gender']}.jpg"
        if os.path.exists(p):
            im = Image.open(p).convert('RGB')
            im.thumbnail((TW - 8, TH))
            sheet.paste(im, (x + (TW - im.width) // 2, y))
        d.text((x + 8, y + TH + 8), f"{c['n']}. {c['ja']}", fill=(240, 228, 200), font=f_small)
        d.text((x + TW - 40, y + TH + 8), '女' if c['gender'] == 'f' else '男', fill=(170, 160, 200), font=f_small)
    # eyewear row: for each kind, the 3 cut angles + 2 composites (front) with it
    y0 = 70 + rows_c * (TH + 60) + 50
    d.text((14, y0 - 42), 'メガネは別レイヤー（あとから付け外し）：正面・左ななめ・右ななめ ／ 2人に付けた例', fill=(240, 220, 170), font=f_small)
    figs = {m: compose(b, m, e) for m, (b, e, _, _) in TESTS.items()}
    cw = W // len(EYE)
    for j, (eid, ja) in enumerate(EYE):
        x = j * cw
        if not os.path.exists(f'{OUT}/e-{eid}.alpha.png'):
            continue
        front, l34, r34 = cut_views(eid)
        # three angles small, on a dark card
        for t, p in enumerate((front, l34, r34)):
            q = p.copy()
            q.thumbnail((cw // 3 - 10, 70))
            sheet.paste(q, (x + t * (cw // 3) + 5, y0), q)
        for t, (m, (b, e, le, re_)) in enumerate(TESTS.items()):
            fig = place(figs[m], front, le, re_, eid)
            cx = (le[0] + re_[0]) / 2
            crop = fig.crop((int(cx - 110), 0, int(cx + 110), 250)).resize((cw // 2 - 8, int((cw // 2 - 8) * 250 / 220)))
            bg = Image.new('RGB', crop.size, (30, 26, 44))
            bg.paste(crop, (0, 0), crop)
            sheet.paste(bg, (x + t * (cw // 2) + 4, y0 + 80))
        d.text((x + 8, y0 + 80 + int((cw // 2 - 8) * 250 / 220) + 6), ja, fill=(240, 228, 200), font=f_small)
    os.makedirs(f'{D}/sheets', exist_ok=True)
    sheet.save(f'{D}/sheets/concepts2.jpg', quality=88)
    json.dump({m: {'body': b, 'expr': e, 'leftEye': le, 'rightEye': re_} for m, (b, e, le, re_) in TESTS.items()},
              open(f'{D}/eyewear/eyes-test.json', 'w'), indent=1)
    print(sheet.size)


main()
