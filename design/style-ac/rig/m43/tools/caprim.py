"""One hood rim, never two (client 2026-12-16 「フードの縁が二重」). Cause: the hood-up ear parts' `ear_cap` (z5.2, between the
shared hood z5 and the face part z6) is the ear sheet's own repainting of the hood top; its trim (pattern band, cream lip, dark
inner edge) is painted a little off the shared hood's trim, so the two sit on top of each other and read as two edges.
Fix: the cap keeps only the cloth ABOVE the trim of the shared hood (its job: the cloth round the ear bases); from the trim's
outer edge down (trim, lip, opening) the shared hood shows as painted. Always from the untouched originals (src/join-orig/caps).

  python3 caprim.py caps          standing views (front, q3, side, back) of the five ears
"""
import json, shutil, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import methodD  # noqa: E402
from methodD import rgba, save, R43  # noqa: E402

ORIG = HERE.parent / 'src' / 'join-orig' / 'caps'
EARS = ('fox', 'cat', 'bear', 'rabbit', 'hamster')
VIEWS = ('front', 'q3', 'side', 'back')
MARGIN = 9      # px above the trim's outer edge where the cap's cloth ends
FEATHER = 5.0


def trim_top(vid, W, H):
    """per column, the first row of the shared hood's trim (cream lip / pattern band); H when the column has none"""
    rig = json.load(open(R43 / 'rig.json'))['views'][vid]
    hp = next(p for p in rig['parts'] if p['id'] == 'hood')
    im = rgba(R43 / hp['src'])
    can = np.zeros((H, W, 4), np.uint8)
    y0, x0 = hp['y'], hp['x']
    can[y0:y0 + im.shape[0], x0:x0 + im.shape[1]] = im[:H - y0, :W - x0]
    hsv = cv2.cvtColor(np.ascontiguousarray(can[..., :3]), cv2.COLOR_RGB2HSV).astype(np.int32)
    s, v = hsv[..., 1], hsv[..., 2]
    cream = (v > 200) & (s < 110) & (can[..., 3] > 200)
    cream = cv2.morphologyEx(cream.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(cream, connectivity=8)
    keep = [i for i in range(1, n) if st[i, cv2.CC_STAT_AREA] > 400]   # the trim is one long band
    cream = np.isin(lb, keep).astype(np.uint8)
    top = np.full(W, H, np.float32)
    ys, xs = np.where(cream > 0)
    for c in np.unique(xs):
        top[c] = ys[xs == c].min()
    band = cv2.dilate(cv2.morphologyEx(cream, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8)), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (29, 29)))
    wide = cv2.dilate(cv2.morphologyEx(cream, cv2.MORPH_CLOSE, np.ones((11, 11), np.uint8)), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (81, 81)))
    return top, band, wide


def clip_part(e, vid, part, rig, top, band, wide):
    p = R43 / part['src']
    ORIG.mkdir(parents=True, exist_ok=True)
    o = ORIG / p.name
    if not o.exists():
        shutil.copy(p, o)
    im = rgba(o)
    h, w = im.shape[:2]
    W = rig[vid]['w']
    cols = np.arange(part['x'], part['x'] + w)
    t = np.full(len(cols), float(rig[vid]['h']), np.float32)
    ok = (cols >= 0) & (cols < W)
    t[ok] = top[cols[ok]]
    # a short gap in the trim detection must not let the cloth come back: running minimum, then smooth
    t = cv2.erode(t[None, :], np.ones((1, 9), np.uint8))[0]
    t = cv2.GaussianBlur(t[None, :], (0, 0), 3)[0]
    rows = (np.arange(h) + part['y'])[:, None]
    keepm = np.clip((t[None, :] - MARGIN - rows) / FEATHER + 0.5, 0, 1)
    # ... and nothing of the sheet's trim copy within ~14 px of the shared hood's trim (the ear pieces carry stubs of it)
    sub = np.zeros((h, w), np.float32)
    ys0, xs0 = max(0, part['y']), max(0, part['x'])
    ys1, xs1 = min(band.shape[0], part['y'] + h), min(band.shape[1], part['x'] + w)
    if ys1 > ys0 and xs1 > xs0:
        sub[ys0 - part['y']:ys1 - part['y'], xs0 - part['x']:xs1 - part['x']] = band[ys0:ys1, xs0:xs1]
    sub = cv2.GaussianBlur(sub, (0, 0), 1.5)
    im[..., 3] = (im[..., 3] * keepm * (1 - sub)).astype(np.uint8)
    save(im, p, 92)
    return float((im[..., 3] > 128).sum()) / max(1, (rgba(o)[..., 3] > 128).sum())


def caps():
    """the cap AND the ear pieces: the ear sheet's pieces carry bits of its own (misplaced) hood lip too (side view)"""
    rig = json.load(open(R43 / 'rig.json'))['views']
    for vid in VIEWS:
        top, band, wide = trim_top(vid, rig[vid]['w'], rig[vid]['h'])
        for e in EARS:
            ej = json.load(open(R43 / 'ears' / f'{e}.json'))
            for part in [q for q in ej.get(vid, {}).get('parts', []) if q['id'].startswith('ear_')]:
                print(e, vid, part['id'], round(clip_part(e, vid, part, rig, top, band, wide), 3))


if __name__ == '__main__':
    if sys.argv[1] == 'caps':
        caps()
