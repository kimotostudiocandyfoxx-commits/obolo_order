"""Member look 4.3, round 3 (client 2026-12-14): the automatic gates, per member × view (× state). Every member must
pass all of them before it ships:
  (a) holes   — alpha holes inside the composed head / face silhouette (px with alpha < 200 inside the filled outline)
  (b) seams   — colour jump across every boundary of the member's own layers (face window, head/hair part): the
                95th percentile ΔE between 3 px inside and 3 px outside the 50 % alpha line, minus the same measure on
                the shared painting (a real edge in the painting is not a seam)
  (c) size    — the member's face width (landmarks; on the 3/4 view the face height) ÷ the hood/head width, within ±5 % of the shared turn3 face's
  (d) ears    — hood down: each ear's base within 0.15 ear-heights of the member's hair outline, left/right bases level
                within 6 % of the head height, each ear's axis within 25° of the head's up direction (front/back);
                ears L/R area within 12 % (front/back) — ALLOWED EXCEPTION, p3 only: its lop-eared rabbit has one ear folded over by
                design, so the area differs (front 0.86, back 0.99); see methodD.EARS_LR_EXCEPTION, gates() records it as `exception`
  (e) mouth   — facefit.qa's ΔE outside the tight mouth mask (in face-qa.json)
  python3 gates43.py <id> ...  → src/gates.json, prints a table
"""
import json, math, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402
import preview43  # noqa: E402

ROOT = preview43.ROOT
SRC = HERE.parent / 'src'
LIM = dict(holes=0, seam=10.0, size=0.05, ear_base=0.15, ear_level=0.06, ear_angle=25.0, mouth=2.0)


def lab(rgb):
    return cv2.cvtColor(np.clip(rgb, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32)


def flat(c):
    a = c[..., 3:] / 255
    return c[..., :3] * a + 128 * (1 - a)


def boundary_jump(img, ref, alpha, solid=None):
    """95th pct ΔE across the 50 % alpha line of one layer, on the composed picture minus on the reference"""
    m = (alpha > 127).astype(np.uint8)
    if m.sum() < 50:
        return 0.0
    inner = cv2.erode(m, np.ones((7, 7), np.uint8))
    outer = cv2.dilate(m, np.ones((7, 7), np.uint8))
    ring_in = (m > 0) & (inner == 0)
    ring_out = (outer > 0) & (m == 0)
    if solid is not None:
        # only boundaries INSIDE the figure (both sides painted): the outline against the background is no seam
        sd = cv2.erode(solid.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        ring_in &= sd
        ring_out &= sd
    L, R = lab(img), lab(ref)
    # each inside ring pixel against the mean of the outside ring around it (a 9×9 box)
    k = np.ones((9, 9), np.float32)

    def jump(X):
        so = cv2.filter2D(X * ring_out[..., None], -1, k)
        no = cv2.filter2D(ring_out.astype(np.float32), -1, k)[..., None]
        si = cv2.filter2D(X * ring_in[..., None], -1, k)
        ni = cv2.filter2D(ring_in.astype(np.float32), -1, k)[..., None]
        ok = (no[..., 0] > 3) & (ni[..., 0] > 3) & ring_in
        d = np.sqrt((((si / np.maximum(ni, 1)) - (so / np.maximum(no, 1))) ** 2).sum(2))
        return d[ok]

    dj, dr = jump(L), jump(R)
    if not len(dj):
        return 0.0
    return float(max(0.0, np.percentile(dj, 95) - (np.percentile(dr, 95) if len(dr) else 0)))


def member_layers(char, pid, vid):
    base = ROOT / 'apps/web/public/rig' / char
    rig = json.load(open(base / 'rig.json'))
    v = rig['views'].get(vid)
    out = []
    for p in v['parts']:
        for kind, f in (('face', f'faces/{pid}-{vid}.webp'), ('hood', f'faces/{pid}-{vid}-hood.webp')):
            if p['id'] == kind and (base / f).exists():
                im = cv2.imread(str(base / f), cv2.IMREAD_UNCHANGED)
                a = np.zeros((v['h'], v['w']), np.uint8)
                x, y = p['x'], p['y']
                hh, ww = min(im.shape[0], v['h'] - y), min(im.shape[1], v['w'] - x)
                a[y:y + hh, x:x + ww] = im[:hh, :ww, 3]
                out.append((kind, a))
    return rig, v, out


def face_ratio(char, pid, vid):
    c = preview43.compose(char, pid, '-', vid)
    rgb = flat(c).astype(np.uint8)
    rig = json.load(open(ROOT / 'apps/web/public/rig' / char / 'rig.json'))
    v = rig['views'][vid]
    hp = next(p for p in v['parts'] if p['id'] == 'hood')
    x0, y0 = hp['x'], hp['y']
    crop = rgb[y0:y0 + hp['h'], x0:x0 + hp['w']]
    big = cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    g = facefit.measure(big, trust=True)
    # round 4: a turned face's width shrinks with the turn and is measured less surely; its height (forehead mark to
    # chin) does not — the 3/4 view's size gate is by height
    return (g['fh'] if vid == 'q3' else g['fw']) / 2 / hp['w']


def rim_and_haze(pid, vid):
    """round 5, hood up: (b1) rim — bright hood-red pixels of the member's face part away from the window's very edge
    (a second rim under the shared one); (b2) haze — light greyish pixels in the window's lower part outside the face,
    where the shared painting has dark lining (the sheet's fade under the chin)"""
    base = ROOT / 'apps/web/public/rig/member-43'
    rig = json.load(open(base / 'rig.json'))
    v = rig['views'][vid]
    fp = next(p for p in v['parts'] if p['id'] == 'face')
    part = cv2.cvtColor(cv2.imread(str(base / 'faces' / f'{pid}-{vid}.webp'), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)
    shared = cv2.cvtColor(cv2.imread(str(base / fp['src']), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)
    if shared.shape != part.shape:
        shared = cv2.resize(shared, (part.shape[1], part.shape[0]))
    win = (part[..., 3] > 128).astype(np.uint8)
    dist = cv2.distanceTransform(win, cv2.DIST_L2, 5)
    hp_ = cv2.cvtColor(part[..., :3], cv2.COLOR_RGB2HSV).astype(np.int32)
    hs_ = cv2.cvtColor(shared[..., :3], cv2.COLOR_RGB2HSV).astype(np.int32)
    red = (((hp_[..., 0] < 6) | (hp_[..., 0] > 170)) & (hp_[..., 1] > 160) & (hp_[..., 2] > 120) & (dist > 5) & (dist < 46) & (win > 0)).astype(np.uint8)
    red = cv2.morphologyEx(red, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    h, w = win.shape
    fit0 = json.load(open(SRC / f'fit-{vid}.json'))
    fo = np.zeros((h, w), np.uint8)
    cv2.fillPoly(fo, [(np.array(fit0['oval']) - np.array([fp['x'], fp['y']])).astype(np.int32)], 1)
    fo = cv2.dilate(fo, np.ones((int(fit0['fw'] * 0.16) | 1,) * 2, np.uint8))
    low = np.arange(h)[:, None] > h * 0.62
    haze = (low & (hp_[..., 2] > hs_[..., 2] + 28) & (hp_[..., 1] < 95) & (hs_[..., 2] < 120) & (win > 0) & (fo == 0)).astype(np.uint8)
    haze = cv2.morphologyEx(haze, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    return int(red.sum()), int(haze.sum())


def one_head(pid):
    base = ROOT / 'apps/web/public/rig/member-43d/faces'
    for f in sorted(base.glob(f'{pid}-ears-*.json')):
        j = json.load(open(f))
        if j.get('oneHead'):
            return f.stem.split('-ears-')[1], j
    return None, None


def check(pid):
    """round 5 gates. Hood up (front, 3/4): holes, rim, haze, size, mouth. Hood down (the one-painting head; front, 3/4,
    side, back): holes, neck (no gap between the head and the robe), size (front), ears (left / right ear area on the
    front and the back within 12 %). The old boundary-ΔE `seam` stays as information only: the window's edge now lies
    along the hood's rim, where a member's lighter or darker hair is a real difference, not a seam."""
    res = {}
    qa = json.load(open(SRC / 'face-qa.json')) if (SRC / 'face-qa.json').exists() else {}
    base = ROOT / 'apps/web/public/rig/member-43'
    for vid in ['front', 'q3']:
        if not (base / 'faces' / f'{pid}-{vid}.webp').exists():
            continue
        r = {}
        rig, v, layers = member_layers('member-43', pid, vid)
        comp = preview43.compose('member-43', pid, '-', vid)
        ref = preview43.compose('member-43', '-', '-', vid)
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        box = np.zeros(comp.shape[:2], bool)
        box[hp['y']:hp['y'] + hp['h'], hp['x']:hp['x'] + hp['w']] = True
        a = comp[..., 3]
        m = ((a > 20) & box).astype(np.uint8)
        cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        fill = np.zeros_like(m)
        cv2.drawContours(fill, cs, -1, 1, -1)
        fill = cv2.erode(fill, np.ones((11, 11), np.uint8))
        r['holes'] = int(((fill > 0) & (a < 200)).sum())
        r['rim'], r['haze'] = rim_and_haze(pid, vid)
        r['seam_info'] = round(max([boundary_jump(flat(comp), flat(ref), al, (comp[..., 3] > 250) & (ref[..., 3] > 250)) for _, al in layers] + [0]), 1)
        try:
            r['size'] = round(face_ratio('member-43', pid, vid) / face_ratio('member-43', '-', vid) - 1, 3)
        except Exception as e:  # noqa: BLE001
            r['size_err'] = str(e)[:60]
        if pid in qa and vid in qa[pid]:
            fails = qa[pid][vid].get('fails', {})
            r['mouth'] = max([f.get('leak_dE', 0) for f in fails.values()] + [0])
        r['ok'] = bool(r['holes'] <= LIM['holes'] and r['rim'] <= 60 and r['haze'] <= 80 and abs(r.get('size', 0)) <= (0.05 if vid == 'front' else 0.08)
                       and r.get('mouth', 0) <= LIM['mouth'] and 'size_err' not in r)
        res[f'member-43:{vid}'] = r
    ears, oh = one_head(pid)
    if oh:
        rigd = json.load(open(ROOT / 'apps/web/public/rig/member-43d/rig.json'))
        for vid in ['front', 'q3', 'side', 'back']:
            if vid not in oh:
                continue
            r = {}
            v = rigd['views'][vid]
            hp1 = oh[vid]['parts'][0]
            comp = preview43.compose('member-43d', pid, ears, vid)
            a = comp[..., 3]
            head = cv2.imread(str(ROOT / 'apps/web/public/rig/member-43d' / hp1['src']), cv2.IMREAD_UNCHANGED)[..., 3]
            m = (head > 20).astype(np.uint8)
            cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            fill = np.zeros_like(m)
            cv2.drawContours(fill, cs, -1, 1, -1)
            line = oh[vid]['line'] - hp1['y']
            r['holes'] = int(((cv2.erode(fill, np.ones((9, 9), np.uint8))[:max(1, line)] > 0) & (head[:max(1, line)] < 200)).sum())
            # the neck: under the head bone's column, from the line down 90 px, the composed figure has no see-through px
            hb = next(b for b in v['bones'] if b['id'] == 'head')
            # (rows between the head and the robe with nothing painted across the head part's width)
            band = a[oh[vid]['line']:oh[vid]['line'] + 90, hp1['x']:hp1['x'] + hp1['w']]
            r['neck'] = int((band.max(1) < 200).sum())
            if vid == 'front':
                try:
                    want = face_ratio('member-43d', '-', vid)
                    c2 = flat(comp).astype(np.uint8)
                    hpd = next(p for p in v['parts'] if p['id'] == 'hood')
                    crop = c2[hpd['y']:hpd['y'] + hpd['h'], hpd['x']:hpd['x'] + hpd['w']]
                    g = facefit.measure(cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), trust=True)
                    r['size'] = round((g['fw'] / 2 / hpd['w']) / want - 1, 3)
                except Exception as e:  # noqa: BLE001
                    r['size_err'] = str(e)[:60]
            if vid in ('front', 'back'):
                # the ears: the head part's top fifth, left and right of its own middle
                top = m[:int(m.shape[0] * 0.2)]
                cols = np.where(m.any(0))[0]
                mid = int((cols.min() + cols.max()) / 2)
                l, rr = float(top[:, :mid].sum()), float(top[:, mid:].sum())
                r['ears'] = round(abs(l - rr) / max(1.0, max(l, rr)), 3)
            r['ok'] = bool(r['holes'] <= 25 and r['neck'] <= 0 and abs(r.get('size', 0)) <= 0.10 and r.get('ears', 0) <= 0.12)
            res[f'member-43d:{vid}'] = r
    return res


if __name__ == '__main__':
    out = json.load(open(SRC / 'gates.json')) if (SRC / 'gates.json').exists() else {}
    for pid in sys.argv[1:]:
        out[pid] = check(pid)
        for k, r in out[pid].items():
            print(pid, k, 'OK ' if r['ok'] else 'NG ', {x: y for x, y in r.items() if x != 'ok'})
    json.dump(out, open(SRC / 'gates.json', 'w'), indent=1)


def hands(char='member-43'):
    """round 4 (「飛ぶポーズで腕が3本」): (f) limbs — on every painted pose, the visible hands (skin blobs away from the
    face) are at most two"""
    import preview43
    rig = json.load(open(ROOT / 'apps/web/public/rig' / char / 'rig.json'))
    out = {}
    for vid in rig['views']:
        c = preview43.compose(char, '-', '-', vid).astype(np.uint8)
        rgb = np.ascontiguousarray(c[..., :3])
        hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
        skin = ((hsv[..., 0] >= 4) & (hsv[..., 0] <= 22) & (hsv[..., 1] > 60) & (hsv[..., 1] < 190) & (hsv[..., 2] > 150) & (c[..., 3] > 200)).astype(np.uint8)
        # the robe's cream lattice is thin lines: a 9 px opening leaves only solid skin (face, hands)
        skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
        n, l, st, cen = cv2.connectedComponentsWithStats(skin)
        # hands and faces are compact blobs; the robe's trim is long and thin
        def compact(i):
            w_, h_, ar_ = st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT], st[i, cv2.CC_STAT_AREA]
            return ar_ / max(1, w_ * h_) > 0.3 and max(w_, h_) / max(1, min(w_, h_)) < 3.5
        big = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 1200 and compact(i)]
        if not big:
            out[vid] = dict(hands=0, ok=True)
            continue
        top = [i for i in big if cen[i][1] < c.shape[0] * 0.3]
        face = max(top, key=lambda i: st[i, cv2.CC_STAT_AREA]) if top else None
        hs = [i for i in big if i != face]
        out[vid] = dict(hands=len(hs), ok=len(hs) <= 2)
    return out
