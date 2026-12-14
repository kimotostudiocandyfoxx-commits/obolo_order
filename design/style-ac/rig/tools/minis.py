"""
Planet minis (client 2026-12-14): cut the shared mini pictures into rig parts and write each planet's rig.json.

  python3 design/style-ac/rig/tools/minis.py <kororin-master.png> <mufo.webp>

In:  design/style-ac/rig/minis/art/minis/{body,body-noarms,wings,ears}.alpha.png (painted once, GPT-Image),
     the kororin master (apps/api/assets/kororin-k1-master.png) and the empty ムーフォー
     (apps/web/public/planets/mars-trip/mufo/empty-black.webp) — both already in the app, no new painting.
Out: apps/web/public/rig/minis/{jupiter,mars,saturn}/rig.json + parts, apps/web/public/rig/minis/ears/*
"""
import json
import os
import sys

import cv2
import numpy as np
from PIL import Image

ART = 'design/style-ac/rig/minis/art/minis'
OUT = 'apps/web/public/rig/minis'
S = 0.5  # the chibi body (1024) is used at half size: a view of 512


def load(p):
    return np.array(Image.open(p).convert('RGBA')).astype(np.float32)


def save(arr, path, q=88):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=q, method=6)


def crop_part(arr, path, pad=2):
    """trim to the alpha, save; returns x, y, w, h in the array's px"""
    a = arr[:, :, 3]
    ys, xs = np.where(a > 3)
    if not len(xs):
        raise SystemExit(f'empty part {path}')
    x0, x1 = max(0, xs.min() - pad), min(arr.shape[1], xs.max() + 1 + pad)
    y0, y1 = max(0, ys.min() - pad), min(arr.shape[0], ys.max() + 1 + pad)
    save(arr[y0:y1, x0:x1], path)
    return int(x0), int(y0), int(x1 - x0), int(y1 - y0)


def resize(arr, k):
    h, w = arr.shape[:2]
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGBA').resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    return np.array(im).astype(np.float32)


def feather(mask, r):
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), r) if r > 0 else mask.astype(np.float32)


def hsv(arr):
    rgb = np.clip(arr[:, :, :3], 0, 255).astype(np.uint8)
    h = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV_FULL).astype(np.float32)
    return h[:, :, 0] / 255.0, h[:, :, 1] / 255.0, h[:, :, 2] / 255.0


# ---------------------------------------------------------------- the chibi body: head, torso, arms (1024 px)
body = load(f'{ART}/body.alpha.png')
noarms = load(f'{ART}/body-noarms.alpha.png')
H, W = body.shape[:2]
ba = body[:, :, 3] / 255.0
na = noarms[:, :, 3] / 255.0
ys, xs = np.where(ba > 0.5)
cx = float((xs.min() + xs.max()) / 2)
ground = float(ys.max())
top = float(ys.min())

# arms: in the armed picture but not the same in the armless one, on the sides, between the shoulders and the hands
diff = np.abs(body[:, :, :3] - noarms[:, :, :3]).sum(2) / 3
yy, xx = np.mgrid[0:H, 0:W]
side = (np.abs(xx - cx) > 120) & (yy > 430) & (yy < 820)
arm = (ba > 0.5) & ((na < 0.5) | (diff > 38)) & side
arm = cv2.morphologyEx(arm.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, lab, stats, _ = cv2.connectedComponentsWithStats(arm)
keep = np.zeros_like(arm)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] > 1500:
        keep[lab == i] = 1
arm = cv2.dilate(keep, np.ones((7, 7), np.uint8)) * (ba > 0.05)
armA = feather(arm, 1.2) * ba
arms = body.copy()
arms[:, :, 3] = armA * 255
# the torso: the armless painting, kept inside the armed figure's outline (the armless robe flares wider)
outline = cv2.dilate((ba > 0.3).astype(np.uint8), np.ones((9, 9), np.uint8))
torso = noarms.copy()
torso[:, :, 3] = np.minimum(na, feather(outline, 2)) * 255
# head / torso split under the chin, softly (the head is drawn over the torso)
NECK = 440
headA = np.clip((NECK + 26 - yy) / 26.0, 0, 1)
head = noarms.copy()
head[:, :, 3] = na * 255 * headA
torso_low = torso.copy()
torso_low[:, :, 3] *= np.clip((yy - (NECK - 60)) / 20.0, 0, 1)

# the face window: the skin inside the hood (hue 0.02–0.12, light), its ellipse
h_, s_, v_ = hsv(noarms)
skin = (h_ > 0.02) & (h_ < 0.13) & (s_ > 0.12) & (s_ < 0.55) & (v_ > 0.7) & (yy > 150) & (yy < 420) & (np.abs(xx - cx) < 190) & (na > 0.9)
skin = cv2.morphologyEx(skin.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
sy, sx = np.where(skin > 0)
fx, fy = float(sx.mean()), float(sy.mean())
frx = float(np.percentile(np.abs(sx - fx), 96))
fry = float(np.percentile(np.abs(sy - fy), 96))
print('face window', fx, fy, frx, fry)

# the hood's top edge, for the ears
def silhouette_top(a, x):
    col = np.where(a[:, int(x)] > 0.5)[0]
    return float(col.min()) if len(col) else top


left_ear_x, right_ear_x = cx - 118, cx + 118


def write_body_parts(d, k, ox, oy, ycut=None):
    """the chibi parts into folder d at scale k, shifted by (ox, oy) view px; returns part list (view px)"""
    parts = []
    for pid, arr, z, bones, grid, extra in (
        ('torso', torso_low, 2, ['body'], [6, 8], {'sway': {'amp': 3, 'from': 'top', 'speed': 0.8}, 'breathe': (NECK + 40) * k + oy}),
        ('arms', None, 3, None, None, None),
        ('head', head, 6, ['head'], [4, 4], {}),
    ):
        if pid == 'arms':
            for side_id, m in (('arm_r', xx < cx), ('arm_l', xx >= cx)):
                a2 = arms.copy()
                a2[:, :, 3] *= m
                x, y, w, h = crop_part(resize(a2, k), f'{d}/{side_id}.webp')
                parts.append({'id': side_id, 'src': f'{side_id}.webp', 'x': x + ox, 'y': y + oy, 'w': w, 'h': h, 'z': 3, 'bones': [side_id], 'grid': [3, 5], 'paint': 'robe'})
            continue
        if ycut is not None:
            arr = arr.copy()
            arr[:, :, 3] *= np.clip((ycut - yy) / 12.0, 0, 1)
        x, y, w, h = crop_part(resize(arr, k), f'{d}/{pid}.webp')
        p = {'id': pid, 'src': f'{pid}.webp', 'x': x + ox, 'y': y + oy, 'w': w, 'h': h, 'z': z, 'bones': bones, 'grid': grid, 'paint': 'robe'}
        p.update(extra)
        parts.append(p)
    return parts


def chibi_bones(k, ox, oy):
    P = lambda x, y: (round(x * k + ox, 1), round(y * k + oy, 1))
    root = P(cx, ground)
    neck = P(cx, NECK)
    sh_r = P(cx - 150, 500)
    sh_l = P(cx + 150, 500)
    return [
        {'id': 'root', 'x': root[0], 'y': root[1]},
        {'id': 'body', 'parent': 'root', 'x': root[0], 'y': P(cx, 700)[1], 'tx': neck[0], 'ty': neck[1]},
        {'id': 'head', 'parent': 'body', 'x': neck[0], 'y': neck[1], 'tx': P(cx, 120)[0], 'ty': P(cx, 120)[1]},
        {'id': 'arm_r', 'parent': 'body', 'x': sh_r[0], 'y': sh_r[1], 'tx': P(cx - 230, 740)[0], 'ty': P(cx - 230, 740)[1]},
        {'id': 'arm_l', 'parent': 'body', 'x': sh_l[0], 'y': sh_l[1], 'tx': P(cx + 230, 740)[0], 'ty': P(cx + 230, 740)[1]},
    ]


def face_def(k, ox, oy, bone='head', z=6.5):
    return {'x': round(fx * k + ox, 1), 'y': round(fy * k + oy, 1), 'rx': round(frx * k * 0.93, 1), 'ry': round(fry * k * 0.93, 1), 'bone': bone, 'z': z}


def ears_def(k, ox, oy, size, bone='head', z=5.5):
    yl = silhouette_top(ba, left_ear_x)
    yr = silhouette_top(ba, right_ear_x)
    inset = 0.22 * size / k
    return {'l': [round(left_ear_x * k + ox, 1), round((yl + inset) * k + oy, 1)], 'r': [round(right_ear_x * k + ox, 1), round((yr + inset) * k + oy, 1)], 'size': round(size, 1), 'z': z, 'tiltL': -0.28, 'tiltR': 0.28, 'bone': bone}


# ---------------------------------------------------------------- the ears: five pairs from one sheet
ears = load(f'{ART}/ears.alpha.png')
ea = ears[:, :, 3] > 40
cols = ea.any(0)
runs, start = [], None
for x, v in enumerate(cols):
    if v and start is None:
        start = x
    if not v and start is not None:
        runs.append((start, x))
        start = None
if start is not None:
    runs.append((start, len(cols)))
# five pairs, left to right; a pair painted touching is split at its thinnest column near the middle
widths = [b - a for a, b in runs]
groups, i = [], 0
while i < len(runs) and len(groups) < 5:
    a, b = runs[i]
    if i + 1 < len(runs) and widths[i] < 0.62 * max(widths) and widths[i + 1] < 0.62 * max(widths) and runs[i + 1][0] - b < 12:
        groups.append([(a, b), runs[i + 1]])
        i += 2
    else:
        mid = ea[:, a + int((b - a) * 0.3): a + int((b - a) * 0.7)].sum(0)
        cut = a + int((b - a) * 0.3) + int(np.argmin(mid))
        groups.append([(a, cut), (cut, b)])
        i += 1
if len(groups) != 5:
    raise SystemExit(f'expected 5 ear pairs, got {len(groups)}: {runs}')
kinds = ['fox', 'cat', 'rabbit', 'bear', 'hamster']
ear_json = {}
ref_h = None
xcol = np.arange(ea.shape[1])[None, :]
for (kind, pair_cols) in zip(kinds, groups):
    pair = {}
    for side_id, (a, b) in zip(('l', 'r'), pair_cols):
        a2 = ears.copy()
        a2[:, :, 3] *= ((xcol >= a) & (xcol < b))
        x, y, w, h = crop_part(a2, f'{OUT}/ears/{kind}-{side_id}.webp', pad=1)
        pair[side_id] = {'src': f'{kind}-{side_id}.webp', 'w': w, 'h': h}
    if kind == 'fox':
        ref_h = max(pair['l']['h'], pair['r']['h'])
    ear_json[kind] = pair
for kind in kinds:
    ear_json[kind]['ref'] = ref_h
json.dump(ear_json, open(f'{OUT}/ears/ears.json', 'w'), indent=1)

# ---------------------------------------------------------------- Jupiter: the butterfly
d = f'{OUT}/jupiter'
wings = load(f'{ART}/wings.alpha.png')
wa = wings[:, :, 3] > 30
wys, wxs = np.where(wa)
wcx = float((wxs.min() + wxs.max()) / 2)
k_w = ((xs.max() - xs.min()) * 1.72 * S) / (wxs.max() - wxs.min())  # the wings well wider than the body
WJ = 640
ox = WJ / 2 - cx * S
oy = 40
parts = write_body_parts(d, S, ox, oy)
root_x = cx * S + ox
wing_y = 455 * S + oy  # between the shoulders
for side_id, m in (('wing_r', np.mgrid[0:wings.shape[0], 0:wings.shape[1]][1] < wcx), ('wing_l', np.mgrid[0:wings.shape[0], 0:wings.shape[1]][1] >= wcx)):
    a2 = wings.copy()
    a2[:, :, 3] *= m
    sm = resize(a2, k_w)
    x, y, w, h = crop_part(sm, f'{d}/{side_id}.webp')
    # place: the wings' centre line on the body's centre, their middle height at the shoulders
    gx = root_x - wcx * k_w
    gy = wing_y - ((wys.min() + wys.max()) / 2) * k_w
    parts.append({'id': side_id, 'src': f'{side_id}.webp', 'x': round(x + gx, 1), 'y': round(y + gy, 1), 'w': w, 'h': h, 'z': 1, 'bones': [side_id], 'grid': [4, 4]})
bones = chibi_bones(S, ox, oy)
bones += [
    {'id': 'wing_r', 'parent': 'body', 'x': round(root_x - 6, 1), 'y': round(wing_y, 1)},
    {'id': 'wing_l', 'parent': 'body', 'x': round(root_x + 6, 1), 'y': round(wing_y, 1)},
]
jup = {
    'id': 'jupiter', 'kind': 'butterfly', 'w': WJ, 'h': round(H * S + oy + 10), 'height': round((ground - top) * S, 1), 'ground': round(ground * S + oy, 1), 'cx': round(root_x, 1),
    'bones': bones, 'parts': parts, 'face': face_def(S, ox, oy), 'ears': ears_def(S, ox, oy, 92),
}
json.dump(jup, open(f'{d}/rig.json', 'w'), indent=1)

# ---------------------------------------------------------------- Mars: the rider in the ムーフォー
d = f'{OUT}/mars'
mufo = load(sys.argv[2])
KM = 1.7
mufo = resize(mufo, KM)
MH, MW = mufo.shape[:2]
RIM = 100 * KM  # the cockpit's rim in the saucer picture
back = mufo.copy()
x, y, w, h = crop_part(back, f'{d}/saucer.webp')
mparts = [{'id': 'saucer', 'src': 'saucer.webp', 'x': x, 'y': y, 'w': w, 'h': h, 'z': 0, 'bones': ['root'], 'grid': [2, 2]}]
myy = np.mgrid[0:MH, 0:MW][0]
front = mufo.copy()
front[:, :, 3] *= np.clip((myy - (RIM - 6)) / 8.0, 0, 1)
x, y, w, h = crop_part(front, f'{d}/front.webp')
mparts.append({'id': 'front', 'src': 'front.webp', 'x': x, 'y': y, 'w': w, 'h': h, 'z': 8, 'bones': ['root'], 'grid': [2, 2]})
mh, ms, mv = hsv(mufo)
glass = mufo.copy()
gl_a = np.clip((mv - 0.62) * 3.0, 0, 1) * (ms < 0.42) * (myy < RIM - 4)
glass[:, :, 3] = mufo[:, :, 3] * gl_a
x, y, w, h = crop_part(glass, f'{d}/glass.webp')
mparts.append({'id': 'glass', 'src': 'glass.webp', 'x': x, 'y': y, 'w': w, 'h': h, 'z': 12, 'bones': ['root'], 'grid': [2, 2], 'paint': 'glass'})
# the rider: the chibi's head, chest and arms, scaled into the cockpit (its neck just above the rim)
KR = 0.5
seat_x = 195 * KM
neck_y = RIM - 22
rox = seat_x - cx * KR
roy = neck_y - NECK * KR
rparts = write_body_parts(d, KR, rox, roy, ycut=(RIM + 40 - roy) / KR)
for p in rparts:
    p['z'] += 3
    if p['id'] == 'torso':
        p['bones'] = ['rider']
        p.pop('breathe', None)
rb = chibi_bones(KR, rox, roy)
rider_y = round(neck_y + 50 * KR * 2, 1)
mbones = [{'id': 'root', 'x': round(MW / 2, 1), 'y': round(MH * 0.92, 1)}, {'id': 'rider', 'parent': 'root', 'x': round(seat_x, 1), 'y': rider_y, 'tx': round(seat_x, 1), 'ty': round(neck_y, 1)}]
for b in rb:
    if b['id'] in ('root', 'body'):
        continue
    b['parent'] = 'rider'
    mbones.append(b)
mars = {
    'id': 'mars', 'kind': 'mufo', 'w': MW, 'h': MH, 'height': round(MH * 0.98, 1), 'ground': round(MH * 0.97, 1), 'cx': round(MW / 2, 1),
    'bones': mbones, 'parts': mparts + rparts, 'face': face_def(KR, rox, roy, z=6.5 + 3), 'ears': ears_def(KR, rox, roy, 92 * KR / S, z=5.5 + 3),
}
json.dump(mars, open(f'{d}/rig.json', 'w'), indent=1)

# ---------------------------------------------------------------- Saturn: the kororin ball
d = f'{OUT}/saturn'
ball = load(sys.argv[1])
bh, bw = ball.shape[:2]
bal = ball[:, :, 3] > 128
bys, bxs = np.where(bal)
bcx, bcy = float((bxs.min() + bxs.max()) / 2), float((bys.min() + bys.max()) / 2)
br = float((bxs.max() - bxs.min()) / 2)
kh, ks, kv = hsv(ball)
byy, bxx = np.mgrid[0:bh, 0:bw]
inner = ((bxx - bcx) ** 2 + (byy - bcy) ** 2) < (br * 0.82) ** 2
dark = (kv < 0.28) & inner
pink = (ks > 0.25) & ((kh > 0.88) | (kh < 0.03)) & (kv > 0.75) & inner & (np.abs(byy - bcy) < br * 0.4)
n, lab, stats, cents = cv2.connectedComponentsWithStats(dark.astype(np.uint8))
blobs = sorted([i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > 40], key=lambda i: -stats[i, cv2.CC_STAT_AREA])
eyes = sorted([cents[i] for i in blobs[:2]], key=lambda c: c[0])
er = float(np.sqrt(stats[blobs[0], cv2.CC_STAT_AREA] / np.pi))
mouth_pts = [cents[i] for i in blobs[2:6]]
mouth = (float(np.mean([p[0] for p in mouth_pts])), float(np.mean([p[1] for p in mouth_pts]))) if mouth_pts else ((eyes[0][0] + eyes[1][0]) / 2, eyes[0][1] + er * 2.2)
n2, lab2, stats2, cents2 = cv2.connectedComponentsWithStats(pink.astype(np.uint8))
blush = sorted([cents2[i] for i in range(1, n2) if stats2[i, cv2.CC_STAT_AREA] > 60], key=lambda c: c[0])
blush = [blush[0], blush[-1]] if len(blush) >= 2 else [(eyes[0][0] - er * 1.5, eyes[0][1] + er * 1.8), (eyes[1][0] + er * 1.5, eyes[1][1] + er * 1.8)]
hole = cv2.dilate((dark | pink).astype(np.uint8), np.ones((9, 9), np.uint8))
rgb = np.clip(ball[:, :, :3], 0, 255).astype(np.uint8)
clean = cv2.inpaint(rgb, hole, 9, cv2.INPAINT_TELEA)
ball2 = ball.copy()
ball2[:, :, :3] = clean
x, y, w, h = crop_part(ball2, f'{d}/ball.webp')
sat = {
    'id': 'saturn', 'kind': 'kororin', 'w': bw, 'h': bh, 'height': round(br * 2, 1), 'ground': round(bcy + br, 1), 'cx': round(bcx, 1),
    'bones': [{'id': 'root', 'x': round(bcx, 1), 'y': round(bcy + br, 1)}],
    'parts': [{'id': 'ball', 'src': 'ball.webp', 'x': x, 'y': y, 'w': w, 'h': h, 'z': 1, 'bones': ['root'], 'grid': [2, 2], 'paint': 'ball'}],
    'dots': {'eyes': [[round(e[0], 1), round(e[1], 1)] for e in eyes], 'r': round(er * 1.45, 1), 'mouth': [round(mouth[0], 1), round(mouth[1], 1)], 'blush': [[round(b[0], 1), round(b[1], 1)] for b in blush]},
}
ex = 0.33 * br
def ball_top(x):
    return bcy - np.sqrt(max(0.0, br * br - (x - bcx) ** 2))
size = br * 0.42
sat['ears'] = {'l': [round(bcx - ex, 1), round(ball_top(bcx - ex) + size * 0.25, 1)], 'r': [round(bcx + ex, 1), round(ball_top(bcx + ex) + size * 0.25, 1)], 'size': round(size, 1), 'z': 0.5, 'tiltL': -0.35, 'tiltR': 0.35, 'bone': 'root'}
json.dump(sat, open(f'{d}/rig.json', 'w'), indent=1)
print('ok', {k: v for k, v in sat['dots'].items()})
