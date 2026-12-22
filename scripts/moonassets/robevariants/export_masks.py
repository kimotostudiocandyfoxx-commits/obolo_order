"""Production masks for the member-colour robe recolour (apps/web/lib/memberColor/robeRecolour.ts).
Per art image one lossless webp: LEFT half = RGB (coat, trim, gem), RIGHT half = R (tassels + cords), at the art's own cell size (flat chibi: half size).
Flat chibi  /lab/chibi2d/<id>.webp (512x768)            -> /lab/chibi2d/mc/<id>.m.webp            (512x384: two 256x384 halves)
Sticker sheet /lab/motion-stickers/defaults/<n>.sheet.webp (1536x1536, 6x4 cells of 256x384) -> .../mc/<n>.sheet.m.webp (1536x768: half resolution, 4-bit)
Sticker still <n>.still.webp (256x384)                    -> .../mc/<n>.still.m.webp              (256x192: half resolution, 4-bit)
Run: python3 -I scripts/moonassets/robevariants/export_masks.py   (numpy + Pillow, a few minutes)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from rv import masks
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../..'))
PUB = os.path.join(ROOT, 'apps/web/public/lab')
def channels(rgba512):
    try: m = masks(rgba512)
    except Exception as e:
        print('  mask failed:', e); z = np.zeros(rgba512.shape[:2]); return z, z, z, z
    return m['coat'], m['trim'], m['gem'], np.maximum(m['tas'], m['cord'])
def q(x): return (np.clip(x, 0, 1) * 255 + 0.5).astype(np.uint8)
def small(x, size): return np.array(Image.fromarray(q(x)).resize(size, Image.LANCZOS))
def cell_masks(img_rgba, out_w, out_h):
    """img_rgba: PIL RGBA at any size; masks computed at 512x768 then resampled to out_w x out_h -> (3-channel array, tas array)"""
    a = np.array(img_rgba.convert('RGBA').resize((512, 768), Image.LANCZOS)).astype(float)
    c, t, g, s = channels(a)
    return np.stack([small(c, (out_w, out_h)), small(t, (out_w, out_h)), small(g, (out_w, out_h))], -1), small(s, (out_w, out_h))
def tile(m3, ms):
    h, w = ms.shape; o = np.zeros((h, w * 2, 3), np.uint8); o[:, :w] = m3; o[:, w:, 0] = ms; return o
def save(arr, path, half=False):
    """4-bit levels (the masks are soft ramps, 16 steps are plenty) and, for stickers, half resolution: ~6x smaller lossless webp"""
    if half: arr = np.array(Image.fromarray(arr).resize((arr.shape[1] // 2, arr.shape[0] // 2), Image.BILINEAR))
    arr = ((arr.astype(np.int32) + 8) // 17 * 17).clip(0, 255).astype(np.uint8)
    os.makedirs(os.path.dirname(path), exist_ok=True); Image.fromarray(arr, 'RGB').save(path, lossless=True, quality=100, method=6); print(os.path.relpath(path, ROOT), os.path.getsize(path))
if __name__ == '__main__':
    which = sys.argv[1:] or ['flat', 'stills', 'sheets']
    if 'flat' in which:
        for f in ['d03', 'd05', 'e01', 'e02', 'e03', 'e04', 'e05', 'e07', 'e09', 'e10', 'e11', 'e12']:
            im = Image.open(f'{PUB}/chibi2d/{f}.webp'); m3, ms = cell_masks(im, 256, 384); save(tile(m3, ms), f'{PUB}/chibi2d/mc/{f}.m.webp')
    D = f'{PUB}/motion-stickers/defaults'
    NAMES = ['e01-talk', 'e01-happy-talk', 'e01-surprised-talk']  # the lab's own figure's default pack (the two samples are not masked)
    if 'stills' in which:
        for n in NAMES:
            im = Image.open(f'{D}/{n}.still.webp'); m3, ms = cell_masks(im, 256, 384); save(tile(m3, ms), f'{D}/mc/{n}.still.m.webp', half=True)
    if 'sheets' in which:
        for n in NAMES:
            sh = Image.open(f'{D}/{n}.sheet.webp').convert('RGBA'); out3 = np.zeros((1536, 1536, 3), np.uint8); outs = np.zeros((1536, 1536), np.uint8)
            for k in range(24):
                x, y = (k % 6) * 256, (k // 6) * 384; m3, ms = cell_masks(sh.crop((x, y, x + 256, y + 384)), 256, 384)
                out3[y:y + 384, x:x + 256] = m3; outs[y:y + 384, x:x + 256] = ms
            o = np.zeros((1536, 3072, 3), np.uint8); o[:, :1536] = out3; o[:, 1536:, 0] = outs
            save(o, f'{D}/mc/{n}.sheet.m.webp', half=True)
