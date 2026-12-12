# M-R521 follow-up (stills check 3, second notes): judge order and B's backwards cap in shots from behind, the host clutching his head
# in the new studio, and the new host line before Judge A's outburst. Usage: python3 gen_r523.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r520 as g
from keep_fix import KEEP, END
Q = g.Q; R = 'design/mv-art/out/mikiemv/ac/raw/'
g.SHOTS['p2-x-13-01c-host'] = (g.SET, ['judge-c', 'judge-a', 'judge-b'], "A diagonal three-quarter shot from the front-right of HOST C at the right "
    "end of the judges' desk: he leans politely toward his gooseneck microphone with an awkward, embarrassed half-smile, one hand raised a little as "
    "if to point something out; further along the desk to the left JUDGE A sits stiff and frowning and JUDGE B beyond him, both in soft focus; "
    "empty dark tiered seating behind them.")
g.SHOTS['p2-x-16-03c-judgec'] = (g.SET, ['judge-c', 'judge-a', 'judge-b'], "A diagonal three-quarter shot from the front-right of HOST C at the "
    "right end of the judges' desk: he clutches his head with both hands in despair, mouth open; further along the desk to the left JUDGE A sits "
    "with a hand over his mouth and JUDGE B beyond him gapes, both in soft focus; empty dark tiered seating behind them, lamps glowing.")
CAP = ("the man on the RIGHT, seen from behind, wears his black cap BACKWARDS: we see the cap's brim pointing toward the camera over the back of "
       "his neck, and the cap's front faces the stage. Everything else stays exactly the same.")
if __name__ == '__main__':
    g.queue(['p2-x-13-01c-host', 'p2-x-16-03c-judgec'])
    q = json.load(open(Q)); ids = list(q['only'])
    for k, p in [('p2-r01-overjudges-m', CAP), ('p2-x-16-02-terms', CAP)]:
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [R + k + '.jpg'], "prompt": KEEP + p + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
