"""
Client 2026-12-13 (空の雲が本当に流れるように): each planet's painted clouds cut out of its still as their own layers, over
the clean sky plate GPT painted without them (scripts/home-sky/prep.py → ui-art.yml → design/style-ac/skyplate/out).

For each planet with a plate:
  plate  = the still, with the GPT sky inside the (feathered) repaint mask           → public/ac/sky/<p>/plate.webp
           (RGBA: its alpha is the sky region the clouds drift in — the home clips them to it)
  clouds = where the still differs from the plate (the clouds, soft-edged), split by height into up to 3 depth layers,
           each a full-width strip whose two ends cross-fade (so it wraps with no seam)  → public/ac/sky/<p>/c<k>.webp
           their colour solved so cloud-over-plate gives back the still exactly at rest
  flow   = the stage's flow mask with its sky drift (R) taken out where the clouds now move   → public/ac/flow/<p>.png
  Saturn: the record floating in the sky is painted out of the still itself (client 2026-12-13) → public/ac/stage/saturn.webp
Writes lib/acHome/skyClouds.ts (the strips' places and speeds).
Run: python3 scripts/home-sky/build.py [planet …]
"""
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = 'apps/web/public/ac'
SRC = 'design/style-ac/skyplate/src'
OUT = 'design/style-ac/skyplate/out'
# Pluto: its open sky is full of small flying pages (they would drift with the clouds): left as it is
# Mars: its ring and the spires reach far into a night sky with few clouds (they came loose and drifted): left as it is
PLANETS = ['saturn', 'jupiter', 'venus', 'uranus']
# what stays put inside the repaint (fractions of the painting; polygons): the rings, the distant towers and islands,
# the leaves, the sun's halo — never cut out with the clouds
KEEP = {
    'saturn': [[(0.22, 0.21), (0.55, 0.19), (0.76, 0.08), (0.88, 0.03), (0.88, 0.0), (0.45, 0.0), (0.22, 0.09)],
               [(0.27, 0.25), (0.43, 0.25), (0.43, 0.34), (0.27, 0.34)], [(0.44, 0.26), (0.62, 0.26), (0.62, 0.43), (0.44, 0.43)],
               [(0.69, 0.3), (1, 0.3), (1, 0.52), (0.69, 0.52)]],
    'jupiter': [[(0.38, 0), (0.63, 0), (0.63, 0.11), (0.38, 0.11)], [(0.7, 0), (1, 0), (1, 0.17), (0.7, 0.11)]],
    'mars': [[(0.91, 0.26), (1, 0.26), (1, 0.42), (0.91, 0.42)], [(0.3, 0.15), (0.5, 0.18), (0.64, 0.24), (0.64, 0.31), (0.3, 0.3)]],
    'venus': [[(0.0, 0.2), (1, 0.2), (1, 0.45), (0.0, 0.45)], [(0, 0), (0.2, 0), (0.2, 0.45), (0, 0.45)], [(0.88, 0), (1, 0), (1, 0.45), (0.88, 0.45)]],
    'uranus': [[(0.0, 0.33), (0.22, 0.33), (0.22, 0.52), (0.0, 0.52)], [(0.5, 0), (1, 0), (1, 0.25), (0.88, 0.21)]],
}
RECORD = (0.851, 0.186, 0.14)
# the strip's ends that cross-fade (fraction of the width)
FEATHER = 0.14
# the drift of the 3 depth layers (painting px a second at 1024 wide): the low far clouds slowest
SPEEDS = [3.2, 5.0, 7.5]


# where leaves hang into the sky: (only left of this x)
DARK_KEEP = {'venus': (0.4,)}


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def build(p):
    still_im = Image.open(f'{ROOT}/stage/{p}.webp').convert('RGB')
    W, H = still_im.size
    S = np.asarray(still_im).astype(np.float32) / 255
    G = np.asarray(Image.open(f'{OUT}/{p}.jpg').convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    M0 = np.asarray(Image.open(f'{SRC}/{p}-mask.png').convert('L').resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
    k = W / 1024
    if p in KEEP:
        from PIL import ImageDraw
        km = Image.new('L', (W, H), 0)
        dr = ImageDraw.Draw(km)
        for poly in KEEP[p]:
            dr.polygon([(x * W, y * H) for x, y in poly], fill=255)
        # a wide soft edge: the still part and the drifting part meet without a line
        keep = ndi.gaussian_filter(np.asarray(km).astype(np.float32) / 255, 28 * k)
        M0 = M0 * (1 - np.clip(keep * 1.3, 0, 1))
    if p in DARK_KEEP:
        # the leaves hanging into the sky (dark, green) stay put, cut tight round their own shapes: the clouds go behind
        mx, = DARK_KEEP[p]
        sat = S.max(-1) - S.min(-1)
        leaf = (lum(S) < 0.33) | ((S[..., 1] > S[..., 0]) & (S[..., 1] > S[..., 2] * 0.9) & (sat > 0.12))
        leaf[:, int(mx * W):] = False
        leaf = ndi.binary_opening(leaf, iterations=1)
        leaf = ndi.binary_dilation(leaf, iterations=int(4 * k))
        M0 = M0 * (1 - ndi.gaussian_filter(leaf.astype(np.float32), 2 * k))
    # the repaint, feathered in (a hard mask edge would show)
    M = np.clip(ndi.gaussian_filter(ndi.grey_erosion(M0, size=int(7 * k) | 1), 5 * k), 0, 1)
    P = S * (1 - M[..., None]) + G * M[..., None]
    # the new sky's tone matched to the painting's own sky round it (only where the still is plain sky — not lighter than
    # the new sky — so the clouds do not brighten it): a soft, large-scale correction
    sky = ((lum(S) - lum(P)) < 0.04) & (M > 0.5)
    if p == 'saturn':
        yy0, xx0 = np.mgrid[0:H, 0:W]
        sky &= np.sqrt((xx0 - RECORD[0] * W) ** 2 + (yy0 - RECORD[1] * H) ** 2) > RECORD[2] * W * 1.08
    wsky = sky.astype(np.float32)
    sg = 45 * k
    num = np.dstack([ndi.gaussian_filter((S - P)[..., c] * wsky, sg) for c in range(3)])
    den = ndi.gaussian_filter(wsky, sg)[..., None]
    corr = np.where(den > 0.02, num / np.maximum(den, 1e-3), 0)
    P = np.clip(P + corr * M[..., None], 0, 1)
    if p == 'saturn':
        # where the record was: the new sky toned to the painting's sky just round it (a ring outside the disc)
        rr0 = np.sqrt((xx0 - RECORD[0] * W) ** 2 + (yy0 - RECORD[1] * H) ** 2) / (RECORD[2] * W)
        ring = (rr0 > 1.06) & (rr0 < 1.35) & (M > 0.5)
        off = (S[ring] - P[ring]).mean(0)
        fall = np.clip((1.3 - rr0) / 0.3, 0, 1)[..., None]
        P = np.clip(P + off * fall * M[..., None], 0, 1)
    # the clouds: where the still is brighter / different from the clear sky (soft), inside the repaint
    d = np.sqrt(((S - P) ** 2).sum(-1)) + np.clip(lum(S) - lum(P), 0, 1) * 0.8
    d = ndi.gaussian_filter(d, 1.2 * k)
    A = np.clip((d - 0.06) / 0.14, 0, 1)
    # nothing near the edge of what stays put (a tower's or a pillar's rim would drift off with the clouds)
    A = A * A * (3 - 2 * A) * np.clip((M - 0.5) / 0.4, 0, 1)
    rec = None
    if p == 'saturn':
        yy, xx = np.mgrid[0:H, 0:W]
        cx, cy, rad = RECORD[0] * W, RECORD[1] * H, RECORD[2] * W
        rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        rec = np.clip((rad * 1.04 - rr) / (22 * k), 0, 1)
        A = A * (1 - rec)
    # the colour that, over the plate at alpha A, gives the still back
    C = np.where(A[..., None] > 0.02, P + (S - P) / np.maximum(A[..., None], 0.15), S)
    C = np.clip(C, 0, 1)
    os.makedirs(f'{ROOT}/sky/{p}', exist_ok=True)
    # the sky region (the clip): the repaint mask, a touch wider than the clouds' feather
    # (the same edge the clouds' own alpha keeps off: no gap between the still part and the drifting part)
    K = np.clip(ndi.gaussian_filter(np.clip((M - 0.5) / 0.4, 0, 1), 2 * k), 0, 1)
    ys = np.where(K.max(1) > 0.01)[0]
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    plate = np.dstack([P, K])[y0:y1]
    Image.fromarray((plate * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/plate.webp', quality=90, method=6)
    # the depth layers: each cloud blob (grouped) by the height of its middle
    # each cloud's core (its bright middle) gets a depth by its height; every other cloud pixel goes with the nearest core
    # (one bank of clouds touching another still splits between them, never sheared along a row)
    cores, n = ndi.label(ndi.binary_opening(A > 0.45, iterations=max(1, int(2 * k))))
    if n == 0:
        cores, n = ndi.label(A > 0.12)
    cyc = ndi.center_of_mass(A, cores, range(1, n + 1)) if n else []
    sy = np.where(A.max(1) > 0.05)[0]
    lo, hi = (int(sy.min()), int(sy.max()) + 1) if len(sy) else (y0, y1)
    edges = [lo + (hi - lo) * t for t in (1 / 3, 2 / 3)]
    layer_of = np.zeros(n + 1, int)
    for i, c in enumerate(cyc, start=1):
        cy_ = c[0] if not np.isnan(c[0]) else lo
        # high in the picture = near = fast; low (by the horizon) = far = slow
        layer_of[i] = 2 if cy_ < edges[0] else 1 if cy_ < edges[1] else 0
    _, (iy, ix) = ndi.distance_transform_edt(cores == 0, return_indices=True)
    lab = cores[iy, ix]
    L = layer_of[lab]
    x = np.arange(W) / W
    # the ends cross-fade with the copy beside it: each end a linear ramp (the two ramps add to one)
    ramp = np.clip(x / FEATHER, 0, 1)  # the left end comes in
    ramp_r = np.clip((1 - x) / FEATHER, 0, 1)  # the right end goes out
    layers = []
    for li in range(3):
        a = A * ((L == li) & (lab > 0))
        if a.max() < 0.05:
            continue
        rows = np.where(a.max(1) > 0.01)[0]
        r0, r1 = max(0, int(rows.min()) - 4), min(H, int(rows.max()) + 5)
        # the strip repeats every (1 - FEATHER) widths: its right end (fading out) lies over the next copy's left end
        # (fading in); the left ramp is ramp, the right is 1 - (the next copy's left ramp) = ramp_r
        # behind what stays put (the planets, towers, leaves: outside the sky) nothing of the cloud is known; as the
        # strip drifts those parts come out into the open sky, so they are filled from the strip's own clouds further
        # past their edge, blended in softly
        ca, cc = a[r0:r1].copy(), C[r0:r1].copy()
        # (and the rims, where the clip shows only a little of it at rest)
        unk = K[r0:r1] < 0.6
        got = ~unk
        # mirrored across the nearest edge of what is known (so the clouds run on past it with no seam)
        if unk.any() and got.any():
            _, (ny, nx) = ndi.distance_transform_edt(unk, sampling=(4, 1), return_indices=True)
            hh_, ww_ = unk.shape
            yy_, xx_ = np.mgrid[0:hh_, 0:ww_]
            ry = np.clip(2 * ny - yy_, 0, hh_ - 1)
            rx = np.clip(2 * nx - xx_, 0, ww_ - 1)
            ok = got[ry, rx]
            sy_ = np.where(ok, ry, ny)
            sx_ = np.where(ok, rx, nx)
            fa, fc = ca[sy_, sx_], cc[sy_, sx_]
        else:
            fa, fc = np.zeros_like(ca), np.zeros_like(cc)
        us = np.clip(ndi.gaussian_filter(unk.astype(np.float32), 3 * k) * 2, 0, 1)
        ca = ca * (1 - us) + fa * us
        cc = cc * (1 - us[..., None]) + fc * us[..., None]
        aa = ca * (ramp * np.where(x > 1 - FEATHER, ramp_r, 1))[None, :]
        strip = np.dstack([cc, aa])
        Image.fromarray((strip * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/c{li}.webp', quality=90, method=6)
        layers.append({'k': li, 'y': r0 / H, 'h': (r1 - r0) / H, 'speed': SPEEDS[li] / 1024})
    # the still: Saturn's record painted out
    if rec is not None:
        S2 = S * (1 - rec[..., None]) + P * rec[..., None]
        Image.fromarray((S2 * 255).round().astype(np.uint8)).save(f'{ROOT}/stage/{p}.webp', quality=92, method=6)
    # the flow mask: no sky drift where the clouds move now (the plate under them stays still)
    fl = Image.open(f'{ROOT}/flow/{p}.png').convert('RGBA')
    F = np.asarray(fl).astype(np.float32)
    Kf = np.asarray(Image.fromarray((K * 255).astype(np.uint8)).resize(fl.size, Image.BILINEAR)).astype(np.float32) / 255
    if rec is not None:
        recf = np.asarray(Image.fromarray((rec * 255).astype(np.uint8)).resize(fl.size, Image.BILINEAR)).astype(np.float32) / 255
        Kf = np.maximum(Kf, recf)
    F[..., 0] = F[..., 0] * (1 - np.clip(Kf * 1.5, 0, 1))
    Image.fromarray(F.round().astype(np.uint8), 'RGBA').save(f'{ROOT}/flow/{p}.png', optimize=True)
    return {'plate': {'y': y0 / H, 'h': (y1 - y0) / H}, 'feather': FEATHER, 'layers': layers}


def main():
    want = sys.argv[1:] or PLANETS
    path = 'apps/web/lib/acHome/skyClouds.ts'
    data = {}
    if os.path.exists(path):
        txt = open(path).read()
        i = txt.find('SKY_CLOUDS')
        data = json.loads(txt[txt.index('= ', i) + 2: txt.rindex(';')]) if i >= 0 else {}
    for p in want:
        if not os.path.exists(f'{OUT}/{p}.jpg'):
            print('no plate yet:', p)
            continue
        data[p] = build(p)
        print(p, data[p])
    head = ("/**\n * Client 2026-12-13 (空の雲が本当に流れるように): each planet's painted clouds as their own drifting layers over a clean\n"
            " * sky plate (public/ac/sky/<planet>/) — the places (fractions of the painting's height) and speeds (painting widths a\n"
            " * second). Written by scripts/home-sky/build.py; do not edit by hand.\n */\n"
            "export type AcSkyClouds = { plate: { y: number; h: number }; feather: number; layers: { k: number; y: number; h: number; speed: number }[] };\n\n"
            "export const SKY_CLOUDS: Partial<Record<string, AcSkyClouds>> = ")
    open(path, 'w').write(head + json.dumps(data, indent=2) + ';\n')


if __name__ == '__main__':
    main()
