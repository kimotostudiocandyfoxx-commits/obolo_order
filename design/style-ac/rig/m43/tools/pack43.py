"""Member look 4.3, round 2: one atlas per view (for batched / instanced drawing — the planet minis share this).

  python3 pack43.py [member-43 member-43d]  → public/rig/<char>/atlas/<view>.webp + atlas/<view>.json
     {"w","h","rects": {"<part src>": [x, y, w, h]}} — every shared part of the view (robe, arms, hood, face window,
     the five ears' parts of that view). Additive: rig.json and the separate part pictures stay as they are.
Shelf packing, 2 px gutter, power-of-two-free (WebGL2).
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[5]


def pack(sizes, width):
    x = y = row = 0
    out = []
    for w, h in sizes:
        if x + w > width:
            x, y, row = 0, y + row + 2, 0
        out.append((x, y))
        x += w + 2
        row = max(row, h)
    return out, y + row


def main(chars):
    for char in chars:
        base = ROOT / 'apps/web/public/rig' / char
        rig = json.load(open(base / 'rig.json'))
        (base / 'atlas').mkdir(exist_ok=True)
        ears = {}
        for f in sorted((base / 'ears').glob('*.json')):
            for vid, d in json.load(open(f)).items():
                ears.setdefault(vid, []).extend(p['src'] for p in d.get('parts', []))
        for vid, v in rig['views'].items():
            srcs = [p['src'] for p in v['parts']] + ears.get(vid, [])
            ims = []
            for s in srcs:
                im = cv2.imread(str(base / s), cv2.IMREAD_UNCHANGED)
                if im is not None:
                    ims.append((s, im))
            if not ims:
                continue
            order = sorted(range(len(ims)), key=lambda i: -ims[i][1].shape[0])
            width = max(max(im.shape[1] for _, im in ims), int(np.sqrt(sum(im.shape[0] * im.shape[1] for _, im in ims)) * 1.15))
            pos, H = pack([(ims[i][1].shape[1], ims[i][1].shape[0]) for i in order], width)
            atlas = np.zeros((H, width, 4), np.uint8)
            rects = {}
            for (x, y), i in zip(pos, order):
                s, im = ims[i]
                if im.shape[2] == 3:
                    im = np.dstack([im, np.full(im.shape[:2], 255, np.uint8)])
                atlas[y:y + im.shape[0], x:x + im.shape[1]] = im
                rects[s] = [x, y, im.shape[1], im.shape[0]]
            cv2.imwrite(str(base / 'atlas' / f'{vid}.webp'), atlas, [cv2.IMWRITE_WEBP_QUALITY, 92])
            json.dump(dict(w=width, h=H, src=f'atlas/{vid}.webp', rects=rects), open(base / 'atlas' / f'{vid}.json', 'w'), separators=(',', ':'))
            print(char, vid, width, H, len(rects))


if __name__ == '__main__':
    main(sys.argv[1:] or ['member-43', 'member-43d'])
