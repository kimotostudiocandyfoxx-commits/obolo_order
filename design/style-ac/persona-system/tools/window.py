# persona v5: key the magenta face window painted on a body's head crop and map it back to a full-size mask.
# usage: window.py crops/<n>.json out/win/<n>.jpg body.png out_mask.png  (body.png only for its size)
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from lab import magenta
box = json.load(open(sys.argv[1]))['box']; x0, y0, x1, y1 = box
rep = np.array(Image.open(sys.argv[2]).convert('RGB').resize((x1 - x0, y1 - y0), Image.LANCZOS))
m = magenta(rep)
lab, n = ndimage.label(m)
if n == 0: sys.exit(f'no magenta in {sys.argv[2]}')
sizes = ndimage.sum(m, lab, range(1, n + 1)); m = lab == (1 + int(np.argmax(sizes)))
m = ndimage.binary_fill_holes(ndimage.binary_closing(m, iterations=3))
W, H = Image.open(sys.argv[3]).size
full = np.zeros((H, W), np.uint8); full[y0:y1, x0:x1] = m * 255
Image.fromarray(full).save(sys.argv[4])
print(sys.argv[2], 'window px', int(m.sum()))
