#!/usr/bin/env python3
"""P1: extract raw model heads -> parts/<id>.webp + catalog entry.  usage: hparts-ingest.py id[:asym] ...   (free)
slot by prefix: hair-* hair, beard-* beard, cover-* cover; hidesHair default true (headband / skullcap: false, see HAIR_SHOWS); all P1 parts are contourOnly (baked in puffy*/ only)."""
import sys, json, subprocess, os
HP = 'design/concepts/moon/human-parts'; PA = 'design/concepts/moon/profile-art'
HAIR_SHOWS = {'cover-skullcap', 'cover-headband'}
cat = json.load(open(f'{HP}/catalog.json'))
for arg in sys.argv[1:]:
    pid, _, asym = arg.partition(':')
    r = subprocess.run(['python3', 'scripts/profile/hparts-extract.py', pid, f'{PA}/hparts-{pid}.webp', f'{HP}/base.webp', f'{HP}/parts', '--sym', '0' if asym else '1'], capture_output=True, text=True)
    if r.returncode or not r.stdout.strip().startswith('{'): print(pid, 'EXTRACT FAILED', r.stdout[-300:], r.stderr[-300:]); continue
    m = json.loads(r.stdout.strip().splitlines()[-1])
    if 'error' in m: print(pid, m); continue
    slot = 'hair' if pid.startswith('hair-') else 'beard' if pid.startswith('beard-') else 'cover'
    e = {'slot': slot, 'offset': m['offset'], 'size': m['size'], 'file': f'{pid}.webp', 'gates': m['gates'], 'sym': m['sym'], 'p1': True}
    if slot == 'cover': e['hidesHair'] = pid not in HAIR_SHOWS
    cat['parts'][pid] = e
    os.remove(f'{HP}/parts/{pid}.png')
    print(pid, json.dumps(m['gates']))
json.dump(cat, open(f'{HP}/catalog.json', 'w'), indent=1)
