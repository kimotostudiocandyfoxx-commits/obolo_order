# keep the hand-checked body pixel for pixel: only the masked head area comes from the repaint (feathered edge)
# usage: composite.py body.alpha.png mask.png repaint.(alpha.png|jpg) out.png [feather_px]
import sys, numpy as np
from PIL import Image, ImageFilter
body = Image.open(sys.argv[1]).convert('RGBA'); W, H = body.size
mask = Image.open(sys.argv[2]).convert('L')
rep = Image.open(sys.argv[3]).convert('RGBA').resize((W, H), Image.LANCZOS)
f = int(sys.argv[5]) if len(sys.argv) > 5 else 10
# feather inward so the outer ring of the mask blends from the body into the repaint
soft = np.array(mask.filter(ImageFilter.MinFilter(2 * (f // 2) + 1)).filter(ImageFilter.GaussianBlur(f))).astype(float) / 255
b, r = np.array(body).astype(float), np.array(rep).astype(float)
if sys.argv[3].endswith('.jpg'):  # a picture without alpha (Seedream): the head's alpha = the repaint's non-dark pixels inside the mask
    lum = r[..., :3].max(-1); r[..., 3] = np.clip((lum - 18) * 8, 0, 255)
out = b * (1 - soft[..., None]) + r * soft[..., None]
Image.fromarray(out.round().astype(np.uint8)).save(sys.argv[4])
