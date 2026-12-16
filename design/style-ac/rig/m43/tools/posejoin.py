"""pose join sheets: python3 posejoin.py <tag> pose1,pose2,... -> sheets/join/<tag>-pose-<n>.jpg (members across, poses down; head + neck crop)"""
import json, sys, os
from pathlib import Path
import cv2, numpy as np
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import poselib43 as P, methodD
if os.environ.get('RIGROOT'):
    root = Path(os.environ['RIGROOT'])
    P.RIG = root / 'apps/web/public/rig/member-43'; P.OUT = P.RIG / 'poses'
OUT = HERE.parent / 'sheets' / 'join'
MIDS = [f'p{i}' for i in range(1, 9)]


def tile(vid, mid, S=300):
    ears = methodD.ears_of(mid)
    pj = json.load(open(P.OUT / 'poses.json'))['views'][vid]
    fp = next(p for p in pj['parts'] if p['id'] == 'face')
    OX, OY = 260, 320
    can = P.compose(vid, mid, ears)  # cropped to bbox: recompute offset
    full = None
    # re-run the same layout un-cropped to know the face position
    parts = list(pj['parts']) + json.load(open(P.OUT / 'ears' / f'{ears}.json')).get(vid, {}).get('parts', [])
    can = np.zeros((pj['h'] + OY, pj['w'] + 2 * OX, 4), np.float32)
    for p in sorted(parts, key=lambda p: p['z']):
        src = P.RIG / p['src']
        if p['id'] == 'face':
            src = P.OUT / 'faces' / f'{mid}-{vid.replace("@", "_")}.webp'
            mj = P.RIG / 'faces' / f'{mid}.json'
            bx = (json.load(open(mj)).get(vid) or {}).get('box') if mj.exists() else None
            if bx:
                p = {**p, **bx}
        im = P.rgba(src).astype(np.float32)
        x, y = p['x'] + OX, p['y'] + OY
        h, w = im.shape[:2]
        x0, y0, x1, y1 = max(0, x), max(0, y), min(can.shape[1], x + w), min(can.shape[0], y + h)
        sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
        a = sub[..., 3:] / 255
        reg = can[y0:y1, x0:x1]
        reg[..., :3] = reg[..., :3] * (1 - a) + sub[..., :3] * a
        reg[..., 3:] = np.maximum(reg[..., 3:], sub[..., 3:])
    cx, cy = fp['x'] + OX + fp['w'] / 2, fp['y'] + OY + fp['h'] / 2
    half = 1.25 * max(fp['w'], fp['h'])
    x0, y0 = int(cx - half), int(cy - half * 0.8)
    t = can[max(0, y0):y0 + int(2 * half), max(0, x0):x0 + int(2 * half)]
    a = t[..., 3:] / 255
    rgb = t[..., :3] * a + 228 * (1 - a)
    rgb = cv2.resize(rgb, (S, S), interpolation=cv2.INTER_AREA).astype(np.uint8)
    cv2.putText(rgb, f'{mid} {vid}'[:22], (4, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 1)
    return rgb


if __name__ == '__main__':
    tag = sys.argv[1]
    vids = sys.argv[2].split(',')
    mids = sys.argv[3].split(',') if len(sys.argv) > 3 else MIDS
    OUT.mkdir(parents=True, exist_ok=True)
    rows = [np.hstack([tile(v, m) for m in mids[:4]]) for v in vids] + [np.hstack([tile(v, m) for m in mids[4:]]) for v in vids]
    im = np.vstack(rows)
    cv2.imwrite(str(OUT / f'{tag}-pose.jpg'), cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
    print('wrote', im.shape)
