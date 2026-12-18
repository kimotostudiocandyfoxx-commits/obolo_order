# Make generated painted tiles seamless for the meadow ?tex=a..e (half-offset cross-blend), 512 px webp:
#   python3 scripts/meadow/seamless.py design/style-ac/planetmini/meadow/tex1/out apps/web/public/lab/trip-jupiter/meadow-tex
import sys, glob, os
import numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
for f in sorted(glob.glob(src + '/*.webp')):
    n = os.path.basename(f)
    if n.startswith('costs'): continue
    I = np.asarray(Image.open(f).convert('RGB').resize((512, 512), Image.LANCZOS)).astype(np.float32)
    S = np.roll(I, (256, 256), axis=(0, 1))
    y, x = np.mgrid[0:512, 0:512]
    d = np.minimum(np.minimum(x, 511 - x), np.minimum(y, 511 - y)) / 256.0
    w = np.clip((d - 0.04) / 0.36, 0, 1)
    w = (w * w * (3 - 2 * w))[..., None]
    O = I * w + S * (1 - w)
    Image.fromarray(O.clip(0, 255).astype(np.uint8)).save(dst + '/' + n, quality=80, method=6)
    print(n)
