"""
Client 2026-12-14 (2〜3分たつと雲のゴーストが出る): a drifting cloud layer (public/ac/sky/<p>/c<k>.webp, build.py) keeps
only what lay in the open sky — its alpha times the plate's (the sky the clouds move in) on the same rows. Past the open
sky the strips held filler (stretched and mirrored paint, a piece of a pillar) that showed as see-through ghosts once it
moved into the sky. Run after build.py: python3 scripts/home-sky/clip_strips.py venus uranus jupiter
"""
import json
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = 'apps/web/public/ac/sky'
src = open('apps/web/lib/acHome/skyClouds.ts').read()
i = src.index('SKY_CLOUDS')
data = json.loads(src[src.index('{', src.index('=', i)):src.rindex('}') + 1])
H = 1536
for p in sys.argv[1:]:
    d = data[p]
    plate = np.asarray(Image.open(f'{ROOT}/{p}/plate.webp').convert('RGBA')).astype(np.float32)[..., 3] / 255
    # wherever the plate shows at all, a little wider, softened (the home clips to the plate again: no double fade at its edge)
    plate = ndi.gaussian_filter(ndi.binary_dilation(plate > 0.02, iterations=6).astype(np.float32), 3)
    plate = np.clip(plate * 1.6, 0, 1)
    for l in d['layers']:
        path = f"{ROOT}/{p}/c{l['k']}.webp"
        c = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32)
        y0 = round((l['y'] - d['plate']['y']) * H)
        rows = np.zeros((c.shape[0], c.shape[1]), np.float32)
        a, b = max(0, y0), min(plate.shape[0], y0 + c.shape[0])
        rows[a - y0:b - y0] = plate[a:b, :c.shape[1]]
        before = (c[..., 3] > 10).mean()
        c[..., 3] *= rows
        Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGBA').save(path, 'WEBP', quality=88, method=6)
        print(p, l['k'], f'alpha {before:.2f} → {(c[..., 3] > 10).mean():.2f}')
