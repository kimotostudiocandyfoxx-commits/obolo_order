"""Persona v7 in the app (client 2026-12-13): the edit masks for the 16 starter bodies' "hairless inside the hood" repaint.
White = repaint: the head ellipse (from YuNet on the body) grown, plus the shoulders and upper chest where long hair fell.
Run from the repo root: FACE_MODELS=<dir> python3 design/style-ac/persona-system/p7app/tools/masks.py"""
import json, os, sys
from pathlib import Path
import cv2
import numpy as np
sys.path.insert(0, 'design/style-ac/persona-system/concepts7/tools')
from geom import best_face, yaw  # noqa: E402

SRC = Path('design/style-ac/persona-system/concepts4/bodies')
OUT = Path('design/style-ac/persona-system/p7app/masks')
OUT.mkdir(parents=True, exist_ok=True)
BODIES = ['c01-f', 'c03-f', 'c05-f', 'c07-f', 'c09-f', 'c11-f', 'c13-f', 'c16-f', 'c04-m', 'c08-m', 'c15-m', 'c17-m', 'c18-m', 'c19-m', 'c20-m', 'c21-m']
geo = {}
for b in BODIES:
    im = cv2.imread(str(SRC / f'{b}.jpg'))
    H, W = im.shape[:2]
    f = best_face(im, top=0.45)
    old = cv2.imread(str(SRC / f'{b}.mask.png'), 0) > 127
    m = np.zeros((H, W), np.uint8)
    if f is not None:
        x, y, w, h = [float(v) for v in f[:4]]
        cx, cy = x + w / 2, y + h * 0.5
        cv2.ellipse(m, (int(cx), int(cy)), (int(w * 0.95), int(h * 1.05)), 0, 0, 360, 255, -1)
        # shoulders and upper chest (where long hair would fall), a soft trapezoid under the head
        top, bot = int(y + h * 1.05), int(y + h * 2.6)
        pts = np.array([[cx - w * 0.9, top], [cx + w * 0.9, top], [cx + w * 1.5, bot], [cx - w * 1.5, bot]], np.int32)
        cv2.fillPoly(m, [pts], 255)
        geo[b] = dict(face=[round(v, 1) for v in [x, y, w, h]], lm=[round(float(v), 1) for v in f[4:14]], yaw=round(yaw(f), 3), score=round(float(f[14]), 3))
    else:
        ys, xs = old.nonzero()
        cx, cy, rw, rh = xs.mean(), ys.mean(), (xs.max() - xs.min()) / 2, (ys.max() - ys.min()) / 2
        cv2.ellipse(m, (int(cx), int(cy)), (int(rw * 1.3), int(rh * 1.3)), 0, 0, 360, 255, -1)
        geo[b] = dict(face=None)
    m = np.maximum(m, (old * 255).astype(np.uint8))
    cv2.imwrite(str(OUT / f'{b}-edit.png'), m)
    print(b, geo[b].get('yaw'), geo[b].get('score'))
json.dump(geo, open(OUT / 'geo.json', 'w'), indent=1)
