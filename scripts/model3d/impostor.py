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
man = json.load(open(mf)) if os.path.exists(mf) else {'planet': planet, 'models': []}
if '--prop' in sys.argv:  # a cards-only prop (no mesh): vines, flower clusters, grass, anything thin
    kind = sys.argv[sys.argv.index('--prop') + 1]
    hang = '--hang' in sys.argv
    sway = float(sys.argv[sys.argv.index('--sway') + 1]) if '--sway' in sys.argv else 0.03
    mx = int(sys.argv[sys.argv.index('--max') + 1]) if '--max' in sys.argv else 24
    man['models'] = [m for m in man['models'] if m['name'] != name + '-D']
    h = 1.0
    man['models'].append({'name': name + '-D', 'kind': kind, 'tris': 4, 'bytes': os.path.getsize(f'{out}/{name}-card-a.webp') + os.path.getsize(f'{out}/{name}-card-b.webp'), 'size': [round(img.size[0] / img.size[1], 3), 1, 0.02],
        'instancing': {'max': mx, 'colorVariation': 0.3, 'sway': sway, 'far': 'none'}, 'impostor': {'cards': [f'{name}-card-a.webp', f'{name}-card-b.webp'], 'aspect': round(img.size[0] / img.size[1], 3), 'trisFor2Cards': 4, 'switchDistance': 0, 'hang': hang}})
    json.dump(man, open(mf, 'w'), indent=1)
    sys.exit(0)
for m in man['models']:
    if m['name'] in (name + '-C', name):
        m['impostor'] = {'cards': [f'{name}-card-a.webp', f'{name}-card-b.webp'], 'aspect': round(img.size[0] / img.size[1], 3), 'trisFor2Cards': 4, 'switchDistance': 45}
json.dump(man, open(mf, 'w'), indent=1)
