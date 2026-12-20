#!/usr/bin/env python3
"""Offline, free: the POSTER picture for motion stickers whose poster frame is not frame 0 (manifest field `poster`, lib/motionsticker/spec.ts posterFrame).
The klein 'banzai' and 'surprise-jump' sheets start in a crouch (frame 0); their clean standing frame is the last one (23). Cuts that cell out of the sheet and
writes public/lab/moonchat/motion/<name>.poster.webp (256x384 RGBA). Usage: python3 scripts/make-posters.py"""
import json, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..')
D = os.path.join(ROOT, 'public/lab/motion-stickers/defaults')
OUT = os.path.join(ROOT, 'public/lab/moonchat/motion')
os.makedirs(OUT, exist_ok=True)
for name, frame in [('banzai', 23), ('surprise-jump', 23)]:
    m = json.load(open(f'{D}/{name}.json'))
    sh = Image.open(f'{D}/{name}.sheet.webp').convert('RGBA')
    cw, ch, cols = m['cellW'], m['cellH'], m['cols']
    sh.crop(((frame % cols) * cw, (frame // cols) * ch, (frame % cols + 1) * cw, (frame // cols + 1) * ch)).save(f'{OUT}/{name}.poster.webp', quality=82, method=6)
    print(name, 'poster = frame', frame)
