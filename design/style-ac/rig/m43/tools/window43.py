"""Member look 4.3 round 5 — the face window grown up to the hood's rim.

cut43's window was clipped by a straight line 2.6 face-heights above the chin, measured with a half-size face height: the
window stopped at the brow, and above it the SHARED face's forehead showed as a pale band across every member's brow.
This grows the existing window (public/rig/member-43/<view>/face.webp) upward over everything inside the hood opening
that is not the hood's cloth or trim, from the hood part's own pixels, and rewrites the part's box in rig.json.

  python3 window43.py            (front and q3)
"""
import json
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[5]
RIG = ROOT / 'apps/web/public/rig/member-43'


def rgba(p):
    return cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)


def main():
    rig = json.load(open(RIG / 'rig.json'))
    for vid in ['front', 'q3']:
        v = rig['views'][vid]
        fp = next(p for p in v['parts'] if p['id'] == 'face')
        hp = next(p for p in v['parts'] if p['id'] == 'hood')
        H, W = v['h'], v['w']
        M = np.zeros((H, W, 4), np.uint8)
        hood = rgba(RIG / hp['src'])
        M[hp['y']:hp['y'] + hood.shape[0], hp['x']:hp['x'] + hood.shape[1]] = hood
        old = np.zeros((H, W), np.float32)
        f = rgba(RIG / fp['src'])
        old[fp['y']:fp['y'] + f.shape[0], fp['x']:fp['x'] + f.shape[1]] = f[..., 3] / 255.0
        rgbf = M[..., :3].astype(np.float32)
        r_, g_, b_ = rgbf[..., 0], rgbf[..., 1], rgbf[..., 2]
        a = M[..., 3]
        # the hood's cloth: its red, and its cream trim — cream only where it is NOT skin (skin is warmer: r - b large)
        red = (r_ > 85) & (r_ > g_ * 1.45) & (r_ > b_ * 1.45)
        cream = (r_ > 175) & (g_ > 150) & (b_ > 140) & ((r_ - b_) < 62)
        # the shared face's own skin is never cloth (its warm light tone passes the red test)
        fit = json.load(open(Path(__file__).resolve().parent.parent / 'src' / f'fit-{vid}.json'))
        sk = np.array(fit['colours']['skin'], np.float32)
        skin = np.abs(rgbf - sk).sum(2) < 110
        hsv = cv2.cvtColor(M[..., :3], cv2.COLOR_RGB2HSV)
        red = red & ((hsv[..., 0] <= 7) | (hsv[..., 0] >= 172)) & (hsv[..., 1] > 150)
        cloth = ((red | cream) & ~skin).astype(np.uint8)
        cloth = cv2.morphologyEx(cloth, cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
        opening = ((cloth == 0) & (a > 200)).astype(np.uint8)
        lim = fp['y'] + int(fp['h'] * 0.45)
        opening[lim:] = 0
        opening = cv2.morphologyEx(opening, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
        seed = cv2.dilate((old > 0.5).astype(np.uint8), np.ones((7, 7), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(opening)
        touch = set(np.unique(lab[(seed > 0) & (opening > 0)])) - {0}
        grow = np.isin(lab, list(touch)).astype(np.uint8)
        fm = ((old > 0.5).astype(np.uint8) | grow)
        fm = cv2.morphologyEx(fm, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
        cs, _ = cv2.findContours(fm, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        solid = np.zeros_like(fm)
        cv2.drawContours(solid, cs, -1, 1, -1)
        new_a = np.maximum(old, cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 2) * (solid | cv2.dilate(grow, np.ones((5, 5), np.uint8))))
        # below the old window's top the old alpha (its chin fade) stays as it was
        rows = np.arange(H)[:, None]
        new_a = np.where(rows > lim + 6, old, new_a)
        out = M.copy()
        # the old part's own pixels where it had them (it may differ from the hood by a re-cut), else the hood's
        out[fp['y']:fp['y'] + f.shape[0], fp['x']:fp['x'] + f.shape[1], :3] = np.where(f[..., 3:] > 0, f[..., :3], out[fp['y']:fp['y'] + f.shape[0], fp['x']:fp['x'] + f.shape[1], :3])
        out[..., 3] = (np.clip(new_a, 0, 1) * 255).astype(np.uint8)
        ys, xs = np.where(out[..., 3] > 8)
        x0, y0, x1, y1 = int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1
        cv2.imwrite(str(RIG / fp['src']), cv2.cvtColor(out[y0:y1, x0:x1], cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 92])
        print(vid, 'face window', (fp['x'], fp['y'], fp['w'], fp['h']), '->', (x0, y0, x1 - x0, y1 - y0), 'grown px', int(grow.sum()))
        fp.update(x=x0, y=y0, w=x1 - x0, h=y1 - y0)
    json.dump(rig, open(RIG / 'rig.json', 'w'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
