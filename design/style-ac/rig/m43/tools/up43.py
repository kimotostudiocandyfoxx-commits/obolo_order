"""Member look 4.3, round 2 (client 2026-12-14): sharper sheets and the face-item sheets.

  python3 up43.py prep <name> [...]  → src/up/<name>.jpg: the sheet's colours with the transparent area filled by the
                                       nearest painted colour (so the upscaler sees no black fringe), for the ui-art
                                       queue's `upscaleFrom` items (Runware imageUpscale ×2 → art/up-<name>.jpg)
  python3 up43.py facemask           → src/mask-faces.png: white over the three face windows of the master sheet
                                       (front / 3/4 / side, grown for masks that reach past the face), for the face-item
                                       edits (each item painted ONCE on the shared body, outside the mask unchanged)
  load_up(name)                      → the sheet at 2× as RGBA: the upscaled colours + the original alpha enlarged
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ART = HERE.parent / 'art'
SRC = HERE.parent / 'src'
ROOT = HERE.parents[4]


def rgba(p):
    return cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)


def bleed(img):
    rgb = img[..., :3].astype(np.float32)
    a = (img[..., 3] > 60).astype(np.float32)
    # a pyramid fill: every hole takes the mean of the nearest painted colours
    levels = []
    c, w = rgb * a[..., None], a.copy()
    while min(c.shape[:2]) > 8:
        levels.append((c, w))
        c = cv2.resize(c, (c.shape[1] // 2, c.shape[0] // 2), interpolation=cv2.INTER_AREA)
        w = cv2.resize(w, (w.shape[1] // 2, w.shape[0] // 2), interpolation=cv2.INTER_AREA)
    fill = c / np.maximum(w, 1e-4)[..., None]
    for c, w in reversed(levels):
        fill = cv2.resize(fill, (c.shape[1], c.shape[0]), interpolation=cv2.INTER_LINEAR)
        mine = c / np.maximum(w, 1e-4)[..., None]
        k = np.clip(w * 4, 0, 1)[..., None]
        fill = mine * k + fill * (1 - k)
    out = rgb * a[..., None] + fill * (1 - a[..., None])
    return np.clip(out, 0, 255).astype(np.uint8)


def prep(names):
    (SRC / 'up').mkdir(parents=True, exist_ok=True)
    for n in names:
        img = rgba(ART / f'{n}.alpha.png')
        cv2.imwrite(str(SRC / 'up' / f'{n}.jpg'), cv2.cvtColor(bleed(img), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 95])
        print(n, img.shape)


def load_up(name):
    """the 2× sheet (None when it was not upscaled): upscaled colours, the original alpha enlarged and firmed"""
    p = ART / f'up-{name}.jpg'
    if not p.exists():
        return None
    big = cv2.cvtColor(cv2.imread(str(p)), cv2.COLOR_BGR2RGB)
    src = rgba(ART / f'{name}.alpha.png')
    H, W = src.shape[0] * 2, src.shape[1] * 2
    if big.shape[:2] != (H, W):
        big = cv2.resize(big, (W, H), interpolation=cv2.INTER_AREA)
    a = cv2.resize(src[..., 3], (W, H), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    # a slightly firmer edge than plain cubic (the upscaled colours are sharp; a soft alpha would blur them again)
    a = np.clip((a - 128) * 1.25 + 128, 0, 255).astype(np.uint8)
    return np.dstack([big, a])


def facemask():
    """white over each face window of the master sheet (from the rig's face parts, mapped back to sheet pixels)"""
    sys.path.insert(0, str(HERE))
    import cut43
    master = cut43.load(cut43.MASTER)
    segs = cut43.columns(master[..., 3], 4)
    sheets = [cut43.load(k) for k in [cut43.MASTER, cut43.NOARMS] + [f'{cut43.EARP}{e}' for e in cut43.EARS]]
    y_top = max(0, min(cut43.bbox(s[..., 3])[1] for s in sheets if s is not None) - 12)
    rig = json.load(open(ROOT / 'apps/web/public/rig/member-43/rig.json'))
    m = np.zeros(master.shape[:2], np.uint8)
    for vi, vid in enumerate(['front', 'q3', 'side']):
        x0 = max(0, segs[vi][0] - 30)
        f = next(p for p in rig['views'][vid]['parts'] if p['id'] == 'face')
        h = next(p for p in rig['views'][vid]['parts'] if p['id'] == 'hood')
        # the face window grown by a third (horns, ears of a mask, a visor's band) but kept inside the hood's box
        fx0, fy0, fx1, fy1 = f['x'], f['y'], f['x'] + f['w'], f['y'] + f['h']
        gx, gy = (fx1 - fx0) * 0.18, (fy1 - fy0) * 0.22
        bx0, by0, bx1, by1 = max(fx0 - gx, h['x']), max(fy0 - gy, h['y']), min(fx1 + gx, h['x'] + h['w']), min(fy1 + gy * 0.6, h['y'] + h['h'])
        sx = lambda v: int(round(v / cut43.S + x0))
        sy = lambda v: int(round(v / cut43.S + y_top))
        cv2.ellipse(m, ((sx(bx0) + sx(bx1)) // 2, (sy(by0) + sy(by1)) // 2), ((sx(bx1) - sx(bx0)) // 2, (sy(by1) - sy(by0)) // 2), 0, 0, 360, 255, -1)
    cv2.imwrite(str(SRC / 'mask-faces.png'), m)
    print('mask', int((m > 0).sum()))


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'prep':
        prep(sys.argv[2:])
    elif cmd == 'facemask':
        facemask()
