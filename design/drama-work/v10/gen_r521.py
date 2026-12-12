# M-R520 follow-up keep-fixes on the new MISAKO audition cuts (user check): no second stage behind the judges, and the judges' desk
# in the background is never empty. Edits the raw (uncropped) image so the chosen crop stays valid.
# Usage: python3 gen_r521.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from keep_fix import KEEP, END
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; R = O + 'ac/raw/'; L = O + 'look/'
J = [L + 'cs-judge-b.jpg', L + 'cs-judge-a.jpg', L + 'cs-judge-c.jpg']
NOSTAGE = ("there is NO second stage behind the judges. The judges' desk faces the stage, which is BEHIND THE CAMERA here, so remove the round glossy "
           "platform and its spotlight circle that appear behind the judges and replace them with empty dark tiered audience seating (no audience, "
           "no people) climbing into the dark, with lighting rigs above. The judges, the desk, the lamps and the LED panels high up stay the same.")
SEAT = ("the judges' desk in the background is empty: seat the three judges at it, small and in scale with the desk, lit warmly by their lamps and "
        "looking toward the stage: from left to right JUDGE B (second reference: black cap worn backwards, round glasses, beard, black jacket over a "
        "white T-shirt), JUDGE A (third reference: swept-back white hair, tinted brown sunglasses, black suit) and HOST C (fourth reference: navy suit, "
        "yellow tie, microphone). Nothing else changes; the main figure stays exactly the same.")
FIX = {'p2-x-10-05-judgeb': NOSTAGE, 'p2-x-10-07-judgea': NOSTAGE, 'p2-x-13-06-judgec': NOSTAGE, 'p2-x-16-01-host': NOSTAGE, 'p2-x-14-11-judgeb': NOSTAGE,
       'p2-x-10-09-bow': SEAT, 'p2-x-13-05-nodance': SEAT, 'p2-x-13-09-shh': SEAT, 'p2-x-14-04-profile': SEAT, 'p2-x-15-05-dream': SEAT, 'p2-x-15-01-genre': SEAT}
if __name__ == '__main__':
    q = json.load(open(Q)); ids = []
    for k, p in FIX.items():
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [R + k + '.jpg'] + (J if p is SEAT else []), "prompt": KEEP + p + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
