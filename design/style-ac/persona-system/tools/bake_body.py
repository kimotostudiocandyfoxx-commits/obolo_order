# persona v5: bake one shared body for the client-side compositor (all code, ¥0).
# usage: bake_body.py body.alpha.png window.png out_dir name   (window.png: full-size L, white = face window)
# writes <name>.webp (the body, its face window filled with the hood's dark inside), <name>.win.png (the window, soft),
# <name>.acc.webp (the teal accent as a grey luminance layer + alpha: tinted in the app), <name>.skin.png (bare skin
# outside the window: hands, wrists — matched to the member's skin in the app), and prints its meta as JSON
import sys, json, numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from lab import to_lab, skin, teal
W, H = 640, 960
body = Image.open(sys.argv[1]).convert('RGBA').resize((W, H), Image.LANCZOS)
win = Image.open(sys.argv[2]).convert('L').resize((W, H), Image.LANCZOS)
out, name = sys.argv[3], sys.argv[4]
b = np.array(body); a = b[..., 3]
wm = np.array(win) > 127
# keep the window inside the figure, closed and a little grown (so no old face edge survives)
wimg = Image.fromarray((wm & (a > 100)).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))
wm = np.array(wimg) > 127
# the old face: its skin colour from the middle of the window, the skin = window pixels near it; the cheek row (the
# widest skin row in the upper part of the face) and the face width
lab = to_lab(b[..., :3].astype(float))
wy, wx = np.where(wm); cyw, cxw = np.median(wy), np.median(wx)
core = wm & (np.abs(np.arange(H)[:, None] - (wy.min() + (wy.max() - wy.min()) * 0.55)) < (wy.max() - wy.min()) * 0.12) & (np.abs(np.arange(W)[None, :] - cxw) < (wx.max() - wx.min()) * 0.15)
skinLab = np.median(lab[core], 0)
sk = wm & (np.linalg.norm(lab - skinLab, axis=-1) < 20)
rows = np.where(sk.sum(1) > 2)[0]
r0, r1 = rows[0], rows[0] + int((rows[-1] - rows[0]) * 0.7)
wid = [(np.ptp(np.where(sk[r])[0]) if sk[r].any() else 0) for r in range(r0, r1)]
cy = r0 + int(np.argmax(wid)); xs = np.where(sk[cy])[0]
face = {'cx': float((xs.min() + xs.max()) / 2), 'cy': float(cy), 'w': float(np.ptp(xs)), 'top': float(wy.min())}
skinLab = skinLab.round(2).tolist()
# the hood's dark inside: the darker pixels of the ring around the window
ring = (np.array(Image.fromarray(wm.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(15))) > 127) & ~wm & (a > 200)
rc = b[ring][:, :3].astype(float); lum = rc.mean(1); dark = rc[lum <= np.percentile(lum, 25)].mean(0) * 0.8
base = b.copy().astype(float)
ys = np.arange(H)[:, None] * np.ones((1, W)); wy = np.where(wm.any(1))[0]
g = np.clip((ys - wy[0]) / max(1, wy[-1] - wy[0]), 0, 1)[..., None]
fill = dark[None, None, :] * (0.75 + 0.35 * g)
soft = np.array(Image.fromarray(wm.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(2))).astype(float)[..., None] / 255
base[..., :3] = base[..., :3] * (1 - soft) + fill * soft
Image.fromarray(base.round().astype(np.uint8)).save(f'{out}/{name}.webp', quality=86, method=6)
wa = np.zeros((H, W, 4), np.uint8); wa[..., :3] = 255; wa[..., 3] = (soft[..., 0] * 255).astype(np.uint8); Image.fromarray(wa).save(f'{out}/{name}.win.png', optimize=True)
# accent: teal pixels as grey luminance (the app paints the swatch over it with the 'color' blend)
t = teal(b) & ~wm
tw = np.array(Image.fromarray(t.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(1))).astype(float)
L = (b[..., :3].astype(float) @ np.array([0.299, 0.587, 0.114]))
acc = np.zeros((H, W, 4), np.uint8); acc[..., 0] = acc[..., 1] = acc[..., 2] = np.clip(L, 0, 255); acc[..., 3] = np.clip(tw, 0, 255)
Image.fromarray(acc).save(f'{out}/{name}.acc.webp', lossless=True)
# bare skin outside the window (hands, wrists)
hs = (a > 200) & ~np.array(Image.fromarray(wm.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(21))).astype(bool)
d = np.linalg.norm(lab - np.array(skinLab), axis=-1); hw = hs & (d < 16)
sa = np.zeros((H, W, 4), np.uint8); sa[..., :3] = 255; sa[..., 3] = np.array(Image.fromarray(hw.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(1))); Image.fromarray(sa).save(f'{out}/{name}.skin.png', optimize=True)
print(json.dumps({'name': name, 'w': W, 'h': H, 'face': face, 'skinLab': skinLab, 'accentPx': int(t.sum()), 'skinPx': int(hw.sum())}))
