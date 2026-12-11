# Two-step test (user's idea): step 1 = repaint the storyboard as is (layout fixed); step 2 = take step 1 as the base,
# push the AC brushwork further and re-stage the camera for a bolder angle while keeping the geography.
# Outputs go to mikiemv/ac/test2/<name>-s1 and -s2 so the production stills are untouched.
# usage: STEP=1|2 python3 gen_twostep.py name...
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from ac_common import *

def load(fn):
    """Read CUTS/DIRS from a gen_*.py without running its queue call (those scripts queue on import)."""
    src = open(os.path.join(HERE, fn)).read()
    cut = min(src.index(m) for m in ('_m = os.environ', '(queue_board if', '\nqueue(') if m in src)
    ns = {'__name__': 'x', '__file__': os.path.join(HERE, fn)}
    exec(src[:cut].replace('from ac_common import queue_geo', ''), ns)
    return ns['CUTS'], ns.get('DIRS', {})

CUTS, DIRS = {}, {}
for f in ('gen_s01_ac.py', 'gen_s34_ac.py', 'gen_s05a_ac.py', 'gen_s678_ac.py'):
    c, d = load(f); CUTS.update(c); DIRS.update(d)

T = 'design/mv-art/out/mikiemv/ac/test2/'
STEP2 = ("The FIRST reference image is an approved production still whose SET LAYOUT and CHARACTER PLACEMENT are correct. Make a new, finished frame of "
         "the SAME moment: (1) keep the same set geography, the same people, where each sits or stands, which way each faces, and which side of the frame the "
         "windows, chalkboard, doors and other set pieces fall on for the chosen camera direction; (2) re-stage the CAMERA into a much bolder, jaw-dropping "
         "cinematic angle (wide lens, strong perspective, low or high angle, dynamic diagonal composition, deep foreground framing) as described below; "
         "(3) push the rendering much further toward the style reference frames: heavier, clearly visible oil/gouache brush strokes and canvas texture, "
         "simplified bold painted shapes, minimal line art, richer warm-cool colour, glowing volumetric light. ")

step = os.environ.get('STEP', '1'); names = sys.argv[1:]
q = json.load(open(Q)); ids = []
for k in names:
    p, refs = CUTS[k]; mi = CM in refs
    v = DIRS.get(k, ''); geo = (CLS_GEO + cam(v)) if v in ('front', 'back', 'windows', 'corridor') else v
    if step == '1':
        it_id = f"mikiemv/ac/test2/{k}-s1"
        r = [board(k)] + refs + (SR if mi else SRX)[:1]
        prompt = REPAINT + AC + NOTES + p + ('' if mi else NOMI) + END
    else:
        it_id = f"mikiemv/ac/test2/{k}-s2"
        r = [T + k + '-s1.jpg'] + refs + (SR if mi else SRX)
        prompt = STEP2 + AC + geo + p + ('' if mi else NOMI) + END
    it = {"id": it_id, "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False, "refs": r, "prompt": prompt}
    q['items'][:] = [x for x in q['items'] if x['id'] != it_id] + [it]; ids.append(it_id)
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued step', step)
