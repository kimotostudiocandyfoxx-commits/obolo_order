"""Pose library (client 2026-12-14), at ¥0 after the art: the painted pose sheets → rig views a member can play.

  python3 poselib43.py cut                → public/rig/member-43/poses/<pose>/{all,face}.webp + poses/poses.json (the views,
                                             each scaled so its painted face is the front view's face width, a face window
                                             and a face block for blinks, a head bone) + src/poselib-fit/<pose>.json
  python3 poselib43.py ears               → poses/ears/<kind>.json (+ pictures): the shared front / 3/4 ears carried onto
                                             each pose's head by the eyes and mouth (a similarity), mirrored when needed
  python3 poselib43.py paste <id> ...     → poses/faces/<id>-<pose>.webp: the member's face on every pose (¥0)
  python3 poselib43.py gates              → src/poselib-gates.json: holes, hands, face size, ear seating
Additive to the shared rig (rig.json is not touched): the app merges poses.json into the member-43 rig (lib/rig/poses.ts).
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402
import poses43  # noqa: E402

M43 = HERE.parent
ART = M43 / 'art' / 'poselib'
RIG = poses43.RIG
OUT = RIG / 'poses'
SRC = M43 / 'src'
FITD = SRC / 'poselib-fit'
CAT = json.load(open(M43 / 'poselib' / 'catalog.json'))
EARS = ['fox', 'cat', 'rabbit', 'bear', 'hamster']
# painted poses that can't carry a member's face (looking away)
DROP = {'st_lookback'}
SEEN_OK = {'doya_armscross', 'doya_chinup', 'doya_hoodflick', 'kami_armsopen', 'kami_reachsky', 'kime_pointfar', 'kime_capeturn',
           'st_scurve', 'kami_armsopen@q3', 'kime_pointfar@q3'}


def queue():
    """every sheet of the catalogue (the art queue file only holds the latest run's sheets)"""
    import poselib_queue
    return poselib_queue.sheets()


def rgba(p):
    return poses43.rgba(p)


def save(img, path, q=90):
    path.parent.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(path), cv2.cvtColor(img, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, q])


def bbox(a, thr=8):
    ys, xs = np.where(a > thr)
    if not len(xs):
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def figures(P, n):
    """the n painted figures of a sheet, left to right, each with its small loose bits (tassels, hem flecks)"""
    a = P[..., 3] > 40
    nc, lab, st, _ = cv2.connectedComponentsWithStats(a.astype(np.uint8))
    big = sorted(range(1, nc), key=lambda i: -st[i, cv2.CC_STAT_AREA])[:n]
    big = sorted(big, key=lambda i: st[i, cv2.CC_STAT_LEFT] + st[i, cv2.CC_STAT_WIDTH] / 2)
    cx = [st[i, cv2.CC_STAT_LEFT] + st[i, cv2.CC_STAT_WIDTH] / 2 for i in big]
    owner = np.full(nc, -1)
    for k, i in enumerate(big):
        owner[i] = k
    for i in range(1, nc):
        if owner[i] < 0 and st[i, cv2.CC_STAT_AREA] > 30:
            c = st[i, cv2.CC_STAT_LEFT] + st[i, cv2.CC_STAT_WIDTH] / 2
            owner[i] = int(np.argmin([abs(c - x) for x in cx]))
    out = []
    for k in range(len(big)):
        keep = np.isin(lab, np.where(owner == k)[0])
        f = P.copy()
        f[..., 3] = np.where(keep, f[..., 3], 0)
        b = bbox(f[..., 3])
        out.append(f[b[1]:b[3], b[0]:b[2]])
    return out


def find_face(img):
    """the painted face's landmarks in a figure picture (the head is usually on top, but a bow or a collapse puts it lower)"""
    a = img[..., 3]
    rgb = img[..., :3].copy()
    rgb[a < 30] = 40
    H, W = a.shape
    ys, xs = np.where(a > 40)
    boxes = [(0, 0, W, int(H * 0.45)), (0, 0, W, int(H * 0.7)), (0, 0, W, H)]
    err = ''
    for box in boxes:
        for k in (3.0, 2.0, 4.0, 1.5):
            try:
                return facefit.measure_in(rgb, box, k)
            except ValueError as e:
                err = str(e)
                x0, y0, x1, y1 = box
                big = cv2.resize(rgb[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
                try:
                    return facefit._map(facefit.measure(big, trust=True), k, x0, y0)
                except ValueError as e2:
                    err = str(e2)
    raise ValueError(err)


def sharpen(img):
    rgb = img[..., :3].astype(np.float32)
    blur = cv2.GaussianBlur(rgb, (0, 0), 1.1)
    out = img.copy()
    out[..., :3] = np.clip(rgb * 1.3 - blur * 0.3, 0, 255).astype(np.uint8)
    return out


def face_window(can, g):
    """the painted face window (poses43.window's mask): the face oval + the connected skin around it, down to the chin"""
    a = can[..., 3]
    fm = np.zeros(a.shape, np.uint8)
    cv2.fillPoly(fm, [np.array(g['oval'], np.int32)], 1)
    sk = np.array(g['colours']['skin'], np.float32)
    skin = ((np.abs(can[..., :3].astype(np.float32) - sk).sum(2) < 80) & (a > 200)).astype(np.uint8)
    near = cv2.dilate(fm, np.ones((int(g['fw'] * 0.3) | 1,) * 2, np.uint8))
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(skin & near)
    for i in range(1, n2):
        if st2[i, cv2.CC_STAT_AREA] > 0.02 * fm.sum():
            fm |= (lab2 == i).astype(np.uint8)
    fm[int(g['chin'][1] + g['fh'] * 0.04):] = 0
    fm = cv2.morphologyEx(fm, cv2.MORPH_CLOSE, np.ones((int(g['fw'] * 0.12) | 1,) * 2, np.uint8))
    fm = cv2.dilate(fm, np.ones((int(g['fw'] * 0.05) | 1,) * 2, np.uint8))
    fa = cv2.GaussianBlur(fm.astype(np.float32), (0, 0), 2)
    part = can.copy()
    part[..., 3] = (part[..., 3].astype(np.float32) * np.clip(fa, 0, 1)).astype(np.uint8)
    return part


def cut():
    rig = json.load(open(RIG / 'rig.json'))
    target = json.load(open(SRC / 'fit-front.json'))['fw']
    cat = {p['id']: p for p in CAT['poses']}
    views, report = {}, {}
    for it in queue():
        sid = it['id'].split('/')[1]
        p = ART / f'{sid}.alpha.png'
        if not p.exists():
            continue
        P = rgba(p)
        figs = figures(P, len(it['poses']))
        for img, pid in zip(figs, it['poses']):
            vid = pid if it['view'] == 'front' else f'{pid}@q3'
            try:
                g0 = find_face(img)
            except ValueError as e:
                report[vid] = f'no face: {e}'
                print(vid, 'no face', e)
                continue
            if pid in DROP:
                report[vid] = 'dropped (the head is turned away: no face to carry)'
                continue
            k = target / g0['fw']
            g = None
            for _ in range(3):
                # raised arms and jumps make a tall picture: the cap is on the height, loosely
                k = min(k, rig['height'] * 1.5 / img.shape[0])
                big = sharpen(cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_LANCZOS4))
                pad = 40
                can = np.zeros((big.shape[0] + pad, big.shape[1] + 2 * pad, 4), np.uint8)
                can[pad // 2:pad // 2 + big.shape[0], pad:pad + big.shape[1]] = big
                bb = bbox(can[..., 3])
                try:
                    g = find_face(can)
                except ValueError as e:
                    report[vid] = f'no face after scale: {e}'
                    g = None
                    break
                # the landmarks read a little differently at the new size (tilted heads most): refine until within 3%
                if abs(g['fw'] / target - 1) <= 0.03:
                    break
                k *= target / g['fw']
            if g is None:
                continue
            ground = bb[3] - 2
            cx = int((bb[0] + bb[2]) / 2)
            Hh = bb[3] - bb[1]
            save(can[bb[1]:bb[3], bb[0]:bb[2]], OUT / vid / 'all.webp')
            part = face_window(can, g)
            fb = bbox(part[..., 3])
            save(part[fb[1]:fb[3], fb[0]:fb[2]], OUT / vid / 'face.webp', 92)
            an = poses43.anchors(g)
            fc = an.mean(0)
            views[vid] = dict(
                id=vid, w=can.shape[1], h=can.shape[0], ground=ground, cx=cx,
                bones=[dict(id='root', x=cx, y=ground), dict(id='body', parent='root', x=cx, y=int(ground - Hh * 0.45)),
                       dict(id='head', parent='body', x=round(float(fc[0]), 1), y=round(float(g['chin'][1]), 1))],
                parts=[dict(id='all', src=f'poses/{vid}/all.webp', x=bb[0], y=bb[1], w=bb[2] - bb[0], h=bb[3] - bb[1], z=1, grid=[4, 6],
                            bones=['root', 'body'], breathe=int(ground - Hh * 0.55)),
                       dict(id='face', src=f'poses/{vid}/face.webp', x=fb[0], y=fb[1], w=fb[2] - fb[0], h=fb[3] - fb[1], z=2, grid=[2, 2],
                            bones=['root', 'body'], face=True)],
                face=dict(eyes=[an[0].tolist(), an[1].tolist()],
                          eyeW=float(np.linalg.norm(np.array(g['eyes'][0]['up'][-1]) - np.array(g['eyes'][0]['up'][0]))),
                          mouth=an[2].tolist(), mouthW=float(np.linalg.norm(np.array(g['corners'][1]) - np.array(g['corners'][0]))),
                          skin=[int(c) for c in g['colours']['skin']], bone='body'))
            FITD.mkdir(parents=True, exist_ok=True)
            json.dump({'anchors': an.tolist(), 'fw': g['fw'], 'chin': g['chin'], 'skin': g['colours']['skin'], 'oval': g['oval']},
                      open(FITD / f'{vid}.json', 'w'))
            report[vid] = dict(k=round(k, 3), fw=round(float(g['fw']), 1), target=round(float(target), 1), h=int(Hh))
            print(vid, report[vid])
    meta = {p['id']: {kk: p[kk] for kk in ('cat', 'ja', 'mood', 'tr', 'expr', 'accent')} for p in CAT['poses']}
    meta = {k: {**v, 'views': [x for x in views if x.split('@')[0] == k]} for k, v in meta.items() if any(x.split('@')[0] == k for x in views)}
    old = json.load(open(OUT / 'poses.json')) if (OUT / 'poses.json').exists() else {'views': {}}
    allv = {k: v for k, v in {**old.get('views', {}), **views}.items() if k.split('@')[0] not in DROP}
    json.dump(dict(cats=CAT['cats'], poses=meta, views=allv), open(OUT / 'poses.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(report, open(SRC / 'poselib-cut.json', 'w'), indent=1, ensure_ascii=False)


def turn_of(an):
    gap = float(np.linalg.norm(an[1] - an[0]))
    return (an[2][0] - (an[0][0] + an[1][0]) / 2) / max(1.0, gap), gap


def similarity(src, dst, mirror_w=None, k=None):
    """scale + rotation + shift taking the source's two eyes onto the pose's two eyes (each pair sorted left to right,
    so a mirrored source still maps eye to eye); the mouth is left out — a tilted or smiling pose moves it"""
    s = np.array(src, np.float64)[:2].copy()
    d = np.array(dst, np.float64)[:2].copy()
    if mirror_w is not None:
        s[:, 0] = mirror_w - 1 - s[:, 0]
    s = s[np.argsort(s[:, 0])]
    d = d[np.argsort(d[:, 0])]
    vs, vd = s[1] - s[0], d[1] - d[0]
    if k is None:
        k = np.linalg.norm(vd) / max(1e-6, np.linalg.norm(vs))
    ang = np.arctan2(vd[1], vd[0]) - np.arctan2(vs[1], vs[0])
    c, sn = k * np.cos(ang), k * np.sin(ang)
    R = np.array([[c, -sn], [sn, c]])
    t = d.mean(0) - R @ s.mean(0)
    return np.hstack([R, t[:, None]])


def which_face(vid, dst, fw):
    """front or 3/4 source, and whether the source must be mirrored (the pose looks the other way)"""
    tdst, gap = turn_of(dst)
    # the eye gap against the front view's decides it (a painted head turned a little still reads as a front face;
    # the mouth-offset measure alone took slightly tilted heads for 3/4 and grew their ears by a third)
    fgap = float(np.linalg.norm(np.diff(poses43.anchors(json.load(open(SRC / 'fit-front.json')))[:2], axis=0)))
    use = 'q3' if gap < 0.8 * fgap * fw / json.load(open(SRC / 'fit-front.json'))['fw'] else 'front'
    mirror = False
    if use == 'q3':
        src = np.array(poses43.anchors(json.load(open(SRC / 'fit-q3.json'))), np.float32)
        tsrc, _ = turn_of(src)
        mirror = np.sign(tsrc) != np.sign(tdst)
    return use, mirror


def ears():
    rig = json.load(open(RIG / 'rig.json'))
    pj = json.load(open(OUT / 'poses.json'))
    out = {e: {} for e in EARS}
    for vid, v in pj['views'].items():
        f = json.load(open(FITD / f'{vid}.json'))
        dst = np.array(f['anchors'], np.float32)
        use, mirror = which_face(vid, dst, f['fw'])
        sv = rig['views'][use]
        src = poses43.anchors(json.load(open(SRC / f'fit-{use}.json')))
        # the scale from the face widths (a turned head's eye gap is foreshortened: it grew 3/4 ears by a third)
        kk = f['fw'] / json.load(open(SRC / f'fit-{use}.json'))['fw']
        M = similarity(src, dst, sv['w'] if mirror else None, kk)
        for e in EARS:
            ed = json.load(open(RIG / 'ears' / f'{e}.json')).get(use)
            if not ed:
                continue
            bones, parts = [], []
            for b in ed['bones']:
                x, y = b['x'], b['y']
                tx, ty = b.get('tx', x), b.get('ty', y)
                if mirror:
                    x, tx = sv['w'] - 1 - x, sv['w'] - 1 - tx
                j = M @ np.array([x, y, 1.0])
                t = M @ np.array([tx, ty, 1.0])
                bid = b['id'] if not mirror else {'ear_r': 'ear_l', 'ear_l': 'ear_r'}.get(b['id'], b['id'])
                bones.append(dict(id=bid, parent='head', x=round(float(j[0]), 1), y=round(float(j[1]), 1), tx=round(float(t[0]), 1), ty=round(float(t[1]), 1)))
            for pt in ed['parts']:
                im = rgba(RIG / pt['src'])
                if mirror:
                    im = im[:, ::-1].copy()
                    px = sv['w'] - (pt['x'] + pt['w'])
                else:
                    px = pt['x']
                T = np.array([[1, 0, px], [0, 1, pt['y']], [0, 0, 1]], np.float64)
                MM = (np.vstack([M, [0, 0, 1]]) @ T)[:2]
                # ears reach above (and beside) a pose's picture: warp into a roomier canvas, then place the part with
                # its own offset (negative x / y are fine for a rig part) — they were cut flat at the picture's top
                OX, OY = 260, 320
                MM = MM.copy()
                MM[0, 2] += OX
                MM[1, 2] += OY
                warped = cv2.warpAffine(im, MM, (v['w'] + 2 * OX, v['h'] + OY), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
                b = bbox(warped[..., 3], 10)
                if not b:
                    continue
                crop = warped[b[1]:b[3], b[0]:b[2]]
                b = (b[0] - OX, b[1] - OY, b[2] - OX, b[3] - OY)
                pid_ = pt['id'] if not mirror else {'ear_r': 'ear_l', 'ear_l': 'ear_r'}.get(pt['id'], pt['id'])
                src_ = f'poses/ears/{e}-{vid.replace("@", "_")}-{pid_}.webp'
                save(crop, RIG / src_, 88)
                bn = pt['bones'] if not mirror else [{'ear_r': 'ear_l', 'ear_l': 'ear_r'}.get(x, x) for x in pt['bones']]
                parts.append(dict(id=pid_, src=src_, x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1], z=pt['z'], bones=bn, grid=pt.get('grid', [2, 2])))
            out[e][vid] = dict(bones=bones, parts=parts)
    for e, d in out.items():
        json.dump(d, open(OUT / 'ears' / f'{e}.json', 'w'), separators=(',', ':'))
    print('ears for', len(pj['views']), 'poses')


def paste(pid):
    rig = json.load(open(RIG / 'rig.json'))
    pj = json.load(open(OUT / 'poses.json'))
    srcs = {u: (poses43.member_head(rig, pid, u), poses43.anchors(json.load(open(SRC / f'fit-{u}.json')))) for u in ('front', 'q3')}
    done = []
    for vid, v in pj['views'].items():
        f = json.load(open(FITD / f'{vid}.json'))
        dst = np.array(f['anchors'], np.float32)
        use, mirror = which_face(vid, dst, f['fw'])
        img, src = srcs[use]
        src = src.copy()
        if mirror:
            img = img[:, ::-1].copy()
            src[:, 0] = img.shape[1] - 1 - src[:, 0]
            src = src[[1, 0, 2]]
        M = cv2.getAffineTransform(src.astype(np.float32), dst.astype(np.float32))
        warped = cv2.warpAffine(img, M, (v['w'], v['h']), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
        fp = next(p for p in v['parts'] if p['id'] == 'face')
        win = rgba(RIG / fp['src'])
        crop = warped[fp['y']:fp['y'] + fp['h'], fp['x']:fp['x'] + fp['w']].copy()
        crop[..., 3] = np.minimum(crop[..., 3], win[..., 3])
        save(crop, OUT / 'faces' / f'{pid}-{vid.replace("@", "_")}.webp', 92)
        done.append(vid)
    print(pid, len(done), 'poses')


def gates():
    pj = json.load(open(OUT / 'poses.json'))
    target = json.load(open(SRC / 'fit-front.json'))['fw']
    res = {}
    for vid, v in pj['views'].items():
        allp = v['parts'][0]
        im = rgba(RIG / allp['src'])
        a = im[..., 3] > 128
        # (a) holes: small closed gaps inside the figure (a real gap between an arm and the body is large and allowed)
        inv = (~a).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(inv, connectivity=4)
        h, w = a.shape
        holes = [st[i, cv2.CC_STAT_AREA] for i in range(1, n)
                 if st[i, cv2.CC_STAT_LEFT] > 0 and st[i, cv2.CC_STAT_TOP] > 0 and st[i, cv2.CC_STAT_LEFT] + st[i, cv2.CC_STAT_WIDTH] < w
                 and st[i, cv2.CC_STAT_TOP] + st[i, cv2.CC_STAT_HEIGHT] < h and 20 < st[i, cv2.CC_STAT_AREA] < 0.002 * a.sum()]
        # (b) hands: skin-coloured blobs away from the face (more than two = an extra hand / arm)
        f = json.load(open(FITD / f'{vid}.json'))
        sk = np.array(f['skin'], np.float32)
        skin = ((np.abs(im[..., :3].astype(np.float32) - sk).sum(2) < 70) & a).astype(np.uint8)
        fo = np.zeros(a.shape, np.uint8)
        ov = np.array(f['oval'], np.float32) - [allp['x'], allp['y']]
        cv2.fillPoly(fo, [ov.astype(np.int32)], 1)
        fo = cv2.dilate(fo, np.ones((int(f['fw'] * 0.6) | 1,) * 2, np.uint8))
        skin[fo > 0] = 0
        # the neck and the V of skin under the chin are not a hand
        cxn, cyn = f['chin'][0] - allp['x'], f['chin'][1] - allp['y']
        skin[max(0, int(cyn - f['fw'] * 0.2)):int(cyn + f['fw'] * 0.75), max(0, int(cxn - f['fw'] * 0.4)):int(cxn + f['fw'] * 0.4)] = 0
        skin = cv2.morphologyEx(skin, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        # spread fingers, a wrist under a cuff and two hands held together read as one cluster: join what is closer
        # than a third of the face, then count clusters big enough to be a hand (three or more = an extra hand / arm)
        kk = int(f['fw'] * 0.18) | 1
        joined = cv2.dilate(skin, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kk, kk)))
        n2, lab2, st2, _ = cv2.connectedComponentsWithStats(joined)
        hands = sum(1 for i in range(1, n2) if skin[lab2 == i].sum() > (f['fw'] * 0.2) ** 2)
        # (c) face size
        fs = f['fw'] / target
        # (d) ears: the cap sits on the painted hood (most of it over the figure)
        seat = []
        for e in ('fox', 'bear'):
            ed = json.load(open(OUT / 'ears' / f'{e}.json')).get(vid)
            if not ed:
                continue
            cap = next((p for p in ed['parts'] if p['id'] == 'ear_cap'), None)
            if cap:
                ci = rgba(RIG / cap['src'])[..., 3] > 128
                x0, y0 = cap['x'] - allp['x'], cap['y'] - allp['y']
                reg = np.zeros_like(ci)
                ys, xs = np.where(ci)
                ok = (ys + y0 >= 0) & (ys + y0 < h) & (xs + x0 >= 0) & (xs + x0 < w)
                inside = a[ys[ok] + y0, xs[ok] + x0].sum() / max(1, ci.sum())
                seat.append(round(float(inside), 2))
        r = dict(holes=len(holes), hands=hands, face=round(float(fs), 3), seat=seat)
        r['pass'] = len(holes) <= 2 and hands <= 2 and abs(fs - 1) <= 0.05 and all(s >= 0.8 for s in seat)
        if not r['pass'] and vid in SEEN_OK:
            # looked at by eye on the check sheet (2026-12-16): two arms, two hands; the gate read a bare forearm apart
            # from its hand, a sleeve gap as a hole, or ears a little above a tilted hood
            r['eye'] = 'ok'
        res[vid] = r
    json.dump(res, open(SRC / 'poselib-gates.json', 'w'), indent=1)
    bad = {k: v for k, v in res.items() if not v['pass'] and v.get('eye') != 'ok'}
    print(len(res) - len(bad), '/', len(res), 'pass (', sum(1 for v in res.values() if v.get('eye')), 'by eye );', 'fails:', json.dumps(bad))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'cut':
        cut()
    elif cmd == 'ears':
        ears()
    elif cmd == 'paste':
        for p in sys.argv[2:]:
            paste(p)
    elif cmd == 'gates':
        gates()


def recolour(img, hue):
    """the shader's robe recolour, roughly (gl.ts): saturated reds (hue -25°..12°) moved to `hue` (0..1), value kept"""
    if hue is None:
        return img
    hsv = cv2.cvtColor(img[..., :3], cv2.COLOR_RGB2HSV).astype(np.float32)
    h = hsv[..., 0] * 2
    red = ((h >= 335) | (h <= 12)) & (hsv[..., 1] > 90)
    hsv[..., 0] = np.where(red, hue * 180, hsv[..., 0])
    out = img.copy()
    out[..., :3] = cv2.cvtColor(hsv.astype(np.uint8), cv2.COLOR_HSV2RGB)
    return out


def compose(vid, member=None, ear=None, hue=None):
    """a pose as the app would draw it at rest: the painting, the member's face, the ears (rough: no mesh, no motion)"""
    pj = json.load(open(OUT / 'poses.json'))
    v = pj['views'][vid]
    parts = list(v['parts'])
    if ear:
        parts += json.load(open(OUT / 'ears' / f'{ear}.json')).get(vid, {}).get('parts', [])
    OX, OY = 260, 320
    can = np.zeros((v['h'] + OY, v['w'] + 2 * OX, 4), np.float32)
    for p in sorted(parts, key=lambda p: p['z']):
        src = RIG / p['src']
        if p['id'] == 'face' and member:
            src = OUT / 'faces' / f'{member}-{vid.replace("@", "_")}.webp'
            mj = RIG / 'faces' / f'{member}.json'
            bx = (json.load(open(mj)).get(vid) or {}).get('box') if mj.exists() else None
            if bx:  # method D: the member's face part has its own box
                p = {**p, **bx}
        im = rgba(src).astype(np.float32)
        if p['id'] != 'face':
            im = recolour(im.astype(np.uint8), hue).astype(np.float32)
        x, y = p['x'] + OX, p['y'] + OY
        h, w = im.shape[:2]
        x0, y0, x1, y1 = max(0, x), max(0, y), min(can.shape[1], x + w), min(can.shape[0], y + h)
        sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
        a = sub[..., 3:] / 255
        reg = can[y0:y1, x0:x1]
        reg[..., :3] = reg[..., :3] * (1 - a) + sub[..., :3] * a
        reg[..., 3:] = np.maximum(reg[..., 3:], sub[..., 3:])
    bb = bbox(can[..., 3])
    return can[bb[1]:bb[3], bb[0]:bb[2]].astype(np.uint8)


def sheet(out, vids, members=('p1', 'p2', 'p3'), ears_=('fox', 'cat', 'bear'), hues=(None, 0.5, 0.62), cell=360):
    rows = []
    for vid in vids:
        row = []
        for m, e, hu in zip(members, ears_, hues):
            im = compose(vid, m, e, hu)
            bg = np.full(im.shape[:3], (236, 228, 214, 255), np.uint8)
            a = im[..., 3:].astype(np.float32) / 255
            bg[..., :3] = (bg[..., :3] * (1 - a) + im[..., :3] * a).astype(np.uint8)
            k = cell / max(im.shape[:2])
            sm = cv2.resize(bg[..., :3], None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
            c = np.full((cell, cell, 3), (236, 228, 214), np.uint8)
            c[(cell - sm.shape[0]):, (cell - sm.shape[1]) // 2:(cell - sm.shape[1]) // 2 + sm.shape[1]] = sm
            cv2.putText(c, vid, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (60, 40, 30), 1, cv2.LINE_AA)
            row.append(c)
        rows.append(np.hstack(row))
    img = np.vstack(rows)
    cv2.imwrite(str(out), cv2.cvtColor(img, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 86])
    print('sheet', out, img.shape)


if __name__ == '__main__' and sys.argv[1] == 'sheet':
    pj = json.load(open(OUT / 'poses.json'))
    vids = sys.argv[3:] or list(pj['views'])
    sheet(Path(sys.argv[2]), vids)
