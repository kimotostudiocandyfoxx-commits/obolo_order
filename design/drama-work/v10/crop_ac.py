# Crop GPT 1536x1024 raws in mikiemv/ac/raw to 16:9 1920x1080 in mikiemv/ac. Optional per-id vertical offset (0=top,0.5=center,1=bottom).
# DO NOT RUN for new work: it re-crops every raw at once (centre by default) and undoes hand-picked crops. Use crop_pick.py (keeps heads, M-R520).
import os, sys
from PIL import Image
A = '/home/user/obolo_order/design/mv-art/out/mikiemv/ac/'
OFF = dict(a.split('=') for a in sys.argv[1:])
for f in sorted(os.listdir(A + 'raw')):
    n = f[:-4]; im = Image.open(A + 'raw/' + f).convert('RGB'); h = round(im.width * 9 / 16); o = float(OFF.get(n, 0.5))
    y = round((im.height - h) * o); im.crop((0, y, im.width, y + h)).resize((1920, 1080), Image.LANCZOS).save(A + f, quality=92)
print('ok')
