"""Head size gate, step 2 (closed loop): cut the front-view render sheet (cap.mjs, one tile per member, idle, front,
no ink) into tiles, find the eyes (YuNet) and the feet (lowest non-background pixel), and report
R = interocular / eye-to-feet per member and its spread. Target R from the approved 2D robe chibi (d2 i2-uranus-gpt).
python3 size_check.py YUNET sheet.jpg tileW tileH id,id,... [target]"""
import sys, json, cv2, numpy as np
from PIL import Image
model, sheet, W, H, ids = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5].split(',')
target = float(sys.argv[6]) if len(sys.argv) > 6 else 0.183
im = np.asarray(Image.open(sheet).convert('RGB'))
res = {}
for i, k in enumerate(ids):
    t = im[0:H, i * W:(i + 1) * W].copy()
    bg = t[30, 5].astype(int)
    fg = np.abs(t.astype(int) - bg).sum(2) > 60
    fg[: 24] = False
    ys = np.where(fg.any(1))[0]
    # feet = the boots (exclude the soft ground shadow: it is close to the background)
    feet = ys[-1]
    img = cv2.resize(t[:, :, ::-1], None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    det = cv2.FaceDetectorYN.create(model, '', (img.shape[1], img.shape[0]), 0.5, 0.3, 50)
    _, f = det.detect(img)
    if f is None: res[k] = None; continue
    f = max(f, key=lambda r: r[-1]) / 2
    io = float(np.hypot(f[6] - f[4], f[7] - f[5])); ey = float((f[5] + f[7]) / 2)
    res[k] = round(io / (feet - ey), 4)
vals = [v for v in res.values() if v]
out = {'R': res, 'mean': round(float(np.mean(vals)), 4), 'spread_pct': round(100 * (max(vals) - min(vals)) / np.mean(vals), 1), 'target': target,
       'off_pct': {k: (round(100 * (v / target - 1), 1) if v else None) for k, v in res.items()}}
out['pass'] = all(v is not None and abs(v / target - 1) <= 0.05 for v in res.values())
print(json.dumps(out))
