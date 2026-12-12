# M-R514 batch 1: MISAKO-part fixes from the check video + every cut still in the old touch.
#  - keep-fixes: no audience in the audition studio (10-06), judge B back in his seat (17-02)
#  - repaint the seq cuts the first pass missed (r11-r15)
#  - resubmit once, unchanged, the cuts that were refused before (no rewording)
#  - reverse-angle plate for the plaza outside the audition building (Misako faces the building)
# Usage: python3 gen_r514.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import build, AC, END as END2, STYLE
from keep_fix import KEEP, END
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
build('p2', ['p2-r11-lips-ecu', 'p2-r12-topdown', 'p2-r13-silhouette', 'p2-r14-pearls', 'p2-r15-judgeb-gape'])
q = json.load(open(Q)); ids = list(q['only'])
def put(k, refs, p):
    it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False, "refs": refs, "prompt": p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
put('p2-10-06-rina-st', [R + 'p2-10-06-rina-st.jpg'],
    KEEP + "there is NO audience anywhere: this is a closed TV audition studio with only judges. Replace the crowd in the dark seating area on the left "
    "with empty dark studio space, black stage set walls and lighting rigs. The girl, her pose and the stage lights stay exactly the same." + END)
put('p2-17-02-announce-v2', [R + 'p2-17-02-announce-v2.jpg', L + 'cs-judge-b.jpg'],
    KEEP + "the empty seat at the LEFT of the judges' desk is now taken: Judge B from the second reference image (black cap worn backwards, round glasses, "
    "short beard, black jacket over a white T-shirt) sits there at the desk, hands on the desk, looking toward the stage, the same size as the white-haired "
    "judge. The white-haired judge and the standing host stay exactly the same." + END)
put('p2-18-plate-street', [O + 'ac/p2-18-04s-rina.jpg', STYLE],
    AC + "A location plate with NO people: the REVERSE ANGLE of the first reference image. We stand at the top of the steps in front of the glass audition "
    "building's entrance and look AWAY from it, out across the same wet stone plaza at night: the same planters, small trees and wet tiles with reflections, "
    "the plaza opening onto a city street with blurred car light trails, a row of tall city towers with lit windows and magenta and cyan neon (no readable "
    "letters) across the street, a lamp post and a stone pillar of the building's canopy at the right edge. Warm golden light from the building behind the "
    "camera spills across the plaza floor toward the street; the sky is a deep blue night. Eye-level camera, 35mm lens." + END2)
# resubmit once, unchanged
q2 = {it['id'] for it in q['items']}
for k in ['p2-10-01-wide', 'p2-17-04-two-st', 'p2-10-03-dance-st', 'p2-14-04-profile-pk', 'p2-r02-walk-profile', 'p2-r04-high', 'p2-17-01-empty',
          'c6-r06-yui-cup', 'p1-00-crossing', 'p1-00-river', 'p1-00-train', 'p1-05-01-wide', 'p1-05-09-curry', 'p1-05-13c-glasses-off',
          'op-op7-f3-face-crop', 'op-op7-k-car']:
    i = 'mikiemv/ac/raw/' + k; assert i in q2, i; ids.append(i)
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
