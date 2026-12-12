"""Client 2026-12-12: install the redone Saturn cast balls and the new-method sample figures (design/style-ac/minis2).
Saturn balls get a clean edge: the 1-px fringe goes and the outer band takes the ball's own colour (no white rim)."""
import sys
from PIL import Image, ImageFilter, ImageChops

def defringe(im: Image.Image) -> Image.Image:
    im = im.convert('RGBA')
    r, g, b, a = im.split()
    a = a.filter(ImageFilter.MinFilter(3))  # drop the 1-px light fringe
    inner = a.filter(ImageFilter.MinFilter(9))  # the solid interior
    band = ImageChops.subtract(a, inner)  # the outer ring, ~4 px
    # the ball's own mean colour (interior), a little darker: the rim takes it instead of white
    rgb = im.convert('RGB')
    small = Image.composite(rgb, Image.new('RGB', im.size, (0, 0, 0)), inner).resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    cov = inner.resize((1, 1), Image.Resampling.BOX).getpixel((0, 0)) / 255 or 1
    mean = tuple(int(c / cov * 0.7) for c in small)
    tint = Image.new('RGB', im.size, mean)
    mixed = Image.blend(rgb, tint, 0.55)
    out_rgb = Image.composite(mixed, rgb, band)
    out = out_rgb.convert('RGBA')
    out.putalpha(a)
    return out

def trim(im: Image.Image, pad=0.04) -> Image.Image:
    bb = im.getbbox()
    im = im.crop(bb)
    p = int(max(im.size) * pad)
    c = Image.new('RGBA', (im.width + 2 * p, im.height + 2 * p), (0, 0, 0, 0))
    c.paste(im, (p, p))
    return c

def fit(im: Image.Image, side: int) -> Image.Image:
    k = side / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.Resampling.LANCZOS)

def square(im: Image.Image, side: int) -> Image.Image:
    im = fit(trim(im), side)
    c = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    c.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return c

D = 'design/style-ac/minis2/'
P = 'apps/web/public/'
cast = {'brother': 'cast2/ball-brother-d', 'hipokin': 'cast2/ball-hipokin-c', 'ika': 'cast2/ball-ika-d', 'user': 'cast2/ball-user-d', 'kani': 'cast/ball-kani-a', 'sister': 'cast/ball-sister-a', 'longg': 'cast/ball-longg-a'}
for who, src in cast.items():
    im = defringe(Image.open(D + src + '.png'))
    fit(trim(im), 260).save(P + f'planets/sample/fig-saturn-{who}.webp', 'WEBP', quality=90, method=6)
# every Saturn cast and sample ball already installed gets the clean edge too
import glob
for f in glob.glob(P + 'planets/sample/fig-saturn-*.webp'):
    who = f.split('fig-saturn-')[1][:-5]
    if who in cast:
        continue
    defringe(Image.open(f)).save(f, 'WEBP', quality=90, method=6)
samples = {'saturn': {'p1': 'val2/ball-p1', 'p3': 'val/ball-p3', 'p5': 'val2/ball-p5', 'p7': 'val/ball-p7'},
           'jupiter': {'p1': 'val/jupiter-p1', 'p3': 'val/jupiter-p3', 'p7': 'val/jupiter-p7'},
           'mercury': {'p1': 'val/mercury-p1', 'p3': 'val/mercury-p3', 'p5': 'val/mercury-p5', 'p7': 'val/mercury-p7'}}
for planet, m in samples.items():
    for p, src in m.items():
        im = Image.open(D + src + '.png').convert('RGBA')
        if planet == 'saturn':
            square(defringe(im), 768).save(P + f'ac/sample/saturn/{p}.webp', 'WEBP', quality=90, method=6)
        elif planet == 'jupiter':
            fit(trim(im), 420).save(P + f'ac/sample/jupiter/{p}.webp', 'WEBP', quality=90, method=6)
        else:
            square(im, 768).save(P + f'ac/sample/mercury/{p}.webp', 'WEBP', quality=90, method=6)
for p in ['p2', 'p4', 'p6', 'p8']:
    f = P + f'ac/sample/saturn/{p}.webp'
    defringe(Image.open(f)).save(f, 'WEBP', quality=90, method=6)
print('ok')
