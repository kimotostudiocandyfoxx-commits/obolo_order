"""a still composite of a rig view as the app lays it out (no deformation): python3 preview43.py <char> <pid> <ears|-> <out.jpg> [views]"""
import json, sys
from pathlib import Path
import cv2
import numpy as np
ROOT = Path(__file__).resolve().parents[5]


def rgba(p):
    return cv2.cvtColor(cv2.imread(str(p), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)


def compose(char, pid, ears, vid, mask=None):
    base = ROOT / 'apps/web/public/rig' / char
    rig = json.load(open(base / 'rig.json'))
    v = rig['views'][vid]
    parts = list(v['parts'])
    if ears != '-':
        pe = base / 'faces' / f'{pid}-ears-{ears}.json'
        e = json.load(open(pe if pe.exists() else base / 'ears' / f'{ears}.json'))
        if e.get('oneHead'):
            # the member's head painted as one picture: instead of the shared head, face window and ear parts
            parts = [p for p in parts if p['id'] not in ('hood', 'face')]
        parts += e.get(vid, {}).get('parts', [])
    if mask:
        mj = base / 'masks' / f'{mask}.json'
        if mj.exists():
            parts += json.load(open(mj)).get(vid, {}).get('parts', [])
    can = np.zeros((v['h'], v['w'], 4), np.float32)
    for p in sorted(parts, key=lambda p: p['z']):
        src = p['src']
        if pid != '-' and p['id'] == 'face' and (base / 'faces' / f'{pid}-{vid}.webp').exists():
            src = f'faces/{pid}-{vid}.webp'
            mj = base / 'faces' / f'{pid}.json'
            bx = (json.load(open(mj)).get(vid) or {}).get('box') if mj.exists() else None
            if bx:  # method D: the member's face part has its own box
                p = {**p, **bx}
        if pid != '-' and p['id'] == 'hood' and (base / 'faces' / f'{pid}-{vid}-hood.webp').exists():
            src = f'faces/{pid}-{vid}-hood.webp'
        im = rgba(base / src).astype(np.float32)
        im = cv2.resize(im, (p['w'], p['h'])) if im.shape[1] != p['w'] or im.shape[0] != p['h'] else im
        x, y = int(p['x']), int(p['y'])
        x0, y0 = max(0, x), max(0, y)
        x1, y1 = min(v['w'], x + im.shape[1]), min(v['h'], y + im.shape[0])
        if x1 <= x0 or y1 <= y0:
            continue
        sub = im[y0 - y:y1 - y, x0 - x:x1 - x]
        a = sub[..., 3:] / 255
        reg = can[y0:y1, x0:x1]
        reg[..., :3] = reg[..., :3] * (1 - a) + sub[..., :3] * a
        reg[..., 3:] = reg[..., 3:] + (255 - reg[..., 3:]) * a
    return can


if __name__ == '__main__':
    char, pid, ears, out = sys.argv[1:5]
    views = sys.argv[5].split(',') if len(sys.argv) > 5 else ['front', 'q3', 'side', 'back']
    mask = sys.argv[6] if len(sys.argv) > 6 else None
    tiles = []
    for vid in views:
        c = compose(char, pid, ears, vid, mask)
        a = c[..., 3:] / 255
        rgb = c[..., :3] * a + 228 * (1 - a)
        h = 900
        k = h / rgb.shape[0]
        tiles.append(cv2.resize(rgb, (int(rgb.shape[1] * k), h)))
    cv2.imwrite(out, cv2.cvtColor(np.hstack(tiles).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 88])
