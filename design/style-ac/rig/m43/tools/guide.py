"""Member look 4.3 (client 2026-12-14): proportion guides for the painted turnaround.
The client chose the lab look 'head x1.25' (about 4.3 heads). The guide is the rig body A composed in code with the
hood+face scaled x1.25 about the neck; the painter repaints it cleanly at exactly these proportions (joins fixed).
  python3 guide.py  ->  src/guide-turn.png (1536x1024, front / 3/4 / side / back on a plain warm-grey ground)
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[5]
RIG = ROOT / 'apps/web/public/rig/member-a'
OUT = Path(__file__).resolve().parents[1] / 'src'
HEAD = 1.10
d = json.loads((RIG / 'rig.json').read_text())


def compose(vid):
    v = d['views'][vid]
    hb = next(b for b in v['bones'] if b['id'] == 'head')
    W, H = v['w'], v['h']
    pad = 400
    can = Image.new('RGBA', (W + 200, H + pad), (0, 0, 0, 0))
    for p in sorted(v['parts'], key=lambda p: p['z']):
        im = Image.open(RIG / p['src']).convert('RGBA') if (RIG / p['src']).exists() else Image.open(RIG / vid / (p['id'] + '.webp')).convert('RGBA')
        im = im.resize((p['w'], p['h']), Image.LANCZOS)
        x, y = p['x'], p['y']
        if p['id'] in ('hood', 'face'):
            s = HEAD
            im = im.resize((round(p['w'] * s), round(p['h'] * s)), Image.LANCZOS)
            x = hb['x'] + (p['x'] - hb['x']) * s
            y = hb['y'] + (p['y'] - hb['y']) * s
        can.alpha_composite(im, (round(x) + 100, round(y) + pad))
    bb = can.getbbox()
    return can.crop(bb), v['ground'] + pad - bb[1]


sheet = Image.new('RGB', (1536, 1024), (214, 206, 196))
cells = ['front', 'q3', 'side', 'back']
figs = [compose(c) for c in cells]
tall = max(g for _, g in figs)
s = min(960 / tall, min(366 / im.width for im, _ in figs))
for i, (im, ground) in enumerate(figs):
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    cx = 192 + i * 384
    sheet.paste(im, (cx - im.width // 2, 1000 - round(ground * s)), im)
OUT.mkdir(parents=True, exist_ok=True)
sheet.save(OUT / 'guide-turn3.png')
print('guide', OUT / 'guide-turn3.png', 'scale', round(s, 3))
