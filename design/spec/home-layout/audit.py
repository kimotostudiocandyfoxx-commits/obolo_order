"""Home layout audit (design/spec/home-layout.md): where each home's seat / vehicle / own place / sky planet are today
and the target zones, drawn on the painting as each screen shows it. Numbers mirror lib/acHome/stages.ts + layout.ts
(ca80d487). Run from the repo root: python3 design/spec/home-layout/audit.py <outdir>"""
import json, sys
from PIL import Image, ImageDraw, ImageFont

IW, IH = 1024, 1536
SEAT, RIDE = (0.63, 0.67, 0.17), (0.27, 0.44, 0.13)
WIDE_SEAT, WIDE_RIDE, WIDE_MINE = (0.38, 0.76, 0.24), (0.30, 0.30, 0.20), (0.93, 0.56, 0.15)
# focus, focusWide, things (seatAt/seatH, rideAt/rideH, mine), sky planet on the painting (cx, cy, r of width; None = none painted)
ST = {
 'moon':    dict(f=(0, .4), fw=(.3, .17), seat=None, ride=None, mine=None, sky=(.68, .14, .15), skyname='地球'),
 'mercury': dict(f=(.5, .4), fw=(.5, .3), seat=(.64, .66, .16), ride=(.27, .36, .13), mine=None, sky=(.70, .14, .08), skyname='月'),
 'venus':   dict(f=(.6, .4), fw=(.5, .13), seat=SEAT, ride=RIDE, mine=(.71, .5), sky=None, skyname='なし（太陽だけ）'),
 'mars':    dict(f=(.5, .4), fw=(.5, .55), seat=SEAT, ride=(.24, .47, .13), mine=None, sky=(.22, .21, .23), skyname='赤い輪の惑星'),
 'jupiter': dict(f=(.5, .4), fw=(.5, .12), seat=SEAT, ride=(.4, .3, .13), mine=(.24, .49), sky=(.80, .31, .19), skyname='木星'),
 'saturn':  dict(f=(1, .4), fw=(.8, .15), seat=(.64, .595, .14), ride=(.24, .545, .095), mine=(.74, .47), sky=(.29, .15, .24), skyname='虹の輪の土星'),
 'uranus':  dict(f=(.1, .4), fw=(.2, .18), seat=(.5, .7, .17), ride=(.24, .57, .13), mine=(.62, .62), sky=(.76, .16, .20), skyname='輪のある天王星'),
 'neptune': dict(f=(.5, .4), fw=(.5, .2), seat=(.56, .72, .17), ride=(.245, .27, .13), mine=(.71, .56), sky=None, skyname='なし（大きな泡）'),
 'pluto':   dict(f=(.3, .4), fw=(.3, .2), seat=SEAT, ride=RIDE, mine=(.45, .5), sky=(.91, .115, .09), skyname='小さな惑星'),
}
ASPECT = {}  # thing aspect w/h from boxes.json
SIZES = {'phone': (393, 852), 'ipad': (820, 1180), 'ipad-wide': (1180, 820)}
# target zones, fractions of the box: (x, y, w, h)
TGT = {
 False: dict(seat=(.03, .70, .38, .20), ride=(.05, .36, .38, .19), own=(.38, .74, .24, .21), bati=(.70, .83, .30, .17), sky=(.10, .09, .80, .26)),
 True:  dict(seat=(.03, .62, .28, .34), ride=(.08, .24, .26, .26), own=(.42, .66, .16, .31), bati=(.82, .76, .18, .24), sky=(.20, .08, .60, .30)),
}
COL = dict(seat=(80, 170, 255), ride=(90, 230, 120), mine=(255, 215, 60), sky=(255, 255, 255), own=(255, 120, 200), bati=(170, 170, 170))

def cover(st, W, H):
    wide = W > H * 1.05
    s = max(W / IW, H / IH)
    f = st['fw'] if wide else st['f']
    return s, (W - IW * s) * f[0], (H - IH * s) * f[1], wide

def thing_box(planet, kind, t, W, H):
    cx, cy, h = t
    a = ASPECT.get(f'{planet}-{kind}', 1)
    hh = h * H
    if a > 1.25: hh = hh / (a / 1.25) ** .5
    w = hh * a
    x = max(w / 2 + 2, min(W - w / 2 - 2, cx * W))
    return (x - w / 2, cy * H - hh / 2, x + w / 2, cy * H + hh / 2)

def audit(planet, size):
    W, H = SIZES[size]; st = ST[planet]
    s, ox, oy, wide = cover(st, W, H)
    out = dict(wide=wide)
    if st['seat']:
        out['seat'] = thing_box(planet, 'seat', WIDE_SEAT if wide else st['seat'], W, H)
        out['ride'] = thing_box(planet, 'ride', WIDE_RIDE if wide else st['ride'], W, H)
    if st['mine']:
        mx, my = ox + st['mine'][0] * IW * s, oy + st['mine'][1] * IH * s
        seen = W * .06 < mx < W * .94 and H * .16 < my < H * .86
        if not seen: mx, my = WIDE_MINE[0] * W, WIDE_MINE[1] * H
        r = (.09 if seen else WIDE_MINE[2]) * H / 2
        out['mine'] = (mx - r, my - r, mx + r, my + r); out['mine_painted'] = seen
    if st['sky']:
        cx, cy, r = st['sky']
        x, y, rr = ox + cx * IW * s, oy + cy * IH * s, r * IW * s
        out['sky'] = (x - rr, y - rr, x + rr, y + rr)
        # how much of the planet's box is on the screen (below the top bar's 10 %)
        vis = max(0, min(W, x + rr) - max(0, x - rr)) * max(0, min(H, y + rr) - max(H * .0, y - rr)) / (4 * rr * rr)
        out['sky_visible'] = round(vis, 2)
    return out, (s, ox, oy)

def draw(planet, size, scale):
    W, H = SIZES[size]; st = ST[planet]
    a, (s, ox, oy) = audit(planet, size)
    im = Image.open(f'apps/web/public/ac/stage/{planet}.webp').convert('RGB')
    im = im.resize((round(IW * s), round(IH * s))).crop((round(-ox), round(-oy), round(-ox) + W, round(-oy) + H))
    im = im.resize((round(W * scale), round(H * scale)))
    d = ImageDraw.Draw(im, 'RGBA')
    k = scale
    for key in ('seat', 'ride', 'mine', 'sky'):
        if key in a:
            b = [v * k for v in a[key]]
            (d.ellipse if key in ('sky', 'mine') else d.rectangle)(b, outline=COL[key] + (255,), width=3)
    t = TGT[a['wide']]
    for key in ('seat', 'ride', 'own', 'bati', 'sky'):
        x, y, w, h = t[key]
        b = [x * W * k, y * H * k, (x + w) * W * k, (y + h) * H * k]
        d.rectangle(b, fill=COL[key] + (46,))
        # dashed outline
        for i in range(int(b[0]), int(b[2]), 10):
            d.line([i, b[1], min(i + 5, b[2]), b[1]], fill=COL[key] + (255,), width=2); d.line([i, b[3], min(i + 5, b[2]), b[3]], fill=COL[key] + (255,), width=2)
        for j in range(int(b[1]), int(b[3]), 10):
            d.line([b[0], j, b[0], min(j + 5, b[3])], fill=COL[key] + (255,), width=2); d.line([b[2], j, b[2], min(j + 5, b[3])], fill=COL[key] + (255,), width=2)
    return im, a

if __name__ == '__main__':
    out = sys.argv[1]
    ASPECT.update({k: v['w'] / v['h'] for k, v in json.load(open('apps/web/public/ac/objects/boxes.json')).items()})
    table = {}
    for size, scale, cols in (('phone', .62, 5), ('ipad', .30, 5), ('ipad-wide', .30, 3)):
        tiles = []
        for p in ST:
            im, a = draw(p, size, scale)
            table.setdefault(p, {})[size] = {k: ([round(v) for v in val] if isinstance(val, tuple) else val) for k, val in a.items()}
            tiles.append((p, im))
        tw, th = tiles[0][1].size
        rows = -(-len(tiles) // cols)
        sheet = Image.new('RGB', (cols * (tw + 6) + 6, rows * (th + 26) + 34), (18, 18, 24))
        d = ImageDraw.Draw(sheet)
        d.text((8, 6), f'{size} {SIZES[size][0]}x{SIZES[size][1]}  solid = now (blue seat / green ride / yellow own place / white sky planet)   dashed = target (blue seat, green ride, pink own mini, grey Bati, white sky tap)', fill=(235, 235, 235))
        for i, (p, im) in enumerate(tiles):
            x, y = 6 + (i % cols) * (tw + 6), 30 + (i // cols) * (th + 26)
            sheet.paste(im, (x, y)); d.text((x + 2, y + th + 4), p, fill=(235, 235, 235))
        sheet.save(f'{out}/layout-{size}.jpg', quality=82)
    json.dump(table, open(f'{out}/audit.json', 'w'), indent=1)
