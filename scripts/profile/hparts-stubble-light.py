#!/usr/bin/env python3
"""round 4 (free, after the paid light-stubble edit): a LIGHT stubble shadow cannot be cut by the hard 'min-shift colour difference' extractor (the strokes are too faint, it returns an empty part).
Alpha here is a soft function of the DARKENING of the model picture against the frozen base (luminance, high-pass 8 px so the model's low-frequency re-render drift is ignored), limited to the lower face (skin pixels of the base below the lenses, outside the glasses / mouth zones); colour = the median colour of the strokes (one even brown, recoloured with the hair colour by the compositor).
usage: hparts-stubble-light.py <raw hparts-*.webp> [gain] [thr]   writes parts/beard-stubble.webp and updates the catalog entry (offset / size / gates)"""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage as ndi
HP = 'design/concepts/moon/human-parts'; CX, CY, S = 128, 40, 768; W, H = 1024, 1536; BG = np.array([253, 252, 246.])
raw = sys.argv[1]; gain = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0; thr = float(sys.argv[3]) if len(sys.argv) > 3 else 6.0
b = np.asarray(Image.open(f'{HP}/base.webp').convert('RGBA'), float); al = b[..., 3:4] / 255; flat = b[..., :3] * al + BG * (1 - al)
E = np.asarray(Image.open(raw).convert('RGB').resize((S, S), Image.LANCZOS), float); B = flat[CY:CY + S, CX:CX + S]
Le, Lb = E.mean(-1), B.mean(-1); D = Lb - Le                     # darkening
Dh = D - ndi.gaussian_filter(D, 8)                               # high-pass: strokes, not drift
Dm = ndi.gaussian_filter(np.clip(D, 0, None), 3)                 # soft shadow component
a = np.clip((Dh - thr) / 28, 0, 1) * 0.9 + np.clip((Dm - 2 * thr) / 40, 0, 0.35)
lab = np.asarray(Image.open(f'{HP}/base.region.png').convert('RGB'))[..., 0] // 16
zone = np.zeros((H, W), bool); zone[430:560, 300:730] = True
skin = np.isin(lab, [9, 10, 7]) & (b[..., 3] > 128) & zone
# keep clear of the lenses / mouth / glasses
Z = json.load(open('scripts/profile/hparts-zones.json'))
for r in Z['protect_mouth']['rects']: x0, y0, x1, y1 = r; skin[y0 - 4:y1 + 4, x0 - 6:x1 + 6] = False
yy, xx = np.mgrid[0:H, 0:W]
for cx, cy, rx, ry in Z['protect']['ellipses']: skin &= ((xx - cx) / (rx + 10)) ** 2 + ((yy - cy) / (ry + 10)) ** 2 > 1
A = np.zeros((H, W)); A[CY:CY + S, CX:CX + S] = np.clip(a * gain, 0, 1); A *= skin
A = np.where(A > 0.04, A, 0)
ys, xs = np.nonzero(A > 0.04); core = A > 0.5
colp = np.zeros((H, W, 3)); colp[CY:CY + S, CX:CX + S] = E
sel = A > 0.15; lum = colp.mean(-1)[sel]; dark = colp[sel][lum <= np.percentile(lum, 35)]; med = np.median(dark, axis=0) if len(dark) > 30 else np.array([90, 70, 55.])   # the darkest third of the stroke pixels = the whisker colour
rgba = np.zeros((H, W, 4), np.uint8); rgba[..., :3] = med.astype(np.uint8); rgba[..., 3] = (A * 255).round().astype(np.uint8)
x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
out = f'{HP}/parts/beard-stubble.webp'; Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA').save(out, quality=88, alpha_quality=92, method=6)
import os; kb = round(os.path.getsize(out) / 1024, 1); mir = (A > 0.2)[:, ::-1]; iou = float(((A > 0.2) & mir).sum() / max(1, ((A > 0.2) | mir).sum()))
cat = json.load(open(f'{HP}/catalog.json')); e = cat['parts']['beard-stubble']; e['offset'] = [int(x0), int(y0)]; e['size'] = [int(x1 - x0), int(y1 - y0)]; e['gates'] = {'method': 'hparts-stubble-light.py (round 4, light shadow)', 'meanAlphaInBox': round(float(A[y0:y1, x0:x1].mean()), 3), 'strokePx': int((A > 0.2).sum()), 'mirrorIoU': round(iou, 3), 'webpKB': kb, 'color': [int(v) for v in med]}
e['label'] = {'ja': 'うすいひげ（ぶしょうひげ）', 'en': 'Light stubble'}
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1); print(json.dumps(e['gates']), e['offset'], e['size'])
