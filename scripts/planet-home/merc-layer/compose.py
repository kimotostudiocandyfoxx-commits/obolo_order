"""Layered Mercury mini: boat + character (cut along the booth's back-top edge) + front pieces.

rig[design] (design/cast/merc-layer/rig.json) = {
  "img":   the angled boat with an empty booth (full res, 1024),
  "edge":  [[x, y], ...]  the top edge of everything in front of the DJ (speaker tops, the booth's back-top edge),
                          x ascending, flat beyond its ends; the DJ shows only above it,
  "booth": [xl, xr]       the booth's x range (the anchor slides inside its middle half),
  "span":  [xa, xb]       how far the body may reach at the cut row (inside the occluders, never in mid-air),
  "front": [[[x, y], ...]]  pieces above the edge that stay in front (lanterns, fire bowls, spikes),
  "glow":  "#rrggbb"      the boat's light colour (tint and rim light on the DJ)
}
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops

CH = json.load(open('design/cast/merc-layer/chars.json'))
CHAR_DIR = 'apps/web/public/planets/sample'


def line_y(edge, x):
    """the occluders' top edge (polyline, x ascending), flat beyond its ends"""
    if x <= edge[0][0]:
        return edge[0][1]
    for (x0, y0), (x1, y1) in zip(edge, edge[1:]):
        if x0 <= x <= x1:
            return y0 if x1 == x0 else y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return edge[-1][1]


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


F = 0.32
TALL = 0.48
_BW = {}


def boat_width(path):
    if path not in _BW:
        a = np.array(Image.open(path).convert('RGBA'))[:, :, 3] > 40
        xs = np.nonzero(a.any(axis=0))[0]
        _BW[path] = xs.max() - xs.min()
    return _BW[path]


_MASK = {}
_CHA = {}


def char_alpha(key):
    if key not in _CHA:
        _CHA[key] = Image.open(f"{CHAR_DIR}/chibi-{key}.webp").convert('RGBA')
    return _CHA[key]


def rig_mask(rig, W=1024, H=1024):
    """255 where the character may show: above the occluders' top edge, minus the front pieces"""
    k = json.dumps([rig['edge'], rig.get('front', [])])
    if k not in _MASK:
        m = Image.new('L', (W, H), 0)
        d = ImageDraw.Draw(m)
        e = rig['edge']
        d.polygon([(0, 0), (W, 0), (W, e[-1][1])] + [tuple(p) for p in reversed(e)] + [(0, e[0][1])], fill=255)
        for poly in rig.get('front', []):
            d.polygon([tuple(p) for p in poly], fill=0)
        _MASK[k] = m.filter(ImageFilter.GaussianBlur(0.6))
    return _MASK[k]


def face_visible(rig, key, s, ox, oy):
    """share of the head band (top 45% of the head+chest height) left visible by the mask"""
    c = CH[key]
    ch = char_alpha(key)
    a = ch.split()[3].resize((max(1, round(ch.size[0] * s)), max(1, round(ch.size[1] * s))), Image.NEAREST)
    canvas = Image.new('L', (1024, 1024), 0)
    canvas.paste(a, (int(round(ox)), int(round(oy))))
    A = np.array(canvas) > 60
    ht = int(max(0, oy + c['headTop'] * s)); hb = int(max(0, oy + (c['headTop'] + 0.45 * (c['cut'] - c['headTop'])) * s))
    band = A[ht:hb]
    M = np.array(rig_mask(rig))[ht:hb] > 128
    return float((band & M).sum() / max(1, band.sum()))


def place(rig, key):
    """scale and position of a character on a boat, by rule:
    - head+chest height = F x boat width (the same look on every boat)
    - the body at the cut row stays inside the occluders' span (nothing ends in mid-air beside them)
    - the whole figure stays inside the picture
    - the head stays clear of every occluder: the anchor slides along the booth to the best free spot
    """
    c = CH[key]
    xl, xr = rig['booth']
    bw = xr - xl
    visH = c['cut'] - c['headTop']
    s0 = rig.get('f', F) * boat_width(rig['img']) / visH
    a = np.array(char_alpha(key))[:, :, 3] > 40
    rows = a[max(0, c['cut'] - 12):c['cut'] + 4]
    xs = np.nonzero(rows.any(axis=0))[0]
    bx0, by0, bx1, by1 = c['bbox']
    bcx = (xs.min() + xs.max()) / 2 if len(xs) else c['cx']
    sa, sb = rig.get('span', rig['booth'])
    centre = (xl + xr) / 2
    best = None
    for ax in np.arange(xl + 0.25 * bw, xr - 0.25 * bw + 1, 5):
        ay = line_y(rig['edge'], ax)
        s = s0
        if len(xs):
            s = min(s, 0.98 * (ax - sa) / max(1, bcx - xs.min()), 0.98 * (sb - ax) / max(1, xs.max() - bcx))
        s = min(s, (ay - 10) / max(1, c['cut'] - by0))                       # top inside the picture
        s = min(s, TALL * boat_width(rig['img']) / max(1, c['cut'] - by0))   # no giant (tall heads, raised props)
        s = min(s, (ax - 6) / max(1, bcx - bx0), (1018 - ax) / max(1, bx1 - bcx))  # sides inside
        ox, oy = ax - bcx * s, ay - c['cut'] * s
        fv = face_visible(rig, key, s, ox, oy)
        score = s * (1 - 0.25 * abs(ax - centre) / (0.5 * bw)) if fv >= 0.985 else -2 + fv
        if best is None or score > best[0]:
            best = (score, s, ox, oy)
    return best[1], best[2], best[3]


def compose(rig, key, out_size=None, debug=False, pl=None):
    boat = Image.open(rig['img']).convert('RGBA')
    W, H = boat.size
    s, ox, oy = pl or place(rig, key)
    ch = Image.open(f"{CHAR_DIR}/chibi-{key}.webp").convert('RGBA')
    cw, chh = ch.size
    chs = ch.resize((max(1, round(cw * s)), max(1, round(chh * s))), Image.LANCZOS)
    layer = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    layer.alpha_composite(chs, (int(round(ox)), int(round(oy)))) if ox >= 0 and oy >= 0 else layer.paste(chs, (int(round(ox)), int(round(oy))), chs)
    # mask: above the booth's back-top edge (extended flat beyond the booth), minus the front pieces
    m = rig_mask(rig, W, H)
    xl, xr = rig['booth']
    la = np.array(layer)
    alpha = la[:, :, 3].astype(float) * (np.array(m) / 255.0)
    # light: a soft tint and rim glow in the boat's colour
    g = np.array(hexrgb(rig.get('glow', '#ffcc88')), float)
    rgb = la[:, :, :3].astype(float)
    rgb = rgb * 0.9 + g * 0.1
    am = Image.fromarray((la[:, :, 3]).astype(np.uint8))
    edge = np.array(ImageChops.subtract(am, am.filter(ImageFilter.MinFilter(5)))).astype(float) / 255
    rgb = rgb * (1 - 0.35 * edge[..., None]) + g * 0.35 * edge[..., None]
    la = np.dstack([np.clip(rgb, 0, 255), alpha]).astype(np.uint8)
    char = Image.fromarray(la, 'RGBA')
    out = boat.copy()
    # contact shadow on the booth top just under the edge where the body meets it
    sh = Image.new('L', (W, H), 0)
    vis = np.array(char)[:, :, 3] > 60
    xs = np.nonzero(vis.any(axis=0))[0]
    if len(xs):
        cols = [x for x in range(int(xl), int(xr) + 1) if vis[:, x].any()]
        if cols:
            sd = ImageDraw.Draw(sh)
            x0, x1 = min(cols), max(cols)
            sd.polygon([(x0, line_y(rig['edge'], x0)), (x1, line_y(rig['edge'], x1)),
                        (x1, line_y(rig['edge'], x1) + 10 * W / 1024), (x0, line_y(rig['edge'], x0) + 10 * W / 1024)], fill=110)
            sh = sh.filter(ImageFilter.GaussianBlur(4 * W / 1024))
            boat_a = np.array(boat)[:, :, 3]
            sh = Image.fromarray((np.array(sh) * (boat_a > 0)).astype(np.uint8))
            shadow = Image.new('RGBA', (W, H), (10, 5, 20, 0))
            shadow.putalpha(sh)
            out.alpha_composite(shadow)
    out.alpha_composite(char)
    if debug:
        dd = ImageDraw.Draw(out)
        dd.line([tuple(p) for p in rig['edge']], fill=(0, 255, 0, 255), width=2)
        for poly in rig.get('front', []):
            dd.polygon([tuple(p) for p in poly], outline=(255, 0, 255, 255))
    return out, char, (s, ox, oy)


def checks(rig, key, char, pl=None):
    """rule checks for one boat x character"""
    c = CH[key]
    s, ox, oy = pl or place(rig, key)
    a_full = np.zeros(char.size[::-1], bool)
    ch = Image.open(f"{CHAR_DIR}/chibi-{key}.webp").convert('RGBA')
    chs = ch.resize((max(1, round(ch.size[0] * s)), max(1, round(ch.size[1] * s))))
    tmp = Image.new('RGBA', char.size, (0, 0, 0, 0))
    tmp.paste(chs, (int(round(ox)), int(round(oy))), chs)
    a_full = np.array(tmp)[:, :, 3] > 60
    vis = np.array(char)[:, :, 3] > 60
    res = {}
    # 1 head/face: the top 45% of the visible head+chest band must be fully visible
    ht = oy + c['headTop'] * s
    hb = oy + (c['headTop'] + 0.45 * (c['cut'] - c['headTop'])) * s
    band = np.zeros_like(a_full)
    band[int(max(0, ht)):int(hb)] = True
    want = a_full & band
    got = vis & band
    res['face'] = float(got.sum() / max(1, want.sum()))
    # 2 nothing hangs beside the booth below its edge (checked by construction) — and nothing pokes out of the picture
    ys, xs = np.nonzero(vis)
    W, H = char.size
    res['inside'] = bool(len(xs) and xs.min() > 2 and xs.max() < W - 3 and ys.min() > 2)
    # 3 not too tall above the boat: character top vs boat top
    boat_a = np.array(Image.open(rig['img']).convert('RGBA'))[:, :, 3] > 40
    by = np.nonzero(boat_a.any(axis=1))[0]
    boatTop, boatBot = by.min(), by.max()
    res['over'] = float((boatTop - ys.min()) / (boatBot - boatTop)) if len(ys) else 0
    # 4 chest shows: visible height reaches near the cut line
    res['chest'] = float((ys.max() - (oy + c['headTop'] * s)) / max(1, (c['cut'] - c['headTop']) * s)) if len(ys) else 0
    res['ok'] = res['face'] > 0.97 and res['inside'] and res['over'] < 0.30 and res['chest'] > 0.85
    return res
