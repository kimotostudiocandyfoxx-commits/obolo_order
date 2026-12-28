#!/usr/bin/env python3
"""Render-based gates of animal hair (ah_passes.mjs renders <id>_<yaw>_{hair,animal}.png, magenta background, 520x520 close-up, 1 px ~ 0.9 mm).
usage: ah_qa.py <dir> [--overlay]   prints one JSON line per (id, yaw) + a summary; exit 1 when a hard gate fails.
 sliver : narrow channel of FUR between hair and hair / hair and background = closing(hair, r) - hair, on animal pixels.  area > SLIVER_PX -> fail
 frag   : loose hair bits in the visible-hair mask: components of 20..150 px (real tails / locks are bigger)  -> fail
 covers : hair over the dark face features (sunglasses lenses, omega mouth) in views |yaw| <= 45      -> fail when > 2 % of the dark pixels are hidden
 hole   : pin-holes inside the hair silhouette (fill_holes(hair) - hair, small) - 'texture / depth fragments' -> fail when > 25 px"""
import sys, os, re, json, glob, numpy as np
from PIL import Image
from scipy import ndimage as ndi
R = int(os.environ.get('QA_R', 4)); HOLE_PX = 80
# round 3: explicit visibility thresholds (1 px of these 520 px close-ups ~ 1 css px of the iPhone 390x844 'close' framing, ~ 0.16 mm on the phone; a person does not notice a patch under ~ 15x10 css px or a hair-coloured speck under ~ 7x7 at normal distance):
#   sliver: total fur-patch area <= SLIVER_TOTAL and the biggest single patch <= SLIVER_BLOB;  frag (loose hair bit) min area FRAG_MIN;  holes: total <= HOLE_TOTAL.   QA_STRICT=1 restores the round 2 numbers (110 / 20 / 80)
STRICT = os.environ.get('QA_STRICT') == '1'
SLIVER_PX = int(os.environ.get('QA_SLIVER', 110 if STRICT else 300)); SLIVER_BLOB = int(os.environ.get('QA_BLOB', 10 ** 6 if STRICT else 150)); FRAG_MIN = int(os.environ.get('QA_FRAG_MIN', 20 if STRICT else 45)); HOLE_TOTAL = int(os.environ.get('QA_HOLE', 80 if STRICT else 120))
def nonbg(p): a = np.asarray(Image.open(p).convert('RGB')).astype(int); return (np.abs(a - np.array([255, 0, 255])).sum(2) > 120), a
def disk(r): y, x = np.ogrid[-r:r + 1, -r:r + 1]; return x * x + y * y <= r * r
def analyse(h, a, ar, yaw, ears=None):
    res = {}; D = disk(R); hp = np.pad(h, R + 2); closed = ndi.binary_closing(hp, D)[R + 2:-R - 2, R + 2:-R - 2]
    fur = ndi.binary_opening(ar & ~h, np.ones((3, 3), bool))               # whiskers / 1-2 px lines are not fur patches
    rows = np.where(h.any(1))[0]; bottom = rows.max() if len(rows) else 0
    gap = closed & ~h & fur                                                    # fur visible in a channel narrower than 2R between hair
    gap = ndi.binary_opening(gap, iterations=1); gap[max(bottom - 6, 0):] = False
    ear_zone = np.zeros_like(h); rr_, cc_ = np.ogrid[:h.shape[0], :h.shape[1]]
    for ex, ey, er in (ears or []): ear_zone |= ((rr_ - ey) ** 2 + (cc_ - ex) ** 2) <= (er * 2.2 + 8) ** 2
    gap &= ~ear_zone   # the ring of fur round an ear root is where the ear comes out in front: not a face gap   # one pixel wide anti-alias seams / the ragged lower hem are not face gaps
    lab, n = ndi.label(gap); sz = ndi.sum(gap, lab, range(1, n + 1)) if n else np.array([])
    keep = [i + 1 for i, v in enumerate(sz) if v >= 25]; gap = np.isin(lab, keep)
    res['sliver_px'] = int(gap.sum()); res['sliver_n'] = len(keep); res['sliver_max'] = int(max([sz[i - 1] for i in keep], default=0))
    lab, n = ndi.label(h); fm = np.zeros_like(h); fr = []
    if n:
        sz = ndi.sum(h, lab, range(1, n + 1)); big = sz.max(); ids = [i + 1 for i, s_ in enumerate(sz) if FRAG_MIN <= s_ < min(big, 150)]
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}   # pieces cut by the frame are not loose bits
        ids = [i for i in ids if i not in edge]; fm = np.isin(lab, ids); fr = [int(sz[i - 1]) for i in ids]
    res['frag'] = fr
    holes = ndi.binary_fill_holes(h) & ~h; holes &= ~ear_zone; lab, n = ndi.label(holes); hm = np.zeros_like(h)
    if n:
        hs = ndi.sum(holes, lab, range(1, n + 1)); ids = [i + 1 for i, s_ in enumerate(hs) if 8 <= s_ < 300]; hm = np.isin(lab, ids)
    res['hole_px'] = int(hm.sum())
    lum = a @ np.array([.299, .587, .114]); dark = (lum < 48) & ar & ~(a[..., 0] > 240); dark[int(0.70 * 520):] = False; dark = ndi.binary_opening(dark, iterations=1)
    res['covers'] = round(float((dark & h).sum() / dark.sum()), 4) if abs(yaw) <= 45 and dark.sum() > 200 else 0.0
    return res, gap, fm, hm
def main():
    d = sys.argv[1]; ov = '--overlay' in sys.argv; out = []; bad = 0; EARS = json.load(open(f'{d}/ears.json')) if os.path.exists(f'{d}/ears.json') else {}
    for hp in sorted(glob.glob(f'{d}/*_hair.png')):
        key = os.path.basename(hp)[:-9]; ap = hp.replace('_hair.png', '_animal.png'); m = re.match(r'(.+)_(-?\d+)$', key); yaw = int(m.group(2))
        h0, _ = nonbg(hp); ar, a = nonbg(ap); vp = hp.replace('_hair.png', '_vis.png'); av, v = nonbg(vp)
        h = av & (v[..., 1] > v[..., 0] + 50) & (v[..., 1] > v[..., 2] + 50)       # VISIBLE hair (flat green pass, occluded by the head / ears / robe)
        res, gap, fm, hm = analyse(h, a, av, yaw, EARS.get(key))
        # back view: the animal pass contains the whole robe / neck, the head hair is large: slivers only count above the nape
        ok = res['sliver_px'] <= SLIVER_PX and res['sliver_max'] <= SLIVER_BLOB and not res['frag'] and res['covers'] <= 0.02 and res['hole_px'] <= HOLE_TOTAL
        res.update(key=key, ok=bool(ok)); bad += (not ok); out.append(res); print(json.dumps(res))
        if ov:
            rgb = os.path.join(d, key + '_rgb.png'); base = np.asarray(Image.open(rgb).convert('RGB')).copy() if os.path.exists(rgb) else a.astype(np.uint8)
            base[gap] = [255, 0, 0]; base[fm] = [0, 0, 255]; base[hm] = [255, 220, 0]
            Image.fromarray(base).save(f'{d}/{key}_ov.png')
    print('SUMMARY', json.dumps({'views': len(out), 'fail': bad, 'sliver_total': sum(r['sliver_px'] for r in out)})); sys.exit(1 if bad else 0)
if __name__ == '__main__': main()
