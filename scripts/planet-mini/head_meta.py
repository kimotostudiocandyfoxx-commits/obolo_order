"""Head size gate, step 1 (design/spec/planet-mini-3d.md 7, step 6): measure the EYES on the clean front view that fed
Tripo (YuNet), so the head is sized by its face, never by its hair/hijab/afro volume. Writes heads/meta.json:
{id: {eyeFrac: interocular / head-box height, eyeY: eye height from the box bottom / box height, score}}.
Gate: a face must be found (score >= 0.6) and the two values must be plausible (eyeFrac 0.12-0.32, eyeY 0.3-0.7),
else the head is flagged (fit falls back to the skull width and a person looks).
python3 head_meta.py YUNET.onnx out.json id=front.png [...]"""
import sys, json, subprocess
model, out = sys.argv[1], sys.argv[2]
meta = {}
for arg in sys.argv[3:]:
    k, f = arg.split('=', 1)
    r = json.loads(subprocess.run([sys.executable, __file__.replace('head_meta.py', 'eyes.py'), model, f], capture_output=True, text=True).stdout.strip().splitlines()[-1])
    if not r.get('face'):
        if 'io' not in r: meta[k] = {'flag': 'no face found'}; continue
    m = {'eyeFrac': r['io_per_height'], 'eyeY': r['eye_frac_from_bottom'], 'score': r['score']}
    ok = r['score'] >= 0.6 and 0.12 <= m['eyeFrac'] <= 0.32 and 0.3 <= m['eyeY'] <= 0.7
    if not ok: m['flag'] = 'implausible eye measure'
    meta[k] = m
json.dump(meta, open(out, 'w'), indent=1)
print(json.dumps(meta))
