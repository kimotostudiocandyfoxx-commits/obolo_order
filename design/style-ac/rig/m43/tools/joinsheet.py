"""join inspection sheets: python3 joinsheet.py <tag> [up|down] [views]   -> sheets/join/<tag>-<mode>-<view>.jpg (8 members, head+neck+shoulders crop)"""
import json, sys
from pathlib import Path
import cv2, numpy as np
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import preview43, methodD
import os
if os.environ.get('RIGROOT'):
    preview43.ROOT = Path(os.environ['RIGROOT'])
OUT = HERE.parent / 'sheets' / 'join'
MIDS = [f'p{i}' for i in range(1, 9)]
CROP = {'front': (180, 250, 540, 560), 'q3': (150, 250, 560, 560), 'side': (150, 250, 560, 560), 'back': (180, 250, 540, 560)}


def tile(char, mid, ears, vid, crop, zoom=0.9):
    c = preview43.compose(char, mid, ears, vid)
    x, y, w, h = crop
    a = c[..., 3:] / 255
    rgb = c[..., :3] * a + 228 * (1 - a)
    t = rgb[y:y + h, x:x + w]
    t = np.ascontiguousarray(cv2.resize(t, None, fx=zoom, fy=zoom, interpolation=cv2.INTER_AREA).astype(np.uint8))
    cv2.putText(t, mid, (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 0), 2)
    return t.astype(np.uint8)


def sheet(tag, mode, views, mids=MIDS, crops=None, zoom=0.9, cols=4):
    OUT.mkdir(parents=True, exist_ok=True)
    for vid in views:
        ts = []
        for mid in mids:
            ears = methodD.ears_of(mid)
            if mode == 'up':
                t = tile('member-43', mid, ears, vid, (crops or CROP)[vid], zoom)
            else:
                t = tile('member-43d', mid, ears, vid, (crops or CROP)[vid], zoom)
            ts.append(t)
        hh = max(t.shape[0] for t in ts); ww = max(t.shape[1] for t in ts)
        ts = [cv2.copyMakeBorder(t, 0, hh - t.shape[0], 0, ww - t.shape[1], cv2.BORDER_CONSTANT, value=(228, 228, 228)) for t in ts]
        rows = [np.hstack(ts[i:i + cols]) for i in range(0, len(ts), cols)]
        im = np.vstack(rows)
        cv2.imwrite(str(OUT / f'{tag}-{mode}-{vid}.jpg'), cv2.cvtColor(im, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
        print('wrote', OUT / f'{tag}-{mode}-{vid}.jpg', im.shape)


if __name__ == '__main__':
    tag = sys.argv[1]
    mode = sys.argv[2] if len(sys.argv) > 2 else 'up'
    views = sys.argv[3].split(',') if len(sys.argv) > 3 else ['front', 'q3', 'side', 'back']
    if len(sys.argv) > 4 and sys.argv[4] == 'neck':
        NECK = {'front': (290, 520, 330, 230), 'q3': (270, 520, 350, 230), 'side': (270, 520, 350, 230), 'back': (290, 520, 330, 230)}
        sheet(tag + '-neck', mode, views, crops=NECK, zoom=2.0, cols=2)
    else:
        sheet(tag, mode, views)
