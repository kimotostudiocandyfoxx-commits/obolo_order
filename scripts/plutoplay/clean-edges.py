"""Cut-out sheets of Pluto (trees, props, books): the cut left a thin grey line round every thing. Carry the painted colour from 4 px inside out over the edge and under the transparent pixels, and drop the outermost half pixel.
   python3 scripts/plutoplay/clean-edges.py in.webp out.webp"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
im = np.array(Image.open(sys.argv[1]).convert('RGBA')).astype(np.float32); a = im[..., 3] / 255
core = nd.binary_erosion(a > 0.95, iterations=4); thin = a > 0.95                                   # a thin thing (rope, ribbon) has no core: keep its own colour
near = nd.distance_transform_edt(~core); idx = nd.distance_transform_edt(~core, return_indices=True)[1]
blur = np.stack([nd.gaussian_filter(im[..., c] * core, 1.6) / np.maximum(nd.gaussian_filter(core.astype(np.float32), 1.6), 1e-4) for c in range(3)], -1)
src = blur[idx[0], idx[1]]; dist_in = nd.distance_transform_edt(a > 0.5); k = np.clip((4.0 - dist_in) / 2.5, 0, 1)[..., None] * (near < 7)[..., None]
solid = thin & (near > 7); i2 = nd.distance_transform_edt(~(core | solid), return_indices=True)[1]; out = im[..., :3] * (1 - k) + src * k
far = a < 0.5; far3 = np.repeat((far & (near >= 7))[..., None], 3, 2); out = np.where(far3, im[i2[0], i2[1], :3], out)
al = np.clip((nd.gaussian_filter(a, 0.6) - 0.5) / 0.42, 0, 1)
Image.fromarray(np.dstack([np.clip(out, 0, 255), al * 255]).astype(np.uint8), 'RGBA').save(sys.argv[2], quality=86, method=6, exact=True)
