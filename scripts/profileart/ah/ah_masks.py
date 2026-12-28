#!/usr/bin/env python3
"""Hair masks of an ANIMAL hair turnaround sheet (h3d-ah-<animal>-<style>.webp; chestnut-brown hair on the bald animal sheet's layout: ground row 940, 874 px per unit, centres 284 / 767.5 / 1247).
usage: ah_masks.py <sheet.webp> <outdir> [<bald.webp>]  -> outdir/mask{0,1,2}.png (front, side, back, 512x1024 each, 1 = hair), outdir/preview.jpg
Key: warm brown hue (10..52 deg), saturation > 38, not a bald-sheet brown (whiskers / glasses frame / gold tassels: thin or small), components touching the head zone only."""
import sys, os, json, colorsys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
def hsv(A):
    a = A / 255.0; mx = a.max(2); mn = a.min(2); d = mx - mn; h = np.zeros_like(mx)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]; m = d > 1e-6
    h = np.where(m & (mx == r), ((g - b) / np.where(m, d, 1)) % 6, h); h = np.where(m & (mx == g), (b - r) / np.where(m, d, 1) + 2, h); h = np.where(m & (mx == b), (r - g) / np.where(m, d, 1) + 4, h)
    return h * 60, np.where(mx > 0, d / np.maximum(mx, 1e-6), 0) * 255, mx * 255
def ring_hair(c, m):
    ring = ndi.binary_dilation(c, iterations=7) & ~ndi.binary_dilation(c, iterations=2); return (ring & m).sum() / max(1, ring.sum())
S_, FC_, SC_, BC_, GR_ = 874.0, 284.0, 255.5, 223.0, 940.0
HC = np.array(json.loads(os.environ.get('AH_C', '[-0.05,0.775,0.065]'))); HR = np.array(json.loads(os.environ.get('AH_R', '[0.185,0.155,0.165]')))
EARS = json.loads(os.environ.get('AH_EARS', '[[-42,52,0.36],[42,52,0.36]]'))
def fill_ears(m, v):
    """round 2: the painted hair is cut round the animal's EARS (the ear is not hair): those notches become tunnels through the visual hull (a flat panel / a waist at ear height). Fill the notches (closing, inside a disk around each ear root); the ears come out in FRONT of the hair at run time (hullHair.ts ear holes of the wearer's own head fit)."""
    if os.environ.get('AH_EARFILL', '1') != '1': return m
    R_ = 26; yy, xx = np.ogrid[-R_:R_ + 1, -R_:R_ + 1]; D = (xx * xx + yy * yy) <= R_ * R_
    cl = ndi.binary_closing(np.pad(m, R_ + 2), D)[R_ + 2:-R_ - 2, R_ + 2:-R_ - 2]; zone = np.zeros_like(m); rr, cc = np.ogrid[:m.shape[0], :m.shape[1]]
    for az, el, rad in EARS:
        a, e = np.radians(az), np.radians(el); d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)]); P = HC + HR * d
        col = FC_ + P[0] * S_ if v == 0 else (SC_ - P[2] * S_ if v == 1 else BC_ - P[0] * S_); row = GR_ - P[1] * S_; rad_px = rad * HR[0] * S_ * 1.5
        zone |= ((rr - row) ** 2 + (cc - col) ** 2) <= rad_px ** 2
    return m | (cl & zone)
def tie_ok(c, m):
    # a tie / bow ball: compact (fills > 55 % of its bbox), 20..90 px wide and high, above the shoulders, touching the hair mask
    ys, xs = np.where(c); h, w = np.ptp(ys) + 1, np.ptp(xs) + 1
    return c.sum() >= 40 and 10 <= h <= 90 and 10 <= w <= 90 and c.sum() / (h * w) > 0.55 and ys.max() < 400 and ring_hair(c, m) >= float(os.environ.get("AH_TIE_RING", 0.45))
def masks(path, bald=None):
    A = np.asarray(Image.open(path).convert('RGB')).astype(float); H, S, V = hsv(A)
    BLUE = os.environ.get('AH_KEY') == 'blue'   # round 4: cap sheets - the HAT is painted flat sky blue (hue 175..250) and is keyed instead of the brown hair
    hk = lambda h_, s_, v_: ((h_ > 175) & (h_ < 250) & (s_ > 38) & (v_ > 70)) if BLUE else ((h_ > 8) & (h_ < 54) & (s_ > 52) & (v_ > 55) & (v_ < 235))
    key = hk(H, S, V)
    if bald:
        Bd = np.asarray(Image.open(bald).convert('RGB')).astype(float); bh, bs, bv = hsv(Bd); bkey = hk(bh, bs, bv)
        key &= ~ndi.binary_dilation(bkey, iterations=3)   # whiskers / frames / tassels of the bald sheet itself
    rows = np.arange(A.shape[0])[:, None]; key &= rows < 540
    # hair ties / bows: pink-red, bright, saturated, and NOT already pink on the bald sheet (ear insides, cheeks): they belong to the hair mask (no hole at the tail root) and get their own 'tie' mask (atlas B)
    TS_, TV_ = float(os.environ.get('AH_TIE_S', 58)), float(os.environ.get('AH_TIE_V', 215))   # round 3: a little looser (the small pony / sweep ties are paler and only ~15 px wide)
    pink = lambda h_, s_, v_: ((h_ > 330) | (h_ < 8)) & (s_ > TS_) & (v_ > TV_)
    tie = pink(H, S, V) & (rows < 400)
    if bald: bph, bps, bpv = hsv(Bd); tie &= ~ndi.binary_dilation(((bph > 320) | (bph < 10)) & (bps > 40) & (bpv > 150), iterations=5)
    TR_ = int(os.environ.get('AH_TIE_OPEN', 4)); yy_, xx_ = np.ogrid[-TR_:TR_ + 1, -TR_:TR_ + 1]; tie = ndi.binary_opening(tie, (xx_ * xx_ + yy_ * yy_) <= TR_ * TR_)   # balls (~34 px) survive, strips / ear edges (< 14 px wide) do not
    dark = np.zeros(A.shape[:2], bool)
    if bald:
        dark = ndi.binary_dilation((Bd.max(axis=2) < 95) & (rows < 400), iterations=4)   # the sunglasses lenses of the bald sheet (+ mouth): never hair (fill_holes below would otherwise merge them into the mask)
    out = []; ties = []
    for v in range(3):
        m = key[:, v * 512:(v + 1) * 512]; t = tie[:, v * 512:(v + 1) * 512]
        lt, nt = ndi.label(t); t = np.isin(lt, [i for i in range(1, nt + 1) if tie_ok(lt == i, m)]) if nt else t; m = m | ndi.binary_dilation(t, iterations=2)   # only ties that touch hair
        m = ndi.binary_opening(m, iterations=1); m = ndi.binary_closing(np.pad(m, 20), iterations=12)[20:-20, 20:-20]
        # stray-bit cleanup: thin sticks (the bald sheet's glasses arm / whisker / strand fringe) are NOT hair: opening with a disk of radius OPEN_R px removes everything narrower than 2R + 1 px, then only what is still connected to a big body stays
        R = int(os.environ.get('AH_OPEN', 3)); yy, xx = np.ogrid[-R:R + 1, -R:R + 1]; disk = (xx * xx + yy * yy) <= R * R
        m = ndi.binary_opening(np.pad(m, R + 1), disk)[R + 1:-R - 1, R + 1:-R - 1]
        lab, n = ndi.label(m)
        if n:
            ids = []
            for i in range(1, n + 1):
                ys, xs = np.where(lab == i)
                if len(ys) > 700 and ys.min() < 330: ids.append(i)
            m = np.isin(lab, ids)
        m = fill_ears(m, v)
        m = ndi.binary_fill_holes(m); m = ndi.binary_dilation(m, iterations=2); m &= ~dark[:, v * 512:(v + 1) * 512]
        out.append(m); ties.append(ndi.binary_dilation(t, iterations=1) & m)
    return A, out, ties
if __name__ == '__main__':
    sheet, outd = sys.argv[1], sys.argv[2]; os.makedirs(outd, exist_ok=True)
    A, ms, ties = masks(sheet, sys.argv[3] if len(sys.argv) > 3 else None); prev = A.copy()
    for v, m in enumerate(ms):
        Image.fromarray((m * 255).astype(np.uint8)).save(f'{outd}/mask{v}.png'); Image.fromarray((ties[v] * 255).astype(np.uint8)).save(f'{outd}/tie{v}.png')
        full = np.zeros(A.shape[:2], bool); full[:, v * 512:(v + 1) * 512] = m; prev[full] = prev[full] * 0.5 + np.array([255, 0, 255]) * 0.5
    Image.fromarray(prev.astype(np.uint8)).save(f'{outd}/preview.jpg', quality=85); print('mask px', [int(m.sum()) for m in ms], 'tie px', [int(t.sum()) for t in ties])
