"""Round 3 head-swap test: paste each 512 head repaint (F method, Seedream flash) back into its untouched body inside
the hand-measured head mask (feathered), then shift visible hand skin toward the new face in code (persona-headswap skin.py)."""
import json, subprocess, sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFilter
C = Path('design/style-ac/persona-system/concepts3')
SKIN = 'design/style-ac/persona-headswap/tools/skin.py'
for rep in sorted((C / 'out/swap').glob('*.jpg')):
    bid, person = rep.stem.rsplit('-', 1)
    body = Image.open(C / f'heads/bodies/{bid}.png').convert('RGBA'); W, H = body.size
    mask = Image.open(C / f'heads/bodies/{bid}.mask.png').convert('L')
    x0, y0, x1, y1 = json.load(open(C / f'heads/crops/{bid}.json'))['box']
    head = Image.open(rep).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
    full = body.copy(); full.paste(head, (x0, y0))
    soft = np.array(mask.filter(ImageFilter.MinFilter(7)).filter(ImageFilter.GaussianBlur(6))).astype(float)[..., None] / 255
    out = np.array(body).astype(float) * (1 - soft) + np.array(full).astype(float) * soft
    tmp = C / f'final/{bid}-{person}.raw.png'; Image.fromarray(out.round().astype(np.uint8)).save(tmp)
    dst = C / f'final/{bid}-{person}.png'
    subprocess.run([sys.executable, SKIN, str(C / f'heads/bodies/{bid}.png'), str(C / f'heads/bodies/{bid}.mask.png'), str(tmp), str(dst)], check=True, capture_output=True)
    tmp.unlink(); print('ok', dst)
