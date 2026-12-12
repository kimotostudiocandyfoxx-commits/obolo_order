#!/usr/bin/env python3
"""Client 2026-12-11 (story backgrounds in the AC touch): the painted plates (design/style-ac/bg/<id>.jpg, the art
workflow's output) → apps/web/public/onboarding/ac/<id>.jpg (1024 wide, q84) and apps/web/lib/story/acAngles.json from
design/style-ac/bg/angles.json: a place's base is <place>-base, its speaker angles <place>-<key> (only the painted ones).
--skip id,id: leave these out (a weak picture). Run from the repo root."""
import json, os, sys
from PIL import Image
SRC = 'design/style-ac/bg'; OUT = 'apps/web/public/onboarding/ac'
skip = set()
for a in sys.argv[1:]:
    if a.startswith('--skip='): skip |= set(a[7:].split(','))
plan = json.load(open(f'{SRC}/angles.json'))
os.makedirs(OUT, exist_ok=True)
have = {f[:-4] for f in os.listdir(SRC) if f.endswith('.jpg')} - skip
places = {}
keys = set(plan['speakers'].values())
for still, s in plan['stills'].items():
    place = s if isinstance(s, str) else s['place']
    if f'{place}-base' not in have or place in places: continue
    places[place] = {'base': f'{place}-base', 'by': {k: f'{place}-{k}' for k in sorted(keys) if f'{place}-{k}' in have}}
stills = {}
for still, s in plan['stills'].items():
    place = s if isinstance(s, str) else s['place']
    if place not in places: continue
    if isinstance(s, dict) and s.get('angle') and s['angle'] not in have: s = place
    stills[still] = s
used = set()
for p in places.values(): used |= {p['base'], *p['by'].values()}
for s in stills.values():
    if isinstance(s, dict) and s.get('angle'): used.add(s['angle'])
for i in sorted(used):
    im = Image.open(f'{SRC}/{i}.jpg').convert('RGB')
    if im.width > 1024: im = im.resize((1024, round(im.height * 1024 / im.width)), Image.LANCZOS)
    im.save(f'{OUT}/{i}.jpg', quality=84, optimize=True, progressive=True)
json.dump({'note': 'written by scripts/bg-plates.py from design/style-ac/bg/angles.json', 'stills': stills, 'places': places, 'speakers': plan['speakers']},
          open('apps/web/lib/story/acAngles.json', 'w'), ensure_ascii=False, indent=1)
print(len(places), 'places,', len(stills), 'stills,', len(used), 'pictures')
