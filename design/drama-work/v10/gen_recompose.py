# Recompose cuts the user OK'd as Claude's recommendation (2026-12-11):
#  - s7-26-lenses: board repaint (bust, whole head kept) with Yui reflected in the round sunglasses (cutplan: レンズにユイ).
#  - c6-r02-two-window / p1-06-envelope: blocked twice by the image safety filter -> minimal hand/prop close-ups, no faces.
# Usage: python3 gen_recompose.py [name...]   (queues only when run directly)
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ac_common as A
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'
CAFE = "Lighting: warm golden late-afternoon sun through the cafe windows, cosy amber interior. "
HOOK = "a single chrome J-hook (one simple J curve) on a gunmetal forearm cuff, no human hand"
NEW = {
 'c6-r02-two-window': (CAFE + "CLOSE-UP INSERT on the cafe table by the window, no faces in frame: in the foreground " + HOOK + " rests calmly on the wooden table "
                       "beside a tall glass of iced drink; across the table a teenage girl's hands in a navy blazer sleeve hold a cup with both hands. The window "
                       "glass beside them glows with a blazing orange sunset reflection and lens flare, light shafts and floating dust; quiet, intimate, "
                       "an important question about to be asked.", [L + 'cs-mikie.jpg', L + 'loc-cafe.jpg']),
 'p1-06-envelope': (CAFE + "TOP-DOWN CLOSE-UP INSERT on the cafe table, no people's faces: " + HOOK + " gently sets down a sealed plain SILVER envelope (no writing) "
                    "on top of a closed sketchbook; the envelope catches the sunset light and gleams with a soft magical shine and sparkling particles, "
                    "a glass of iced drink at the edge of frame. Mysterious, important.", [L + 'cs-mikie.jpg', L + 'prop-envelope.jpg', L + 'loc-cafe.jpg']),
}
def run(only):
    q = json.load(open(A.Q)); ids = []
    for k, (p, refs) in NEW.items():
        if only and k not in only: continue
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs + A.SR[:1], "prompt": A.AC + A.IMPACT + p + A.END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    if not only or 's7-26-lenses' in only:
        A.queue_board2({'s7-26-lenses': (CAFE, [])}, (), {'s7-26-lenses': "Keep her WHOLE head in frame as in the storyboard; her mouth is closed. In both round "
                       "black sunglass lenses, a small clear reflection of the ponytailed schoolgirl sitting across from her. "})
        q2 = json.load(open(A.Q)); ids.append('mikiemv/ac/raw/s7-26-lenses')
        q['items'][:] = [x for x in q['items'] if x['id'] != ids[-1]] + [x for x in q2['items'] if x['id'] == ids[-1]]
    q['only'] = ids; q['redo'] = ids
    open(A.Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
if __name__ == '__main__': run(sys.argv[1:])
