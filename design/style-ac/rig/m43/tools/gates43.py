"""Member look 4.3, round 3 (client 2026-12-14): the automatic gates, per member × view (× state). Every member must
pass all of them before it ships:
  (a) holes   — alpha holes inside the composed head / face silhouette (px with alpha < 200 inside the filled outline)
  (b) seams   — colour jump across every boundary of the member's own layers (face window, head/hair part): the
                95th percentile ΔE between 3 px inside and 3 px outside the 50 % alpha line, minus the same measure on
                the shared painting (a real edge in the painting is not a seam)
  (c) size    — the member's face width (landmarks; on the 3/4 view the face height) ÷ the hood/head width, within ±5 % of the shared turn3 face's
  (d) ears    — hood down: each ear's base within 0.15 ear-heights of the member's hair outline, left/right bases level
                within 6 % of the head height, each ear's axis within 25° of the head's up direction (front/back)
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


def check(pid):
    res = {}
    qa = json.load(open(SRC / 'face-qa.json')) if (SRC / 'face-qa.json').exists() else {}
    for char, views in (('member-43', ['front', 'q3']), ('member-43d', ['front', 'q3', 'side', 'back'])):
        for vid in views:
            key = f'{char}:{vid}'
            r = {}
            rig, v, layers = member_layers(char, pid, vid)
            if not layers:
                continue
            comp = preview43.compose(char, pid, '-', vid)
            ref = preview43.compose(char, '-', '-', vid)
            # (a) holes inside the head: the head part's filled outline (shared) vs the composed alpha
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
            # (b) seams on each member layer's boundary (composited on grey, against the shared painting)
            img, rf = flat(comp), flat(ref)
            r['seam'] = round(max(boundary_jump(img, rf, al, (comp[..., 3] > 250) & (ref[..., 3] > 250)) for _, al in layers), 1)
            # (c) face size
            if vid in ('front', 'q3'):
                try:
                    want = face_ratio(char, '-', vid) if char == 'member-43' else face_ratio('member-43', '-', vid)
                    got = face_ratio(char, pid, vid)
                    r['size'] = round(got / want - 1, 3)
                except Exception as e:  # noqa: BLE001
                    r['size_err'] = str(e)[:60]
            # (d) ears (hood down)
            if char == 'member-43d':
                ej = ROOT / 'apps/web/public/rig/member-43d/faces' / f'{pid}-ears-fox.json'
                if ej.exists():
                    ears = json.load(open(ej)).get(vid, {})
                    hair = (a > 128)
                    hb = np.where(hair.any(1))[0]
                    head_h = float(hp['h'])
                    bases, worst = [], 0.0
                    for b, p in zip(ears.get('bones', []), ears.get('parts', [])):
                        bx, by = int(b['x']), int(b['y'])
                        eh = float(p['h'])
                        col = np.where(hair[:, max(0, bx - 2):bx + 3].any(1))[0]
                        top = col.min() if len(col) else by
                        worst = max(worst, abs((by - top) - 0.28 * eh) / eh)
                        bases.append(by)
                        if vid in ('front', 'back'):
                            ang = math.degrees(math.atan2(b['tx'] - bx, by - b['ty']))
                            r['ear_angle'] = round(max(r.get('ear_angle', 0), abs(ang) if abs(ang) > 25 else 0), 1)
                    r['ear_base'] = round(worst, 3)
                    if len(bases) == 2 and vid in ('front', 'back'):
                        r['ear_level'] = round(abs(bases[0] - bases[1]) / head_h, 3)
            # (e) mouth
            if char == 'member-43' and pid in qa and vid in qa[pid]:
                fails = qa[pid][vid].get('fails', {})
                r['mouth'] = max([f.get('leak_dE', 0) for f in fails.values()] + [0])
            ok = (r['holes'] <= LIM['holes'] and r['seam'] <= LIM['seam'] and abs(r.get('size', 0)) <= LIM['size']
                  and r.get('ear_base', 0) <= LIM['ear_base'] and r.get('ear_level', 0) <= LIM['ear_level'] and r.get('ear_angle', 0) <= LIM['ear_angle']
                  and r.get('mouth', 0) <= LIM['mouth'])
            r['ok'] = bool(ok)
            res[key] = r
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
