# M-R522: MISAKO stills check 3 notes (user). Screen direction: the judges' desk faces the stage, so a shot looking at a performer from
# the judges' side has the stage back (LED wall) behind them, never the desk; a shot looking at the judges has empty seating behind them.
# Three cuts are regenerated (bow, No.19 on stage from the wing, door from behind the judges); the rest are composition-locked edits.
# Usage: python3 gen_r522.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r520 as g
from keep_fix import KEEP, END
from gen_r521 import NOSTAGE
Q = g.Q; O = 'design/mv-art/out/mikiemv/'; R = O + 'ac/raw/'; L = O + 'look/'
g.SHOTS['p2-x-10-09-bow'] = (g.SET, ['rina', 'judge-a', 'judge-b', 'judge-c'], "A high angle from the lighting truss BEHIND RINA: she bows deeply "
    "toward the judges' desk, her back and bowed head toward the camera, in the spotlight circle on the glossy stage; across the floor in front of her "
    "the three judges sit at their desk FACING HER (and the camera), lit by their lamps, the judges' chairs BEHIND the desk; empty dark seating rises "
    "behind the judges. No chairs on the stage side of the desk.")
g.SHOTS['p2-x-11-03-glance'] = (g.WINGS, ['no5', 'rina'], "From the dark stage wing looking out past the curtain edge onto the bright stage: NO.19 "
    "dances a powerful move in the spotlight in the middle distance, haze and light beams around him, the LED wall glowing; RINA's ponytail and "
    "shoulder are a dark blurred silhouette in the near foreground left, watching. Beyond the stage, small and far, the judges' desk lamps glow.")
g.SHOTS['p2-x-11-05-door'] = (g.SET, [], "From BEHIND the judges' desk, looking over the three judges' backs (B's backwards cap on the left, A's white "
    "hair in the middle, C's short black hair on the right) toward the empty glossy stage they face: at the back corner of the stage a tall stage door "
    "bursts open and blinding white light pours across the stage floor in a long wedge; a small figure in a long coat stands as a black silhouette in "
    "the doorway, no face visible.")
NODESK = ("there is NO judges' desk and NO judges behind her: this shot looks at her FROM the judges' side, so behind her is only the back of the "
          "stage - remove the desk, the lamps, the chairs and the seated men, and continue the glossy stage floor, the dark tiered empty seating and "
          "the glowing LED panels there instead. She stays exactly the same.")
ADDC = ("the empty brown leather chair on the right at the judges' desk is now occupied by HOST C (second reference: neat short black hair, navy "
        "suit, yellow tie, white pocket square, handheld microphone), seated, reacting with surprise, in scale and lighting with the others.")
FIX = {
 'p2-x-11-02-no5': ("remove the judges' desk, its lamps and the small seated people at the bottom centre: behind him there is only the glossy stage "
                    "floor and the LED wall (the judges are behind the camera). He stays exactly the same.", []),
 'p2-x-11-01-wait': ("remove the silver-haired young man in the black sleeveless top (he is on stage now): his folding chair stays, EMPTY. Everyone "
                     "else stays exactly the same.", []),
 'p2-x-12-04-name': (NODESK, []), 'p2-x-15-01-genre': (NODESK, []),
 'p2-x-13-02-angry': (ADDC, [L + 'cs-judge-c.jpg']), 'p2-x-14-11-judgeb': (ADDC, [L + 'cs-judge-c.jpg']),
 'p2-x-12-05c-cards': (NOSTAGE, []),
 'p2-x-14-04-profile': ("she is NOT walking: she stands still in profile on the stage edge, feet together and planted, coat hanging still, hands in "
                        "her coat pockets, looking toward the judges. Everything else stays the same.", []),
}
# Rina's shock is the same wing row as the waiting shot (same neighbours, No.19's chair empty), so it is an edit of that shot.
RINA = ('p2-x-12-02-rina', [R + 'p2-x-11-01-wait.jpg'], "remove the silver-haired young man in the black sleeveless top (his chair stays empty); the "
        "ponytail girl in the grey hoodie now leans forward in SHOCK, eyes wide, lips parted, staring toward the bright stage on the right, and the "
        "contestants next to her also turn their heads toward the stage, startled. Same people, same seats, same light.")
if __name__ == '__main__':
    g.queue(['p2-x-10-09-bow', 'p2-x-11-03-glance', 'p2-x-11-05-door'])
    q = json.load(open(Q)); ids = list(q['only'])
    for k, refs, p in [(k, [R + k + '.jpg'] + r, p) for k, (p, r) in FIX.items()] + [RINA]:
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs, "prompt": KEEP + p + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
