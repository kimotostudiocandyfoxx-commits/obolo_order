# head-crop test (2026-12-13): cut a 512x512 square around the head mask of a body, so the edit model only reads the head
# and shoulders (cheaper input), and paste a repaint of that square back. usage:
#   crop.py cut   body.alpha.png body.mask.png crops/name          -> crops/name.png, crops/name.mask.png, crops/name.json
#   crop.py paste body.alpha.png crops/name.json repaint.png out.png -> a full-size picture: the repaint in its square, transparent elsewhere
import sys, json, numpy as np
from PIL import Image
S = 512
if sys.argv[1] == 'cut':
    body, mask = Image.open(sys.argv[2]).convert('RGBA'), Image.open(sys.argv[3]).convert('L')
    ys, xs = np.where(np.array(mask) > 127)
    cx = (xs.min() + xs.max()) // 2
    x0 = int(min(max(cx - S // 2, 0), body.width - S)); y0 = int(max(min(ys.min() - 8, body.height - S), 0))
    box = (x0, y0, x0 + S, y0 + S)
    body.crop(box).save(sys.argv[4] + '.png'); mask.crop(box).save(sys.argv[4] + '.mask.png')
    json.dump({'box': box, 'size': list(body.size)}, open(sys.argv[4] + '.json', 'w'))
else:
    body = Image.open(sys.argv[2]); c = json.load(open(sys.argv[3])); x0, y0, x1, y1 = c['box']
    rep = Image.open(sys.argv[4]).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
    out = Image.new('RGBA', body.size, (0, 0, 0, 0)); out.paste(rep, (x0, y0)); out.save(sys.argv[5])
