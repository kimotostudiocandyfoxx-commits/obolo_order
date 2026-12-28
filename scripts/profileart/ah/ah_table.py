#!/usr/bin/env python3
"""Per-(animal, style) QA table from the render gates.  usage: ah_table.py <dir-with-q-z-*-dirs> <out.json> <out.md>"""
import sys, os, re, json, glob, subprocess, collections
d, oj, om = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); T = collections.OrderedDict()
for q in sorted(glob.glob(f'{d}/q-z-*')):
    an = os.path.basename(q)[4:]
    p = subprocess.run([sys.executable, f'{here}/ah_qa.py', q], capture_output=True, text=True)
    for l in p.stdout.splitlines():
        if not l.startswith('{'): continue
        r = json.loads(l); m = re.match(r'cat-(\w+?)(?:@cat)?_(-?\d+)$', r['key'])
        if not m: continue
        e = T.setdefault(an, {}).setdefault(m.group(1), {'views': 0, 'ok': 0, 'sliver_px': 0, 'frag_views': 0, 'hole_views': 0, 'covers_views': 0})
        e['views'] += 1; e['ok'] += r['ok']; e['sliver_px'] += r['sliver_px']; e['fail_sum'] = e.get('fail_sum', 0) + (not r['ok']); e['frag_views'] += bool(r['frag']); e['hole_views'] += r['hole_px'] > 80; e['covers_views'] += r['covers'] > 0.02
json.dump(T, open(oj, 'w'), indent=1)
styles = sorted({s for a in T.values() for s in a}, key=lambda s: (['bob', 'fluffy', 'short', 'ahoge', 'twin', 'pony', 'sweep', 'bun', 'braids', 'sidebraid', 'wavy', 'hime', 'afro', 'afro2', 'ahoge2', 'braids2'] + [s]).index(s))
L = ['| animal | ' + ' | '.join(styles) + ' |', '|---|' + '---|' * len(styles)]
for an, a in T.items(): L.append(f'| {an} | ' + ' | '.join(f"{a[s]['ok']}/{a[s]['views']}" if s in a else '-' for s in styles) + ' |')
open(om, 'w').write('views passing all render gates (front, 3/4 L, 3/4 R, side, back):\n\n' + '\n'.join(L) + '\n')
print('\n'.join(L))
