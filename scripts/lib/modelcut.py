"""The one cut-out (client decision M-R370, 2026-11-30) — the scripts' twin of apps/api/src/media/matte.ts (same steps,
same numbers; scripts/lib/test_modelcut.py and apps/api/src/media/matte.test.ts check the same synthetic pictures).

Why: cutting by colour alone judged a body background wherever the two were close (Saturn's white kororins on white,
parts of other figures). So:
 1. every picture that is cut out later is PAINTED on one flat key colour that appears nowhere in its body, chosen per
    picture (choose_key: the key of KEYS farthest in OKLab from the subject's colours — measured on a reference picture,
    or guessed from its description, key_for_words) and named in the prompt (key_prompt);
 2. the CUT is the background-removal model's (shape-based: RemBG 1.4 runware:109@1, the API's CUTOUT_MODEL; the
    scripts' masks are made once by .github/workflows/cut-masks.yml into art/cut-masks). The key colour only helps
    where the model is unsure (refine): its soft band is decided by the key; a flat key-coloured patch the model kept
    and that touches the outside or is enclosed is cleared; a clearly non-background part the model dropped although it
    touches the body (a hole, an ear) is given back — never by colour alone, always from the model's shape;
 3. the EDGE is cleaned (decontaminate): the background is un-mixed out of every soft edge pixel and the key's hue
    taken out of the rim, so no background colour remains on any backdrop.
A picture painted on white (the paintings of before) goes the same way: the model decides, white only helps at the edge.
"""
import json
import os

import numpy as np
from scipy import ndimage as nd

import keying

# the keys a picture may be painted on (M-R370: green / magenta / blue / red / cyan — pure, saturated)
KEYS = {
    'green': (0, 255, 0),
    'magenta': (255, 0, 255),
    'blue': (0, 0, 255),
    'red': (255, 0, 0),
    'cyan': (0, 255, 255),
}
KEY_WORDS = {
    'green': 'pure chroma-key green (#00FF00)',
    'magenta': 'pure magenta (#FF00FF)',
    'blue': 'pure chroma-key blue (#0000FF)',
    'red': 'pure red (#FF0000)',
    'cyan': 'pure cyan (#00FFFF)',
}

# the matte's numbers (matte.ts MATTE)
SURE_FG = 230          # the model's alpha from which a pixel is surely the figure
SURE_BG = 25           # … under which surely the background
BAND_PX = 2            # the soft band around the model's outline, decided with the key's help
NEAR_KEY = 60          # a saturated key: this close (largest channel difference) is the key
FAR_KEY = 110          # … this far is surely not
NEAR_PLAIN = 12        # a plain light background (white): this close is the paper
FAR_PLAIN = 90         # … this far is surely not
FLAT_STD = 6           # a key patch is flat: its luminance std at most this
HOLE_MIN = 0.0006      # an enclosed key patch counts from this share of the picture
RESTORE_MAX = 0.5      # a part given back is at most this share of the figure
SPECK = 0.0004         # kept islands smaller than this share of the figure go (unless the model is sure of them)
RIM_PX = 2             # the rim decontaminated (px in from the transparent part)
SPILL_SLACK = 8        # the rim's key-ness may exceed the body's own nearby by at most this


def dist_to(rgb, bg):
    return np.abs(np.asarray(rgb, np.float32) - np.asarray(bg, np.float32)).max(-1)


def is_chroma(bg):
    """a saturated key colour (green, magenta, …), not a plain light paper"""
    bg = np.asarray(bg, np.float32)
    return float(bg.max() - bg.min()) >= 120


# --- 1. the key colour of a picture ------------------------------------------------------------------------------

def rank_keys(rgb, alpha=None, names=None):
    """[(key, clearance)] best first — the subject's solid pixels (alpha; none: the middle of the picture) in OKLab, each
    key's nearest 0.1 % of them (keying.clearance)"""
    rgb = np.asarray(rgb, np.float32)
    h, w = rgb.shape[:2]
    if alpha is None:
        alpha = np.zeros((h, w), np.float32)
        alpha[int(h * 0.15):int(h * 0.95), int(w * 0.2):int(w * 0.8)] = 1
    al = np.asarray(alpha, np.float32) / (255.0 if np.asarray(alpha).max() > 1 else 1.0)
    lab = keying.subject_lab(rgb, al)
    solid = rgb[al > 0.9]
    names = names or list(KEYS)
    return sorted(((k, keyish_clearance(lab, solid, k)) for k in names), key=lambda t: -t[1])


# a body colour that holds the key's own channels this much over the others (green: g − max(r, b)) shares its hue: the
# key's helper would take it for background — more than KEYISH_SHARE of such pixels and the key is not far enough
KEYISH = 40
KEYISH_SHARE = 0.002


def keyish_clearance(lab, rgb_px, key):
    """a key's clearance (keying.clearance, OKLab nearest 0.1 %) — 0 when too much of the body shares its hue"""
    ch = _channels(KEYS[key])
    if len(rgb_px) and ch is not None and (_keyness(np.asarray(rgb_px, np.float32), ch) >= KEYISH).mean() > KEYISH_SHARE:
        return 0.0
    return keying.clearance(lab, KEYS[key])


# the keys in the order they are preferred when several are far enough (the client's rule: white / pink / orange /
# yellow bodies → green; green bodies → magenta or red); a key is far enough from COMFORT on (OKLab, nearest 0.1 %)
PREFER = ['green', 'magenta', 'blue', 'cyan', 'red']
COMFORT = 0.2


def pick(ranked):
    """from [(key, clearance)]: the first preferred key that is far enough, else the farthest"""
    by = dict(ranked)
    for k in PREFER:
        if k in by and by[k] >= COMFORT:
            return k
    return max(ranked, key=lambda t: t[1])[0]


def choose_key(rgb, alpha=None, names=None):
    """the key of a subject: the first of PREFER far enough from all its colours, else the farthest"""
    return pick(rank_keys(rgb, alpha, names))


# colour words of a description → a few sRGB colours (key_for_words); a body with no colour word is a warm light body
WORD_COLOURS = {
    'white': [(250, 250, 250)], 'cream': [(250, 240, 215)], 'pink': [(255, 170, 200)], 'peach': [(255, 200, 170)],
    'orange': [(255, 150, 40)], 'yellow': [(255, 225, 60)], 'gold': [(225, 180, 60)], 'beige': [(225, 200, 160)],
    'brown': [(140, 90, 50)], 'red': [(220, 40, 40)], 'salmon': [(250, 130, 110)], 'green': [(70, 180, 70)],
    'mint': [(150, 230, 190)], 'lime': [(170, 230, 60)], 'olive': [(120, 130, 50)], 'teal': [(30, 150, 150)],
    'cyan': [(40, 220, 230)], 'sky': [(130, 200, 245)], 'blue': [(50, 90, 220)], 'navy': [(30, 40, 110)],
    'purple': [(140, 70, 190)], 'violet': [(150, 90, 220)], 'lavender': [(190, 170, 235)], 'magenta': [(230, 40, 200)],
    'grey': [(150, 150, 150)], 'gray': [(150, 150, 150)], 'black': [(30, 30, 30)], 'silver': [(200, 200, 210)],
    '白': [(250, 250, 250)], 'ピンク': [(255, 170, 200)], '桃': [(255, 170, 200)], 'オレンジ': [(255, 150, 40)], '橙': [(255, 150, 40)],
    '黄': [(255, 225, 60)], '金': [(225, 180, 60)], '茶': [(140, 90, 50)], '赤': [(220, 40, 40)], '緑': [(70, 180, 70)],
    '抹茶': [(120, 160, 60)], '水色': [(130, 200, 245)], '青': [(50, 90, 220)], '紫': [(140, 70, 190)], '黒': [(30, 30, 30)],
    '灰': [(150, 150, 150)], '銀': [(200, 200, 210)],
}
DEFAULT_BODY = [(250, 235, 220), (255, 200, 190), (60, 40, 30)]  # a light skin, a blush, the outlines


def key_for_words(text, names=None):
    """the key for a picture painted from words only: the colours its description names (plus a light body and dark
    outlines, always there), the key farthest from them"""
    t = (text or '').lower()
    cols = list(DEFAULT_BODY)
    for w, c in WORD_COLOURS.items():
        if w in t:
            cols += c
    px = np.array(cols, np.float32)
    lab = keying.oklab(px)
    names = names or list(KEYS)

    def far(k):
        ch = _channels(KEYS[k])
        if ch is not None and (_keyness(px, ch) >= KEYISH).any():
            return 0.0
        return float(np.linalg.norm(lab - keying.oklab(np.array(KEYS[k], np.float32)), axis=1).min())
    return pick([(k, far(k)) for k in names])


def key_prompt(key):
    """the background words of a prompt on `key` (matte.ts keyPrompt)"""
    return (f'Background: one perfectly flat, solid {KEY_WORDS[key]} — a single even colour everywhere around the subject, also in '
            'every gap, with no gradient, no pattern, no floor, no shadow and no light spill on the subject. '
            f'Nothing on the subject is that colour or close to it.')


# --- 2. the cut: the model's shape, refined with the key ---------------------------------------------------------

def _flat_lum_std(lum, lab, n):
    idx = np.arange(1, n + 1)
    return nd.standard_deviation(lum, lab, idx), nd.sum(np.ones_like(lum), lab, idx)


def refine(rgb, model_alpha, bg=None):
    """the matte (float alpha 0..1) of a painting from the model's alpha (0..255, the painting's size), with the key's
    help; `bg` the background painted on (None: measured on the border). Returns (alpha, info)."""
    rgb = np.asarray(rgb, np.float32)
    h, w = rgb.shape[:2]
    N = h * w
    m = np.asarray(model_alpha, np.float32)
    bg = np.asarray(keying.border_colour(rgb, 4) if bg is None else bg, np.float32)
    chroma = is_chroma(bg)
    near_t, far_t = (NEAR_KEY, FAR_KEY) if chroma else (NEAR_PLAIN, FAR_PLAIN)
    d = dist_to(rgb, bg)
    lum = rgb.mean(-1)
    near = d <= near_t
    if not chroma:
        grad = np.hypot(nd.sobel(lum, 1), nd.sobel(lum, 0))
        near &= grad < 60
    far = d >= far_t
    fg = m > 127
    sure_fg = m >= SURE_FG
    sure_bg = m <= SURE_BG
    edge = fg ^ nd.binary_erosion(fg, iterations=BAND_PX, border_value=0)
    band = (~sure_fg & ~sure_bg) | nd.binary_dilation(edge, iterations=BAND_PX)
    info = {'chroma': chroma, 'bg': [int(v) for v in bg], 'cleared': 0, 'restored': 0, 'holes': 0}

    # a. clear: near-key pixels the model is unsure of (the band) that the outside reaches through near-key pixels
    out_seed = sure_bg.copy()
    out_seed[0, :] |= near[0, :]
    out_seed[-1, :] |= near[-1, :]
    out_seed[:, 0] |= near[:, 0]
    out_seed[:, -1] |= near[:, -1]
    lab, n = nd.label(near | sure_bg)
    reach = np.isin(lab, np.unique(lab[out_seed])[1:]) if n else np.zeros_like(near)
    # (on white only where the model itself is unsure: a white body's rim touching the paper is the model's call)
    clear = (band if chroma else ~sure_fg) & near & reach
    # … and, on a saturated key (nothing of the body is that colour): a flat key patch the model kept — touching the
    # outside (a lump of background beside an arm) or enclosed and big enough (the gap between an arm and the body)
    if chroma:
        lab, n = nd.label(near & fg)
        if n:
            std, area = _flat_lum_std(lum, lab, n)
            touch = np.zeros(n + 1, bool)
            ids = np.unique(lab[nd.binary_dilation(~fg) & (lab > 0)])
            touch[ids] = True
            for k in range(1, n + 1):
                if std[k - 1] <= FLAT_STD and (touch[k] or area[k - 1] >= HOLE_MIN * N):
                    clear |= lab == k
                    info['holes'] += int(not touch[k])
    info['cleared'] = int((clear & fg).sum())

    # b. give back: clearly-not-background parts the model dropped that touch its figure and never the picture's
    # border (a hole punched in the body, a white ear on white) — at most RESTORE_MAX of the figure each
    # (only where the model is sure it is background: its own soft outline is not a lost part)
    lost = sure_bg & far
    lab, n = nd.label(lost)
    restore = np.zeros_like(lost)
    if n:
        body = int(fg.sum())
        border_ids = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        touching = set(np.unique(lab[nd.binary_dilation(~sure_bg, iterations=2) & lost])) - {0}
        area = nd.sum(np.ones_like(lum), lab, np.arange(1, n + 1))
        for k in touching - border_ids:
            if area[k - 1] <= RESTORE_MAX * max(body, 1):
                restore |= lab == k
    info['restored'] = int(restore.sum())

    # c. the alpha: the model's, cleared / given back; in the band the key decides how much of the key is mixed in
    a = m / 255.0
    a = np.where(restore, 1.0, a)
    a = np.where(clear, 0.0, a)
    ka = np.clip((d - near_t) / (far_t - near_t), 0, 1)
    shape = nd.binary_dilation(fg | restore, iterations=BAND_PX)
    if chroma:
        # on a key nothing of the body shares: how much key a band pixel holds is its alpha (inside the model's shape only)
        a = np.where(band & ~clear & shape, ka, a)
    else:
        # on white a white body is near the paper: where the model is sure, its alpha stays; at its outline, where it is
        # unsure, the paper's own colour caps it (no white halo beside a thin string); a given-back part's rim fades by colour
        edge_wide = nd.binary_dilation(edge, iterations=BAND_PX)
        a = np.where(edge_wide & ~sure_fg & ~restore, np.minimum(a, ka), a)
        grown = nd.binary_dilation(restore, iterations=BAND_PX)
        a = np.where(grown & ~restore & ~fg & ~(edge_wide & ~sure_fg), np.maximum(a, ka), a)

    # d. specks the model was not sure of go
    solid = a > 0.04
    lab, n = nd.label(solid)
    if n > 1:
        area = nd.sum(np.ones_like(lum), lab, np.arange(1, n + 1))
        big = area.max()
        surely = nd.maximum(m, lab, np.arange(1, n + 1))
        for k in range(1, n + 1):
            if area[k - 1] < SPECK * big and surely[k - 1] < SURE_FG:
                a[lab == k] = 0
    return np.clip(a, 0, 1).astype(np.float32), info


# --- 3. the edge: no background colour left -------------------------------------------------------------------------

def _channels(bg):
    bg = np.asarray(bg, np.float32)
    mx = bg.max()
    hi = [c for c in range(3) if bg[c] >= 0.6 * mx]
    lo = [c for c in range(3) if c not in hi]
    return (hi, lo) if lo else None


def _keyness(rgb, ch):
    hi, lo = ch
    return rgb[..., hi].min(-1) - rgb[..., lo].max(-1)


def decontaminate(rgb, alpha, bg):
    """the painting's colours with the background un-mixed out of every soft or rim pixel: (rgb float, the same alpha;
    pixels still of the background's colour on the rim turned to the body's nearby colour)"""
    rgb = np.asarray(rgb, np.float32).copy()
    a = np.asarray(alpha, np.float32)
    bg = np.asarray(bg, np.float32)
    chroma = is_chroma(bg)
    far_t = FAR_KEY if chroma else FAR_PLAIN
    d = dist_to(rgb, bg)
    clear = a < 0.5
    rim = (a > 0) & ((a < 0.999) | (_inward(~clear) <= RIM_PX + 1))
    sure = (a >= 0.999) & (d >= far_t * 0.6) & ~rim
    # the body's colour near each rim pixel: a masked blur of the sure pixels (3 px, then 7 px where none is that near)
    ref = np.zeros_like(rgb)
    got = np.zeros(a.shape, bool)
    for s in (2.0, 5.0):
        wsum = nd.gaussian_filter(sure.astype(np.float32), s)
        csum = np.stack([nd.gaussian_filter(rgb[..., c] * sure, s) for c in range(3)], -1)
        ok = (wsum > 1e-3) & ~got
        ref[ok] = csum[ok] / wsum[ok][:, None]
        got |= ok
    # where the model's soft edge is wider than the paint's own (its alpha over-estimates), the pixel's place on the line
    # from the background to the body's colour nearby is its coverage: it may only LOWER the model's alpha
    fk = ref - bg
    l2 = (fk * fk).sum(-1)
    est = np.clip(((rgb - bg) * fk).sum(-1) / np.maximum(l2, 1e-6), 0, 1)
    lower = rim & (a < SURE_FG / 255.0) & got & (l2 >= 40 * 40) & (est < a)
    a = np.where(lower, np.where(est < 0.02, 0, est), a).astype(np.float32)
    # un-mix: I = a·F + (1 − a)·K → F
    aa = np.maximum(a, 0.05)[..., None]
    un = np.clip((rgb - (1 - a[..., None]) * bg) / aa, 0, 255)
    out = np.where((rim & (a > 0) & (a < 0.999))[..., None], un, rgb)
    # the key's hue out of the rim: never more key-ness than the body's own colour nearby
    ch = _channels(bg) if chroma else None
    if ch is not None:
        hi, lo = ch
        allow = np.where(got, _keyness(ref, ch), 0) + SPILL_SLACK
        k = _keyness(out, ch)
        over = rim & (k > allow)
        excess = np.where(over, k - allow, 0)
        for c in hi:
            out[..., c] = np.where(over, out[..., c] - excess, out[..., c])
    # still the background's colour: the body's own
    # (a saturated key only: on white a white body's rim is rightly white — the un-mixing is all it needs)
    still = rim & (dist_to(out, bg) <= NEAR_KEY) if chroma else np.zeros(a.shape, bool)
    out = np.where((still & got)[..., None], ref, out)
    a2 = np.where(still & ~got, 0, a)
    return np.clip(out, 0, 255), a2


CHOKE_KEEP = 0.45


def choke_rim(alpha, keep=CHOKE_KEEP):
    """a 1-px choke (client 2026-12-09, matte.ts chokeRim): the outermost soft ring of the edge (part-covered pixels
    touching the background or the picture's border) keeps only `keep` of its cover, so no green/grey hair fringe is left
    after the despill"""
    a = np.asarray(alpha, np.float32)
    p = np.pad(a, 1, constant_values=0.0)
    H, W = a.shape
    near = np.zeros(a.shape, bool)
    for dy in (0, 1, 2):
        for dx in (0, 1, 2):
            if dy == 1 and dx == 1:
                continue
            near |= p[dy:dy + H, dx:dx + W] < 0.05
    rim = near & (a > 0.02) & (a < 0.98)
    return np.where(rim, a * keep, a)


SHADE_KEYNESS, SHADE_SHARE, SHADE_BAND = 20, 0.6, 0.25


def drop_key_shade(rgb, alpha, bg):
    """client 2026-12-09: a floor shadow painted in a darker shade of the key (a dark-green blot at the feet) that the
    model kept as figure goes: pixels in the lowest SHADE_BAND of the figure whose hue is the key's (key-ness at least
    SHADE_KEYNESS and SHADE_SHARE of their brightest channel), reached from the transparent part (matte.ts dropKeyShade)"""
    a = np.asarray(alpha, np.float32)
    ch = _channels(bg) if is_chroma(bg) else None
    if ch is None:
        return a
    rgb = np.asarray(rgb, np.float32)
    ys = np.where((a > 0.5).any(1))[0]
    if not len(ys):
        return a
    top, bot = ys[0], ys[-1]
    band = np.zeros(a.shape, bool)
    band[int(bot - SHADE_BAND * (bot - top)):] = True
    k = _keyness(rgb, ch)
    cand = band & (a > 0.02) & (k >= SHADE_KEYNESS) & (k >= SHADE_SHARE * rgb.max(-1))
    if not cand.any():
        return a
    opn = np.pad(a < 0.05, 1, constant_values=True)
    opn = nd.binary_dilation(opn, np.ones((3, 3), bool))[1:-1, 1:-1]
    lab, n = nd.label(cand, np.ones((3, 3), int))
    hit = np.unique(lab[cand & opn])
    gone = np.isin(lab, hit[hit > 0])
    return np.where(gone, 0, a).astype(np.float32)


def cut(rgb, model_alpha, bg=None):
    """the whole cut-out: RGBA uint8 at the painting's size, and its info"""
    rgb = np.asarray(rgb, np.float32)
    bgc = np.asarray(keying.border_colour(rgb, 4) if bg is None else bg, np.float32)
    a, info = refine(rgb, model_alpha, bgc)
    col, a = decontaminate(rgb, a, bgc)
    a = choke_rim(drop_key_shade(col, a, bgc))
    out = np.dstack([col, a * 255]).round().clip(0, 255).astype(np.uint8)
    out, info['overunmix'] = fix_overunmix(rgb, out, bgc)
    info['fringe'] = fringe_left(out[..., :3].astype(np.float32), out[..., 3].astype(np.float32) / 255.0, bgc)
    return out, info


# --- 4. the pale fabric the key un-mix pushed to the key's opposite ------------------------------------------------

def key_of_border(bg):
    """the key a picture was painted on: the nearest pure key to its border colour, or None (matte.ts keyOfBorder)"""
    bg = np.asarray(bg, np.float32)
    key = min(KEYS, key=lambda k: float(np.sum((np.array(KEYS[k], np.float32) - bg) ** 2)))
    return key if float(np.sum((np.array(KEYS[key], np.float32) - bg) ** 2)) <= 160 ** 2 else None


def _gauss(x, s):
    # matte.ts gaussian: radius ceil(3σ), the edges repeated
    return nd.gaussian_filter(np.asarray(x, np.float32), s, mode='nearest', truncate=3.0)


def fix_overunmix(rgb, rgba, bg):
    """client 2026-12-01 (the gacha sheets' fix, scripts/look-lab/gacha-sheets.py; the twin of matte.ts fixOverUnmix):
    the model's mask leaves light fabric (a white robe, a pale bunny ear) partly transparent deep inside the figure, and
    un-mixing the key out of those pixels swings them to the key's opposite (green on a magenta key). On the cut `rgba`
    (uint8) with the painting `rgb`: a) inside the figure (> 3 px from the outline) a pixel whose painted colour has none
    of the key is the figure: its own colour, solid; b) in the outline band (<= 4 px) the cut's colour may not swing
    further from the key than the body's own colour nearby; c) the outermost pixels un-mixed off-hue take the colour
    3–6 px inside them at their own lightness. Returns (rgba uint8, how many pixels a) made solid)."""
    key = key_of_border(bg)
    if key is None:
        return rgba, 0
    hi, lo = _channels(np.asarray(KEYS[key], np.float32))
    kn = lambda x: x[..., hi].min(-1) - x[..., lo].max(-1)  # noqa: E731
    raw = np.asarray(rgb, np.float32)[..., :3]
    out = rgba.astype(np.float32)
    a = out[..., 3]
    dist = nd.distance_transform_edt(a > 8)
    rk = kn(raw)
    # a) solid again where the painting itself has no key
    deep = (dist > 3) & (a > 8) & (a < 255) & (rk < 12)
    out[deep, :3] = raw[deep]
    out[deep, 3] = 255
    # b) the body's own key-ness nearby (solid pixels well inside), the floor for the band
    sure = (out[..., 3] >= 254) & (dist > 4)
    wsum = _gauss(sure.astype(np.float32), 6)
    ksum = _gauss(np.where(sure, rk, 0), 6)
    ref = np.where(wsum > 1e-3, ksum / np.maximum(wsum, 1e-3), 0)
    floor = np.minimum(ref, 0) - 8
    k = kn(out[..., :3])
    under = (out[..., 3] > 8) & (dist <= 4) & (k < floor)
    deficit = np.where(under, floor - k, 0)
    for c in lo:
        out[..., c] -= deficit
    out = np.clip(out, 0, 255)
    # c) the outermost pixels un-mixed off-hue take the colour just inside them, at their own lightness
    alpha = out[..., 3]
    dist = nd.distance_transform_edt(alpha > 8)
    ring = ((dist > 3) & (dist <= 6) & (alpha >= 254)).astype(np.float32)
    col = out[..., :3]
    inner = np.zeros_like(col)
    got = np.zeros(alpha.shape, bool)
    for s_ in (2.0, 5.0):
        ws = _gauss(ring, s_)
        cs = np.stack([_gauss(col[..., c] * ring, s_) for c in range(3)], -1)
        ok = (ws > 1e-3) & ~got
        inner[ok] = cs[ok] / ws[ok][:, None]
        got |= ok
    edge = (alpha > 8) & (dist <= 2.5) & got
    if edge.any():
        L, R = keying.oklab(col[edge]), keying.oklab(inner[edge])
        cp, cr = np.hypot(L[:, 1], L[:, 2]), np.hypot(R[:, 1], R[:, 2])
        dh = np.abs((np.arctan2(L[:, 2], L[:, 1]) - np.arctan2(R[:, 2], R[:, 1]) + np.pi) % (2 * np.pi) - np.pi)
        off = (cp > 0.04) & ((dh > 0.6) | (cr < 0.03)) & (cp > cr * 0.6)
        nw = R.copy()
        nw[:, 0] = L[:, 0]
        nw[:, 1:] *= np.clip(L[:, 0] / np.maximum(R[:, 0], 1e-3), 0, 1)[:, None]
        col[edge] = np.where(off[:, None], keying.srgb(nw), col[edge])
        out[..., :3] = col
    return np.clip(out, 0, 255).round().astype(np.uint8), int(deep.sum())


# --- checks ---------------------------------------------------------------------------------------------------------

def _inward(mask):
    """chessboard distance of each pixel to the nearest one outside `mask` (the picture's edge counts as outside)"""
    padded = np.pad(mask, 1, constant_values=False)
    return nd.distance_transform_cdt(padded, metric='chessboard')[1:-1, 1:-1]


def fringe_left(rgb, alpha, bg):
    """the share of the outer rim (RIM_PX, alpha ≥ 0.5) still of the background's colour — 0 is clean"""
    a = np.asarray(alpha, np.float32)
    solid = a >= 0.5
    rim = solid & (_inward(solid) <= RIM_PX)
    if not rim.any():
        return 0.0
    near_t = NEAR_KEY if is_chroma(bg) else NEAR_PLAIN
    return float((dist_to(np.asarray(rgb, np.float32), bg)[rim] <= near_t).mean())


def damage(alpha, model_alpha, rgb=None, bg=None):
    """how much of the model's figure a cut lost (M-R370's check of the cut-outs of before): the share of the model's
    sure figure that the cut made transparent, and the biggest such hole (share of the figure)"""
    a = np.asarray(alpha, np.float32)
    a = a / 255.0 if a.max() > 1 else a
    m = np.asarray(model_alpha, np.float32) >= SURE_FG
    lost = m & (a < 0.5)
    # the outline's own 2 px are no loss (resampling, feathering)
    lost &= nd.binary_erosion(m, iterations=3)
    body = max(int(m.sum()), 1)
    lab, n = nd.label(lost)
    big = float(nd.sum(np.ones_like(a), lab, np.arange(1, n + 1)).max()) / body if n else 0.0
    return {'lost': float(lost.sum()) / body, 'biggest': big, 'parts': int(n)}


def holes_inside(alpha, min_share=0.002):
    """without a model: the transparent regions the figure encloses (not reached from the border), as shares of it"""
    a = np.asarray(alpha, np.float32)
    a = a / 255.0 if a.max() > 1 else a
    gone = a < 0.5
    lab, n = nd.label(gone)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    body = max(int((~gone).sum()), 1)
    out = []
    for k in range(1, n + 1):
        if k in border:
            continue
        s = int((lab == k).sum()) / body
        if s >= min_share:
            out.append(round(s, 4))
    return sorted(out, reverse=True)


MASKS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../art/cut-masks')


def model_mask(name, size=None):
    """the model's mask of a painting made by .github/workflows/cut-masks.yml (None: not made yet — queue it in
    design/cut-mask-queue.json)"""
    from PIL import Image
    p = os.path.join(MASKS, f'{name}.png')
    if not os.path.exists(p):
        return None
    im = Image.open(p).convert('L')
    if size and im.size != tuple(size):
        im = im.resize(tuple(size), Image.BILINEAR)
    return np.asarray(im, np.float32)


def costs():
    p = os.path.join(MASKS, 'costs.json')
    return json.load(open(p)) if os.path.exists(p) else {'calls': 0, 'usd': 0.0}
