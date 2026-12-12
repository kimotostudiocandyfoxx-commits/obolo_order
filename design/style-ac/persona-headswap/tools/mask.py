# head (+ long-hair fall) mask for a pre-made persona body: white = repaint, black = keep
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out, prev, longhair = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4] == '1'
im = Image.open(src).convert('RGBA'); a = np.array(im)[:, :, 3]
rows = np.where((a > 200).sum(1) > 3)[0]; top, bot = rows[0], rows[-1]; H = bot - top
band = a[top:top + int(0.10 * H)] > 200
xs = np.where(band.any(0))[0]; cx = int(np.median(np.where(band)[1])); hw = (xs[-1] - xs[0])
r = max(hw * 0.62, H * 0.055)
m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
# head ellipse: from a little above the top of the head to the chin + neck
d.ellipse([cx - r, top - H * 0.02, cx + r, top + H * 0.125], fill=255)
# neck blend
d.rectangle([cx - r * 0.55, top + H * 0.09, cx + r * 0.55, top + H * 0.15], fill=255)
if longhair:  # long hair falling over the shoulders and chest: repaint so short-haired members lose it
    d.rounded_rectangle([cx - r * 1.45, top + H * 0.06, cx + r * 1.45, top + H * 0.27], radius=int(r * 0.6), fill=255)
m = m.filter(ImageFilter.GaussianBlur(6)).point(lambda v: 255 if v > 127 else 0)
m.save(out)
ov = im.convert('RGB').copy(); red = Image.new('RGB', im.size, (255, 0, 0))
Image.composite(Image.blend(ov, red, 0.45), ov, m).resize((341, 512)).save(prev)
print(src, 'top', top, 'H', H, 'cx', cx, 'r', int(r))
