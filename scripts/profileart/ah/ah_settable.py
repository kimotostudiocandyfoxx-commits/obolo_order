#!/usr/bin/env python3
"""Round 4 table: render gates per spec (hair-only / V1 over / V1 under / V2 set) and animal.  usage: ah_settable.py <dir with q-s-<animal> dirs> <out.json> <out.md>   (runs ah_qa.py loose and strict)"""
import sys, os, re, json, glob, subprocess, collections
d, oj, om = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); T = collections.OrderedDict()
for strict in ('0', '1'):
    for q in sorted(glob.glob(f'{d}/q-s-*')):
        an = os.path.basename(q)[4:]
        p = subprocess.run([sys.executable, f'{here}/ah_qa.py', q], capture_output=True, text=True, env={**os.environ, 'QA_STRICT': strict})
        for l in p.stdout.splitlines():
            if not l.startswith('{'): continue
            r = json.loads(l); m = re.match(r'(.+)_(-?\d+)$', r['key']); e = T.setdefault(m.group(1), {}).setdefault(an, {'views': 0, 'ok': 0, 'ok_strict': 0, 'sliver_px': 0, 'frag_views': 0, 'hole_views': 0, 'covers_views': 0})
            if strict == '0': e['views'] += 1; e['ok'] += r['ok']; e['sliver_px'] += r['sliver_px']; e['frag_views'] += bool(r['frag']); e['hole_views'] += r['hole_px'] > 120; e['covers_views'] += r['covers'] > 0.02
            else: e['ok_strict'] += r['ok']
json.dump(T, open(oj, 'w'), indent=1)
ans = sorted({a for s in T.values() for a in s}); L = ['| set | ' + ' | '.join(ans) + ' | total |', '|---|' + '---|' * (len(ans) + 1)]
for k, s in T.items(): L.append(f'| {k} | ' + ' | '.join(f"{s[a]['ok']}/{s[a]['views']}" if a in s else '-' for a in ans) + f" | {sum(v['ok'] for v in s.values())}/{sum(v['views'] for v in s.values())} |")
open(om, 'w').write('views passing the render gates (loose thresholds; front, 3/4 L, 3/4 R, side, back):\n\n' + '\n'.join(L) + '\n'); print('\n'.join(L))
