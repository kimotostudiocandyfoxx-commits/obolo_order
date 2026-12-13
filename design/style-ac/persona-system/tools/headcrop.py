# cut a 512x512 square around the head of a full-body persona (from its alpha: the top of the figure), for the
# face-window mask edit. usage: headcrop.py body.alpha.png out_prefix  -> out.png (on light grey), out.json {box}
import sys, json, numpy as np
from PIL import Image
S = 512
im = Image.open(sys.argv[1]).convert('RGBA'); a = np.array(im)[..., 3]
rows = np.where((a > 200).sum(1) > 3)[0]; top = rows[0]
band = a[top:top + 120] > 200; cx = int(np.median(np.where(band)[1]))
x0 = int(min(max(cx - S // 2, 0), im.width - S)); y0 = int(max(top - 40, 0))
box = (x0, y0, x0 + S, y0 + S)
bg = Image.new('RGBA', im.size, (214, 214, 214, 255)); bg.alpha_composite(im)
bg.crop(box).convert('RGB').save(sys.argv[2] + '.png')
json.dump({'box': box}, open(sys.argv[2] + '.json', 'w'))
print(sys.argv[1], box)
