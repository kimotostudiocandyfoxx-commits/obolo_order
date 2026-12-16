"""Compose clean single-view references of the production hood-up 4.3-head body from the painted turnaround
(design/style-ac/rig/m43/art/up-turn3.jpg colours + turn3.alpha.png cut-out). The face area is a blank skin oval
(the face is per member). Usage: python compose_member.py outdir [--size 1024]
Writes front/q3/side/left/back .png (RGBA) and *-white.png (what the 3D model takes)."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
D = 'design/style-ac/rig/m43/art'
out = sys.argv[1]
S = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 1024
im = Image.open(f'{D}/up-turn3.jpg').convert('RGB')
al = Image.open(f'{D}/turn3.alpha.png').split()[3].resize(im.size, Image.LANCZOS)
al = al.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.0))
runs = {'front': (17, 419), 'q3': (449, 774), 'side': (833, 1097), 'back': (1147, 1511)}
# blank-face ellipses (cx, cy, rx, ry) in the view's own crop pixels (crop box x0 = a*2-20, y0 = 200)
FACE = {'front': (407, 292, 68, 82), 'q3': (373, 306, 68, 84), 'side': (352, 300, 34, 82)}
views = {}
for n, (a, b) in runs.items():
    box = (a * 2 - 20, 200, b * 2 + 20, im.height - 120)
    c = im.crop(box).convert('RGBA'); c.putalpha(al.crop(box))
    if n in FACE:
        cx, cy, rx, ry = FACE[n]
        sk = np.array(c)[cy + ry // 2: cy + ry // 2 + 14, cx - 40: cx - 20, :3].reshape(-1, 3)
        col = (244, 172, 126)
        m = Image.new('L', c.size, 0)
        ImageDraw.Draw(m).ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=255)
        m = m.filter(ImageFilter.GaussianBlur(5))
        # only inside the already-opaque figure
        m = Image.fromarray(np.minimum(np.array(m), np.array(c.split()[3])))
        layer = Image.new('RGBA', c.size, col + (255,)); layer.putalpha(m)
        c.alpha_composite(layer)
        print(n, 'skin', col)
    views[n] = c
views['left'] = views['side'].transpose(Image.FLIP_LEFT_RIGHT)
# same scale for all views: tallest figure fills 90% of the square, feet aligned
bbs = {n: v.getchannel('A').point(lambda p: 255 if p > 40 else 0).getbbox() for n, v in views.items()}
tall = max(b[3] - b[1] for b in bbs.values()); k = S * 0.90 / tall
for n, v in views.items():
    b = bbs[n]; cr = v.crop(b)
    cr = cr.resize((round(cr.width * k), round(cr.height * k)), Image.LANCZOS)
    cv = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    cv.alpha_composite(cr, ((S - cr.width) // 2, S - cr.height - round(S * 0.04)))
    cv.save(f'{out}/{n}.png')
    w = Image.new('RGBA', (S, S), (255, 255, 255, 255)); w.alpha_composite(cv); w.convert('RGB').save(f'{out}/{n}-white.png')
sheet = Image.new('RGB', (S * 5 // 2, S // 2), 'white')
for i, n in enumerate(['front', 'q3', 'side', 'left', 'back']):
    sheet.paste(Image.open(f'{out}/{n}-white.png').resize((S // 2, S // 2)), (i * S // 2, 0))
sheet.save(f'{out}/sheet.jpg')
