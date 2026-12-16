"""Four single cropped views (front, left=mirrored side, back, right=side) of a painted hood-down head
(apps/web/public/rig/member-43d/faces/<id>-head-<ears>-<view>.webp) on white, same scale, square canvas.
Usage: python compose_head.py <id> <ears> <outdir> [--size 1024]"""
import sys, glob
from PIL import Image
pid, ears, out = sys.argv[1:4]
S = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 1024
D = 'apps/web/public/rig/member-43d/faces'
v = {n: Image.open(f'{D}/{pid}-head-{ears}-{n}.webp').convert('RGBA') for n in ['front', 'q3', 'side', 'back']}
v['left'] = v['side'].transpose(Image.FLIP_LEFT_RIGHT); v['right'] = v['side']
# common scale: the tallest view fills 88% of the canvas; top (ear tips) aligned, horizontally centred on the view's box
k = S * 0.88 / max(i.height for i in v.values())
for n in ['front', 'left', 'back', 'right', 'q3']:
    i = v[n]; r = i.resize((round(i.width * k), round(i.height * k)), Image.LANCZOS)
    cv = Image.new('RGBA', (S, S), (255, 255, 255, 255))
    cv.alpha_composite(r, ((S - r.width) // 2, round(S * 0.06)))
    cv.convert('RGB').save(f'{out}/{n}.jpg', quality=95)
sh = Image.new('RGB', (S // 2 * 5, S // 2), 'white')
for j, n in enumerate(['front', 'left', 'back', 'right', 'q3']):
    sh.paste(Image.open(f'{out}/{n}.jpg').resize((S // 2, S // 2)), (j * S // 2, 0))
sh.save(f'{out}/sheet.jpg')
