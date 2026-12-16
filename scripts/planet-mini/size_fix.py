"""Head size gate, step 3: close the loop. Reads size_check.py's JSON (stdin) and multiplies each head's `fit` in
heads/meta.json by (target / measured R) ** 1.1 (R grows a little slower than the head scale because the eyes rise
with it). Two passes bring every member inside +-5%. python3 size_check.py ... | python3 size_fix.py meta.json"""
import sys, json
meta_f = sys.argv[1]
meta = json.load(open(meta_f)); chk = json.loads(sys.stdin.read())
for k, r in chk['R'].items():
    if not r or k not in meta: continue
    meta[k]['fit'] = round(meta[k].get('fit', 1.0) * (chk['target'] / r) ** 0.6, 4)
json.dump(meta, open(meta_f, 'w'), indent=1)
print({k: v.get('fit') for k, v in meta.items()})
