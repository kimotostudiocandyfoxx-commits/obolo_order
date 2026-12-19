"""Skin tone fidelity along the head pipeline (deep-skin check, 2026-12-19). For each picture: YuNet finds the face, the
median colour of two cheek patches (between the eye and the mouth corner, radius 0.14 x interocular) is read and given as
CIE L*, C* (chroma) and h (hue angle). Washed out / greyed = L* up and C* down vs the photo; too orange/red = h or C* up.
python3 -I skin.py YUNET.onnx label=pic [...]  -> one JSON line per picture"""
import sys, json, math
import cv2, numpy as np
from PIL import Image
model = sys.argv[1]
for arg in sys.argv[2:]:
    k, f = arg.split('=', 1)
    im = Image.open(f).convert('RGBA')
    rgb = np.asarray(Image.alpha_composite(Image.new('RGBA', im.size, (255, 255, 255, 255)), im).convert('RGB'))[:, :, ::-1].copy()
    best = None
    for s in (1.0, 2.0, 3.0):
        img = cv2.resize(rgb, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC) if s != 1 else rgb
        det = cv2.FaceDetectorYN.create(model, '', (img.shape[1], img.shape[0]), 0.5, 0.3, 50)
        _, faces = det.detect(img)
        if faces is not None and len(faces):
            fc = max(faces, key=lambda r: r[-1]).copy(); fc[:14] /= s; best = fc; break
    if best is None:
        print(json.dumps({'id': k, 'face': None})); continue
    re, le, mr, ml = best[4:6], best[6:8], best[10:12], best[12:14]
    io = float(np.hypot(*(le - re)))
    px = []
    for e, m in ((re, mr), (le, ml)):
        c = (e + m) / 2; c[0] += (e[0] - (re[0] + le[0]) / 2) * 0.25
        r = int(max(2, io * 0.14)); x, y = int(c[0]), int(c[1])
        px.append(rgb[max(0, y - r):y + r, max(0, x - r):x + r].reshape(-1, 3))
    p = np.concatenate(px)
    bgr = np.median(p, 0).astype(np.uint8).reshape(1, 1, 3)
    L, a, b = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)[0, 0].astype(float)
    L, a, b = L * 100 / 255, a - 128, b - 128
    Lv, av, bv = L, a, b
    print(json.dumps({'id': k, 'lab': [round(Lv, 1), round(av, 1), round(bv, 1)], 'rgb': [int(v) for v in bgr[0, 0][::-1]], 'L': round(L, 1), 'C': round(math.hypot(a, b), 1), 'h': round(math.degrees(math.atan2(b, a)), 1), 'score': round(float(best[-1]), 2)}))
