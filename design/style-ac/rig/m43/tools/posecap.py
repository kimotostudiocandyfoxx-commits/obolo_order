"""One hood rim on the poses too (client 2026-12-16 「フードの縁が二重」, the same fix as caprim.py for the standing views).

The pose ear parts (poses/ears, made by poselib43.py ears from the shared ear parts) carry the ear sheet's repainted trim, which sits a
little off the pose's own painted hood trim: two edges. Here every ear part of every pose keeps only the cloth ABOVE the pose's own trim
(found in the pose's painting the same way caprim finds it in the shared hood), and nothing of its trim copy within ~14 px of it.
Always from the untouched originals (the files of commit b479fb5c, fetched with git when not in src/join-orig-poses).

  python3 posecap.py          every pose, every ear
  python3 posecap.py fox re_laugh   one ear / one pose
"""
import json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import poselib43 as P  # noqa: E402
from poselib43 import rgba, save, RIG, OUT  # noqa: E402

REPO = HERE.parents[4]
ORIGDIR = Path('/tmp/claude-0/wtj-orig-poses')
BASE = 'b479fb5c'
OX, OY = 260, 320
MARGIN = 9
FEATHER = 5.0
EARS = ('fox', 'cat', 'bear', 'rabbit', 'hamster')


def orig(src):
    o = ORIGDIR / Path(src).name
    if not o.exists():
        ORIGDIR.mkdir(parents=True, exist_ok=True)
        data = subprocess.run(['git', '-C', str(REPO), 'show', f'{BASE}:apps/web/public/rig/member-43/{src}'], capture_output=True, check=True).stdout
        o.write_bytes(data)
    return o


def trim(v):
    """the pose's own hood trim: per canvas column the first row of the cream band, and the band (+ wider) masks"""
    W, H = v['w'] + 2 * OX, v['h'] + OY
    can = np.zeros((H, W, 4), np.uint8)
    for p in v['parts']:
        if p['id'] == 'face':
            continue
        im = rgba(RIG / p['src'])
        if im.shape[1] != p['w'] or im.shape[0] != p['h']:
            im = cv2.resize(im, (p['w'], p['h']))
        x, y = p['x'] + OX, p['y'] + OY
        x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + im.shape[1]), min(H, y + im.shape[0])
        sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
        reg = can[y0:y1, x0:x1]
        m = sub[..., 3:] > reg[..., 3:]
        reg[:] = np.where(m, sub, reg)
    hsv = cv2.cvtColor(np.ascontiguousarray(can[..., :3]), cv2.COLOR_RGB2HSV).astype(np.int32)
    s, vv = hsv[..., 1], hsv[..., 2]
    cream = ((vv > 200) & (s < 110) & (can[..., 3] > 200)).astype(np.uint8)
    cream = cv2.morphologyEx(cream, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(cream, connectivity=8)
    keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 400]
    cream = np.isin(lb, keep).astype(np.uint8)
    top = np.full(W, H, np.float32)
    ys, xs = np.where(cream > 0)
    for c in np.unique(xs):
        top[c] = ys[xs == c].min()
    closed = cv2.morphologyEx(cream, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8))
    band = cv2.dilate(closed, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
    return top, band


def clip(part, top, band, src):
    im = rgba(orig(src))
    h, w = im.shape[:2]
    W, H = len(top), band.shape[0]
    cols = np.arange(part['x'] + OX, part['x'] + OX + w)
    t = np.full(w, float(H), np.float32)
    ok = (cols >= 0) & (cols < W)
    t[ok] = top[cols[ok]]
    t = cv2.erode(t[None, :], np.ones((1, 9), np.uint8))[0]
    t = cv2.GaussianBlur(t[None, :], (0, 0), 3)[0]
    rows = (np.arange(h) + part['y'] + OY)[:, None]
    keepm = np.clip((t[None, :] - MARGIN - rows) / FEATHER + 0.5, 0, 1)
    sub = np.zeros((h, w), np.float32)
    y0, x0 = max(0, part['y'] + OY), max(0, part['x'] + OX)
    y1, x1 = min(H, part['y'] + OY + h), min(W, part['x'] + OX + w)
    if y1 > y0 and x1 > x0:
        sub[y0 - part['y'] - OY:y1 - part['y'] - OY, x0 - part['x'] - OX:x1 - part['x'] - OX] = band[y0:y1, x0:x1]
    sub = cv2.GaussianBlur(sub, (0, 0), 1.5)
    im[..., 3] = (im[..., 3] * keepm * (1 - sub)).astype(np.uint8)
    return im


def run(ears=EARS, poses=None):
    pj = json.load(open(OUT / 'poses.json'))
    tr = {}
    for e in ears:
        ej = json.load(open(OUT / 'ears' / f'{e}.json'))
        for vid, d in ej.items():
            if poses and vid.split('@')[0] not in poses and vid not in poses:
                continue
            if vid not in tr:
                tr[vid] = trim(pj['views'][vid])
            top, band = tr[vid]
            for part in d['parts']:
                im = clip(part, top, band, part['src'])
                save(im, RIG / part['src'], 90)
        print('ear', e, 'done')


if __name__ == '__main__':
    a = sys.argv[1:]
    run([x for x in a if x in EARS] or EARS, [x for x in a if x not in EARS] or None)
