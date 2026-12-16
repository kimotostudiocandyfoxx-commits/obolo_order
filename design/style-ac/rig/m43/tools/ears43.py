"""Member look 4.3, round 2 (client 2026-12-14: 「フードを下ろした時の耳が不自然、耳以外のパーツがくっついている」):
the hood-down ears made PER MEMBER, at ¥0.

  python3 ears43.py <pid> [...]   → apps/web/public/rig/member-43d/faces/<pid>-ears-<kind>.json + its ear pictures

  - ear only: the ear sheet's pixels outside the shared head (no cap / base patch, no stray bits: only the two biggest
    pieces in the head's upper half)
  - tinted to the member's own hair colour (the ear's light and shade kept, the inner ear a softer pink-tinted hair tone)
  - seated INTO the member's hair: each ear's base is moved onto the member's hair outline at that point and sunk a
    fifth of its height into it; the ears are drawn BEHIND the head (z 4.8), so the hair's own strands cover the base
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
_argv = sys.argv
sys.argv = ['cut43', 'down']
import cut43  # noqa: E402
sys.argv = _argv

RIG = cut43.ROOT / 'apps/web/public/rig/member-43d'
VIEWS = ['front', 'q3', 'side', 'back']


def rgba(p):
    return cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)


def hair_colour(head):
    """the member's hair: the head picture's upper band (above the face), its median colour"""
    a = head[..., 3] > 200
    ys = np.where(a.any(1))[0]
    if not len(ys):
        return np.array([60, 40, 30], np.float32)
    top, bot = ys.min(), ys.max()
    band = a.copy()
    band[int(top + (bot - top) * 0.22):] = False
    px = head[band][:, :3].astype(np.float32)
    lum = px.mean(1)
    px = px[(lum > np.percentile(lum, 10)) & (lum < np.percentile(lum, 90))]
    return np.median(px, 0) if len(px) else np.array([60, 40, 30], np.float32)


def tint(ear, hair):
    """keep the ear's light and shade, take the hair's colour; the light inner ear keeps a little warmth"""
    rgb = ear[..., :3].astype(np.float32)
    lum = rgb.mean(2, keepdims=True)
    ref = max(1.0, float(np.median(lum[ear[..., 3] > 128])))
    k = lum / ref
    out = np.clip(hair[None, None, :] * k, 0, 255)
    # the inner ear (pinkish, lighter than the rim): a soft pink-tinted hair tone
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    core = cv2.erode((ear[..., 3] > 128).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    inner = ((r - g) > 40) & (lum[..., 0] > ref * 1.1) & core
    pink = np.clip(out * 0.55 + np.array([236, 170, 170], np.float32) * 0.45 * k, 0, 255)
    out = np.where(inner[..., None], pink, out)
    return np.dstack([out.astype(np.uint8), ear[..., 3]])


def main(pids):
    master = cut43.load(cut43.MASTER)
    segs = cut43.columns(master[..., 3], 4)
    sheets = {k: cut43.load(k) for k in [cut43.MASTER, cut43.NOARMS] + [f'{cut43.EARP}{e}' for e in cut43.EARS]}
    tops = [cut43.bbox(s[..., 3])[1] for s in sheets.values() if s is not None]
    y_top = max(0, min(tops) - 12)
    y_bot = min(1024, cut43.bbox(master[..., 3])[3] + 8)
    rig = json.load(open(RIG / 'rig.json'))
    for pid in pids:
        for e in cut43.EARS:
            out = {}
            for vi, vid in enumerate(VIEWS):
                v = rig['views'][vid]
                hp = next(p for p in v['parts'] if p['id'] == 'hood')
                hpath = RIG / 'faces' / f'{pid}-{vid}-hood.webp'
                if not hpath.exists():
                    continue
                head = rgba(hpath)
                # the member's head in view px
                Hh = np.zeros((v['h'], v['w'], 4), np.uint8)
                Hh[hp['y']:hp['y'] + head.shape[0], hp['x']:hp['x'] + head.shape[1]] = head[:v['h'] - hp['y'], :v['w'] - hp['x']]
                hair = hair_colour(head)
                x0 = max(0, segs[vi][0] - 30)
                x1 = min(1536, segs[vi][1] + 30)
                crop = lambda s: cut43.up(s[y_top:y_bot, x0:x1])
                M = crop(master)
                a = M[..., 3]
                E = crop(sheets[f'{cut43.EARP}{e}'])
                ea = E[..., 3].astype(np.float32) / 255
                hb = cut43.bbox(a)
                head_top = hb[1]
                neck = next((b['y'] for b in v['bones'] if b['id'] == 'head'), int(head_top + (hb[3] - head_top) * 0.2))
                ear = ((ea > 0.45) & (a < 90)).astype(np.uint8)
                ear[int(head_top + (neck - head_top) * 0.55):] = 0  # only the head's upper half: no stray robe bits
                # round 4 (「耳以外がくっついている」): thin arcs (the hood brim's outline beyond the head) are not ears —
                # a wide opening drops anything thinner than ~a tenth of an ear, the ears themselves stay whole
                ear = cv2.morphologyEx(ear, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
                ear = cv2.dilate(ear, np.ones((3, 3), np.uint8)) & ((ea > 0.45) & (a < 90)).astype(np.uint8)
                n, lab, st, _ = cv2.connectedComponentsWithStats(ear)
                comps = sorted([i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 60], key=lambda i: -st[i, cv2.CC_STAT_AREA])[:2]
                bones, parts = [], []
                ha = Hh[..., 3] > 128
                def xr(mask, lim):
                    rows = mask[:lim]
                    cols = np.where(rows.any(0))[0]
                    return (int(cols.min()), int(cols.max())) if len(cols) else (0, mask.shape[1])
                lim_ = int(head_top + (neck - head_top) * 0.75)
                shx0, shx1 = xr(a > 128, lim_)
                mhx0, mhx1 = xr(ha, lim_)
                for i in sorted(comps, key=lambda i: st[i, cv2.CC_STAT_LEFT]):
                    m = (lab == i).astype(np.uint8)
                    ys, xs = np.where(m > 0)
                    eh = ys.max() - ys.min() + 1
                    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
                    ys, xs = np.where(m > 0)
                    base_x = int(xs[ys > ys.max() - 10].mean())
                    base_y = int(ys.max())
                    side = 'r' if base_x < v['cx'] else 'l'
                    if any(b_['id'] == f'ear_{side}' for b_ in bones):
                        side = 'l' if side == 'r' else 'r'
                    # round 3 (「耳の位置・角度・大きさがずれている」): the ear keeps its place RELATIVE to the head — its base at
                    # the same fraction across the member's head as across the shared head, scaled by the member's head
                    # width over the shared one — then sunk onto the member's own hair outline there
                    sh_w, mh_w = max(1, shx1 - shx0), max(1, mhx1 - mhx0)
                    sc = float(np.clip(mh_w / sh_w, 0.85, 1.25))
                    mbx = int(round(mhx0 + (base_x - shx0) / sh_w * mh_w))
                    col = ha[:, max(0, mbx - 3):mbx + 4].any(1)
                    hy = np.where(col)[0]
                    target = (int(hy.min()) if len(hy) else base_y) + int(eh * sc * 0.28)
                    piece = np.zeros_like(E)
                    piece[..., :3] = E[..., :3]
                    piece[..., 3] = (cut43.feather(m, 1.0) * ea * 255).astype(np.uint8)
                    piece = tint(piece, hair)
                    b = cut43.bbox(piece[..., 3], 20)
                    if b is None:
                        continue
                    name = f'faces/{pid}-ears-{e}-{vid}-{side}.webp'
                    cut43.save(piece, RIG / name, b)
                    top_y = int(ys.min())
                    tip_x = float(xs[ys < top_y + 10].mean())
                    px = mbx - (base_x - b[0]) * sc
                    py = target - (base_y - b[1]) * sc
                    bones.append(dict(id=f'ear_{side}', parent='head', x=mbx, y=target, tx=round(mbx + (tip_x - base_x) * sc, 1), ty=round(target - (base_y - top_y) * sc, 1)))
                    parts.append(dict(id=f'ear_{side}', src=name, x=int(round(px)), y=int(round(py)), w=int(round((b[2] - b[0]) * sc)), h=int(round((b[3] - b[1]) * sc)), z=4.8, bones=[f'ear_{side}'], grid=[3, 4]))
                if vid in ('front', 'back') and len(bones) == 2:
                    # round 3: the two ears level with each other (an asymmetric hairline must not tilt the pair)
                    ty_ = int(round((bones[0]['y'] + bones[1]['y']) / 2))
                    for b_, p_ in zip(bones, parts):
                        d_ = ty_ - b_['y']
                        b_['y'] += d_
                        b_['ty'] += d_
                        p_['y'] += d_
                out[vid] = dict(bones=bones, parts=parts, hair=[int(c) for c in hair])
            json.dump(out, open(RIG / 'faces' / f'{pid}-ears-{e}.json', 'w'), separators=(',', ':'))
            print(pid, e, {k: len(v['parts']) for k, v in out.items()})


if __name__ == '__main__':
    main(sys.argv[1:])
