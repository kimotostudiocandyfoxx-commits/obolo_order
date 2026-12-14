"""Member look 4.3, round 2 (client 2026-12-14: the painted poses must carry the member's face), at ¥0.

  python3 poses43.py window          → each pose view (fly sit point walk1-4 wave reach) gets a `face` part (the painted
                                       face window, cut from its own picture) in member-43/rig.json, where landmarks
                                       find a face; writes src/fit-pose-<view>.json
  python3 poses43.py paste <id> ...  → faces/<id>-<pose>.webp: the member's front (or 3/4, mirrored when the pose
                                       looks the other way) face carried onto the pose's face by the eyes and the mouth
                                       (an affine fit), feathered into the pose's own face window
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import facefit  # noqa: E402
import faces43  # noqa: E402

RIG = faces43.RIG
SRC = faces43.SRC
POSES = ['fly', 'sit', 'point', 'walk1', 'walk2', 'walk3', 'walk4', 'wave', 'reach']


def rgba(p):
    return faces43.rgba(p)


def anchors(g):
    e0, e1 = g['eyes']
    c = lambda e: np.mean(np.array(e['up'] + e['lo'], np.float32), 0)
    m = (np.array(g['corners'][0], np.float32) + np.array(g['corners'][1], np.float32)) / 2
    return np.array([c(e0), c(e1), m], np.float32)


def window():
    rig = json.load(open(RIG / 'rig.json'))
    found = {}
    for vid in POSES:
        v = rig['views'].get(vid)
        if not v:
            continue
        allp = next(p for p in v['parts'] if p['id'] == 'all')
        im = rgba(RIG / allp['src'])
        can = np.zeros((v['h'], v['w'], 4), np.uint8)
        can[allp['y']:allp['y'] + im.shape[0], allp['x']:allp['x'] + im.shape[1]] = im
        rgb = can[..., :3].copy()
        rgb[can[..., 3] < 30] = 40
        a = can[..., 3]
        ys, xs = np.where(a > 40)
        top = ys.min()
        hh = int((ys.max() - top) * 0.42)
        # the head's own columns (a stretched arm must not widen the search box)
        hc = np.where((a[top:top + int(hh * 0.45)] > 40).any(0))[0]
        hx0, hx1 = int(hc.min()), int(hc.max())
        pad_ = int((hx1 - hx0) * 0.35)
        xs = np.array([max(0, hx0 - pad_), min(a.shape[1] - 1, hx1 + pad_)])
        # the head: the topmost part of the figure (a pose may be wide: search the whole width in the top band)
        g = None
        tries = [(rgb, k) for k in (3.0, 2.0, 4.0, 1.5, 5.0)] + [(cv2.GaussianBlur(rgb, (0, 0), 1.2), k) for k in (2.0, 3.0, 4.0)]
        for rgb_, k in tries:
            rgb = rgb_
            try:
                g = facefit.measure_in(rgb, (xs.min(), top, xs.max(), top + hh), k)
                break
            except ValueError as e:
                g = None
                err = str(e)
                if True:  # any miss: MediaPipe alone (YuNet often misses a small painted face)
                    # the witnesses disagree (a small or turned painted face): MediaPipe alone
                    x0_, y0_ = int(xs.min()), int(top)
                    big = cv2.resize(rgb[y0_:top + hh, x0_:int(xs.max())], None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
                    try:
                        g = facefit._map(facefit.measure(big, trust=True), k, x0_, y0_)
                        break
                    except ValueError as e2:
                        err = str(e2)
        if not g:
            print(vid, 'no face:', err)
            continue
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
        b = faces43_bbox(part[..., 3])
        out = RIG / vid / 'face.webp'
        cv2.imwrite(str(out), cv2.cvtColor(part[b[1]:b[3], b[0]:b[2]], cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        v['parts'] = [p for p in v['parts'] if p['id'] != 'face'] + [dict(id='face', src=f'{vid}/face.webp', x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1], z=2, grid=[2, 2], bones=['root', 'body'], face=True)]
        an = anchors(g)
        # a plain face block (no fitted states on a pose: blinks only, simple quads)
        v['face'] = dict(eyes=[an[0].tolist(), an[1].tolist()], eyeW=float(np.linalg.norm(np.array(g['eyes'][0]['up'][-1]) - np.array(g['eyes'][0]['up'][0]))),
                         mouth=an[2].tolist(), mouthW=float(np.linalg.norm(np.array(g['corners'][1]) - np.array(g['corners'][0]))),
                         skin=[int(c) for c in g['colours']['skin']], bone='body', box=list(b))
        json.dump({'anchors': an.tolist(), 'fw': g['fw'], 'box': list(b)}, open(SRC / f'fit-pose-{vid}.json', 'w'))
        found[vid] = round(float(g['fw']), 1)
    json.dump(rig, open(RIG / 'rig.json', 'w'), separators=(',', ':'))
    print('pose faces', found)


def faces43_bbox(a, thr=8):
    ys, xs = np.where(a > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def member_head(rig, pid, vid):
    """the member's head as the app shows it in a standing view (hood + their face), RGBA, view px"""
    v = rig['views'][vid]
    head = faces43.view_image(rig, vid)
    fp = next(p for p in v['parts'] if p['id'] == 'face')
    part = rgba(RIG / 'faces' / f'{pid}-{vid}.webp')
    a = part[..., 3:].astype(np.float32) / 255
    X0, Y0 = fp['x'], fp['y']
    h, w = part.shape[:2]
    reg = head[Y0:Y0 + h, X0:X0 + w].astype(np.float32)
    reg[..., :3] = reg[..., :3] * (1 - a) + part[..., :3] * a
    head[Y0:Y0 + h, X0:X0 + w] = reg.astype(np.uint8)
    return head


def paste(pid):
    rig = json.load(open(RIG / 'rig.json'))
    srcs = {}
    for vid in ('front', 'q3'):
        fit = json.load(open(SRC / f'fit-{vid}.json'))
        srcs[vid] = (member_head(rig, pid, vid), anchors(fit), fit['fw'])
    done = []
    for vid in POSES:
        fj = SRC / f'fit-pose-{vid}.json'
        v = rig['views'].get(vid)
        if not fj.exists() or not v or not any(p['id'] == 'face' for p in v['parts']):
            continue
        f = json.load(open(fj))
        dst = np.array(f['anchors'], np.float32)
        # turned? the eyes' midpoint off the mouth's x by a fair share of the eye gap → the 3/4 face
        gap = float(np.linalg.norm(dst[1] - dst[0]))
        turn = (dst[2][0] - (dst[0][0] + dst[1][0]) / 2) / max(1.0, gap)
        # the walk frames are painted three-quarter (cut43): always the 3/4 face there
        use = 'q3' if vid.startswith('walk') or abs(turn) > 0.12 or gap / f['fw'] < 0.34 else 'front'
        img, src, _ = srcs[use]
        src = src.copy()
        if use == 'q3':
            sturn = (src[2][0] - (src[0][0] + src[1][0]) / 2)
            if np.sign(sturn) != np.sign(dst[2][0] - (dst[0][0] + dst[1][0]) / 2):
                img = img[:, ::-1].copy()
                src[:, 0] = img.shape[1] - 1 - src[:, 0]
                src = src[[1, 0, 2]]
        M = cv2.getAffineTransform(src, dst)
        warped = cv2.warpAffine(img, M, (v['w'], v['h']), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0))
        fp = next(p for p in v['parts'] if p['id'] == 'face')
        win = rgba(RIG / fp['src'])
        b = (fp['x'], fp['y'], fp['x'] + fp['w'], fp['y'] + fp['h'])
        crop = warped[b[1]:b[3], b[0]:b[2]].copy()
        crop[..., 3] = np.minimum(crop[..., 3], win[..., 3])
        cv2.imwrite(str(RIG / 'faces' / f'{pid}-{vid}.webp'), cv2.cvtColor(crop, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        done.append(f'{vid}:{use}')
    print(pid, done)


if __name__ == '__main__':
    if sys.argv[1] == 'window':
        window()
    elif sys.argv[1] == 'paste':
        for pid in sys.argv[2:]:
            paste(pid)
