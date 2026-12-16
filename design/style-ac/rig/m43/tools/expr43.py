"""Member look 4.3, Part B (expressions) — step 1: painted expression keyframes.

  python3 expr43.py sheet <id>   → src/expr-<id>.png: the member's own hooded front head six times (3 × 2, 512 px cells),
                                   src/expr-mask.png: the face inside the hood white (the hood, its rim and the ears' place
                                   stay), and the queue item printed. ONE painting edits the six faces into six
                                   expressions of the SAME person (smile, big laugh, surprise, sad, pout, shy), each in
                                   the same place and size — so each cell maps back onto the face window like the
                                   neutral face does (faces43's fit, the same gates).
Cutting the cells back (paste) and the blend between keyframes are the next steps (not written yet).
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import preview43  # noqa: E402

ROOT = HERE.parents[4]
RIG = ROOT / 'apps/web/public/rig/member-43'
SRC = HERE.parent / 'src'
EXPR = ['smile', 'laugh', 'surprise', 'sad', 'pout', 'shy']
CELL = 512


def sheet(pid):
    rig = json.load(open(RIG / 'rig.json'))
    v = rig['views']['front']
    fp = next(p for p in v['parts'] if p['id'] == 'face')
    c = preview43.compose('member-43', pid, '-', 'front').astype(np.float32)
    a = c[..., 3:] / 255
    rgb = (c[..., :3] * a + np.array([214, 206, 196]) * (1 - a)).astype(np.uint8)
    # the crop: a square round the face window, the window 62 % of the cell's width
    side = int(fp['w'] / 0.62)
    cx, cy = fp['x'] + fp['w'] // 2, fp['y'] + fp['h'] // 2 + int(fp['h'] * 0.04)
    x0, y0 = cx - side // 2, cy - side // 2
    crop = rgb[y0:y0 + side, x0:x0 + side]
    k = CELL / side
    cell = cv2.resize(crop, (CELL, CELL), interpolation=cv2.INTER_CUBIC)
    win = np.zeros(rgb.shape[:2], np.uint8)
    f = cv2.imread(str(RIG / fp['src']), cv2.IMREAD_UNCHANGED)
    win[fp['y']:fp['y'] + f.shape[0], fp['x']:fp['x'] + f.shape[1]] = (f[..., 3] > 200).astype(np.uint8)
    # the face only: the window pulled in from the rim, and not its lower lining lobes (below the chin line)
    fit = json.load(open(SRC / 'fit-front.json'))
    win = cv2.erode(win, np.ones((15, 15), np.uint8))
    win[int(fit['chin'][1] + fit['fh'] * 0.24):] = 0
    m = cv2.resize(win[y0:y0 + side, x0:x0 + side] * 255, (CELL, CELL), interpolation=cv2.INTER_NEAREST)
    S = np.zeros((1024, 1536, 3), np.uint8)
    M = np.zeros((1024, 1536), np.uint8)
    for i in range(6):
        ox, oy = (i % 3) * CELL, (i // 3) * CELL
        S[oy:oy + CELL, ox:ox + CELL] = cell
        M[oy:oy + CELL, ox:ox + CELL] = m
    cv2.imwrite(str(SRC / f'expr-{pid}.png'), cv2.cvtColor(S, cv2.COLOR_RGB2BGR))
    cv2.imwrite(str(SRC / 'expr-mask.png'), M)
    json.dump(dict(x0=x0, y0=y0, side=side, k=k, cell=CELL, order=EXPR), open(SRC / 'expr.json', 'w'))
    print('sheet', pid, 'crop', (x0, y0, side))


if __name__ == '__main__':
    if sys.argv[1] == 'sheet':
        for pid in sys.argv[2:]:
            sheet(pid)
