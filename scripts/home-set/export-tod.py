"""
The homes' times of day (scripts/home-set/mk-tod-queue.py): the relit plates painted into design/cast/home-set/tod/ →
apps/web/public/planets/home-set/tod/<planet>-<p|w>-<band>.webp, and tod.json (which bands each home has painted) for
homeTime.ts. A plate is exported only when picked (tod-picks.json: "ok" — looked at on the real home), so a weak relight
never reaches the app.

  python3 scripts/home-set/export-tod.py            # export the picked ones
  python3 scripts/home-set/export-tod.py --all      # every painted one (for a first look on the page)
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'design/cast/home-set/tod')
PUB = os.path.join(ROOT, 'apps/web/public/planets/home-set/tod')
PICKS = os.path.join(ROOT, 'scripts/home-set/tod-picks.json')
LIST = os.path.join(ROOT, 'apps/web/public/planets/home-set/tod.json')


def main(all_: bool) -> None:
    picks = json.load(open(PICKS)) if os.path.exists(PICKS) else {}
    os.makedirs(PUB, exist_ok=True)
    out: dict = {}
    for f in sorted(os.listdir(SRC)) if os.path.isdir(SRC) else []:
        if not f.endswith('.jpg') or f.endswith('.raw.jpg'):
            continue
        key = f[:-4]  # <planet>-<p|w>-<band>
        if not all_ and picks.get(key) != 'ok':
            continue
        planet, lay, band = key.split('-')
        im = Image.open(os.path.join(SRC, f)).convert('RGB')
        im.save(os.path.join(PUB, key + '.webp'), quality=80, method=6)
        out.setdefault(planet, {}).setdefault(lay, []).append(band)
    # what is no longer picked leaves the app
    keep = {f'{p}-{l}-{b}.webp' for p, ls in out.items() for l, bs in ls.items() for b in bs}
    for f in os.listdir(PUB):
        if f.endswith('.webp') and f not in keep:
            os.remove(os.path.join(PUB, f))
    with open(LIST, 'w') as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1, sort_keys=True)
        fh.write('\n')
    print(sum(len(b) for ls in out.values() for b in ls.values()), 'plates')


if __name__ == '__main__':
    main('--all' in sys.argv)
