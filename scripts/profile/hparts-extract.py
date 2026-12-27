#!/usr/bin/env python3
"""E1 part extraction: raw model head crop (1024) + frozen base -> transparent part sprite + gate numbers.
usage: hparts-extract.py <id> <raw hparts-<id>.webp> <hparts-base.webp> <outdir> [--sym 0|1]
 - the base is pasted back everywhere the part is not (so nothing outside the part can change)
 - part alpha = smooth function of the colour difference (blurred) from the base, cleaned (small blobs removed, holes closed),
   cleared inside the protected zones (lenses+frame, mouth), edge colours decontaminated (nearest opaque colour)
 - writes <id>.png (trimmed RGBA), <id>.meta.json (offset, gates)
"""
import sys, json, numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi
CX, CY, S = 128, 40, 768
BG = np.array([253, 252, 246], float)
W, H = 1024, 1536
# protected zones in canvas coords (measured on the frozen base, see hparts-zones in the meta)
ZONES = json.load(open(__file__.replace('hparts-extract.py', 'hparts-zones.json')))

def load_base(p):
    b = Image.open(p).convert('RGBA'); a = np.asarray(b, float)
    return a
def comp_flat(rgba):
    al = rgba[..., 3:4] / 255.0
    return rgba[..., :3] * al + BG * (1 - al)

def ell(cx, cy, rx, ry):
    yy, xx = np.mgrid[0:H, 0:W]
    return ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1

def zone_mask(name):
    z = ZONES[name]; m = np.zeros((H, W), bool)
    for e in z['ellipses']: m |= ell(*e)
    for x0, y0, x1, y1 in z.get('rects', []): m[y0:y1, x0:x1] = True
    return m

def glasses_alpha(base):
    env = zone_mask('protect')  # lens ellipses + arms rect
    flat = comp_flat(base)
    skin = np.median(flat[300:340, 400:620].reshape(-1, 3), axis=0)  # forehead above the lenses
    dist = np.sqrt(((flat - skin) ** 2).sum(-1))
    dark = (flat.mean(-1) < 110) & env
    lens = ndi.binary_fill_holes(ndi.binary_closing(dark, iterations=3))
    lens = ndi.binary_opening(lens, iterations=4)
    zone = ndi.binary_dilation(lens, iterations=20) & env
    metal = (dist > 62) & zone
    strips = np.zeros_like(metal)
    for x0, y0, x1, y1 in ((484, 378, 552, 406), (332, 384, 362, 410), (672, 384, 702, 410)): strips[y0:y1, x0:x1] = True
    metal = metal | (strips & (dist > 66))
    m = lens | metal
    m = ndi.binary_closing(m, iterations=2)
    m = ndi.binary_opening(m, iterations=1)
    lab, n = ndi.label(m)
    if n: sizes = ndi.sum(m, lab, range(1, n + 1)); m = np.isin(lab, [i + 1 for i, v in enumerate(sizes) if v > 300])
    m = ndi.binary_fill_holes(m)
    return ndi.gaussian_filter(m.astype(float), 0.7)

def main():
    pid, raw, basef, outd = sys.argv[1:5]; sym = '--sym' in sys.argv and sys.argv[sys.argv.index('--sym') + 1] == '1'
    base = load_base(basef); baseflat = comp_flat(base)
    E = np.asarray(Image.open(raw).convert('RGB').resize((S, S), Image.LANCZOS), float)
    B = baseflat[CY:CY + S, CX:CX + S]
    Eb = ndi.gaussian_filter(E, (1, 1, 0)); Bb = ndi.gaussian_filter(B, (1, 1, 0))
    # tolerance to re-render shifts: smallest colour distance to the base over +-4 px shifts (a hair pixel has no look-alike in the bald base nearby)
    d = np.full((S, S), 1e9)
    for dy in range(-2, 3):
        for dx in range(-2, 3):
            Bs = np.roll(np.roll(Bb, dy, 0), dx, 1)
            d = np.minimum(d, np.sqrt(((Eb - Bs) ** 2).sum(-1)))
    Ed = ndi.gaussian_filter(E, (3, 3, 0)); Bd = ndi.gaussian_filter(B, (3, 3, 0))
    # robust: the model re-renders the whole crop a little; estimate the background noise floor of the diff on the untouched robe/background
    a = np.clip((d - 16) / 16, 0, 1)
    a = a * a * (3 - 2 * a)
    skin = np.median(baseflat[300:340, 400:620].reshape(-1, 3), axis=0)
    notskin = np.sqrt(((E - skin) ** 2).sum(-1)) > 42            # peach skin pixels are never part
    seed = (a > 0.5) & notskin
    # hysteresis: grow the seeds (up to 8 px) into weaker differences (d > 7) of a similar hue (so hair lying on the robe outline is not lost)
    def hue_c(X):
        r, g, b = X[..., 0], X[..., 1], X[..., 2]; mx = X.max(-1); mn = X.min(-1); dl = mx - mn + 1e-6
        h = np.where(mx == r, ((g - b) / dl) % 6, np.where(mx == g, (b - r) / dl + 2, (r - g) / dl + 4)) * 60
        return h, dl / (mx + 1e-6)
    hh, cc = hue_c(E)
    sh, sc = hue_c(E[seed]) if seed.any() else (np.zeros(1), np.zeros(1))
    hm = np.degrees(np.arctan2(np.sin(np.radians(sh)).mean(), np.cos(np.radians(sh)).mean())) % 360
    dh = np.abs(((hh - hm + 540) % 360) - 180)
    weak = (d > 7) & notskin & ((dh < 28) | (cc < 0.12))
    hard = seed.copy()
    for _ in range(8): hard = (ndi.binary_dilation(hard) & weak) | hard
    core = ndi.binary_erosion(seed, iterations=4)
    if core.any():
        ci = ndi.distance_transform_edt(~core, return_distances=False, return_indices=True)
        Ecore = ndi.gaussian_filter(E, (2, 2, 0))[ci[0], ci[1]]
        close = np.sqrt(((E - Ecore) ** 2).sum(-1)) < 70
        hard &= close | core
    hard = ndi.binary_opening(hard, iterations=3)
    hard = ndi.binary_closing(hard, iterations=2)
    holes = ndi.binary_fill_holes(hard) & ~hard
    hl, hn = ndi.label(holes)
    for i in range(1, hn + 1):
        if (hl == i).sum() < 600: hard |= (hl == i)
    lab, n = ndi.label(hard)
    if n:
        sizes = ndi.sum(hard, lab, range(1, n + 1)); keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 400]); hard = keep
    # soft alpha: blurred hard mask, kept where the raw alpha agrees at the edge
    soft = ndi.gaussian_filter(ndi.binary_erosion(hard, iterations=2).astype(float), 1.0)
    soft = np.clip((soft - 0.15) / 0.7, 0, 1)
    alpha = np.zeros((H, W)); alpha[CY:CY + S, CX:CX + S] = soft
    rawE = np.zeros((H, W, 3)); rawE[CY:CY + S, CX:CX + S] = E
    # protected zones
    gl = glasses_alpha(base)
    prot = ndi.binary_dilation(gl > 0.3, iterations=3) | zone_mask('protect_mouth')
    lens_overlap = int(((alpha > 0.5) & prot).sum())
    alpha_clear = alpha.copy(); alpha_clear[prot] = 0
    # decontaminate edge colours: nearest opaque pixel colour
    opaque = alpha_clear > 0.97
    idx = ndi.distance_transform_edt(~opaque, return_distances=False, return_indices=True)
    col = rawE[idx[0], idx[1]]
    col[opaque] = rawE[opaque]
    # gates
    keep_zone = zone_mask('keep') & ~ndi.binary_dilation(alpha_clear > 0.02, iterations=6)
    raw_full = np.zeros((H, W, 3)); raw_full[CY:CY + S, CX:CX + S] = E
    base_full = baseflat
    kz = keep_zone[CY:CY + S, CX:CX + S]
    face_diff = float(np.abs(Ed[kz] - Bd[kz]).mean())
    face_diff_raw = float(np.abs(raw_full[keep_zone] - base_full[keep_zone]).mean())
    ys, xs = np.nonzero(alpha_clear > 0.02)
    if len(xs) == 0: print(json.dumps({'id': pid, 'error': 'empty part'})); return
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    # halo test: composite on dark and light ground, ring pixels (alpha 0.05..0.9, within 3 px of the opaque core) should not be brighter(dark) / darker(light) than the core by more than a margin
    ring = (alpha_clear > 0.05) & (alpha_clear < 0.9)
    core_med = np.median(col[opaque], axis=0); core_l = core_med.mean()
    ring_vals = col[ring]
    halo_bright = float((ring_vals.mean(1) > core_l + 45).mean()) if len(ring_vals) else 0.0
    halo_dark = float((ring_vals.mean(1) < core_l - 70).mean()) if len(ring_vals) else 0.0
    # symmetry about the head axis x = 512
    ac = alpha_clear > 0.5
    mir = ac[:, ::-1]
    iou = float((ac & mir).sum() / max(1, (ac | mir).sum()))
    area = int(ac.sum())
    rgba = np.dstack([np.clip(col, 0, 255), alpha_clear * 255]).astype(np.uint8)
    img = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA')
    img.save(f'{outd}/{pid}.png')
    img.save(f'{outd}/{pid}.webp', quality=88, alpha_quality=92, method=6)
    import os
    kb = os.path.getsize(f'{outd}/{pid}.webp') / 1024
    meta = {'id': pid, 'offset': [int(x0), int(y0)], 'size': [int(x1 - x0), int(y1 - y0)], 'areaPx': area,
            'gates': {'faceDrift255': round(face_diff, 2), 'faceDiffRaw255': round(face_diff_raw, 2), 'lensOverlapPx': lens_overlap, 'haloBrightFrac': round(halo_bright, 4), 'haloDarkFrac': round(halo_dark, 4),
                      'mirrorIoU': round(iou, 3), 'bboxMarginMin': int(min(x0, y0, W - x1, H - y1)), 'webpKB': round(kb, 1)},
            'sym': sym}
    json.dump(meta, open(f'{outd}/{pid}.meta.json', 'w'))
    print(json.dumps(meta))
main()
