#!/usr/bin/env python3
"""Bakes the favourite-record room's pieces out of the two room paintings (no generation, cost 0):
  interior-oshi.webp        the painting with its shelf bays EMPTY (the real works stand there as sleeves); run on the original painting only
  interior-oshi-tint.webp   alpha mask of the cream cloth (rug ring and label, two poufs, curtain, door mat): only these are tinted in the place's colour
  sleeves.webp              4 x 4 record covers: the painted covers of My Record's room, straightened, with colour variants
  arm-room.webp / arm-oshi.webp   the gramophone's small arm, cut out: it lies OVER the spinning record
usage: bake-room.py <original interior-oshi.webp> <public/saturn dir>"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1:3]
im = Image.open(src).convert('RGB'); W, H = im.size; a = np.asarray(im).astype(float)
ss = lambda e0, e1, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - e0) / (e1 - e0), 0, 1))
yy, xx = np.mgrid[0:H, 0:W]
# --- empty bays: the back wall's own brown (the strip above the books), mirrored, a little darker under the boards; the hanging vine stays
bays = [(384, 245, 564, 358), (584, 252, 801, 359), (822, 254, 1050, 359), (385, 377, 565, 497), (584, 381, 801, 487), (822, 378, 1050, 497)]
grain = a[968:1020, 320:1220] @ [0.3, 0.59, 0.11]; grain = grain - np.asarray(Image.fromarray(grain.astype('uint8')).filter(ImageFilter.GaussianBlur(14))).astype(float); gh, gw = grain.shape
gy = np.abs((yy % (2 * gh)) - gh + 0.5).astype(int).clip(0, gh - 1); gx = np.abs(((xx + (yy // gh) * 211) % (2 * gw)) - gw + 0.5).astype(int).clip(0, gw - 1); wall = np.array([196, 138, 96.0])[None, None] + (grain[gy, gx] * 1.1)[..., None]
soft = Image.new('L', (W, H), 0); d = ImageDraw.Draw(soft)
for x0, y0, x1, y1 in bays: d.rectangle((x0, y0, x1, y1), fill=255)
# the boards curve: follow the painted shelf edge instead of a straight one: keep light wood pixels at the bay's border
m = np.asarray(soft.filter(ImageFilter.GaussianBlur(1.2))).astype(float) / 255
green = (a[..., 1] > a[..., 0] * 0.98) & (a[..., 1] > a[..., 2] * 1.12) & (xx < 480) & (yy < 262); white = (xx < 470) & (xx > 385) & (yy < 250)
vine = np.asarray(Image.fromarray(((green | white) * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))).astype(float) / 255
shade = np.ones((H, W))
for x0, y0, x1, y1 in bays:
    k = (xx >= x0 - 2) & (xx <= x1 + 2) & (yy >= y0 - 2) & (yy <= y1 + 2); s = 0.80 + 0.20 * ss(0, 46, yy - y0); s = s * (0.90 + 0.10 * ss(0, 16, xx - x0)) * (0.90 + 0.10 * ss(0, 16, x1 - xx)); shade[k] = s[k]
a[354:374, 446:476] = a[354:374, 486:516]; mm = (m * (1 - vine))[..., None]; a = a * (1 - mm) + wall * shade[..., None] * mm; room = Image.fromarray(a.clip(0, 255).astype('uint8')); room.save(f'{out}/interior-oshi.webp', quality=88, method=6)
# --- the cream cloth
o = np.asarray(im).astype(float); R, G, B = o[..., 0], o[..., 1], o[..., 2]; L = o @ [0.3, 0.59, 0.11]; reg = Image.new('L', (W, H), 0); d = ImageDraw.Draw(reg)
d.ellipse((300, 622, 1232, 966), fill=255); d.ellipse((414, 656, 1122, 893), fill=0); d.ellipse((639, 713, 897, 802), fill=255); d.ellipse((752, 747, 784, 765), fill=0)
d.ellipse((-60, 730, 307, 971), fill=255); d.ellipse((1239, 772, 1640, 1001), fill=255); d.polygon([(1406, 66), (1536, 60), (1536, 556), (1462, 556), (1484, 440), (1478, 350), (1440, 230)], fill=255); d.polygon([(128, 604), (150, 588), (300, 580), (345, 590), (344, 612), (300, 626), (130, 640)], fill=255)
region = np.asarray(reg.filter(ImageFilter.GaussianBlur(1.5))).astype(float) / 255; rb = np.asarray(Image.fromarray((R - B).clip(0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(5))).astype(float); cream = 1 - ss(92, 112, rb) * (1 - ss(725, 745, yy)) - ss(112, 135, rb) * ss(725, 745, yy); cream *= ss(120, 165, L); gold = ss(112, 150, R - B) * ss(200, 225, L)
al = (region * cream * (1 - gold) * 255).clip(0, 255).astype('uint8'); al = np.asarray(Image.fromarray(al).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.0)))
det = ((L / 236).clip(0, 1) ** 0.85 * 255).astype('uint8'); warm = ((det / 255.0) ** 0.6 * 255).astype('uint8'); t = np.dstack([warm, det, det, al]); # shadows turn a little warm, so yellow cloth does not go green
# # the cloth in grey, brightest part = white: the page multiplies the place's colour into it, so the cloth keeps its full brightness
Image.fromarray(t, 'RGBA').resize((1024, 683), 1).save(f'{out}/interior-oshi-tint.webp', quality=80, method=6)
# --- covers: quads in My Record's room painting
rm = Image.open(f'{out}/interior-room.webp').convert('RGB'); S = 160; q = lambda *p: [(440 + x / 3, 250 + y / 3) for x, y in p]
quads = [q((222, 58), (456, 66), (474, 286), (244, 284)), q((803, 72), (1053, 72), (1044, 291), (788, 291)), q((1420, 66), (1672, 60), (1634, 284), (1383, 287)), q((744, 378), (1000, 380), (1011, 594), (748, 594)), q((1462, 377), (1600, 378), (1598, 594), (1424, 594)), q((112, 680), (356, 680), (372, 858), (127, 858)), q((651, 675), (880, 675), (898, 904), (671, 904))]
def flat(quad):
    A = []; dst = [(0, 0), (S, 0), (S, S), (0, S)]
    for (x, y), (u, v) in zip(dst, quad): A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
    c = np.linalg.solve(np.array(A, float), np.array([k for p in quad for k in p], float)); return rm.transform((S, S), Image.PERSPECTIVE, c, Image.BICUBIC)
def hue(i, deg, sat=1.0):
    h = np.asarray(i.convert('HSV')).astype(int); h[..., 0] = (h[..., 0] + int(deg * 255 / 360)) % 256; h[..., 1] = np.clip(h[..., 1] * sat, 0, 255); return Image.fromarray(h.astype('uint8'), 'HSV').convert('RGB')
base = [flat(x) for x in quads]; plan = [(0, 0), (1, 0), (3, 0), (6, 0), (5, 0), (2, 0), (4, 0), (0, 45), (3, 120), (6, -45), (1, 50), (5, 60), (4, -50), (0, -75), (3, -60), (6, 75)]
sh = Image.new('RGB', (S * 4, S * 4)); [sh.paste(hue(base[i], g, 1.1 if g == 0 else 0.45 if g > 0 else 0.72), ((n % 4) * S, (n // 4) * S)) for n, (i, g) in enumerate(plan)]; sh.save(f'{out}/sleeves.webp', quality=84, method=6)
# --- the small arm of each gramophone
for name, pic, box in (('oshi', im, (1450, 551, 1496, 580)), ('room', rm, (1417, 554, 1462, 582))):
    c = pic.crop(box).resize(((box[2] - box[0]) * 4, (box[3] - box[1]) * 4), 3); k = Image.new('L', c.size, 0); d = ImageDraw.Draw(k); f = lambda *v: [x * 4 for x in v]
    if name == 'oshi': d.ellipse(f(3.2, 4.6, 15.4, 17.6), fill=255); d.polygon(f(11, 10, 31, 12.4, 31, 20, 11, 17), fill=255); d.ellipse(f(3, 19, 12.4, 24.6), fill=255)
    else: d.ellipse(f(1.4, 4.4, 13.8, 18.6), fill=255); d.polygon(f(10, 11, 31, 13.2, 31, 19.8, 10, 17.6), fill=255); d.ellipse(f(2, 20, 12.4, 25), fill=255)
    c.putalpha(k.filter(ImageFilter.GaussianBlur(1.6))); c.save(f'{out}/arm-{name}.webp', quality=90, method=6)
