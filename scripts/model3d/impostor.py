"""Billboard impostor for far objects: two crossed cards cut from the painted turnaround (front + left), WebP with alpha.
Usage: python impostor.py views_dir planet name [--size 512]
Writes apps/web/public/models3d/<planet>/<name>-card-a.webp and -card-b.webp and adds "impostor" to the manifest entry
named <name>-C (or <name>). 12 triangles for the pair instead of thousands; the transparent edge keeps the painted colour
(no white fringe).
"""
import sys, json, os
import numpy as np
from PIL import Image
from scipy import ndimage
vdir, planet, name = sys.argv[1:4]
size = int(sys.argv[sys.argv.index('--size') + 1]) if '--size' in sys.argv else 512
root = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..'))
out = f'{root}/apps/web/public/models3d/{planet}'
os.makedirs(out, exist_ok=True)
for tag, view in (('a', 'front'), ('b', 'left')):
    im = np.array(Image.open(f'{vdir}/{view}.png').convert('RGBA'))
    a = im[:, :, 3] > 8
    ys, xs = np.where(a)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    im = im[y0:y1, x0:x1]
    a = im[:, :, 3] > 8
    solid = im[:, :, 3] > 215
    idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)  # partial-alpha pixels take the painted colour of the nearest solid pixel (no white fringe)
    rgb = im[:, :, :3][idx[0], idx[1]]  # bleed the painted edge colour outwards
    img = Image.fromarray(np.dstack([rgb, im[:, :, 3]]), 'RGBA')
    img.thumbnail((size, size), Image.LANCZOS)
    img.save(f'{out}/{name}-card-{tag}.webp', quality=82, method=6)
    print(tag, img.size, os.path.getsize(f'{out}/{name}-card-{tag}.webp'))
mf = f'{out}/manifest.json'
man = json.load(open(mf))
for m in man['models']:
    if m['name'] in (name + '-C', name):
        m['impostor'] = {'cards': [f'{name}-card-a.webp', f'{name}-card-b.webp'], 'aspect': round(img.size[0] / img.size[1], 3), 'trisFor2Cards': 4, 'switchDistance': 45}
json.dump(man, open(mf, 'w'), indent=1)
