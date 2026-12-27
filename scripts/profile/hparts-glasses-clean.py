#!/usr/bin/env python3
"""E1 round 2: remove the peach skin-coloured webbing the first glasses cut carried around hinges / bridge (it showed as a pale patch on every skin tone).
Keeps lens + rim rings, bridge and the two temple stubs; everything else gets alpha 0.  usage: hparts-glasses-clean.py <in webp> <out webp>"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
g = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).copy(); H, W = g.shape[:2]
yy, xx = np.mgrid[0:H, 0:W]
cl, cr, cy, R = 81, 266, 58, 61
ring = (((xx - cl) ** 2 + (yy - cy) ** 2) <= R * R) | (((xx - cr) ** 2 + (yy - cy) ** 2) <= R * R)
bridge = (xx > cl) & (xx < cr) & (yy >= 46) & (yy <= 61)
arms = ((xx < 24) | (xx > W - 24)) & (yy >= 46) & (yy <= 60)
rgb = g[..., :3] / 255.0
mx, mn = rgb.max(-1), rgb.min(-1); sat = (mx - mn) / np.maximum(mx, 1e-6)
rr = np.minimum(np.hypot(xx - cl, yy - cy), np.hypot(xx - cr, yy - cy))
peach = ((~ring) & (mx > 0.78) & (sat < 0.34)) | ((rr > 56.0) & (sat < 0.47) & (mx > 0.80)) | ((bridge | arms) & (rr > 52.0) & (sat < 0.47) & (mx > 0.80))   # pale warm webbing / skin-coloured fringe outside the gold rim
keep = (ring | bridge | arms) & ~peach
a = g[..., 3].astype(float) / 255
a2 = a * ndi.gaussian_filter(keep.astype(float), 0.7).clip(0, 1)
a2 = np.where(keep, a, a2)
g[..., 3] = (a2 * 255).round().astype(np.uint8)
# bridge: the pale bridge pixels were skin-like and are gone -> redraw a thin gold arc between the two hinge tips
from PIL import ImageDraw
tips = [(g[..., 3][40:62, x0] > 128).any() for x0 in range(0, 1)]
br = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(br)
xs = np.linspace(160, 187, 40); ys = 50 - 4.5 * np.sin((xs - 160) / 27 * np.pi)
dr.line(list(zip(xs, ys + 1.2)), fill=(158, 104, 44, 255), width=4)
dr.line(list(zip(xs, ys - 0.2)), fill=(214, 160, 84, 255), width=3)
dr.line(list(zip(xs, ys - 1.0)), fill=(244, 208, 140, 255), width=1)
br = br.filter(__import__('PIL.ImageFilter', fromlist=['x']).GaussianBlur(0.5))
base_im = Image.fromarray(g); base_im.alpha_composite(br) if False else None
comp = Image.alpha_composite(br, Image.fromarray(g)); g = np.asarray(comp).copy()
Image.fromarray(g).save(sys.argv[2], quality=92, alpha_quality=100, method=6)
bg = Image.new('RGBA', (W, H), (60, 30, 30, 255)); bg.alpha_composite(Image.fromarray(g)); bg.resize((W * 3, H * 3), Image.NEAREST).save(sys.argv[2] + '.dbg.png')
