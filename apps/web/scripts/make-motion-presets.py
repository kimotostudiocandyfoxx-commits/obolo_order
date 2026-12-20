#!/usr/bin/env python3
"""Offline, free (no model call): TEMPORARY default motion stickers made by a CODE preset on a still sticker, until the real klein-made ones land
(apps/web/public/lab/motion-stickers/defaults/*.json). Writes a WebP sprite sheet (6x4 cells of 256x384, 24 frames, 2 s, loops) + the poster (frame 0)
to public/lab/moonchat/motion/<id>-<preset>.sheet.webp / .still.webp (q66), within the limits of lib/motionsticker/spec.ts (<= 400 KB).
Presets: talk (a calm bob and sway: 'ふつうに話す'), cheer (a happy hop), jump (a surprised jump). Usage: python3 scripts/make-motion-presets.py"""
import math, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(__file__), '..')
SRC = os.path.join(ROOT, 'public/lab/moonchat/stickers')
OUT = os.path.join(ROOT, 'public/lab/moonchat/motion')
CW, CH, COLS, N = 256, 384, 6, 24
JOBS = [('e01', 'talk', 'neutral'), ('e03', 'talk', 'neutral'), ('e03', 'cheer', 'happy'), ('e03', 'jump', 'surprised'), ('e07', 'talk', 'neutral'), ('e07', 'cheer', 'happy'), ('e07', 'jump', 'surprised')]
def pose(preset, u):
    """u in [0,1): (dy px, rotation deg, scale x, scale y)"""
    s = math.sin(2 * math.pi * u)
    if preset == 'talk': return (-3.5 * abs(math.sin(2 * math.pi * u * 2)) , 1.1 * s, 1 + 0.006 * math.sin(2 * math.pi * u * 2), 1 + 0.01 * math.sin(2 * math.pi * u * 2))
    if preset == 'cheer':
        b = abs(math.sin(2 * math.pi * u * 2))
        return (-20 * b, 2.2 * s, 1 - 0.03 * (1 - b), 1 + 0.04 * b - 0.03 * (1 - b))
    b = max(0.0, math.sin(2 * math.pi * u)) ** 0.7
    return (-46 * b, 0, 1 - 0.04 * b, 1 + 0.06 * b)
os.makedirs(OUT, exist_ok=True)
for fid, preset, slot in JOBS:
    src = Image.open(f'{SRC}/{fid}/{slot}.webp').convert('RGBA').resize((CW, CH), Image.LANCZOS)
    sheet = Image.new('RGBA', (COLS * CW, (N // COLS) * CH), (0, 0, 0, 0))
    for i in range(N):
        dy, rot, sx, sy = pose(preset, i / N)
        w, h = int(CW * sx), int(CH * sy)
        f = src.resize((w, h), Image.BICUBIC).rotate(rot, resample=Image.BICUBIC, center=(w // 2, h - 2), expand=False)
        cell = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        cell.alpha_composite(f, ((CW - w) // 2, int(CH - h + dy)))
        sheet.alpha_composite(cell, ((i % COLS) * CW, (i // COLS) * CH))
        if i == 0: cell.save(f'{OUT}/{fid}-{preset}.still.webp', quality=82, method=6)
    sheet.save(f'{OUT}/{fid}-{preset}.sheet.webp', quality=66, method=6)
    print(fid, preset, os.path.getsize(f'{OUT}/{fid}-{preset}.sheet.webp') // 1024, 'KB')
