"""M-R370 (2026-11-30): these colour cuts are the cuts OF BEFORE — kept to re-create what was shipped and measure what it
lost (cut_check.py). The cast's figures are cut by scripts/lib/modelcut.py now (the model's shape first, the colour only
helping): cutting a white kororin out of white paper by colour took its body with the paper.

The prototype's cut-outs for a picture painted on a plain light background (design/home/build.py on the story branch:
`unwhite` and `cleancut`), as they are there. `cleancut` leaves no white fringe: the border band's alpha comes from how
white each pixel is, and its colour is un-mixed from white."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd


def unwhite(im, crop=True):
    return _cut(im, _clear(im), crop)


def legacy_key(im, crop=True):
    """the roster's green key of before (roster-figures.py key() until M-R370): green out, the green spill pulled down,
    backdrop-coloured fringes that touch the border too"""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    o0 = a.copy()
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    gn = g - np.maximum(r, b)
    al = np.clip(1 - (gn - 28) / 55, 0, 1)
    a[..., 1] = np.minimum(g, np.maximum(r, b) + 12)
    bd = np.concatenate([o0[0], o0[-1], o0[:, 0], o0[:, -1]])
    bgc = np.median(bd, axis=0)
    near = np.abs(o0 - bgc).max(2) < 60
    lab, _n = nd.label(near)
    ed = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    al[np.isin(lab, list(ed))] = 0
    k = Image.fromarray(np.dstack([a.clip(0, 255), al * 255]).astype(np.uint8), 'RGBA')
    return k.crop(k.getbbox()) if crop else k


def _clear(im, gaps=False, keep=()):
    """the prototype's matte: True where the background goes (`gaps`: the paper gaps too, see paper_gaps)"""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    bd = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(bd, axis=0)
    dist = np.abs(a - bg).max(2)
    lum = a.mean(2)
    grad = np.hypot(nd.sobel(lum, 1), nd.sobel(lum, 0))
    bgl = (dist <= 12) & (grad < 60)
    lab, n = nd.label(bgl)
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    out = np.isin(lab, list(edge))
    hole = np.zeros_like(out)
    if n:
        idx = np.arange(1, n + 1)
        area = nd.sum(np.ones_like(lab), lab, idx)
        md = nd.mean(dist, lab, idx)
        sd = nd.standard_deviation(lum, lab, idx)
        for k, ar, m, sdv in zip(idx, area, md, sd):
            if k in edge or ar < 0.0006 * h * w or m > 7 or sdv > 3:
                continue
            comp = lab == k
            ring = nd.binary_dilation(comp, iterations=3) & ~comp
            if dist[ring].mean() > 45:
                hole |= comp
    clear = out | hole
    if gaps:
        for g in paper_gaps(im, keep)[0]:
            clear |= g['mask']
    return clear


def _alpha(clear):
    return Image.fromarray(((~clear) * 255).astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))


def _cut(im, clear, crop=True):
    o = im.convert('RGBA')
    o.putalpha(_alpha(clear))
    bb = o.getbbox()
    return o.crop(bb) if bb and crop else o


# --- 2026-11-29: the paper gaps the prototype's rule leaves ---------------------------------------------------------
# The prototype removes an enclosed patch of paper only when the ring around it is on average > 45 from the paper. A
# gap between thin pale balloon strings (Uranus) or between a mast and a cream note (Mercury) has a paler ring, so the
# paper stayed there as white wedges and strips (client, 2026-11-29). A paper gap: enclosed, background-like, the
# paper itself (mean distance <= GAP_DIST, luminance std <= GAP_STD: flat), at least GAP_MIN of the picture, with a
# ring that is not paper (>= GAP_RING); one smaller than the prototype's minimum (GAP_SMALL) must be a sliver (bbox
# aspect >= GAP_ASPECT) — an eye's white or a highlight is compact. Legit whites are cream/shaded (mean distance >= 10)
# and are not touched; a pure-white part that looks like paper is named in `keep` (points as fractions of the picture).
GAP_DIST = 6
GAP_STD = 3
GAP_MIN = 0.0001
GAP_RING = 20
GAP_SMALL = 0.0006
GAP_ASPECT = 2.5
KEEP_PX = 3


def paper_gaps(im, keep=()):
    """the paper gaps of a painting on white: ([{mask, area, at}], [the ones kept because a `keep` point is in them])"""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    h, w, _ = a.shape
    bd = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(bd, axis=0)
    dist = np.abs(a - bg).max(2)
    lum = a.mean(2)
    grad = np.hypot(nd.sobel(lum, 1), nd.sobel(lum, 0))
    lab, n = nd.label((dist <= 12) & (grad < 60))
    edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    pts = [(int(x * w), int(y * h)) for x, y in keep]
    gaps, kept = [], []
    if not n:
        return gaps, kept
    idx = np.arange(1, n + 1)
    area = nd.sum(np.ones_like(lab), lab, idx)
    md = nd.mean(dist, lab, idx)
    sd = nd.standard_deviation(lum, lab, idx)
    boxes = nd.find_objects(lab)
    for k, ar, m, sdv in zip(idx, area, md, sd):
        if k in edge or ar < GAP_MIN * h * w or m > GAP_DIST or sdv > GAP_STD:
            continue
        sl = boxes[k - 1]
        bh, bw = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if ar < GAP_SMALL * h * w and max(bw, bh) / min(bw, bh) < GAP_ASPECT:
            continue
        comp = lab == k
        ring = nd.binary_dilation(comp, iterations=3) & ~comp
        if dist[ring].mean() < GAP_RING:
            continue
        ys, xs = np.nonzero(comp)
        g = {'mask': comp, 'area': int(ar), 'at': (round(float(xs.mean()) / w, 3), round(float(ys.mean()) / h, 3))}
        near = nd.binary_dilation(comp, iterations=KEEP_PX)
        (kept if any(0 <= x < w and 0 <= y < h and near[y, x] for x, y in pts) else gaps).append(g)
    return gaps, kept


def leftover_gaps(im, clear, keep=()):
    """the check: the paper gaps a matte (`clear`, True = removed) left opaque — [{area, at}] (empty: clean)"""
    al = np.asarray(_alpha(clear)).astype(np.float32)
    return [{'area': g['area'], 'at': g['at']} for g in paper_gaps(im, keep)[0] if al[g['mask']].mean() > 128]


def unwhite_checked(im, keep=()):
    """the cast's cut for a painting on white with strings or a mast (Mercury, Uranus): the prototype's cut, checked for
    paper gaps left; failed, cut again with the gaps removed and checked again. Returns (picture, step, removed gaps);
    raises when white is still left after the retry (nothing is to be shipped)."""
    c = _clear(im)
    left = leftover_gaps(im, c, keep)
    if not left:
        return _cut(im, c), 'colour', []
    c = _clear(im, gaps=True, keep=keep)
    still = leftover_gaps(im, c, keep)
    if still:
        raise ValueError(f'paper white left after the retry: {still}')
    return _cut(im, c), 'gaps', left


def cleancut(im):
    o = unwhite(im)
    a = np.asarray(o).astype(np.float32)
    rgb = a[..., :3]
    al = a[..., 3] / 255.0
    solid = al > 0.5
    inner = nd.binary_erosion(solid, iterations=3)
    band = nd.binary_dilation(solid, iterations=2) & ~inner
    wh = np.clip((255 - rgb.min(2)) / 70.0, 0, 1)  # 0 = pure white, 1 = clearly coloured
    na = np.where(inner, 1.0, np.where(band, wh, 0.0))
    na = nd.gaussian_filter(na, 0.6) * band + inner * 1.0
    na = np.clip(na, 0, 1)
    safe = np.maximum(na, 1e-3)[..., None]
    un = np.clip((rgb - (1 - na[..., None]) * 255) / safe, 0, 255)
    out = np.dstack([np.where(band[..., None], un, rgb), na * 255]).astype('uint8')
    o = Image.fromarray(out, 'RGBA')
    bb = o.getbbox()
    return o.crop(bb) if bb else o


def floor_shadow(o, low=0.25, sat=24, lum=150):
    """Ours, after `cleancut` (not in the prototype), only for a figure painted standing on a floor shadow (ウニ丸, シャリー;
    never a pale figure such as イカ, whose tentacles it would eat): the grey floor shadow
    is light and colourless, so `cleancut` keeps it whole and on a dark sky it reads as a white blob under the feet. In the
    bottom `low` of the picture, the light colourless pixels reached from the outside become what they were on the white
    paper: a shadow, un-mixed from white (black, alpha = how far from white), so on any background it stays a faint shadow."""
    a = np.asarray(o.convert('RGBA')).astype(np.float32)
    h = a.shape[0]
    rgb = a[..., :3]
    al = a[..., 3]
    s = rgb.max(2) - rgb.min(2)
    lu = rgb.mean(2)
    zone = np.zeros(al.shape, bool)
    zone[int(h * (1 - low)):] = True
    cand = zone & (s < sat) & (lu > lum) & (al > 0)
    # right under the feet the paper is a little warm: there a near-white with a touch of colour is the shadow too
    foot = np.zeros(al.shape, bool)
    foot[int(h * 0.85):] = True
    cand |= foot & (s < 45) & (lu > 212) & (al > 0)
    lab, _n = nd.label(cand | (al < 20))
    out_ids = set(np.unique(lab[al < 20])) - {0}
    sh = cand & np.isin(lab, list(out_ids))
    # its rim (the band `cleancut` un-mixed: a little warmer, a little darker) goes with it
    rim = zone & nd.binary_dilation(sh, iterations=4) & (((s < 48) & (lu > 110)) | (al < 200)) & ~sh
    sh |= rim
    na = np.clip(1 - lu / 255.0, 0, 1) * (al / 255.0)
    a[..., 3] = np.where(sh, na * 255, al)
    for c in range(3):
        a[..., c] = np.where(sh, 0, rgb[..., c])
    r = Image.fromarray(a.astype('uint8'), 'RGBA')
    bb = r.getbbox()
    return r.crop(bb) if bb else r
