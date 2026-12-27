#!/usr/bin/env python3
"""round 4 (free): the part extractor cleared every part pixel inside the glasses protect zone (arm band rect y 386..408, x 338..690, and the lens ellipses).  On hair / covers that run down the temples this left a RECTANGULAR NOTCH beside the lenses
(hidden by the old arm sprite, visible as soon as the glasses are resized, and on the wide mochi head).  Fill the arm band (outside the lens ellipses) where the part is opaque directly above AND below the band in the same column: colour = vertical interpolation, alpha 255.
usage: hparts-notch-heal.py [ids...]   (default: every hair / cover of the unwarped catalog; idempotent; writes parts/<id>.webp in place)"""
import sys, json, os, numpy as np
from PIL import Image
HP = 'design/concepts/moon/human-parts'; cat = json.load(open(f'{HP}/catalog.json')); Z = json.load(open('scripts/profile/hparts-zones.json'))
Y0, Y1 = 386, 408; X0, X1 = Z['protect']['rects'][0][0], Z['protect']['rects'][0][2]; LE = Z['protect']['ellipses']
ids = sys.argv[1:] or [k for k, v in cat['parts'].items() if v['slot'] in ('hair', 'cover')]; tot = 0
for pid in ids:
    e = cat['parts'][pid]; path = f"{HP}/parts/{e['file']}"; im = np.asarray(Image.open(path).convert('RGBA')).copy(); ox, oy = e['offset']; h, w = im.shape[:2]; n = 0
    for X in range(max(X0 - 20, ox), min(X1 + 20, ox + w)):
        x = X - ox; col = im[:, x, 3] > 128; y = 0
        while y < h:
            if col[y]: y += 1; continue
            y1 = y
            while y1 < h and not col[y1]: y1 += 1
            # a transparent run y..y1-1 between two opaque runs (>= 12 px above, >= 12 px below), short (<= 36 px), inside the temple band y 340..440 = the cleared arm band
            if 0 < y and y1 < h and y1 - y <= 36 and col[max(0, y - 12):y].all() and col[y1:y1 + 12].all() and 340 <= y + oy <= 440:
                ct, cb = im[y - 3:y, x, :3].mean(0), im[y1:y1 + 3, x, :3].mean(0)
                for yy in range(y, y1): k = (yy - y + 1) / (y1 - y + 1); im[yy, x, :3] = (ct * (1 - k) + cb * k).round(); im[yy, x, 3] = 255; n += 1
            y = y1
    if n: Image.fromarray(im, 'RGBA').save(path, quality=88, alpha_quality=95, method=6); e['gates']['webpKB'] = round(os.path.getsize(path) / 1024, 1)
    print(pid, n); tot += n
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1); print('filled px', tot)
