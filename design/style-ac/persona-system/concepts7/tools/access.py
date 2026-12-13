"""Face accessories as separate layers (client 2026-12-13: privacy and culture). Like the eyewear: never painted into the
head; one transparent picture per head angle (front, 3/4 left, 3/4 right), placed by the face landmarks (YuNet).
  cut              — split each mask sheet (out/mask/<k>.png, three views side by side) into access/<k>-{f,l,r}.png
  wear <final.jpg> <mask> <out.jpg>  — put a mask on a finished persona picture"""
import sys
from pathlib import Path
import cv2
import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
from geom import best_face, yaw  # noqa: E402

C7 = Path('design/style-ac/persona-system/concepts7')
# per mask: width in eye distances, and where the eye line sits (fraction of the cropped mask height from its top);
# the veil hangs below the eyes, so its top edge is placed a little under the eye line instead
FIT = {'kitsune': (2.7, 0.52), 'masquerade': (2.6, 0.5), 'veil': (2.2, -0.22), 'society': (2.6, 0.42), 'oni': (2.8, 0.58)}


def cut():
    (C7 / 'access').mkdir(exist_ok=True)
    for sheet in sorted((C7 / 'out/mask').glob('*.alpha.png')):
        im = cv2.imread(str(sheet), cv2.IMREAD_UNCHANGED)
        if im.shape[2] < 4:
            print('no alpha', sheet); continue
        a = im[..., 3]
        W = im.shape[1]
        # three views: split at the two widest empty columns near 1/3 and 2/3
        cols = (a > 10).sum(0)
        cuts = []
        for c in (W // 3, 2 * W // 3):
            lo, hi = c - W // 8, c + W // 8
            cuts.append(lo + int(np.argmin(cols[lo:hi])))
        parts = [(0, cuts[0]), (cuts[0], cuts[1]), (cuts[1], W)]
        for (x0, x1), v in zip(parts, ('f', 'l', 'r')):
            p = im[:, x0:x1]
            ys, xs = np.where(p[..., 3] > 10)
            if len(xs) == 0:
                continue
            cv2.imwrite(str(C7 / f'access/{sheet.name.split(".")[0]}-{v}.png'), p[ys.min(): ys.max() + 1, xs.min(): xs.max() + 1])
        print('cut', sheet.stem)


def wear(src, mask, dst):
    im = cv2.imread(src)
    from geom import faces
    fs = faces(im, scale=3.0, top=0.5) or faces(im, scale=4.0, top=0.35)
    f = max(fs, key=lambda r: (r[14] >= 0.8, r[14])) if fs else None
    if f is None:
        print('no face'); return False
    rex, rey, lex, ley = f[4:8]
    ed = float(np.hypot(lex - rex, ley - rey))
    yw = yaw(f)
    v = 'f' if abs(yw) < 0.08 else ('r' if yw > 0 else 'l')
    acc = cv2.imread(str(C7 / f'access/{mask}-{v}.png'), cv2.IMREAD_UNCHANGED)
    wmul, ey = FIT[mask]
    # a turned face shows a narrower eye distance: widen back by the yaw
    s = (wmul * ed * (1 + abs(yw) * 0.9)) / acc.shape[1]
    acc = cv2.resize(acc, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    ang = np.degrees(np.arctan2(ley - rey, lex - rex))
    M = cv2.getRotationMatrix2D((acc.shape[1] / 2, acc.shape[0] / 2), -ang, 1.0)
    acc = cv2.warpAffine(acc, M, (acc.shape[1], acc.shape[0]), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    mx, my = (rex + lex) / 2 + yw * ed * 0.15, (rey + ley) / 2
    top = my - (ey * acc.shape[0] if ey >= 0 else ey * ed)
    x0, y0 = int(mx - acc.shape[1] / 2), int(top)
    h, w = acc.shape[:2]
    X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(im.shape[1], x0 + w), min(im.shape[0], y0 + h)
    a = acc[Y0 - y0: Y1 - y0, X0 - x0: X1 - x0]
    al = a[..., 3:4].astype(np.float32) / 255
    im[Y0:Y1, X0:X1] = (im[Y0:Y1, X0:X1] * (1 - al) + a[..., :3] * al).astype(np.uint8)
    cv2.imwrite(dst, im, [cv2.IMWRITE_JPEG_QUALITY, 90])
    return True


if __name__ == '__main__':
    if sys.argv[1] == 'cut':
        cut()
    else:
        wear(*sys.argv[2:5])
