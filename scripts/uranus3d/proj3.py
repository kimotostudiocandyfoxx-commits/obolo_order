"""Uranus 3D lab v3: full-frame projection pictures for the balloons (camera projection in object space, scene2.ts):
balloon-proj.webp = the painting's big balloon (its own pixels, alpha from the cut-out) on a transparent frame;
smallb-proj.webp = the 2D home's eight floating balloons (ac/stage/bits) at their boxes. Rest view = the painting."""
import json
from PIL import Image

PUB = 'apps/web/public'
LAB = f'{PUB}/lab/uranus3d'
orig = Image.open(f'{PUB}/ac/stage/clean/uranus.webp').convert('RGBA')
W, H = orig.size
lay = json.load(open(f'{LAB}/layout2.json'))


def px(box):
    x, y, w, h = box
    return round(x * W), round(y * H), max(1, round(w * W)), max(1, round(h * H))


big = Image.new('RGBA', (W, H), (0, 0, 0, 0))
small = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for m in lay['models']:
    x, y, w, h = px(m['box'])
    if m['id'] == 'balloon':
        cut = Image.open(f"{LAB}/{m['front']}").convert('RGBA').resize((w, h), Image.LANCZOS)
        part = orig.crop((x, y, x + w, y + h))
        part.putalpha(cut.getchannel('A'))
        big.alpha_composite(part, (x, y))
    elif m['id'].startswith('balloon-'):
        n = m['id'].split('-')[1]
        b = Image.open(f'{PUB}/ac/stage/bits/uranus-{n}.webp').convert('RGBA').resize((w, h), Image.LANCZOS)
        small.alpha_composite(b, (x, y))
big.save(f'{LAB}/balloon-proj.webp', quality=92, method=6)
small.save(f'{LAB}/smallb-proj.webp', quality=92, method=6)
for m in lay['models']:
    if m['id'] == 'balloon':
        m['project'] = 'balloon-proj.webp'
    elif m['id'].startswith('balloon-'):
        m['project'] = 'smallb-proj.webp'
json.dump(lay, open(f'{LAB}/layout2.json', 'w'), indent=1, ensure_ascii=False)
print('ok', big.getbbox(), small.getbbox())
