#!/usr/bin/env python3
"""
Planet minis round 2 (client 2026-12-14).

  python3 design/style-ac/rig/tools/minis2.py specs   the chibi spec of each member face (¥0): measured once from the
                                                     member's ② face (apps/web/public/rig/member-43/faces/<id>-front.webp
                                                     + <id>.json) → apps/web/public/rig/minis2/members.json
  python3 design/style-ac/rig/tools/minis2.py build   cut the painted planet bodies / props (design/style-ac/rig/minis2/art)
                                                     and the round-1 parts into one atlas per planet + its def.json,
                                                     the shared ear atlas → apps/web/public/rig/minis2/

The chibi face itself is drawn in code (apps/web/lib/rig/minis2.ts drawChibiFace) from these few numbers.
"""
import json, math, os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
WEB = os.path.join(ROOT, 'apps/web/public')
M43 = os.path.join(WEB, 'rig/member-43')
OUT = os.path.join(WEB, 'rig/minis2')
ART = os.path.join(ROOT, 'design/style-ac/rig/minis2/art/minis2')
R1 = os.path.join(WEB, 'rig/minis')


def lum(a):
    return 0.3 * a[..., 0] + 0.55 * a[..., 1] + 0.15 * a[..., 2]


# ---------------------------------------------------------------------------------------------------------- specs

def spec_of(fid):
    j = json.load(open(os.path.join(M43, 'faces', f'{fid}.json')))['front']
    rig = json.load(open(os.path.join(M43, 'rig.json')))['views']['front']
    fx, fy = [p for p in rig['parts'] if p['id'] == 'face'][0]['x'], [p for p in rig['parts'] if p['id'] == 'face'][0]['y']
    im = np.asarray(Image.open(os.path.join(M43, 'faces', f'{fid}-front.webp')).convert('RGBA')).astype(np.float32)
    rgb, al = im[..., :3], im[..., 3]
    H, W = al.shape
    skin = np.array(j['skin'], np.float32)
    sl = float(lum(skin))
    (e1x, e1y), (e2x, e2y) = [(x - fx, y - fy) for x, y in j['eyes']]
    mx, my = j['mouth'][0] - fx, j['mouth'][1] - fy
    gap = math.hypot(e2x - e1x, e2y - e1y)
    L = lum(rgb)
    yy, xx = np.mgrid[0:H, 0:W]

    def disk(cx, cy, r):
        return ((xx - cx) ** 2 + (yy - cy) ** 2 <= r * r) & (al > 200)

    # the iris: the darkest third inside a small disk round each eye centre
    pts = []
    sizes = []
    for ex, ey in ((e1x, e1y), (e2x, e2y)):
        m = disk(ex, ey, gap * 0.14)
        v = L[m]
        c = rgb[m]
        if len(v) < 5:
            continue
        thr = np.percentile(v, 35)
        pts.append(c[v <= thr].mean(0))
        sizes.append(float((L[disk(ex, ey, gap * 0.3)] < sl * 0.5).sum()))
    eye = np.mean(pts, 0) if pts else np.array([70, 45, 35])
    # keep the iris readable: lift very dark irises a little toward their own hue
    if lum(eye) < 40:
        eye = eye * 1.6 + 8
    size = np.mean(sizes) / max(1.0, gap * gap) if sizes else 0.1

    # brows: the dark band above each eye
    bpx = []
    rows = []
    tilts = []
    for sx, (ex, ey) in ((-1, (e1x, e1y)), (1, (e2x, e2y))):
        x0, x1 = int(ex - gap * 0.32), int(ex + gap * 0.32)
        y0, y1 = int(ey - gap * 0.55), int(ey - gap * 0.17)
        x0, y0 = max(0, x0), max(0, y0)
        sub = L[y0:y1, x0:x1]
        a = al[y0:y1, x0:x1]
        c = rgb[y0:y1, x0:x1]
        red = (c[..., 0] > c[..., 1] * 1.6) & (c[..., 0] > 120)
        m = (sub < sl * 0.62) & (a > 200) & ~red
        if m.sum() > 6:
            bpx.append(c[m].mean(0))
            rows.append(float((m.mean(1) > 0.18).sum()))
            ys, xs = np.nonzero(m)
            if len(xs) > 8:
                k = np.polyfit(xs, ys, 1)[0]
                tilts.append(-k * sx)  # positive: the outer end higher
    brow = np.mean(bpx, 0) if bpx else skin * 0.45
    browW = float(np.clip((np.mean(rows) if rows else 8) / max(1.0, gap * 0.13), 0.6, 1.6))
    browTilt = float(np.clip((np.mean(tilts) if tilts else 0) * 3, -1, 1))

    # glasses: a dark ring round the eyes and across the bridge
    ring = ((np.hypot(xx - e1x, yy - e1y) - gap * 0.36) ** 2 < (gap * 0.06) ** 2) | ((np.hypot(xx - e2x, yy - e2y) - gap * 0.36) ** 2 < (gap * 0.06) ** 2)
    ring &= al > 200
    dark = L < sl * 0.62
    ringFrac = float((ring & dark).sum() / max(1, ring.sum()))
    bx = (e1x + e2x) / 2
    bridge = (abs(xx - bx) < 3) & (yy > min(e1y, e2y) - gap * 0.25) & (yy < min(e1y, e2y) + gap * 0.05) & (al > 200)
    bridgeFrac = float((bridge & dark).sum() / max(1, bridge.sum()))
    glasses = None
    if ringFrac > 0.18 and bridgeFrac > 0.05:
        rd = rgb[ring & dark]
        gc = rd[lum(rd) <= np.percentile(lum(rd), 40)].mean(0)
        # square frames: dark pixels in the corners of each eye's box
        cor = 0
        tot = 0
        for ex, ey in ((e1x, e1y), (e2x, e2y)):
            for dx in (-1, 1):
                for dy in (-1, 1):
                    m = disk(ex + dx * gap * 0.33, ey + dy * gap * 0.27, gap * 0.05)
                    tot += m.sum()
                    cor += (m & dark).sum()
        side = 0
        stot = 0
        for ex, ey in ((e1x, e1y), (e2x, e2y)):
            for dx, dy in ((0, -1), (0, 1)):
                m = disk(ex + dx * gap * 0.36, ey + dy * gap * 0.3, gap * 0.05)
                stot += m.sum()
                side += (m & dark).sum()
        shape = 'square' if tot and stot and (cor / tot) > 0.55 * (side / stot) else 'round'
        glasses = {'col': [int(v) for v in gc], 'shape': shape, 'thick': round(float(np.clip(ringFrac * 3.2, 0.8, 2.2)), 2)}

    # beard / moustache: dark pixels round the mouth and the chin
    lipz = (abs(xx - mx) < gap * 0.42) & (yy > my - gap * 0.32) & (yy < my - gap * 0.08) & (al > 200)
    chin = (abs(xx - mx) < gap * 0.55) & (yy > my + gap * 0.12) & (yy < my + gap * 0.5) & (al > 200)
    lipF = float((lipz & dark).sum() / max(1, lipz.sum()))
    chinF = float((chin & dark).sum() / max(1, chin.sum()))
    beard = None
    if lipF > 0.22 or chinF > 0.3:
        bm = (lipz | chin) & dark
        beard = {'col': [int(v) for v in rgb[bm].mean(0)], 'full': chinF > 0.3}

    # freckles and a mole: small dark spots on the cheeks (local contrast)
    blur = np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32)
    spot = (blur - L > 14) & (al > 230)
    cheeks = np.zeros_like(spot)
    for ex, ey in ((e1x, e1y), (e2x, e2y)):
        cheeks |= (abs(xx - ex) < gap * 0.38) & (yy > ey + gap * 0.28) & (yy < ey + gap * 0.85)
    face_ok = spot & ~disk(e1x, e1y, gap * 0.42) & ~disk(e2x, e2y, gap * 0.42) & ~((abs(xx - mx) < gap * 0.5) & (abs(yy - my) < gap * 0.25))
    if glasses:
        face_ok &= ~ring
    lab = spot & cheeks & face_ok
    # count small blobs
    from collections import deque
    seen = np.zeros_like(lab)
    blobs = []
    for y0, x0 in zip(*np.nonzero(lab)):
        if seen[y0, x0]:
            continue
        q = deque([(y0, x0)])
        seen[y0, x0] = True
        n = 0
        cy = cx = 0
        while q:
            y, x = q.popleft()
            n += 1
            cy += y
            cx += x
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                yy2, xx2 = y + dy, x + dx
                if 0 <= yy2 < H and 0 <= xx2 < W and lab[yy2, xx2] and not seen[yy2, xx2]:
                    seen[yy2, xx2] = True
                    q.append((yy2, xx2))
        if 1 <= n <= 30:
            blobs.append((n, cx / n, cy / n))
    lefts = sum(1 for b in blobs if b[1] < (e1x + e2x) / 2)
    freckles = len(blobs) >= 10 and lefts >= 3 and len(blobs) - lefts >= 3 and not beard
    # a mole: the strongest single spot anywhere on the face (not freckles), clearly darker
    mole = None
    if True:
        cand = face_ok & (blur - L > 32)
        if cand.sum() >= 2 and cand.sum() < 40:
            ys, xs = np.nonzero(cand)
            fcx, fcy = (e1x + e2x) / 2, (e1y + my) / 2
            R = gap * 1.05
            mole = [round(float((xs.mean() - fcx) / R), 2), round(float((ys.mean() - fcy) / R + 0.1), 2)]

    # the fringe under the hood: non-skin, non-red, darker pixels in the top band
    top = (yy < min(e1y, e2y) - gap * 0.6) & (al > 220)
    tc = rgb[top]
    if len(tc):
        red = (tc[:, 0] > tc[:, 1] * 1.6) & (tc[:, 0] > 110)
        cream = lum(tc) > sl * 1.08
        diff = np.abs(tc - skin).sum(1) > 70
        hm = ~red & ~cream & diff & (lum(tc) < sl * 0.62)
        hair = [int(v) for v in tc[hm].mean(0)] if hm.mean() > 0.1 else None
    else:
        hair = None

    return {
        'skin': [int(v) for v in skin],
        'eye': [int(np.clip(v, 0, 255)) for v in eye],
        'eyeSize': round(float(np.clip(1 + (size - 0.097) * 4.0, 0.86, 1.18)), 2),
        'eyeGap': round(float(np.clip(gap / 88.0, 0.92, 1.08)), 2),
        'brow': [int(v) for v in brow],
        'browW': round(browW, 2),
        'browTilt': round(browTilt, 2),
        'hair': hair,
        'glasses': glasses,
        'freckles': bool(freckles),
        'mole': mole,
        'beard': beard,
    }


def specs():
    os.makedirs(OUT, exist_ok=True)
    ids = sorted({f[:-5] for f in os.listdir(os.path.join(M43, 'faces')) if f.endswith('.json')})
    out = {}
    for fid in ids:
        out[fid] = spec_of(fid)
        s = out[fid]
        print(fid, 'eye', s['eye'], 'size', s['eyeSize'], 'brow', s['browW'], s['browTilt'], 'hair', s['hair'], 'glasses', s['glasses'], 'freckles', s['freckles'], 'mole', s['mole'], 'beard', s['beard'])
    json.dump(out, open(os.path.join(OUT, 'members.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'specs'
    if cmd == 'specs':
        specs()
    elif cmd == 'build':
        import minis2_build
        minis2_build.build()
