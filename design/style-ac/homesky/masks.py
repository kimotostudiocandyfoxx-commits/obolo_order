"""Sky masks for the homes' code-side sky drift (client 2026-12-13: 夜空・雲がゆっくりじわっと動く).
White = the sky may drift (amplitude scales with the value); the planet, its ring, the spires, the Earth stay still.
Run from the repo root: python3 design/style-ac/homesky/masks.py"""
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

W, H = 720, 1080
OUT = 'apps/web/public/ac/motion'

# Mars: hand polygons in 720x1080 space (the planet + its ring, the left cliff spires, the right spires)
m = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(m)
d.rectangle([0, 0, W, 440], fill=255)
for poly in [
    [(0, 30), (335, 30), (335, 250), (485, 345), (478, 398), (330, 372), (250, 415), (0, 415)],
    [(0, 70), (120, 70), (125, 460), (0, 460)],
    [(635, 300), (720, 300), (720, 540), (635, 540)],
]:
    d.polygon(poly, fill=0)
a = np.array(m.filter(ImageFilter.GaussianBlur(14))).astype(float)
a *= np.clip((440 - np.arange(H)) / 60, 0, 1)[:, None]
Image.fromarray(a.astype('uint8')).resize((360, 540), Image.LANCZOS).save(f'{OUT}/mars-sky.png')

# Moon: the dark navy sky between the arches (by colour, upper 62%), the Earth kept still
im = np.array(Image.open('apps/web/public/ac/stage/moon.webp').convert('RGB').resize((W, H))).astype(float) / 255
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = 0.299 * r + 0.587 * g + 0.114 * b
sky = ((lum < 0.30) & (b > r * 1.15)).astype(float)
sky[int(H * 0.62):] = 0
yy, xx = np.mgrid[0:H, 0:W]
sky[((xx - 493) ** 2 + (yy - 190) ** 2) < 132 ** 2] = 0
mm = Image.fromarray((sky * 255).astype('uint8')).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.GaussianBlur(6))
a = np.array(mm).astype(float)
a *= np.clip((H * 0.62 - np.arange(H)) / 80, 0, 1)[:, None]
Image.fromarray(a.astype('uint8')).resize((360, 540), Image.LANCZOS).save(f'{OUT}/moon-sky.png')
