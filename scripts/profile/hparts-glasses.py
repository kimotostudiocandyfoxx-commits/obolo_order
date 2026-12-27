#!/usr/bin/env python3
"""sunglasses sprite from the frozen base (re-drawn above hair / covering): usage hparts-glasses.py <base.webp> <outdir>"""
import sys, json, importlib.util, numpy as np
from PIL import Image
from scipy import ndimage as ndi
spec = importlib.util.spec_from_file_location('x', __file__.replace('hparts-glasses.py', 'hparts-extract.py'))
src = open(__file__.replace('hparts-glasses.py', 'hparts-extract.py')).read().replace('\nmain()\n', '\n')
ns = {'__file__': __file__.replace('hparts-glasses.py', 'hparts-extract.py'), '__name__': 'x'}; exec(compile(src, 'x', 'exec'), ns)
base = ns['load_base'](sys.argv[1]); a = ns['glasses_alpha'](base)
a = np.clip(a * 1.0, 0, 1)
flat = ns['comp_flat'](base)
op = a > 0.95; ix = ndi.distance_transform_edt(~op, return_distances=False, return_indices=True)
col = flat[ix[0], ix[1]]; col[op] = flat[op]
rgba = np.dstack([col, a * 255]).clip(0, 255).astype(np.uint8)
ys, xs = np.nonzero(a > 0.02); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
img = Image.fromarray(rgba[y0:y1, x0:x1], 'RGBA'); img.save(sys.argv[2] + '/glasses.png'); img.save(sys.argv[2] + '/glasses.webp', quality=90, alpha_quality=95, method=6)
json.dump({'offset': [int(x0), int(y0)], 'size': [int(x1 - x0), int(y1 - y0)]}, open(sys.argv[2] + '/glasses.meta.json', 'w')); print(x0, y0, x1 - x0, y1 - y0)
