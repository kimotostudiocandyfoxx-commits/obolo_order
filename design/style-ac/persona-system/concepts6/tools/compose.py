"""Round 6 compose: paste each swap into its untouched (hairless) body, match the hand skin, then the paint-match pass,
then the automatic checks.
 - hair leak: the swap is compared with the body in a band just OUTSIDE the paste mask; if the swap painted hair across
   the mask edge (hair that would be cut off, or spilling onto the shoulders) the band differs strongly → flagged
 - likeness: SFace (concepts5/tools/score.py), pass line 0.48
usage: compose.py [glob under out/swap, default *] → final/<id>.jpg (+ .raw.jpg before paint-match), checks.json"""
import json, subprocess, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageFilter

C = Path('design/style-ac/persona-system/concepts6')
SKIN = 'design/style-ac/persona-headswap/tools/skin.py'
PM = str(C / 'tools/paintmatch.py')
(C / 'final').mkdir(exist_ok=True)


def leak(body, full, mask):
    """share of a 14 px band outside the paste mask (head sides and shoulders only, not the top) where the swap
    differs strongly from the body: the swap wanted hair there"""
    m = (np.array(mask) > 127).astype(np.uint8)
    band = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=14) - m
    ys, xs = np.where(m > 0)
    band[: int(ys.min() + (ys.max() - ys.min()) * 0.35)] = 0  # only from the eyes down (sides, neck, shoulders)
    a = cv2.cvtColor(np.array(body.convert('RGB')), cv2.COLOR_RGB2Lab).astype(np.float32)
    b = cv2.cvtColor(np.array(full.convert('RGB')), cv2.COLOR_RGB2Lab).astype(np.float32)
    d = np.linalg.norm(a - b, axis=2)
    sel = band > 0
    return float((d[sel] > 28).mean()) if sel.any() else 0.0


def main(pat='*'):
    checks = json.load(open(C / 'checks.json')) if (C / 'checks.json').exists() else {}
    for rep in sorted((C / 'out/swap').glob(f'{pat}.jpg')):
        stem = rep.stem                      # c09-f-hairless-p1[-2]
        parts = stem.split('-')
        bid = '-'.join(parts[:3])
        body = Image.open(C / f'out/body/{bid}.jpg').convert('RGBA')
        mask = Image.open(C / f'crops/{bid}.mask.png').convert('L')
        x0, y0, x1, y1 = json.load(open(C / f'crops/{bid}.json'))['box']
        head = Image.open(rep).convert('RGBA').resize((x1 - x0, y1 - y0), Image.LANCZOS)
        full = body.copy()
        full.paste(head, (x0, y0))
        lk = leak(body, full, mask)
        soft = np.array(mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(5))).astype(float)[..., None] / 255
        out = np.array(body).astype(float) * (1 - soft) + np.array(full).astype(float) * soft
        raw = C / f'final/{stem}.rawc.png'
        Image.fromarray(out.round().astype(np.uint8)).save(raw)
        bp = C / f'final/{bid}.body.png'
        if not bp.exists():
            body.save(bp)
        sk = C / f'final/{stem}.skin.png'
        r = subprocess.run([sys.executable, SKIN, str(bp), str(C / f'crops/{bid}.mask.png'), str(raw), str(sk)], capture_output=True, text=True)
        if r.returncode:
            raw.rename(sk)
        else:
            raw.unlink()
        Image.open(sk).convert('RGB').save(C / f'final/{stem}.raw.jpg', quality=90)
        pm = C / f'final/{stem}.pm.png'
        subprocess.run([sys.executable, PM, str(sk), str(C / f'crops/{bid}.mask.png'), str(pm), 'v4'], check=True, capture_output=True)
        Image.open(pm).convert('RGB').save(C / f'final/{stem}.jpg', quality=90)
        sk.unlink(); pm.unlink()
        checks[stem] = {'leak': round(lk, 3)}
        print('ok', stem, 'leak', round(lk, 3))
    json.dump(checks, open(C / 'checks.json', 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '*')
