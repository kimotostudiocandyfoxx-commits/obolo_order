"""Paste each 512 head repaint (F method) back into its untouched body inside the feathered head mask, then shift the
visible hand skin toward the new face (persona-headswap skin.py). Bodies' RGBA copies come from build.py."""
import json, subprocess, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
C = Path('design/style-ac/persona-system/concepts4')
SKIN = 'design/style-ac/persona-headswap/tools/skin.py'
for rep in sorted((C / 'out/swap').glob('*.jpg')):
    bid, person = rep.stem.rsplit('-', 1)
    body = Image.open(C / f'bodies/{bid}.png').convert('RGBA')
    mask = Image.open(C / f'bodies/{bid}.mask.png').convert('L')
    x0, y0, x1, y1 = json.load(open(C / f'crops/{bid}.json'))['box']
    head = Image.open(rep).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
    full = body.copy(); full.paste(head, (x0, y0))
    soft = np.array(mask.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(6))).astype(float)[..., None] / 255
    out = np.array(body).astype(float) * (1 - soft) + np.array(full).astype(float) * soft
    tmp = C / f'final/{bid}-{person}.raw.png'; Image.fromarray(out.round().astype(np.uint8)).save(tmp)
    dst = C / f'final/{bid}-{person}.png'
    r = subprocess.run([sys.executable, SKIN, str(C / f'bodies/{bid}.png'), str(C / f'bodies/{bid}.mask.png'), str(tmp), str(dst)], capture_output=True, text=True)
    if r.returncode: print('skin failed', bid, person, r.stderr[-300:]); tmp.rename(dst)
    else: tmp.unlink()
    print('ok', dst)
