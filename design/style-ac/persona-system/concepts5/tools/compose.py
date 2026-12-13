"""Paste each tight-crop head repaint back into its untouched body (the concepts4 head mask, feathered), then match the
hand skin (persona-headswap skin.py). usage: compose.py [glob under out/swap, default *]"""
import json, subprocess, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
C4 = Path('design/style-ac/persona-system/concepts4'); C = Path('design/style-ac/persona-system/concepts5')
SKIN = 'design/style-ac/persona-headswap/tools/skin.py'
(C / 'final').mkdir(exist_ok=True)
pat = sys.argv[1] if len(sys.argv) > 1 else '*'
for rep in sorted((C / 'out/swap').glob(f'{pat}.jpg')):
    parts = rep.stem.split('-')          # c05-f-p1-tight
    bid = '-'.join(parts[:2])
    bp = C / f'final/{bid}.body.png'
    if not bp.exists(): Image.open(C4 / f'bodies/{bid}.jpg').convert('RGBA').save(bp)
    body = Image.open(bp).convert('RGBA')
    mask = Image.open(C4 / f'bodies/{bid}.mask.png').convert('L')
    x0, y0, x1, y1 = json.load(open(C / f'crops/{bid}.json'))['box']
    head = Image.open(rep).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
    full = body.copy(); full.paste(head, (x0, y0))
    soft = np.array(mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(5))).astype(float)[..., None] / 255
    out = np.array(body).astype(float) * (1 - soft) + np.array(full).astype(float) * soft
    tmp = C / f'final/{rep.stem}.raw.png'; Image.fromarray(out.round().astype(np.uint8)).save(tmp)
    dst = C / f'final/{rep.stem}.png'
    r = subprocess.run([sys.executable, SKIN, str(bp), str(C4 / f'bodies/{bid}.mask.png'), str(tmp), str(dst)], capture_output=True, text=True)
    if r.returncode: tmp.rename(dst)
    else: tmp.unlink()
    Image.open(dst).convert('RGB').save(C / f'final/{rep.stem}.jpg', quality=90); dst.unlink()
    print('ok', rep.stem)
