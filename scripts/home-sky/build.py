"""
Client 2026-12-13 (空の雲が本当に流れるように): each planet's painted clouds cut out of its still as their own layers, over
the clean sky plate GPT painted without them (scripts/home-sky/prep.py → ui-art.yml → design/style-ac/skyplate/out).

For each planet with a plate:
  plate  = the still, with the GPT sky inside the (feathered) repaint mask           → public/ac/sky/<p>/plate.webp
           (RGBA: its alpha is the sky region the clouds drift in — the home clips them to it)
  clouds = client 2026-12-14: each cloud (a long bank cut into pieces) found in the still itself — clearly lighter or
           whiter than the clear sky round it, inside the hand-drawn zones (ALLOW / EXCLUDE) — cut out as its own sprite
           with its exact painted colours, a depth by its height (far = slow)              → public/ac/sky/<p>/c<i>.webp
           the plate is the still everywhere except under those clouds (the clean sky there), so at rest it is the
           painting; a sky that is all cloud (BAND: Venus) is one seamless scrolling tile instead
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
# Pluto: its flying pages and the book are holes in its sky mask, so only the clouds round them drift (client 2026-12-14)
# Mars: its ring and the spires reach far into a night sky with few clouds (they came loose and drifted): left as it is
PLANETS = ['saturn', 'jupiter', 'venus', 'uranus', 'pluto']
# what stays put inside the repaint (fractions of the painting; polygons): the rings, the distant towers and islands,
# the leaves, the sun's halo — never cut out with the clouds
KEEP = {
    'saturn': [[(0.22, 0.21), (0.55, 0.19), (0.76, 0.08), (0.88, 0.03), (0.88, 0.0), (0.45, 0.0), (0.22, 0.09)],
               [(0.3, 0.27), (0.4, 0.27), (0.4, 0.34), (0.3, 0.34)], [(0.48, 0.33), (0.57, 0.33), (0.57, 0.43), (0.48, 0.43)],
               [(0.78, 0.31), (0.9, 0.31), (0.9, 0.52), (0.78, 0.52)], [(0.9, 0.36), (1, 0.36), (1, 0.52), (0.9, 0.52)]],
    'jupiter': [[(0.38, 0), (0.63, 0), (0.63, 0.11), (0.38, 0.11)], [(0.7, 0), (1, 0), (1, 0.17), (0.7, 0.11)]],
    'mars': [[(0.91, 0.26), (1, 0.26), (1, 0.42), (0.91, 0.42)], [(0.3, 0.15), (0.5, 0.18), (0.64, 0.24), (0.64, 0.31), (0.3, 0.3)]],
    'venus': [[(0.0, 0.2), (1, 0.2), (1, 0.45), (0.0, 0.45)], [(0, 0), (0.2, 0), (0.2, 0.45), (0, 0.45)], [(0.88, 0), (1, 0), (1, 0.45), (0.88, 0.45)]],
    'uranus': [[(0.0, 0.33), (0.22, 0.33), (0.22, 0.52), (0.0, 0.52)], [(0.5, 0), (1, 0), (1, 0.25), (0.88, 0.21)]],
}
RECORD = (0.851, 0.186, 0.14)
# the strip's ends that cross-fade (fraction of the width)
FEATHER = 0.14
# the drift of the 3 depths (painting px a second at 1024 wide): the low far clouds slowest
SPEEDS = [2.4, 3.6, 5.4]
# a long bank is cut into pieces no wider than this (fraction of the width)
MAXW = 0.36


# client 2026-12-14 (round 3, by eye on a grid): where clouds may be found (ALLOW) and what is never cloud though it is
# light (EXCLUDE: the planets, their rings, moons, domes and islands, the milky way, Venus's golden swirls) — polygons in
# fractions of the painting, circles as (cx, cy, r) with r in widths
ALLOW = {
    'uranus': [[(0.6, 0.14), (1, 0.1), (1, 0.3), (0.85, 0.3), (0.66, 0.36), (0.62, 0.3)],
               [(0.42, 0.33), (0.62, 0.3), (0.66, 0.37), (0.62, 0.47), (0.42, 0.47)],
               [(0.24, 0.0), (0.56, 0.0), (0.56, 0.1), (0.24, 0.12)]],
    'jupiter': [[(0.38, 0.15), (0.67, 0.15), (0.67, 0.43), (0.36, 0.43)]],
    'venus': [[(0.0, 0.0), (1, 0.0), (1, 0.165), (0.5, 0.165), (0.5, 0.2), (0.0, 0.2)]],
}
EXCLUDE = {
    'saturn': {'poly': [[(0.4, 0.28), (0.52, 0.225), (0.63, 0.185), (0.75, 0.145), (0.83, 0.105), (0.875, 0.06), (0.85, 0.035),
                         (0.76, 0.035), (0.66, 0.065), (0.56, 0.095), (0.48, 0.125), (0.42, 0.19)],
                        [(0.79, 0.3), (0.88, 0.3), (0.88, 0.4), (0.79, 0.4)], [(0.3, 0.27), (0.4, 0.27), (0.4, 0.33), (0.3, 0.33)]],
               'circle': [(0.31, 0.12, 0.235), (0.51, 0.036, 0.02), (0.96, 0.252, 0.03)]},
    'uranus': {'poly': [[(0.38, 0.36), (0.55, 0.285), (0.7, 0.215), (0.85, 0.115), (1, 0.02), (1, 0.075), (0.88, 0.145),
                         (0.73, 0.24), (0.57, 0.32), (0.41, 0.39)],
                        [(0.62, 0.52), (0.64, 0.35), (0.84, 0.29), (1, 0.3), (1, 0.52)], [(0, 0.38), (0.13, 0.38), (0.13, 0.49), (0, 0.49)],
                        [(0.29, 0.41), (0.39, 0.41), (0.39, 0.48), (0.29, 0.48)]],
               'circle': [(0.725, 0.2, 0.175)]},
    'jupiter': {'poly': [[(0.5, 0.0), (0.8, 0.0), (0.7, 0.18), (0.55, 0.18)]], 'circle': [(0.83, 0.38, 0.27)]},
    'venus': {'poly': [[(0.5, 0.15), (1, 0.13), (1, 0.21), (0.5, 0.21)]], 'circle': []},
}
# a sky that is all cloud (Venus between its pillars): no single clouds to lift off a clear sky — the whole cloud band
# scrolls as one seamless tile instead (its two ends cross-faded), only over open sky, its sides and foot melting into the
# still painting. (x0, y0, x1, y1) in fractions; FADE: the cross-fade (fraction of the band's width)
BAND = {'venus': (0.27, 0.0, 0.87, 0.215)}
BAND_FADE = 0.22


# a piece smaller than this (in painting px of solid cover) is a star or a glint: it stays put
MIN_PIECE = 350


# where leaves hang into the sky: (only left of this x)
DARK_KEEP = {'venus': (0.4,)}


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def build(p):
    # the still the home really shows (Uranus: the clean copy — its balloons float on their own; cut with the clouds
    # they ghosted, client 2026-12-14)
    sp = f'{ROOT}/stage/clean/{p}.webp' if os.path.exists(f'{ROOT}/stage/clean/{p}.webp') else f'{ROOT}/stage/{p}.webp'
    still_im = Image.open(sp).convert('RGB')
    W, H = still_im.size
    S = np.asarray(still_im).astype(np.float32) / 255
    G = np.asarray(Image.open(f'{OUT}/{p}.jpg').convert('RGB').resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    M0 = np.asarray(Image.open(f'{SRC}/{p}-mask.png').convert('L').resize((W, H), Image.BILINEAR)).astype(np.float32) / 255
    k = W / 1024
    # client 2026-12-14: what is darker than the clear sky inside the sky (a far airship, ribbons, a floating island, a
    # lantern's frame) is not cloud: it stays put with the painting (the clouds pass behind it), never drifts off with them
    obj = (lum(S) < lum(G) - 0.14) & (M0 > 0.5)
    obj = ndi.binary_opening(obj, iterations=1)
    if obj.any():
        obj = ndi.binary_dilation(obj, iterations=int(5 * k))
        M0 = M0 * (1 - np.clip(ndi.gaussian_filter(obj.astype(np.float32), 3 * k) * 1.5, 0, 1))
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
    # client 2026-12-14 (round 2): the clouds are found in the still itself — where it is clearly lighter (or whiter) than
    # the clear sky round it — not wherever the repaint differs (that took the sky's own brush texture along, and whole
    # squares of sky drifted). Outside the clouds the plate is the still itself; only under the clouds is it the clean sky.
    Pb = np.dstack([ndi.gaussian_filter(P[..., c], 6 * k) for c in range(3)])
    sat = lambda a: a.max(-1) - a.min(-1)
    light = lum(S) - lum(Pb)
    white = np.clip(sat(Pb) - sat(S), 0, 1)
    d = ndi.gaussian_filter(np.clip(light, 0, 1) + white * 0.6, 1.0 * k)
    A = np.clip((d - 0.05) / 0.15, 0, 1)
    A = A * A * (3 - 2 * A)
    # leaves (green, or dark gaps between them) are never cloud
    leaf = ((S[..., 1] > S[..., 0] * 1.02) & (S[..., 1] > S[..., 2] * 0.92) & (sat(S) > 0.14)) | (lum(S) < 0.3)
    leaf = ndi.binary_dilation(ndi.binary_opening(leaf, iterations=1), iterations=int(3 * k))
    A = A * (1 - ndi.gaussian_filter(leaf.astype(np.float32), 1.5 * k))
    from PIL import ImageDraw
    def zone(polys, circles=()):
        zm = Image.new('L', (W, H), 0)
        dz = ImageDraw.Draw(zm)
        for poly in polys:
            dz.polygon([(x * W, y * H) for x, y in poly], fill=255)
        for cx_, cy_, r_ in circles:
            dz.ellipse([cx_ * W - r_ * W, cy_ * H - r_ * W, cx_ * W + r_ * W, cy_ * H + r_ * W], fill=255)
        return np.asarray(zm).astype(np.float32) / 255
    if p in ALLOW:
        A = A * ndi.gaussian_filter(zone(ALLOW[p]), 10 * k)
    if p in EXCLUDE:
        ex = zone(EXCLUDE[p]['poly'], EXCLUDE[p]['circle'])
        A = A * (1 - np.clip(ndi.gaussian_filter(ex, 10 * k) * 1.6, 0, 1))
    # nothing near the edge of what stays put (a tower's or a pillar's rim would drift off with the clouds)
    A = A * np.clip((M - 0.5) / 0.4, 0, 1)
    rec = None
    # the cloud's soft body (a little wider than its bright part): the sprite's alpha, and where the plate is the clean sky
    Ad = np.clip(ndi.gaussian_filter(ndi.grey_dilation(A, size=int(3 * k) | 1), 1.5 * k), 0, 1)
    Ad = np.maximum(Ad, A)
    Pc = P
    # the repaint sometimes invents a small far thing in the sky (Uranus got an airship that showed once a cloud moved
    # away): anything clearly darker than the clean sky round it is filled from that sky
    lb = ndi.gaussian_filter(lum(Pc), 12 * k)
    inv = ndi.binary_dilation(ndi.binary_opening((lum(Pc) < lb - 0.09) & (M > 0.3), iterations=1), iterations=int(4 * k))
    if inv.any():
        okw = (~inv).astype(np.float32)
        den_ = ndi.gaussian_filter(okw, 14 * k)
        fill = np.dstack([ndi.gaussian_filter(Pc[..., c] * okw, 14 * k) for c in range(3)]) / np.maximum(den_, 1e-3)[..., None]
        wi = np.clip(ndi.gaussian_filter(inv.astype(np.float32), 2 * k) * 1.5, 0, 1)[..., None]
        Pc = Pc * (1 - wi) + np.clip(fill, 0, 1) * wi
    P = S * (1 - Ad[..., None]) + Pc * Ad[..., None]
    A = Ad
    # the colour that, over this plate at alpha A, gives the still back exactly: S + (1 - A)(S - clean sky)
    C = np.clip(S + (1 - A[..., None]) * (S - Pc), 0, 1)
    os.makedirs(f'{ROOT}/sky/{p}', exist_ok=True)
    # the sky region (the clip): the repaint mask, a touch wider than the clouds' feather
    # (the same edge the clouds' own alpha keeps off: no gap between the still part and the drifting part)
    K = np.clip(ndi.gaussian_filter(np.clip((M - 0.5) / 0.4, 0, 1), 2 * k), 0, 1)
    ys = np.where(K.max(1) > 0.01)[0]
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    plate = np.dstack([P, K])[y0:y1]
    Image.fromarray((plate * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/plate.webp', quality=90, method=6)
    if p in BAND:
        return build_band(p, S, K, y0, y1, W, H, k)
    # client 2026-12-14 (雲が動いていない — 今ある雲を忠実に再現して、自然な雲のように少しずつ動かす): every cloud (or a
    # piece of a long bank) its own sprite, cut out of the painting itself (its exact colours and shapes), drifting with the
    # wind at the pace of its depth. A bank's pieces share their depth's pace, so the bank keeps its shape as it goes;
    # each depth wraps round on one common period (the width plus its widest piece), so a cloud that leaves on the right
    # comes back in from the left, off the painting's edge, never popping in the open sky.
    for f in os.listdir(f'{ROOT}/sky/{p}'):
        if f.startswith('c') and f.endswith('.webp'):
            os.remove(f'{ROOT}/sky/{p}/{f}')
    # what the clip hides at rest (behind the towers, past the sky): nothing of the cloud is known there. The colour runs
    # on from the nearest known pixel, the cover fades out softly within a short reach (a cloud sliding out from behind a
    # tower shows a soft, thinning edge — never a mirrored copy or a piece of a pillar)
    unk = K < 0.6
    if unk.any():
        dist, (ny, nx) = ndi.distance_transform_edt(unk, return_indices=True)
        reach = 10 * k
        fall = np.exp(-dist / reach) * np.clip(1 - dist / (reach * 3), 0, 1)
        # (a soft average of the known cloud round it — copying the nearest pixel drew rays)
        kn = (~unk).astype(np.float32)
        sg_ = 9 * k
        den_ = ndi.gaussian_filter(kn, sg_)
        Ab = ndi.gaussian_filter(A * kn, sg_) / np.maximum(den_, 1e-3)
        wa = ndi.gaussian_filter(A * kn, sg_)
        Cb = np.dstack([ndi.gaussian_filter(C[..., c] * A * kn, sg_) for c in range(3)]) / np.maximum(wa, 1e-4)[..., None]
        Au = np.where(den_ > 0.02, Ab, 0) * fall * 0.7
        Cu = np.where(wa[..., None] > 1e-4, np.clip(Cb, 0, 1), C)
        w_ = np.clip(ndi.gaussian_filter(unk.astype(np.float32), 2 * k) * 1.6, 0, 1)
        A = A * (1 - w_) + Au * w_
        C = C * (1 - w_[..., None]) + Cu * w_[..., None]
    # the painting's own left/right edge cut some clouds: they come in again off the other side, so their cut edge tapers
    xr = np.arange(W) / W
    A = A * np.clip(np.minimum(xr, 1 - xr) / 0.09, 0, 1)[None, :] ** 1.5
    # depth: each cloud's core by its height (low by the horizon = far = slow); other pixels go with the nearest core
    cores, n = ndi.label(ndi.binary_opening(A > 0.45, iterations=max(1, int(2 * k))))
    if n == 0:
        cores, n = ndi.label(A > 0.12)
    cyc = ndi.center_of_mass(A, cores, range(1, n + 1)) if n else []
    sy = np.where(A.max(1) > 0.05)[0]
    lo, hi = (int(sy.min()), int(sy.max()) + 1) if len(sy) else (y0, y1)
    edges = [lo + (hi - lo) * t for t in (1 / 3, 2 / 3)]
    layer_of = np.zeros(n + 1, int)
    for ii, c in enumerate(cyc, start=1):
        cy_ = c[0] if not np.isnan(c[0]) else lo
        layer_of[ii] = 2 if cy_ < edges[0] else 1 if cy_ < edges[1] else 0
    _, (iy, ix) = ndi.distance_transform_edt(cores == 0, return_indices=True)
    lab = cores[iy, ix]
    L = layer_of[lab]
    clouds = []
    n_out = 0
    used = np.zeros((H, W), np.float32)
    for li in range(3):
        a = A * ((L == li) & (lab > 0))
        if a.max() < 0.05:
            continue
        # the pieces: what hangs together (a small gap still joins), a long bank cut where it is thinnest
        grp, gn = ndi.label(ndi.binary_dilation(a > 0.03, iterations=int(6 * k)))
        pieces = []
        for g in range(1, gn + 1):
            m = (grp == g) & (a > 0.003)
            ys_, xs_ = np.where(m)
            if len(xs_) < 40:
                continue
            gx0, gx1 = int(xs_.min()), int(xs_.max()) + 1
            # cut a bank wider than MAXW at its thinnest columns
            cuts = [gx0]
            col = (a * m).sum(0)
            while gx1 - cuts[-1] > MAXW * W:
                lo_ = cuts[-1] + int(MAXW * W * 0.5)
                hi_ = min(gx1 - int(MAXW * W * 0.25), cuts[-1] + int(MAXW * W))
                cuts.append(int(lo_ + np.argmin(col[lo_:hi_])) if hi_ > lo_ else hi_)
            cuts.append(gx1)
            for c0, c1 in zip(cuts[:-1], cuts[1:]):
                mm = m.copy()
                mm[:, :c0] = False
                mm[:, c1:] = False
                if mm.sum() > 40:
                    pieces.append(mm)
        # a soft seam where a bank was cut: the pieces overlap a little and fade into each other (their shares add to one)
        sms = [ndi.gaussian_filter(ndi.binary_dilation(mm, iterations=int(5 * k)).astype(np.float32), 7 * k) for mm in pieces]
        tot = np.maximum(sum(sms), 1e-4) if sms else None
        for mm, sm in zip(pieces, sms):
            pa = a * np.clip(sm / tot, 0, 1)
            ys_, xs_ = np.where(pa > 0.01)
            if len(xs_) == 0 or pa.max() < 0.08 or pa.sum() < MIN_PIECE * k * k:
                continue
            pad = int(4 * k)
            r0, r1 = max(0, int(ys_.min()) - pad), min(H, int(ys_.max()) + 1 + pad)
            q0, q1 = max(0, int(xs_.min()) - pad), min(W, int(xs_.max()) + 1 + pad)
            used = used + pa
            spr = np.dstack([C[r0:r1, q0:q1], pa[r0:r1, q0:q1]])
            name = f'c{n_out}'
            Image.fromarray((spr * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/{name}.webp', quality=90, method=6)
            clouds.append({'i': n_out, 'd': li, 'x': q0 / W, 'y': r0 / H, 'w': (q1 - q0) / W, 'h': (r1 - r0) / H})
            n_out += 1
    # the plate again, clean only under the clouds that really drift (a star or a glint left out stays in it, as painted)
    used = np.clip(used, 0, 1)
    P = S * (1 - used[..., None]) + Pc * used[..., None]
    plate = np.dstack([P, K])[y0:y1]
    Image.fromarray((plate * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/plate.webp', quality=90, method=6)
    # each depth's common period (painting widths): the width plus its widest piece
    for li in range(3):
        mw = max([c['w'] for c in clouds if c['d'] == li] or [0])
        for c in clouds:
            if c['d'] == li:
                c['period'] = round(1 + mw + 0.02, 4)
                c['speed'] = SPEEDS[li] / 1024
    for c in clouds:
        for kk in ('x', 'y', 'w', 'h'):
            c[kk] = round(c[kk], 5)
    # the still: Saturn's record painted out
    if False:
        S2 = S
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
    return {'plate': {'y': round(y0 / H, 5), 'h': round((y1 - y0) / H, 5)}, 'clouds': clouds}


def build_band(p, S, K, y0, y1, W, H, k):
    """the whole cloud band as one seamless tile: plate = the still (nothing lifted out), the tile scrolls over it"""
    for f in os.listdir(f'{ROOT}/sky/{p}'):
        if f.startswith('c') and f.endswith('.webp'):
            os.remove(f'{ROOT}/sky/{p}/{f}')
    bx0, by0, bx1, by1 = BAND[p]
    X0, X1, Y0, Y1 = int(bx0 * W), int(bx1 * W), int(by0 * H), int(by1 * H)
    band = S[Y0:Y1, X0:X1]
    bw = X1 - X0
    F = int(bw * BAND_FADE)
    per = bw - F
    # tile of width per: its first F columns are the band's first F columns cross-faded with its last F columns, so
    # tile[per-1] runs on into tile[0] with no seam (a smooth, slightly eased ramp)
    t = np.linspace(0, 1, F)[None, :, None]
    t = t * t * (3 - 2 * t)
    tile = band[:, :per].copy()
    tile[:, :F] = band[:, per:] * (1 - t) + band[:, :F] * t
    # the foot melts into the still (the golden swirls below stay put)
    hh = Y1 - Y0
    foot = np.clip((hh - np.arange(hh)) / (0.3 * hh), 0, 1)[:, None]
    foot = foot * foot * (3 - 2 * foot)
    a = np.repeat(foot, per, 1)
    Image.fromarray((np.dstack([np.clip(tile, 0, 1), a]) * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/c0.webp', quality=90, method=6)
    plate = np.dstack([S, K])[y0:y1]
    Image.fromarray((plate * 255).round().astype(np.uint8), 'RGBA').save(f'{ROOT}/sky/{p}/plate.webp', quality=90, method=6)
    return {'plate': {'y': round(y0 / H, 5), 'h': round((y1 - y0) / H, 5)}, 'clouds': [],
            'band': {'x': round(bx0, 5), 'y': round(by0, 5), 'w': round(bw / W, 5), 'h': round(hh / H, 5),
                     'period': round(per / W, 5), 'speed': SPEEDS[0] / 1024, 'side': 0.06}}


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
    head = ("/**\n * Client 2026-12-14 (雲が少しずつ動く): each planet's painted clouds as their own drifting sprites (Venus: one seamless band) over a\n"
            " * sky plate (public/ac/sky/<planet>/) — place and size (fractions of the painting), depth d, wrap period and speed (painting widths a\n"
            " * second). Written by scripts/home-sky/build.py; do not edit by hand.\n */\n"
            "export type AcCloud = { i: number; d: number; x: number; y: number; w: number; h: number; period: number; speed: number };\n"
            "export type AcSkyBand = { x: number; y: number; w: number; h: number; period: number; speed: number; side: number };\n"
            "export type AcSkyClouds = { plate: { y: number; h: number }; clouds: AcCloud[]; band?: AcSkyBand };\n\n"
            "export const SKY_CLOUDS: Partial<Record<string, AcSkyClouds>> = ")
    open(path, 'w').write(head + json.dumps(data, indent=2) + ';\n')


if __name__ == '__main__':
    main()
