"""Before (concepts4) vs after (concepts5 best) sheets per person: photo | before full body + face | after full body + face.
usage: sheet.py person body:variant [body:variant ...]"""
import json, sys
from PIL import Image, ImageDraw, ImageFont
C4 = 'design/style-ac/persona-system/concepts4'; C = 'design/style-ac/persona-system/concepts5'
NAME = {'p1': 'Cさん（10代・女性）', 'p3': 'Aさん（20代・女性）', 'p5': 'Eさん（40代・女性）', 'p7': 'Gさん（70代・女性）',
        'p2': 'Bさん（10代・男性）', 'p4': 'Dさん（20代・男性）'}
WHO = {'p1': 'p1-teen-girl', 'p3': 'p3-woman-20s', 'p5': 'p5-woman-40s', 'p7': 'p7-woman-70s', 'p2': 'p2-teen-boy', 'p4': 'p4-man-20s'}
F = ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', 30)
p = sys.argv[1]; pairs = [a.split(':') for a in sys.argv[2:]]
H = 720; BW = 480; FW = 300
s = Image.new('RGB', (300 + len(pairs) * (BW + FW) * 2 + 40, H + 120), (18, 18, 28)); d = ImageDraw.Draw(s)
d.text((20, 20), f'{NAME[p]}　前（今まで）→ 後（新しいやり方）', fill=(240, 220, 170), font=F)
ph = Image.open(f'design/style-ac/personas/people/{WHO[p]}.jpg').convert('RGB'); w, h = ph.size; m = min(w, h)
s.paste(ph.crop(((w - m) // 2, 0, (w + m) // 2, m)).resize((280, 280)), (10, 90))
d.text((20, 380), '本人', fill=(200, 200, 210), font=F)
x = 300
for b, v in pairs:
    box = json.load(open(f'{C}/crops/{b}.json'))['box']
    for tag, path in (('前', f'{C4}/final/{b}-{p}.jpg'), ('後', f'{C}/final/{b}-{p}-{v}.jpg')):
        im = Image.open(path).convert('RGB')
        s.paste(im.resize((BW, H)), (x, 90)); s.paste(im.crop(tuple(box)).resize((FW, FW)), (x + BW, 90))
        d.text((x + 10, H + 95), tag, fill=(240, 220, 170) if tag == '後' else (170, 170, 180), font=F)
        x += BW + FW
    x += 20
s.save(f'{C}/sheets/{p}.jpg', quality=86); print('ok', p)
