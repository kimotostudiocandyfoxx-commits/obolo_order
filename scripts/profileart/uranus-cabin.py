"""The cabin of the oshi balloons: painting uranusO1 -> cabin.webp; prop sheet uranusO2 (4 x 2 groups on cream) -> props.webp (eight cut-outs, one scale, standing on the bottom line of a 256 px cell). Prints the cloth colours and their linear chroma for room.ts.
   python3 scripts/profileart/uranus-cabin.py"""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd
S, O = 'design/concepts/moon/profile-art/uranus-uranus', 'apps/web/public/uranus-balloon/'
a = Image.open(S + 'O1.webp').convert('RGB'); a.save(O + 'cabin.webp', quality=84, method=6)
px = np.asarray(a, float) / 255; H, W = px.shape[:2]; lin = np.where(px <= .04045, px / 12.92, ((px + .055) / 1.055) ** 2.4)
for n, (x, y) in {'blue': (.14, .14), 'pink': (.43, .22), 'mint': (.55, .12), 'lilac': (.85, .12), 'cream': (.265, .15), 'rugpink': (.50, .87), 'rugblue': (.45, .93), 'rugmint': (.60, .84), 'ruglilac': (.77, .80), 'plaster': (.32, .36)}.items():
    b = lin[int((y - .025) * H):int((y + .025) * H), int((x - .02) * W):int((x + .02) * W)].reshape(-1, 3).mean(0); s = b.sum(); g = np.where(b <= .0031308, b * 12.92, 1.055 * b ** (1 / 2.4) - .055); print(n, '#%02x%02x%02x' % tuple(int(round(v * 255)) for v in g), [round(b[0] / s, 3), round(b[1] / s, 3)], round(float(b[2]), 2))
im = Image.open(S + 'O2.webp').convert('RGB'); p = np.asarray(im, float); bg = np.median(p[:20].reshape(-1, 3), 0); d = np.abs(p - bg).max(2); near = d < 13; lab, _ = nd.label(near); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; out = np.isin(lab, list(edge)); sz = nd.sum(near, lab, range(1, lab.max() + 1)); md = nd.mean(d, lab, range(1, lab.max() + 1)); out |= np.isin(lab, [i + 1 for i in range(lab.max()) if sz[i] > 150 and md[i] < 4.5]); solid = nd.binary_opening(~out, iterations=1)
al = np.asarray(Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.8)), float); al = np.clip((al - 110) / 110, 0, 1)[..., None]; rgb = np.clip((p - bg * (1 - al)) / np.maximum(al, .25), 0, 255) * (al > 0) + p * (al <= 0)
full = Image.fromarray(np.dstack([rgb, al[..., 0] * 255]).astype('uint8'), 'RGBA'); ch, cw = p.shape[0] // 2, p.shape[1] // 4; L, n = nd.label(nd.binary_dilation(solid, iterations=9)); boxes = []
obj = nd.find_objects(L); cells = [[] for _ in range(8)]
for s in obj:
    cy, cx = (s[0].start + s[0].stop) / 2, (s[1].start + s[1].stop) / 2
    if (s[0].stop - s[0].start) > 40: cells[int(cy // ch) * 4 + int(cx // cw)].append(s)
for c in cells: boxes.append((min(s[1].start for s in c) + 8, min(s[0].start for s in c) + 8, max(s[1].stop for s in c) - 8, max(s[0].stop for s in c) - 8))
k = min(252 / max(b[2] - b[0] for b in boxes), 252 / max(b[3] - b[1] for b in boxes)); sheet = Image.new('RGBA', (1024, 512))
for i, b in enumerate(boxes):
    c = full.crop(b); c = c.resize((round(c.width * k), round(c.height * k)), 3); sheet.alpha_composite(c, ((i % 4) * 256 + (256 - c.width) // 2, (i // 4) * 256 + 254 - c.height))
sheet.save(O + 'props.webp', quality=88, method=6); print(boxes, round(k, 3)); t = Image.new('RGBA', sheet.size, (120, 90, 160, 255)); t.alpha_composite(sheet); t.convert('RGB').save('/tmp/uranus-props-check.jpg')
c = Image.open(S + 'I2.webp').convert('RGB'); c.crop((0, 0, 1536, 506)).resize((1152, 380), 3).save(O + 'cloth.webp', quality=82, method=6)  # the patchwork that closes at a door (components/uranusBalloon/Cloth.tsx)
