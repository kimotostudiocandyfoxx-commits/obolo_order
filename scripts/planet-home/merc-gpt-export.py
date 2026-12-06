#!/usr/bin/env python3
"""Mercury redesign (client 2026-12-06): the GPT pictures (design/cast/merc-gpt) into the app.

  python3 scripts/planet-home/merc-gpt-export.py

  sea/sea-gNN-<colour>.jpg       the player's empty scene (720x1280)          <- ship-NN-<colour>.jpg
  island/island-gNN-<colour>.webp the island page                            <- island-NN-<colour>.jpg
  mini/boat-gNN-<colour>.webp    the home's empty mini (512, alpha)          <- mini2-NN-<base>.png / bm-NN-<colour>.png
  sea/cast-<key>.webp, mini/cast-<key>.webp  the cast's own                  <- cast-<key>.jpg, cmini2-<key>.png
  ../bg-mercury.webp             the home's night sea                         <- home-a.jpg
The Seedream pictures they replace (sea-NN, island-NN, boat-NN, catalog/) are removed.
"""
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'design/cast/merc-gpt'
DST = ROOT / 'apps/web/public/planets/mercury-ship'
sys.path.insert(0, str(ROOT / 'scripts/planet-home'))
COLS = ['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'white', 'black']
N = 12
base = lambda d: COLS[(d - 1) % len(COLS)]  # noqa: E731


def trim_alpha(im: Image.Image, size: int = 512, margin: float = 0.04) -> Image.Image:
    """the cut-out boat centred on a square with a small margin, scaled to size"""
    im = im.convert('RGBA')
    a = np.array(im.split()[3])
    a[a < 24] = 0
    ys, xs = np.nonzero(a)
    if not len(xs):
        return im.resize((size, size), Image.LANCZOS)
    box = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    side = int(max(box.size) * (1 + 2 * margin))
    sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    sq.paste(box, ((side - box.width) // 2, (side - box.height) // 2))
    return sq.resize((size, size), Image.LANCZOS)


def main() -> None:
    missing = []
    for sub in ('sea', 'island', 'mini'):
        (DST / sub).mkdir(parents=True, exist_ok=True)
    # retire the Seedream pictures
    for p in list((DST / 'sea').glob('sea-[0-9][0-9].jpg')) + list((DST / 'island').glob('island-[0-9][0-9].webp')) + list((DST / 'mini').glob('boat-[0-9][0-9].webp')):
        p.unlink()
    for p in list((DST / 'catalog').glob('*')) + list((DST / 'cast').glob('ship-*.webp')):
        p.unlink()
    for sub in ('catalog', 'cast'):
        if (DST / sub).exists() and not any((DST / sub).iterdir()):
            (DST / sub).rmdir()
    for d in range(1, N + 1):
        for c in COLS:
            sid = f'g{d:02d}-{c}'
            s = SRC / f'ship-{d:02d}-{c}.jpg'
            if s.exists():
                Image.open(s).convert('RGB').resize((720, 1280), Image.LANCZOS).save(DST / f'sea/sea-{sid}.jpg', quality=80)
            else:
                missing.append(s.name)
            i = SRC / f'island-{d:02d}-{c}.jpg'
            if i.exists():
                Image.open(i).convert('RGB').resize((720, 1280), Image.LANCZOS).save(DST / f'island/island-{sid}.webp', quality=74)
            else:
                missing.append(i.name)
            m = SRC / (f'mini2-{d:02d}-{c}.png' if c == base(d) else f'bm-{d:02d}-{c}.png')
            if m.exists():
                trim_alpha(Image.open(m)).save(DST / f'mini/boat-{sid}.webp', quality=88)
            else:
                missing.append(m.name)
    block = re.search(r'CAST_SCENES[^=]*=\s*\{(.*?)\};', (ROOT / 'apps/web/lib/player/ship.ts').read_text(encoding='utf-8'), re.S).group(1)
    for key in re.findall(r'(\w+):\s*"g\d\d-\w+"', block):
        s = SRC / f'cast-{key}.jpg'
        if s.exists():
            Image.open(s).convert('RGB').resize((720, 1280), Image.LANCZOS).save(DST / f'sea/cast-{key}.webp', quality=84)
        else:
            missing.append(s.name)
        m = SRC / f'cmini2-{key}.png'
        if m.exists():
            trim_alpha(Image.open(m)).save(DST / f'mini/cast-{key}.webp', quality=88)
        else:
            missing.append(m.name)
    Image.open(SRC / 'home-a.jpg').convert('RGB').resize((720, 1280), Image.LANCZOS).save(ROOT / 'apps/web/public/planets/bg-mercury.webp', quality=84)
    print('missing:', missing if missing else 'none')


if __name__ == '__main__':
    main()
