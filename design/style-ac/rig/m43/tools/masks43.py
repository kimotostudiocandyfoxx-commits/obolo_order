"""Member look 4.3, round 2: the 14 face items (masks, sunglasses, cloth masks) for the new head, painted ONCE each on
the shared body (art/mask-<id>: the master sheet with only the three face windows edited) and cut into layers.

  python3 masks43.py   → apps/web/public/rig/member-43/masks/<id>-<view>.webp + masks/<id>.json (parts merged into a view
                         like the ears) — the item only: pixels that changed a lot against the master inside the face
                         windows (the repainted skin around it, which moves only a little, stays out — so a member's own
                         face shows around a half mask and through its eye holes)
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cut43  # noqa: E402
import up43  # noqa: E402

OUT = cut43.ROOT / 'apps/web/public/rig/member-43/masks'
IDS = ['kitsune', 'oni', 'venice', 'greek', 'opera', 'hahoe', 'lucha', 'topeng', 'kente', 'fasnacht', 'visor', 'shades', 'cloth', 'shades-cloth']


def main(ids):
    master = cut43.load(cut43.MASTER)
    segs = cut43.columns(master[..., 3], 4)
    sheets = [cut43.load(k) for k in [cut43.MASTER, cut43.NOARMS] + [f'{cut43.EARP}{e}' for e in cut43.EARS]]
    y_top = max(0, min(cut43.bbox(s[..., 3])[1] for s in sheets if s is not None) - 12)
    y_bot = min(1024, cut43.bbox(master[..., 3])[3] + 8)
    region = cv2.imread(str(cut43.HERE.parent / 'src' / 'mask-faces.png'), 0) > 0
    region = cv2.dilate(region.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    OUT.mkdir(parents=True, exist_ok=True)
    report = {}
    for mid in ids:
        p = cut43.ART / f'mask-{mid}.alpha.png'
        if not p.exists():
            continue
        S = cut43.load(f'mask-{mid}')
        lab_m = cv2.cvtColor(master[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
        lab_s = cv2.cvtColor(S[..., :3], cv2.COLOR_RGB2LAB).astype(np.float32)
        d = np.sqrt(((lab_m - lab_s) ** 2).sum(2))
        item = (d > 22) & region & (S[..., 3] > 128)
        item = cv2.morphologyEx(item.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        item = cv2.morphologyEx(item, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        n, lab, st, _ = cv2.connectedComponentsWithStats(item)
        keep = np.zeros_like(item)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > 40:
                keep[lab == i] = 1
        layer = S.copy()
        layer[..., 3] = (cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 0.8) * 255).astype(np.uint8)
        layer[..., 3] = np.minimum(layer[..., 3], S[..., 3])
        out = {}
        for vi, vid in enumerate(['front', 'q3', 'side']):
            x0 = max(0, segs[vi][0] - 30)
            x1 = min(1536, segs[vi][1] + 30)
            V = cut43.up(layer[y_top:y_bot, x0:x1])
            b = cut43.bbox(V[..., 3], 20)
            if b is None:
                continue
            name = f'masks/{mid}-{vid}.webp'
            cut43.save(V, OUT.parent / name, b)
            out[vid] = {'bones': [], 'parts': [dict(id='mask', src=name, x=b[0], y=b[1], w=b[2] - b[0], h=b[3] - b[1], z=6.5, bones=['head'], grid=[2, 2])]}
        json.dump(out, open(OUT / f'{mid}.json', 'w'), separators=(',', ':'))
        report[mid] = {v: round(float((layer[..., 3] > 128).sum()), 0) for v in out}
        print(mid, list(out))
    return report


if __name__ == '__main__':
    main(sys.argv[1:] or IDS)
