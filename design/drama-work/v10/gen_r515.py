# M-R515 batch 2: (a) phone beats become two cuts each: Souta looking at the phone (we see its back), then his point of view of the screen;
# (b) the plaza outside the audition building keeps one geography: Rina comes out of the building, MISAKO faces it,
#     so every shot of MISAKO's front shows the street side (plate p2-18-plate-street), never the building.
# Usage: python3 gen_r515.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, END as END2, STYLE
from keep_fix import KEEP, END
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
q = json.load(open(Q)); ids = []
def put(k, refs, p):
    it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False, "refs": refs, "prompt": p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
BACK = ("the smartphone is turned around: the camera now sees only its BACK (a plain dark phone case with a small camera lens, no logo), and its screen "
        "faces the boy, whose eyes look down at it; a faint cool glow from the screen lights his face. ")
put('p1-04-ai-souta', [R + 'p1-04-ai-phone.jpg'], KEEP + BACK + "His tense expression, his hands, the bento and the classroom stay the same." + END)
put('p1-08-souta-look', [R + 'p1-08-phone-ac.jpg'], KEEP + BACK + "His excited smile, his hoodie, the bed and the night room stay the same." + END)
POV = ("First-person point of view of the boy: we look down over his own two hands holding his smartphone upright in front of us, close-up, the phone "
       "filling the middle of the frame. The screen faces us squarely and flat, in sharp focus, PURE BLANK WHITE, evenly lit, with nothing on it. ")
put('p1-04-ai-pov', [L + 'loc-classroom.jpg', R + 'p1-04-ai-phone.jpg', STYLE],
    AC + POV + "Beyond the phone, softly out of focus: his school desk with an open bento box and chopsticks, the sunny classroom from the first reference "
    "at lunch break, classmates blurred far away, warm afternoon light shafts. His navy blazer sleeves and the hands match the second reference." + END2)
put('p1-08-pov', [L + 'loc-souta-room.jpg', R + 'p1-08-phone-ac.jpg', STYLE],
    AC + POV + "Beyond the phone, softly out of focus: his knees under a rumpled blanket on the bed, the dark bedroom from the first reference at night, "
    "the window with distant city lights, a desk lamp glowing. His grey hoodie sleeves and the hands match the second reference." + END2)
# MISAKO outside: street side behind her
PL = R + 'p2-18-plate-street.jpg'; CS = L + 'cs-misako.jpg'
SW = ("Keep MISAKO exactly as in the first reference image: the same framing and camera distance, the same pose, expression, sunglasses (or none), "
      "red coat, pearls and hair. Change ONLY the location behind her: she now stands on the plaza with her BACK TO THE STREET, so behind her we see the "
      "view of the second reference image (the wet plaza opening onto a city street with car light trails and neon towers, a deep blue night). The warm "
      "golden light of the audition building in front of her (behind the camera) lights her face and front; cool neon rims her from behind. "
      "There is NO glass building entrance and no steps behind her. ")
put('p2-18-02-pillar', [O + 'ac/p2-18-02-pillar.jpg', PL, CS, STYLE], AC + SW.replace('she now stands', 'she now leans against a lamp post of the plaza (instead of the building pillar), standing') + END2)
put('p2-18-03r-glassesup', [O + 'ac/p2-18-03r-glassesup.jpg', PL, CS, STYLE], AC + SW + END2)
put('p2-18-06-leave-pk', [O + 'ac/p2-18-06-leave-pk.jpg', PL, CS, STYLE],
    AC + "Keep MISAKO exactly as in the first reference image (seen from behind, walking away, red coat, hair bun, the same size in frame). Change ONLY the "
    "location: she walks AWAY from the audition building, out across the wet plaza toward the city street of the second reference image (car light "
    "trails, neon towers, deep blue night); the camera stands at the building's entrance, whose warm golden light falls across the plaza around her "
    "and throws her long shadow ahead of her. No building entrance or steps in front of her." + END2)
put('p2-18-05b-envelope-step', [O + 'h/p2-18-05b-envelope-step.jpg', PL, CS, L + 'cs-rina.jpg', STYLE],
    AC + "Repaint the first reference image (the storyboard) as a finished still, keeping its composition: MISAKO at the left holds out a white envelope "
    "with a red wax seal to the ponytail girl at the right, who takes it. Seen from the side on the plaza: behind MISAKO (left half) the city street of "
    "the second reference image with neon towers and car light trails; behind the girl (right edge) the warm golden glass entrance of the audition "
    "building she has just come out of. Deep blue night, wet reflective tiles. MISAKO as in the third reference (round black sunglasses, red coat, "
    "pearls, hair bun); the girl as in the fourth (grey zip hoodie over a white top, black cargo trousers, ID badge)." + END2)
# Yui opens the envelope: made fresh (no storyboard ref, its hands were wrong from the start); two options
YO = ("Night in the girl's bedroom from the second reference, lit by a warm bedside lamp and a cool blue glow from the window. Close-up from slightly over "
      "her shoulder: Yui (the girl of the third reference: brown hair in a ponytail, now in soft pastel pajamas) sits on her bed and slowly opens the "
      "envelope of the first reference (cream paper, a dark red wax seal). Her LEFT hand holds the envelope flat by its lower edge; the THUMB of her RIGHT "
      "hand slides under the flap and lifts it, the wax seal just cracking open, a faint warm light leaking out of the gap. Anatomically correct hands: "
      "exactly two hands, five natural fingers each, relaxed and gentle, no extra or merged fingers. Her face at the edge of the frame is softly "
      "focused, holding her breath. ")
put('s11-10-open', [L + 'prop-envelope.jpg', L + 'loc-yui-room.jpg', L + 'cs-yui.jpg', STYLE], AC + YO + END2)
put('s11-10-open-b', [L + 'prop-envelope.jpg', L + 'loc-yui-room.jpg', L + 'cs-yui.jpg', STYLE],
    AC + YO.replace('Close-up from slightly over her shoulder', 'Close-up from the front at the height of her hands, her face above them') + END2)
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), ids)
