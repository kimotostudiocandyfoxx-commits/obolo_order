"""Persona v7 in the app (client 2026-12-13): measure the 16 starter bodies once and write the app's assets.
Run from the repo root:  FACE_MODELS=<dir with face_detection_yunet_2023mar.onnx> python3 design/style-ac/persona-system/p7app/tools/prep.py
In:  p7app/out/stand/<b>.jpg (painted) + <b>.png (cut), p7app/out/fly/<b>.alpha.png (transparent)
Out: apps/api/assets/persona7/<b>/{stand,fly}.{jpg,alpha.png,base.png,zone.png,skin.png,accent.png,json}
     apps/web/public/look/p7/{backdrop/<b>.webp, accent/<b>.png, meta/<b>.json}   (the choice screen and live previews)
Geometry as pipe.py (concepts7): YuNet face -> head ellipse -> head crop box (hood: 4.8 x rx wide, 2:3) -> base (head)
and zone (inside the hood opening and down the chest, where long hair may fall). Skin: inside the figure, skin-coloured
like the template face, away from the head (hands, wrists). Accent: the outfit's leading coloured part (the strongest hue
of the clothes, away from head and skin) — recoloured in code."""
import json, os, sys
from pathlib import Path
import cv2
import numpy as np

ROOT = Path('.')
P = ROOT / 'design/style-ac/persona-system/p7app'
API = ROOT / 'apps/api/assets/persona7'
WEB = ROOT / 'apps/web/public/look/p7'
M = os.environ.get('FACE_MODELS', '')
BODIES = ['c01-f', 'c03-f', 'c05-f', 'c07-f', 'c09-f', 'c11-f', 'c13-f', 'c16-f',
          'c04-m', 'c08-m', 'c15-m', 'c17-m', 'c18-m', 'c19-m', 'c20-m', 'c21-m']
_det = None


def det():
    global _det
    if _det is None:
        _det = cv2.FaceDetectorYN.create(f'{M}/face_detection_yunet_2023mar.onnx', '', (320, 320), 0.5, 0.3, 5000)
    return _det


GEO = json.load(open(P / 'masks/geo.json'))


def best_face(im, prior=None, top=0.4, scale=2.0):
    """the head's face: near the concept body's face (stand: masks.py geo.json) or the highest clear face (fly) — never
    a hand or a chest ornament"""
    src = im[: int(im.shape[0] * top)]
    big = cv2.resize(src, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    d = det(); d.setInputSize((big.shape[1], big.shape[0]))
    _, fs = d.detect(big)
    fs = [] if fs is None else [np.concatenate([f[:14] / scale, f[14:15]]) for f in fs]
    # eyes above the nose above the mouth
    fs = [f for f in fs if f[5] < f[9] < f[11] and f[7] < f[9] < f[13]]
    if prior is not None:
        px, py = prior[0] + prior[2] / 2, prior[1] + prior[3] / 2
        near = [f for f in fs if np.hypot(f[0] + f[2] / 2 - px, f[1] + f[3] / 2 - py) < prior[2] * 0.6]
        return max(near, key=lambda f: f[14]) if near else None
    good = [f for f in fs if f[14] >= 0.7] or fs
    return min(good, key=lambda f: f[1]) if good else None


def lab(bgr):
    """sRGB -> Lab (D65), the same formula as shared persona7.ts rgbToLab"""
    rgb = bgr[..., ::-1].astype(np.float64) / 255
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    R, G, B = lin[..., 0], lin[..., 1], lin[..., 2]
    x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
    y = R * 0.2126 + G * 0.7152 + B * 0.0722
    z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
    f = lambda t: np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)
    fx, fy, fz = f(x), f(y), f(z)
    return np.stack([116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)], -1).astype(np.float32)


def cheeks(shape, f):
    m = np.zeros(shape[:2], np.uint8)
    rex, rey, lex, ley, nx, ny, rmx, rmy, lmx, lmy = f[4:14]
    r = max(3, int(np.hypot(lex - rex, ley - rey) * 0.16))
    for (ex, ey), (mx, my) in (((rex, rey), (rmx, rmy)), ((lex, ley), (lmx, lmy))):
        cv2.circle(m, (int(ex * 0.5 + mx * 0.5), int(ey * 0.55 + my * 0.45)), r, 255, -1)
    return m > 0


def skin_of(L, sel):
    px = L[sel]
    lo, hi = np.percentile(px[:, 0], [20, 80])
    px = px[(px[:, 0] >= lo) & (px[:, 0] <= hi)]
    return np.median(px, 0)


def yaw(f):
    mid = (f[4] + f[6]) / 2
    return float((f[8] - mid) / max(1.0, np.hypot(f[6] - f[4], f[7] - f[5])))


def one(b, pose):
    if pose == 'stand':
        im = cv2.imread(str(P / f'out/stand/{b}.jpg'))
        cut = cv2.imread(str(P / f'out/stand/{b}.png'), cv2.IMREAD_UNCHANGED)
        alpha = cv2.resize(cut[..., 3], (im.shape[1], im.shape[0]))
    else:
        rgba = cv2.imread(str(P / f'out/fly/{b}.alpha.png'), cv2.IMREAD_UNCHANGED)
        alpha = rgba[..., 3]
        a = alpha[..., None] / 255.0
        im = (rgba[..., :3] * a + 128 * (1 - a)).astype(np.uint8)
    H, W = im.shape[:2]
    f = best_face(im, GEO[b]['face'] if pose == 'stand' else None)
    if f is None:
        print('NO FACE', b, pose); return None
    x, y, w, h = f[:4]
    cx, cy, rx, ry = int(x + w / 2), int(y + h * 0.5), int(w * 0.64), int(h * 0.70)
    nw, nb = int(w * 0.28), int(y + h * 1.55)
    cw = int(rx * 4.8); ch = int(cw * 1.5)
    x0 = max(0, min(W - cw, cx - cw // 2)); y0 = max(0, min(H - ch, cy - int(rx * 2.0)))
    base = np.zeros((H, W), np.uint8)
    cv2.ellipse(base, (cx, cy), (int(rx * 1.12), int(ry * 1.1)), 0, 0, 360, 255, -1)
    cv2.rectangle(base, (cx - nw, int(cy + 0.6 * ry)), (cx + nw, nb), 255, -1)
    zone = base.copy()
    cv2.rectangle(zone, (int(cx - 2.0 * rx), int(cy + 0.3 * ry)), (int(cx + 2.0 * rx), int(cy + 8.0 * ry)), 255, -1)
    crop = np.zeros_like(zone); crop[y0:y0 + ch, x0:x0 + cw] = 255
    zone &= crop
    L = lab(im)
    fs = skin_of(L, cheeks(im.shape, f))
    sil = cv2.erode((alpha > 128).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    away = cv2.dilate(base, np.ones((41, 41), np.uint8)) == 0
    skinlike = (np.hypot(L[..., 1] - fs[1], L[..., 2] - fs[2]) < 8) & (L[..., 0] - fs[0] > -22) & (L[..., 0] - fs[0] < 30)
    sk = (skinlike & sil & away).astype(np.uint8)
    sk = cv2.morphologyEx(sk, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    sk = cv2.morphologyEx(sk, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    n, lb, st, _ = cv2.connectedComponentsWithStats(sk)
    skin = np.zeros((H, W), np.uint8)
    # the hands: the few biggest compact skin parts below the face (a hand, a wrist), never a stretch of cloth
    parts = [i for i in range(1, n) if 250 <= st[i, cv2.CC_STAT_AREA] <= 14000 and st[i, cv2.CC_STAT_TOP] > y + h
             and st[i, cv2.CC_STAT_AREA] / (st[i, cv2.CC_STAT_WIDTH] * st[i, cv2.CC_STAT_HEIGHT]) > 0.3
             and max(st[i, cv2.CC_STAT_WIDTH], st[i, cv2.CC_STAT_HEIGHT]) < w * 2.2]
    for i in sorted(parts, key=lambda i: -st[i, cv2.CC_STAT_AREA])[:3]:
        skin[lb == i] = 255
    # the accent: the clothes' strongest hue (chroma-weighted histogram), away from the head and skin
    C = np.hypot(L[..., 1], L[..., 2]); hue = (np.degrees(np.arctan2(L[..., 2], L[..., 1])) + 360) % 360
    # coloured cloth only (a white or cream fabric in warm light is not an accent), never the skin's own hue
    accent = np.zeros((H, W), np.uint8); peak = 0
    skin_h = (np.degrees(np.arctan2(fs[2], fs[1])) + 360) % 360
    off_skin = np.abs(((hue - skin_h + 180) % 360) - 180) > 18
    # a dark outfit's accent is its trim (gold, teal): the chroma floor steps down until there is a readable accent
    for floor in (26, 18, 12):
        cloth = sil & away & (skin == 0) & (C > floor) & (L[..., 0] > 12) & off_skin
        if cloth.sum() < 500:
            continue
        hist, _ = np.histogram(hue[cloth], bins=36, range=(0, 360), weights=C[cloth] ** 2)
        hist = hist + np.roll(hist, 1) * 0.5 + np.roll(hist, -1) * 0.5
        peak = (np.argmax(hist) + 0.5) * 10
        dh = np.abs(((hue - peak + 180) % 360) - 180)
        acc = (cloth & (dh < 28)).astype(np.float32)
        acc = cv2.morphologyEx(acc, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        acc = cv2.morphologyEx(acc, cv2.MORPH_CLOSE, np.ones((13, 13), np.uint8)) * (sil & away & (skin == 0) & off_skin & (C > floor * 0.5))
        acc = cv2.GaussianBlur(acc, (0, 0), 1.2) * np.clip((C - floor + 6) / 12, 0, 1)
        accent = (np.clip(acc, 0, 1) * 255).astype(np.uint8)
        if (accent > 128).sum() >= 4000:
            break
    accent[alpha < 64] = 0
    d = API / b; d.mkdir(parents=True, exist_ok=True)
    cv2.imwrite(str(d / f'{pose}.jpg'), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
    cv2.imwrite(str(d / f'{pose}.alpha.png'), alpha)
    cv2.imwrite(str(d / f'{pose}.base.png'), base)
    cv2.imwrite(str(d / f'{pose}.zone.png'), zone)
    cv2.imwrite(str(d / f'{pose}.skin.png'), skin)
    cv2.imwrite(str(d / f'{pose}.accent.png'), accent)
    yw = yaw(f)
    meta = {'w': W, 'h': H, 'box': [int(x0), int(y0), int(x0 + cw), int(y0 + ch)], 'head': [cx, cy, rx, ry, nw, nb],
            'face': [round(float(v), 1) for v in f[:4]], 'lm': [[round(float(f[4 + 2 * k]), 1), round(float(f[5 + 2 * k]), 1)] for k in range(5)],
            'yaw': round(yw, 3), 'angle': 'f' if abs(yw) < 0.11 else ('r' if yw > 0 else 'l'),
            'skin': [round(float(v), 2) for v in fs], 'palm': None}
    json.dump(meta, open(d / f'{pose}.json', 'w'), indent=1)
    if pose == 'stand':
        for sub in ('backdrop', 'accent', 'meta'):
            (WEB / sub).mkdir(parents=True, exist_ok=True)
        # the choice backdrop: the body's own painted place, the figure melted away (blur, a little darker)
        bd = im.copy()
        inp = cv2.inpaint(cv2.resize(bd, (W // 4, H // 4)), cv2.resize(cv2.dilate((alpha > 20).astype(np.uint8) * 255, np.ones((31, 31), np.uint8)), (W // 4, H // 4)), 9, cv2.INPAINT_TELEA)
        bd = cv2.GaussianBlur(cv2.resize(inp, (512, 768)), (0, 0), 10)
        bd = (bd.astype(np.float32) * 0.85).astype(np.uint8)
        cv2.imwrite(str(WEB / f'backdrop/{b}.webp'), bd, [cv2.IMWRITE_WEBP_QUALITY, 80])
        a4 = np.zeros((768, 512, 4), np.uint8); a4[..., :3] = 255; a4[..., 3] = cv2.resize(accent, (512, 768), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(WEB / f'accent/{b}.png'), a4)
        json.dump({'w': W, 'h': H, 'face': [round(float(v) / s, 4) for v, s in zip(f[:4], (W, H, W, H))],
                   'lm': [[round(float(f[4 + 2 * k]) / W, 4), round(float(f[5 + 2 * k]) / H, 4)] for k in range(5)], 'yaw': round(yw, 3)},
                  open(WEB / f'meta/{b}.json', 'w'))
    print(b, pose, 'yaw', round(yw, 3), meta['angle'], 'skin px', int((skin > 0).sum()), 'accent px', int((accent > 128).sum()), 'hue', peak)
    return meta


if __name__ == '__main__':
    for b in (sys.argv[1:] or BODIES):
        for pose in ('stand', 'fly'):
            one(b, pose)
