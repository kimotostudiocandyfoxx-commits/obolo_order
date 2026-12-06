"""Character normalisation: from a chibi's alpha find head top, neck, waist and the head+chest size."""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw

SRC = sys.argv[1] if len(sys.argv) > 1 else 'apps/web/public/planets/sample'
OUT = sys.argv[2] if len(sys.argv) > 2 else '.'


def analyse(path):
    im = Image.open(path).convert('RGBA')
    a = np.array(im)[:, :, 3] > 40
    ys, xs = np.nonzero(a)
    top, bot = ys.min(), ys.max()
    H = bot - top + 1
    # body axis: centre of mass of the lower 45% (legs/torso, no raised arms)
    low = a[top + int(H * 0.55):bot + 1]
    ly, lx = np.nonzero(low)
    cx = int(np.median(lx))
    # central run width per row (the connected run that holds cx, or the nearest one)
    widths = np.zeros(a.shape[0], int)
    lefts = np.zeros(a.shape[0], int)
    for y in range(top, bot + 1):
        row = a[y]
        if not row.any():
            continue
        xsr = np.nonzero(row)[0]
        c = cx if row[cx] else xsr[np.argmin(abs(xsr - cx))]
        l = c
        while l > 0 and row[l - 1]:
            l -= 1
        r = c
        while r < len(row) - 1 and row[r + 1]:
            r += 1
        widths[y] = r - l + 1
        lefts[y] = l
    # head top: first row with alpha in the central band (raised fists and held props sit off the axis)
    bx0, bx1 = xs.min(), xs.max()
    band = max(6, int((bx1 - bx0) * 0.12))
    cols = a[:, max(0, cx - band):cx + band + 1].any(axis=1)
    headTop = int(np.nonzero(cols)[0].min())
    # the cut: about 56% down from the head top, but moved up (to 42% at most) when the body spreads wide there
    # (crab legs, tentacles, fur) so wide bottoms don't force a tiny character
    def width_at(y):
        rows = a[max(0, y - 12):y + 4]
        xs_ = np.nonzero(rows.any(axis=0))[0]
        return (xs_.max() - xs_.min() + 1) if len(xs_) else 0
    cands = [(f, width_at(int(headTop + f * (bot - headTop)))) for f in np.arange(0.56, 0.41, -0.02)]
    wmin = min(w for _, w in cands)
    f_best = next(f for f, w in cands if w <= 1.15 * wmin)
    cut = int(headTop + f_best * (bot - headTop))
    # head: the widest central run within the top 45%; neck: the narrowest row below it within the next 25%
    zone = range(top, top + int(H * 0.45))
    hy = max(zone, key=lambda y: widths[y])
    nz = range(hy, min(bot, top + int(H * 0.62)))
    # smooth widths to avoid one-pixel dips
    w = np.convolve(widths, np.ones(5) / 5, mode='same')
    neck = min(nz, key=lambda y: w[y])
    headH = neck - top
    # chibi: torso ≈ 0.75 of the head height; the waist line just below
    waist = int(neck + 0.8 * headH)
    waist = min(waist, bot - int(H * 0.08))
    headW = int(w[hy])
    return dict(headTop=headTop, cut=cut, file=os.path.basename(path), size=im.size, top=int(top), bot=int(bot), cx=cx, headY=int(hy), headW=headW,
                neck=int(neck), waist=int(waist), headH=int(headH), bbox=[int(xs.min()), int(top), int(xs.max()), int(bot)])


def main():
    res = {}
    fs = sorted(f for f in glob.glob(f'{SRC}/chibi-*.webp') if 'user' not in f)
    tiles = []
    for f in fs:
        r = analyse(f)
        key = os.path.basename(f)[6:-5]
        res[key] = r
        im = Image.open(f).convert('RGBA')
        bg = Image.new('RGBA', im.size, (60, 60, 80, 255))
        bg.alpha_composite(im)
        d = ImageDraw.Draw(bg)
        W = im.size[0]
        for y, c in ((r['top'], 'yellow'), (r['headTop'], 'cyan'), (r['cut'], 'red')):
            d.line([(0, y), (W, y)], fill=c, width=2)
        d.line([(r['cx'], 0), (r['cx'], im.size[1])], fill='lime', width=1)
        d.text((4, 4), key, fill='white')
        tiles.append(bg.resize((225, 300)))
    sheet = Image.new('RGB', (225 * 7, 300 * 3), 'black')
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % 7) * 225, (i // 7) * 300))
    sheet.save(f'{OUT}/chars-lines.png')
    json.dump(res, open(f'{OUT}/chars.json', 'w'), indent=1)


main()
