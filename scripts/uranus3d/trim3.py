"""Uranus 3D lab v3: trim the full-frame plates (far, mid, near) to the box their paint covers, so the GPU stops
filling a whole screen of transparent pixels for each (fill rate is what costs on a phone). The depth maps are cut the
same. Updates layout2.json boxes/srcs; idempotent (a plate already trimmed keeps its box)."""
import json
from PIL import Image

LAB = 'apps/web/public/lab/uranus3d'
lay = json.load(open(f'{LAB}/layout2.json'))
for l in lay['layers']:
    if l['id'] not in ('far', 'mid', 'near') or l['box'] != [0, 0, 1, 1]:
        continue
    im = Image.open(f"{LAB}/{l['src']}").convert('RGBA')
    W, H = im.size
    a = im.getchannel('A').point(lambda v: 255 if v > 2 else 0)
    x0, y0, x1, y1 = a.getbbox()
    pad = 4
    x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    name = l['src'].replace('.webp', '-t.webp')
    im.crop((x0, y0, x1, y1)).save(f'{LAB}/{name}', quality=92, method=6)
    l['src'] = name
    if l.get('depth'):
        d = Image.open(f"{LAB}/{l['depth']}")
        dw, dh = d.size
        dn = l['depth'].replace('.png', '-t.png')
        d.crop((round(x0 * dw / W), round(y0 * dh / H), round(x1 * dw / W), round(y1 * dh / H))).save(f'{LAB}/{dn}')
        l['depth'] = dn
    l['box'] = [x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H]
    print(l['id'], 'kept', f'{(x1 - x0) * (y1 - y0) / (W * H) * 100:.0f}% of the frame')
json.dump(lay, open(f'{LAB}/layout2.json', 'w'), indent=1, ensure_ascii=False)
