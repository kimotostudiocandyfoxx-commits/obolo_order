#!/usr/bin/env python3
"""One restyle pass of the existing AC pictures in the approved look (client OK 2026-12-12, design/style-ac/LOOK_AC.md).

Writes one queue per area, design/style-ac-rs-<area>-queue.json → design/style-ac/rs/<area>/<id>.jpg (+ .alpha.png for
cut-outs), painted by .github/workflows/ui-art.yml (dispatch with queue=<file>). The edits that need a restyled picture
first (the talking mouths, KIMORIN without tail) are a second queue per area, <area>2, made after the first one is painted.
scripts/style-ac/restyle-install.py puts the results back where the app reads them.

  python3 scripts/style-ac/restyle.py            every area
  python3 scripts/style-ac/restyle.py homes chars  only these
"""
import glob
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lookac import CALM, END, MODEL, REFS, REPAINT, SCENE  # noqa: E402

PUB = 'apps/web/public'
MOONISH = re.compile(r'(^|/)(moon|temple|greathall|moonhall|moonbowl|moonwall|moonnight|moonpad|bg-moon|bluena|halfeggs)')
MOON_NOTE = (" Keep the Moon's cool violet, silver and moon-white palette; warm golden light only as small accents.")
CUT = ("Transparent background: keep exactly the same silhouette and outline as the first reference, nothing added around it "
       "— no floor, no shadow, no glow, no halo, no other objects. Clean painted edges. ")
PALETTE = ("Keep every colour of the first reference exactly: the same hues, darkness and time of day — black stays black, night stays "
           "night, red neon stays red neon, dark robes stay dark; the warm golden light only as small accents, never a colour change. ")
KEEP_ID = "Same character: the same face, body, colours, costume, props and details as in the first reference. "


def git_files(pattern):
    out = subprocess.run(['git', 'ls-tree', '-r', '--name-only', 'HEAD'], capture_output=True, text=True, check=True).stdout
    return sorted(f for f in out.splitlines() if re.fullmatch(pattern, f))


def size_of(path):
    """the GPT Image canvas for a source: portrait, landscape or square, by the source's own aspect"""
    try:
        from PIL import Image
        w, h = Image.open(path).size
    except Exception:
        return 1024, 1536
    r = w / h
    return (1024, 1536) if r < 0.8 else (1536, 1024) if r > 1.25 else (1024, 1024)


def item(area, iid, src, kind, *, quality='medium', cut=False, note=''):
    w, h = size_of(src)
    look = SCENE if kind == 'scene' else CALM
    moon = MOON_NOTE if MOONISH.search(iid) or MOONISH.search(src) else ''
    p = REPAINT + look + ' ' + PALETTE + (CUT if cut else '') + (KEEP_ID if kind == 'char' else '') + note + moon + ' ' + END
    it = {'id': iid, 'model': MODEL, 'w': w, 'h': h, 'size': [w, h], 'always': False, 'refs': [src, *REFS], 'quality': quality,
          'prompt': p.replace('  ', ' ').strip()}
    if cut:
        it['background'] = 'transparent'
    return it


def stem(p):
    return os.path.splitext(os.path.basename(p))[0]


# ---- the areas (source = the picture the app shows now, or the full-size raw painting it was built from) ----

def homes():
    return [item('homes', f'stage/{stem(f)}', f, 'scene', quality='high',
                 note='A vertical phone home stage seen from low, looking up, with a calm uncluttered lower third. No people. ')
            for f in git_files(rf'{PUB}/ac/stage/[a-z]+\.webp')]


def objects():
    return [item('objects', stem(f), f, 'prop', cut=True,
                 note='A single enchanted object (a magical seat, vehicle or place on a planet), floating, whole object inside the frame. ')
            for f in git_files(rf'{PUB}/ac/objects/[a-z0-9-]+\.webp')]


def plates():
    out = [item('plates', f'ac/{stem(f)}', f, 'scene', note='A story background plate, no people. ')
           for f in git_files(rf'{PUB}/onboarding/ac/[a-z0-9-]+\.jpg')]
    out += [item('plates', f'talk/{stem(f)}', f, 'scene', note='A chat background, no people, calm space for speech. ')
            for f in git_files(rf'{PUB}/talk/(moon/)?(temple-[a-z]+|bg-moon[a-z-]*)\.webp')]
    return out


STILL_RAW = 'design/style-ac/stills'
STILL_SKIP = {'stills-old-new', 'moonwall-kimorin', 'moonwall-monban', 'sunsphere-base'}  # sheets and plates (plates area)


def stills():
    ids = [stem(f) for f in git_files(rf'{STILL_RAW}/[a-z0-9-]+\.jpg') if not stem(f).endswith('-o') and stem(f) not in STILL_SKIP]
    return [item('stills', i, f'{STILL_RAW}/{i}.jpg', 'scene',
                 note='A story still from an animated feature film: keep the characters exactly as they are (KIMORIN the fox-like spirit, MONBAN, the hands, eggs and props). ')
            for i in ids]


def stills2():
    talk = [stem(f)[:-2] for f in git_files(rf'{STILL_RAW}/[a-z0-9-]+-o\.jpg')]
    return [{'id': f'{i}-o', 'model': MODEL, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False,
             'refs': [f'design/style-ac/rs/stills/{i}.jpg'],
             'prompt': ("Edit the first picture: keep everything exactly the same — the same characters, poses, framing, size, colours, "
                        "brushwork, background and light — and change ONLY KIMORIN's mouth: it is now open as if speaking, a small natural "
                        "open mouth in the same place. Nothing else changes. No text.")} for i in talk]


KIM_RAW = 'design/style-ac/chars/kimorin'
CAST_RAW = 'design/style-ac/chars/cast'
SHEET = 'design/style-ac/charref'
SHEET_DIRS = ['takoyaki-brother', 'takoyaki-sister', 'unchi', 'hipokin', 'freezy', 'kaiser', 'bossg', 'mikie', 'misako', 'monban', 'obolon']


def chars():
    out = []
    for f in git_files(rf'{KIM_RAW}/[a-z0-9-]+\.alpha\.png'):
        i = stem(stem(f))
        if i.endswith('-o') or i.endswith('-notail'):
            continue
        out.append(item('chars', f'kimorin/{i}', f, 'char', cut=True,
                        note='KIMORIN: a small fox-like spirit in a red hooded robe, white porcelain mask face with blue marks, round sunglasses, a big fan of tail feathers. Full body. '))
    for f in git_files(rf'{CAST_RAW}/[a-z0-9-]+\.alpha\.png'):
        i = stem(stem(f))
        if i.endswith('-o'):
            continue
        out.append(item('chars', f'cast/{i}', f, 'char', cut=True, note='A story character, full body. '))
    for d in SHEET_DIRS:
        for v in ('front', 'back'):
            f = f'{SHEET}/{d}/{v}.alpha.png'
            if git_files(re.escape(f)):
                out.append(item('chars', f'charref/{d}/{v}', f, 'char', cut=True, note='A character model sheet picture, full body. '))
    return out


KEEP = ("Edit the first picture: keep everything exactly the same, pixel for pixel — the same character, pose, framing, size, colours, "
        "brushwork, light and the transparent background — ")


def chars2():
    out = []
    for f in git_files(rf'{KIM_RAW}/[a-z0-9-]+-o\.alpha\.png'):
        i = stem(stem(f))[:-2]
        out.append({'id': f'kimorin/{i}-o', 'model': MODEL, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False, 'background': 'transparent',
                    'refs': [f'design/style-ac/rs/chars/kimorin/{i}.alpha.png'],
                    'prompt': KEEP + ("and change ONLY his tiny mouth: it is now open as if saying 'a', a small rounded open mouth with dark red inside and a "
                                      "little pink tongue, in the same place as the closed mouth. Nothing else changes: not the sunglasses, not the face marks, "
                                      "not the cheeks or any blush on them, not the paws. No text.")})
        out.append({'id': f'kimorin/{i}-notail', 'model': MODEL, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False, 'background': 'transparent',
                    'refs': [f'design/style-ac/rs/chars/kimorin/{i}.alpha.png'],
                    'prompt': KEEP + "but remove the whole fan of tail feathers behind him, so the transparent background shows where they were. Everything else stays exactly as it is. No text."})
    for f in git_files(rf'{CAST_RAW}/[a-z0-9-]+-o\.alpha\.png'):
        i = stem(stem(f))[:-2]
        out.append({'id': f'cast/{i}-o', 'model': MODEL, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'always': False, 'background': 'transparent',
                    'refs': [f'design/style-ac/rs/chars/cast/{i}.alpha.png'],
                    'prompt': KEEP + "and change ONLY the mouth: it is now open as if speaking, a small natural open mouth in the same place. Nothing else changes. No text."})
    return out


OLDART = [r'ui/chatfx/(arm|fx)-[a-z0-9-]+\.webp', r'ui/bluena/[a-z0-9-]+\.webp', r'ui/book/[a-z0-9-]+\.webp', r'ui/parts/button\.webp',
          r'bati/spellbook/[a-z0-9-]+\.webp', r'atelier/[a-z0-9-]+\.webp', r'places/[a-z0-9-]+\.webp', r'saturn/[a-z0-9-]+\.webp',
          r'half/[a-z0-9-]+\.webp', r'art/cover-[a-z0-9-]+\.(jpg|webp)', r'look/gacha/orbs/[a-z0-9-]+\.webp', r'icon-512\.png', r'og\.jpg']


def has_alpha(f):
    try:
        from PIL import Image
        im = Image.open(f)
        if im.mode not in ('RGBA', 'LA', 'P'):
            return False
        import numpy as np
        a = np.asarray(im.convert('RGBA'))[..., 3]
        return (a < 250).mean() > 0.02
    except Exception:
        return False


def oldart():
    files = []
    for p in OLDART:
        files += git_files(rf'{PUB}/{p}')
    out = []
    for f in files:
        rel = f[len(PUB) + 1:]
        iid = os.path.splitext(rel)[0]
        cut = has_alpha(f)
        kind = 'scene' if not cut and (rel.startswith(('art/cover', 'og', 'places/', 'ui/book/room', 'ui/bluena/bg'))) else 'prop'
        out.append(item('oldart', iid, f, kind, cut=cut,
                        note=('The app icon: keep it bold, simple and readable at small sizes. ' if 'icon' in rel else
                              'A UI part of a mystical app: keep its shape, frame and every empty area exactly so text can sit on it. ' if 'parts' in rel or 'bluena' in rel or 'book' in rel else '')))
    return out


def people():
    out = []
    for f in git_files(rf'{PUB}/ac/personas/p[0-9]-(stand|fly)\.webp'):
        out.append(item('people', f'personas/{stem(f)}', f, 'char', cut=True,
                        note='A full-body fantasy persona of a real-looking person (fictional), one hand held out palm up and empty. '))
    for f in git_files(rf'{PUB}/ac/sample/[a-z]+/p[0-9]\.webp'):
        planet = f.split('/')[-2]
        out.append(item('people', f'sample/{planet}/{stem(f)}', f, 'char', cut=True,
                        note='A small figure of a person on a planet home (a chibi, a ball, a boat or a rider exactly as in the first reference). '))
    return out


def figs():
    return [item('figs', stem(f), f, 'char', cut=True,
                 note='A story character as a small home figure (a crystal ball or a little jellyfish boat exactly as in the first reference). ')
            for f in git_files(rf'{PUB}/planets/sample/fig-(saturn|mercury)-[a-z0-9-]+\.webp')]


def bases():
    return [item('bases', stem(f), f, 'char',
                 note='A cute small animal companion, full body, standing, on the same plain background as the first reference. ')
            for f in git_files(r'apps/api/assets/bati2-bases/[a-z0-9-]+\.jpg')]


def moods():
    return [item('moods', stem(f), f, 'scene', note='A chat mood background, no people. ')
            for f in git_files(rf'{PUB}/lab/chatstyle/mood/[a-z0-9-]+\.(webp|jpg)')]


AREAS = {'homes': homes, 'objects': objects, 'plates': plates, 'stills': stills, 'stills2': stills2, 'chars': chars,
         'chars2': chars2, 'oldart': oldart, 'people': people, 'figs': figs, 'bases': bases, 'moods': moods}


def main():
    names = sys.argv[1:] or [a for a in AREAS if not a.endswith('2')]
    total = 0
    for a in names:
        items = AREAS[a]()
        base = a.rstrip('2')
        yen = sum(10 if i.get('quality') == 'high' else 5 for i in items)
        q = {'note': f'AC の塗りなおし（依頼主 OK 2026-12-12、design/style-ac/LOOK_AC.md）：{a}', 'dir': f'../../../design/style-ac/rs/{base}',
             'png': False, 'always': '', 'maxYen': yen + 60, 'expectYen': 12, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
        json.dump(q, open(f'design/style-ac-rs-{a}-queue.json', 'w'), ensure_ascii=False, indent=1)
        print(f'{a:8s} {len(items):4d} pictures  about ¥{yen}')
        total += yen
    print(f'total about ¥{total}')


if __name__ == '__main__':
    main()
