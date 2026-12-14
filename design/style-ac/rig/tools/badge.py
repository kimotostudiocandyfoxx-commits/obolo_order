"""The likeness lab's hood badge (client 2026-12-14): the painted moon badge (art/likeness/emblem-moon.alpha.png, made on
src/likeness/ears-src.png) cut out by its difference from the plain hood (the model placed it a little outside the mask),
written as a rigid head part: public/rig/member-a/ears/moon.json (/lab/rig?mark=moon)."""
import json, os
import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
P = lambda *a: os.path.join(ROOT, *a)
k, X0, Y0 = 1024 / 520, 250, -260
old = cv2.imread(P('design/style-ac/rig/src/likeness/ears-src.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
new = cv2.imread(P('design/style-ac/rig/art/likeness/emblem-moon.alpha.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
# the badge as painted (the model placed it a little above the mask): an ellipse measured on the picture
blob = np.zeros((1024, 1024), np.uint8)
cv2.ellipse(blob, (365, 697), (38, 49), -25, 0, 360, 255, -1)
a = cv2.GaussianBlur(blob, (0, 0), 1.5).astype(np.float32) / 255 * new[..., 3] / 255
rgba = np.dstack([new[..., :3], a * 255]).astype(np.uint8)
ys, xs = np.where(rgba[..., 3] > 8)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
vw, vh = round((x1 - x0) / k), round((y1 - y0) / k)
cv2.imwrite(P('apps/web/public/rig/member-a/ears/moon-badge.webp'), cv2.resize(rgba[y0:y1, x0:x1], (vw, vh), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 92])
json.dump({'front': {'bones': [], 'parts': [{'id': 'badge', 'src': 'ears/moon-badge.webp', 'x': round(X0 + x0 / k), 'y': round(Y0 + y0 / k), 'w': vw, 'h': vh, 'z': 5.3, 'bones': ['head'], 'grid': [2, 2]}]}}, open(P('apps/web/public/rig/member-a/ears/moon.json'), 'w'))
print('badge', vw, vh)
