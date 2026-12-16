"""
Mercury's light-jellyfish (lab 2026-12-16): cut the painted jellyfish (design/style-ac/jelly/art/jelly/<id>.alpha.png)
into what lib/jelly moves: the bell (with its open rim) and the tentacle strips hanging below it, plus a lit copy of
the picture (the painted inner light, brighter) that the code cross-fades in. Writes apps/web/public/lab/mercury-jelly.

  python3 scripts/jelly/build.py            (all five)
  python3 scripts/jelly/build.py --sheet out.jpg   (and a check sheet: bell box, rim, strips)
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/style-ac/jelly/art/jelly'
OUT = ROOT / 'apps/web/public/lab/mercury-jelly'
W = 512
EXPECT = {'moon': 6, 'star': 7, 'aurora': 5, 'lotus': 6, 'crown': 5}
NAMES = {'moon': '月光', 'star': '星砂', 'aurora': 'オーロラ', 'lotus': '蓮', 'crown': '王冠'}


def runs(row):
    """(start, end) runs of True in a boolean row"""
    d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def cut(img, name):
    a = np.asarray(img)[:, :, 3] > 40
    h, w = a.shape
    rows = np.where(a.any(axis=1))[0]
    top, bottom = int(rows[0]), int(rows[-1])
    # the widest single run in each row: the bell is where that run is wide
    widest = np.zeros(h)
    for y in range(top, bottom + 1):
        r = runs(a[y])
        if r:
            widest[y] = max(e - s for s, e in r)
    maxw = widest.max()
    ymax = int(np.argmax(widest))
    # going down from the widest row, the bell ends where the widest run drops under 45% (the tentacles part)
    bb = ymax
    while bb < bottom and widest[bb] > maxw * 0.45:
        bb += 1
    # the bell box: rows top..bb, x from the union of the dominant runs
    xs0, xs1 = w, 0
    for y in range(top, bb):
        r = runs(a[y])
        if not r:
            continue
        s, e = max(r, key=lambda t: t[1] - t[0])
        xs0, xs1 = min(xs0, s), max(xs1, e)
    bell = [int(xs0), int(top), int(xs1 - xs0), int(bb - top)]
    # the rim: the widest row within the bell's top 40%
    band = widest[top: top + max(2, int((bb - top) * 0.4))]
    rimw = band.max() if band.size else maxw
    rx = float(rimw) / 2
    ry = rx * 0.24
    rim = {'cx': bell[0] + bell[2] / 2, 'cy': float(top + ry), 'rx': rx, 'ry': ry}
    # tentacles: each one its own picture (connected parts below the bell; merged ones split at the coverage valleys)
    zt = min(bottom, bb + max(6, int(bell[3] * 0.14)))
    lab, n = ndimage.label(a[zt:bottom + 1])
    parts = []
    for i in range(1, n + 1):
        ys, xs = np.where(lab == i)
        if ys.size < 150:
            continue
        parts.append((int(xs.min()), int(xs.max()) + 1, i))
    parts.sort()
    tents = []
    want = EXPECT.get(name, len(parts))
    # merged parts: split the widest ones at their deepest coverage valleys until we have the expected count
    pieces = []
    for x0, x1, i in parts:
        pieces.append([x0, x1, i, None])
    while len(pieces) < want:
        j = max(range(len(pieces)), key=lambda q: pieces[q][1] - pieces[q][0])
        x0, x1, i, _ = pieces[j]
        m = (lab == i)
        cov = np.convolve(m.sum(axis=0)[x0:x1].astype(float), np.ones(9) / 9, mode='same')
        lo, hi = int((x1 - x0) * 0.2), int((x1 - x0) * 0.8)
        if hi - lo < 4:
            break
        cut_x = x0 + lo + int(np.argmin(cov[lo:hi]))
        pieces[j:j + 1] = [[x0, cut_x, i, (x0, cut_x)], [cut_x, x1, i, (cut_x, x1)]]
    over = int(bell[3] * 0.2)
    y0 = max(top, bb - over)
    for x0, x1, i, clip in pieces:
        m = np.zeros_like(a)
        sub = (lab == i)
        if clip:
            keep = np.zeros_like(sub)
            keep[:, clip[0]:clip[1]] = True
            sub = sub & keep
        m[zt:bottom + 1] = sub
        # the attachment band (under the bell) over the part's own columns
        m[y0:zt, x0:x1] = a[y0:zt, x0:x1]
        ys, xs = np.where(m)
        bx0, bx1 = max(0, int(xs.min()) - 2), min(w, int(xs.max()) + 3)
        by1 = int(ys.max()) + 2
        tents.append({'mask': m, 'box': [bx0, y0, bx1 - bx0, by1 - y0]})
    return bell, rim, tents


def atlas(im, tents):
    """each tentacle cut by its own mask, packed side by side: rect in the atlas + where it sits in the picture"""
    arr = np.asarray(im)
    pad = 4
    W2 = sum(t['box'][2] + pad for t in tents)
    H2 = max(t['box'][3] for t in tents)
    out = np.zeros((H2, W2, 4), np.uint8)
    x = 0
    defs = []
    for t in tents:
        bx, by, bw, bh = t['box']
        piece = arr[by:by + bh, bx:bx + bw].copy()
        piece[:, :, 3] = np.where(t['mask'][by:by + bh, bx:bx + bw], piece[:, :, 3], 0)
        out[:bh, x:x + bw] = piece
        defs.append({'r': [x, 0, bw, bh], 'at': [bx, by]})
        x += bw + pad
    return Image.fromarray(out, 'RGBA'), defs


def lit(img):
    rgb = img.convert('RGB')
    b = ImageEnhance.Brightness(rgb).enhance(1.28)
    b = ImageEnhance.Color(b).enhance(1.08)
    # a touch of warmth in the light
    arr = np.asarray(b).astype(np.float32)
    arr[:, :, 0] = np.minimum(255, arr[:, :, 0] * 1.04 + 4)
    arr[:, :, 1] = np.minimum(255, arr[:, :, 1] * 1.02 + 2)
    out = Image.fromarray(arr.astype(np.uint8)).convert('RGBA')
    out.putalpha(img.getchannel('A'))
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    defs = []
    sheet = []
    for id_ in ['moon', 'star', 'aurora', 'lotus', 'crown']:
        p = SRC / f'{id_}.alpha.png'
        if not p.exists():
            print('missing', p)
            continue
        im = Image.open(p).convert('RGBA')
        # trim to the painted part (+margin), then to W wide
        bbox = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox()
        if bbox:
            m = 12
            im = im.crop((max(0, bbox[0] - m), max(0, bbox[1] - m), min(im.width, bbox[2] + m), min(im.height, bbox[3] + m)))
        k = W / im.width
        im = im.resize((W, round(im.height * k)), Image.LANCZOS)
        # clean the faint haze around the edges (no halo: the alpha below 18 goes)
        al = np.asarray(im.getchannel('A')).copy()
        al[al < 18] = 0
        im.putalpha(Image.fromarray(al))
        bell, rim, tents = cut(im, id_)
        tat, tdefs = atlas(im, tents)
        tat.save(OUT / f'{id_}-tents.webp', 'WEBP', quality=84, method=6)
        im.save(OUT / f'{id_}.webp', 'WEBP', quality=84, method=6)
        lit(im).save(OUT / f'{id_}-lit.webp', 'WEBP', quality=80, method=6)
        defs.append({'id': id_, 'ja': NAMES[id_], 'src': f'{id_}.webp', 'lit': f'{id_}-lit.webp', 'w': im.width, 'h': im.height,
                     'bell': bell, 'rim': rim, 'tat': f'{id_}-tents.webp', 'tents': tdefs})
        print(id_, im.size, 'bell', bell, 'tents', len(tents))
        if '--sheet' in sys.argv:
            v = Image.new('RGB', im.size, (24, 30, 64))
            v.paste(im, (0, 0), im)
            d = ImageDraw.Draw(v)
            x, y, w, h = bell
            d.rectangle([x, y, x + w, y + h], outline=(255, 200, 0), width=2)
            d.ellipse([rim['cx'] - rim['rx'], rim['cy'] - rim['ry'], rim['cx'] + rim['rx'], rim['cy'] + rim['ry']], outline=(0, 255, 200), width=2)
            for t in tdefs:
                (x, y), (_, _, w, h) = t['at'], t['r']
                d.rectangle([x, y, x + w, y + h], outline=(255, 80, 160), width=1)
            sheet.append(v)
    (OUT / 'defs.json').write_text(json.dumps(defs, ensure_ascii=False))
    if '--sheet' in sys.argv and sheet:
        out = sys.argv[sys.argv.index('--sheet') + 1]
        H = 420
        rs = [s.resize((round(s.width * H / s.height), H)) for s in sheet]
        c = Image.new('RGB', (sum(r.width for r in rs), H))
        x = 0
        for r in rs:
            c.paste(r, (x, 0))
            x += r.width
        c.save(out, quality=82)


if __name__ == '__main__':
    main()
