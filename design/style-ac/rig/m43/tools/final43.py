"""Final join polish of the hood-up ear parts (client 2026-12-16), run AFTER caprim.py (it works from copies of caprim's output kept in
src/join-orig/final, so it is idempotent; run it again after any caprim run):

  python3 final43.py side
                               no ear piece pokes out of the shared hood's outline at the corner (the small cream curl)
"""
import json, shutil, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import methodD  # noqa: E402
import caprim  # noqa: E402
from methodD import rgba, save, R43  # noqa: E402

ORIG = HERE.parent / 'src' / 'join-orig' / 'final'
EARS = ('fox', 'cat', 'bear', 'rabbit', 'hamster')
CORNER_X0, CORNER_X1 = 362.0, 400.0   # cap fade (the pattern band starts at ~x445); ear pieces are cut from PIECE_X
PIECE_X = 398
RAMP, RAMP_LEN = 12.0, 36.0
CORNER_Y = 285                       # side view: ear pieces below this row may not leave the shared hood outline right of x0 (the wedge to the corner)


def orig(path):
    o = ORIG / path.name
    if not o.exists():
        ORIG.mkdir(parents=True, exist_ok=True)
        shutil.copy(path, o)
    return o


def hood_alpha(vid, W, H):
    rig = json.load(open(R43 / 'rig.json'))['views'][vid]
    hp = next(p for p in rig['parts'] if p['id'] == 'hood')
    im = rgba(R43 / hp['src'])
    can = np.zeros((H, W), np.uint8)
    y0, x0 = hp['y'], hp['x']
    can[y0:y0 + im.shape[0], x0:x0 + im.shape[1]] = im[:H - y0, :W - x0, 3]
    return can


def side():
    rig = json.load(open(R43 / 'rig.json'))['views']['side']
    W, H = rig['w'], rig['h']
    hood = cv2.dilate((hood_alpha('side', W, H) > 40).astype(np.uint8), np.ones((3, 3), np.uint8))
    _, _, wide = caprim.trim_top('side', W, H)
    wide = cv2.GaussianBlur(wide.astype(np.float32), (0, 0), 6)
    hood0 = (hood_alpha('side', W, H) > 40)
    dist_out = cv2.distanceTransform((~hood0).astype(np.uint8), cv2.DIST_L2, 5)   # px outside the shared hood's outline
    for e in EARS:
        ej = json.load(open(R43 / 'ears' / f'{e}.json')).get('side')
        for part in ej['parts']:
            p = R43 / part['src']
            im = rgba(orig(p))
            h, w = im.shape[:2]
            xs = np.arange(part['x'], part['x'] + w)[None, :].repeat(h, 0).astype(np.float32)
            ys = np.arange(part['y'], part['y'] + h)[:, None].repeat(w, 1)
            if part['id'] == 'ear_cap':
                k = np.clip((CORNER_X1 - xs) / (CORNER_X1 - CORNER_X0), 0, 1)
                k = k * k * (3 - 2 * k)
                # the cap's own copy of the pattern band (and its ghost in the fade) goes: ~40 px round the hood's cream trim
                sub = np.zeros((h, w), np.float32)
                y0, x0 = max(0, part['y']), max(0, part['x'])
                y1, x1 = min(H, part['y'] + h), min(W, part['x'] + w)
                sub[y0 - part['y']:y1 - part['y'], x0 - part['x']:x1 - part['x']] = wide[y0:y1, x0:x1]
                k = k * (1 - np.clip(sub * 1.6, 0, 1))
                hsv = cv2.cvtColor(np.ascontiguousarray(im[..., :3]), cv2.COLOR_RGB2HSV).astype(np.int32)
                cr = ((hsv[..., 2] > 170) & (hsv[..., 1] < 120)).astype(np.uint8)
                cr = cv2.GaussianBlur(cv2.dilate(cr, np.ones((7, 7), np.uint8)).astype(np.float32), (0, 0), 1.5)
                k = k * (1 - np.clip(cr * 1.5, 0, 1) * np.clip((xs - 300) / 40.0, 0, 1))
            else:
                # an ear piece's wedge down to the corner: it stays only as a thin ramp that closes on the shared hood's outline
                # (no curl standing off it), and nothing of the sheet's cream lip / pattern band stays there
                do = np.full((h, w), 99.0, np.float32)
                y0, x0 = max(0, part['y']), max(0, part['x'])
                y1, x1 = min(H, part['y'] + h), min(W, part['x'] + w)
                do[y0 - part['y']:y1 - part['y'], x0 - part['x']:x1 - part['x']] = dist_out[y0:y1, x0:x1]
                D = np.clip(RAMP * (1 - (xs - PIECE_X) / RAMP_LEN), 0, RAMP)
                keep = np.clip((D - do) / 2.0 + 0.5, 0, 1)
                hsv = cv2.cvtColor(np.ascontiguousarray(im[..., :3]), cv2.COLOR_RGB2HSV).astype(np.int32)
                cr = ((hsv[..., 2] > 170) & (hsv[..., 1] < 120)).astype(np.uint8)
                cr = cv2.GaussianBlur(cv2.dilate(cr, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1.2)
                in_zone = np.clip((xs - (PIECE_X - 2)) / 4.0, 0, 1) * np.clip((ys - CORNER_Y) / 6.0, 0, 1)
                k = 1 - in_zone * (1 - keep * (1 - cr))
            im[..., 3] = (im[..., 3] * k).astype(np.uint8)
            save(im, p, 92)
            print(e, part['id'], round(float((im[..., 3] > 128).sum()) / max(1, (rgba(orig(p))[..., 3] > 128).sum()), 3))


if __name__ == '__main__':
    if sys.argv[1] == 'side':
        side()
