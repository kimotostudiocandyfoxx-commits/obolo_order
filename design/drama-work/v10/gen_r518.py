# M-R518 OP: snow road in the white garden jacket; neon B (from above) and C (wide) used back to back.
# In all three Mikie walks naturally, looking ahead along her path (not up, not into the camera). Composition-locked edits.
# Usage: python3 gen_r518.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from keep_fix import KEEP, END
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; R = O + 'ac/raw/'; J = O + 'ac/op-op9-g07-bust-qa.jpg'
WALK = ("she is caught mid-stride, walking naturally, her head level and her face turned the way she is walking, eyes looking ahead along her path "
        "behind the round black sunglasses - NOT looking up and NOT looking into the camera. ")
GEAR = ("Her right forearm stays the gatling gauntlet, her left forearm the chrome J-hook, her right lower leg the drill, her left leg a navy sock and "
        "white sneaker. ")
FIX = {
 'op-hero-snow': ("her outfit: she now wears the long WHITE kimono-style jacket with pink cherry-blossom embroidery from the second reference image over "
                  "her pink blouse and knee-length floral skirt (no navy blazer). Also " + WALK + GEAR + "The snowy road, the lamps and the light stay the same.", [J]),
 'op-neon-b-aerial': (WALK + "Seen from above, we see the top of her head and her face only slightly, turned forward down the street. " + GEAR +
                      "The street, the umbrellas, the neon and the camera angle stay the same.", []),
 'op-neon-c-wide': (WALK + GEAR + "The neon street, the people with umbrellas and the camera stay the same.", []),
}
q = json.load(open(Q)); ids = []
for k, (p, refs) in FIX.items():
    it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": [R + k + '.jpg'] + refs, "prompt": KEEP + p + END}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
