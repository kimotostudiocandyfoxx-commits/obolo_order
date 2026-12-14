"""Animal ears on the hood for the painted rig (likeness lab, client 2026-12-14). The ears were painted once onto the front
view's hood (GPT-Image edit, art/likeness/ears-<kind>.alpha.png, made from src/likeness/ears-src.png = view x 250..770,
y -260..260 at 1024 px). Cut into: the repainted hood top (`ear_cap`, rigid on the head) and the two ears (own bones,
parented to the head, so they twitch). Writes public/rig/member-a/ears/<kind>.json (merged by /lab/rig?ears=<kind>).
    python3 ears.py fox cat rabbit bear
"""
import json, os, sys
import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
P = lambda *a: os.path.join(ROOT, *a)
old = cv2.imread(P('design/style-ac/rig/src/likeness/ears-src.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
mask = cv2.imread(P('design/style-ac/rig/src/likeness/ears-mask.png'), 0) > 127
k = 1024 / 520
X0, Y0 = 250, -260
hood_top = int((6 - Y0) * k)
OUT = P('apps/web/public/rig/member-a/ears')
os.makedirs(OUT, exist_ok=True)
fe = np.zeros((1024, 1024), np.float32)
fe[mask] = 1
fe = cv2.GaussianBlur(cv2.erode(fe, np.ones((9, 9), np.uint8)), (0, 0), 9)


def save(name, rgba):
    ys, xs = np.where(rgba[..., 3] > 8)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    vw, vh = max(1, round((x1 - x0) / k)), max(1, round((y1 - y0) / k))
    cv2.imwrite(f'{OUT}/{name}.webp', cv2.resize(rgba[y0:y1, x0:x1], (vw, vh), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 92])
    return dict(x=round(X0 + x0 / k), y=round(Y0 + y0 / k), w=vw, h=vh, xs=xs, ys=ys)


for e in sys.argv[1:]:
    new = cv2.imread(P(f'design/style-ac/rig/art/likeness/ears-{e}.alpha.png'), cv2.IMREAD_UNCHANGED).astype(np.float32)
    if new.shape[:2] != (1024, 1024):
        new = cv2.resize(new, (1024, 1024))
    na = new[..., 3] / 255
    ear = ((na > 0.4) & (old[..., 3] < 100) & mask).astype(np.uint8) * 255
    ear = cv2.morphologyEx(ear, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(ear)
    keep = sorted(range(1, n), key=lambda i: -st[i, 4])[:2]
    ear = np.isin(lab, keep).astype(np.uint8) * 255
    # reach DOWN into the hood top (anchor at the kernel's bottom), so a small twitch never opens a gap at the base
    ear = cv2.dilate(ear, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 61)), anchor=(4, 60))
    ea = cv2.GaussianBlur(ear, (0, 0), 2.5).astype(np.float32) / 255 * na
    cap = np.dstack([new[..., :3], fe * na * 255]).astype(np.uint8)
    c = save(f'{e}-cap', cap)
    parts = [{'id': 'ear_cap', 'src': f'ears/{e}-cap.webp', 'x': c['x'], 'y': c['y'], 'w': c['w'], 'h': c['h'], 'z': 5.2, 'bones': ['head'], 'grid': [2, 2]}]
    bones = []
    for side, (xa, xb) in {'r': (0, 516), 'l': (516, 1024)}.items():  # the viewer's left half = the figure's right ear
        sub = np.zeros((1024, 1024, 4), np.uint8)
        sub[:, xa:xb, :3] = new[:, xa:xb, :3]
        sub[:, xa:xb, 3] = (ea[:, xa:xb] * 255).astype(np.uint8)
        if not (sub[..., 3] > 8).any():
            continue
        d = save(f'{e}-{side}', sub)
        tipy = d['ys'].min()
        tipx = d['xs'][d['ys'].argmin()]
        bx = X0 + float(np.median(d['xs'][d['ys'] > d['ys'].max() - 60])) / k
        bones.append({'id': f'ear_{side}', 'parent': 'head', 'x': round(bx, 1), 'y': round(Y0 + (d['ys'].max() - 40) / k, 1), 'tx': round(X0 + tipx / k, 1), 'ty': round(Y0 + tipy / k, 1)})
        parts.append({'id': f'ear_{side}', 'src': f'ears/{e}-{side}.webp', 'x': d['x'], 'y': d['y'], 'w': d['w'], 'h': d['h'], 'z': 5.5, 'bones': [f'ear_{side}'], 'grid': [3, 4]})
    json.dump({'front': {'bones': bones, 'parts': parts}}, open(f'{OUT}/{e}.json', 'w'))
    print(e, [(p['id'], p['y'], p['h']) for p in parts])
