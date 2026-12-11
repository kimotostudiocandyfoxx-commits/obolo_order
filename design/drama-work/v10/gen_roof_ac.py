# Rooftop pilot (glasses-off -> envelope) redrawn at production quality in the AC look (M-R506). GPT image.
# Raw 1536x1024 -> mikiemv/ac/raw/<id>.jpg ; crop.py makes 1920x1080 mikiemv/ac/<id>.jpg which build.py prefers over h/.
import json, os
Q = '/home/user/obolo_order/design/mv-art-queue.json'; q = json.load(open(Q))
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line "
      "art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: wide-angle lens with strong perspective, dramatic camera angle, intense golden "
      "backlight with volumetric light shafts and floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground elements framing "
      "the shot, the composition of a movie poster. Camera never lower than her knees and never looks up her skirt; tasteful, dignified framing. "
      "Match the rendering of the style reference frames exactly. Use the character model sheets for faces, hair, costumes and gear. ")
SET = ("Setting: a Japanese school rooftop at lunchtime, sun high behind the characters giving strong warm backlight: green chain-link fence, concrete ledge, a small grey "
       "stair hut with a steel door, a sprawling town and soft blue mountains beyond, deep blue sky with towering white clouds. ")
END = (" Wide horizontal cinematic frame; keep all important content inside the central 85% of the height (it will be cropped to 16:9). Anatomically correct. "
       "No text, no letters, no numbers, no logos, no watermark, no border.")
MI = ("MIKIE (from her model sheet: elegant woman about fifty, drawn flattering, shoulder-length wavy black hair, open navy blazer, pink blouse, sparkling necklace, "
      "floral knee-length skirt; her RIGHT forearm is a gunmetal multi-barrel GATLING gauntlet, her LEFT forearm ends in a chrome J-HOOK on a gunmetal cuff, NO human "
      "hands; her RIGHT lower leg is a silver spiral DRILL, her LEFT leg a navy sock and white sneaker; relaxed lowered shoulders, graceful)")
SO = ("SOUTA (from his model sheet: ordinary 16-year-old boy, messy black hair, natural-sized dark eyes with no sparkle, navy blazer, white shirt, loose red tie, "
      "grey plaid trousers; no gear, normal human hands)")
GL = "her ROUND BLACK SUNGLASSES (small perfectly round dark lenses, thin black frame)"
SR = [L + 'ac1-entrance.jpg', L + 'ac2-reveal.jpg']; CM = L + 'cs-mikie.jpg'; CSo = L + 'cs-souta.jpg'
CUTS = {
 '13c-glasses-off': ("MEDIUM CLOSE-UP, three-quarter front, slightly low camera at chest height, sitting on the ledge: " + MI + " lifts " + GL + " off her face with her "
                     "chrome hook. Her EYES ARE CLOSED, lids lowered, a calm decisive breath; the sun flares through the lifted lenses; wind lifts her hair.", [CM]),
 '13b-eyes-k': ("HERO EXTREME CLOSE-UP, straight frontal, face filling the frame: " + MI + " WITHOUT sunglasses, her bare eyes open and looking straight into the "
                "camera for the first time: kind, deep, calm and resolute, tiny sun catchlights; golden rim light through her hair, light shafts and dust behind her, "
                "background soft blue sky. A goosebump moment.", [CM]),
 'r01c-profile-sit': ("MEDIUM SHOT from behind and slightly to the side, LOST PROFILE: " + MI + " sitting on the concrete ledge, NOT wearing sunglasses "
                      "(her round black sunglasses dangle from her chrome hook resting on her knee), face turned up to the sky and away from camera so only the "
                      "curve of her cheek, nose tip and lips show (her eye is NOT visible, hidden behind her cheek and wind-blown hair); the town and clouds below; "
                      "sun flare at frame edge.", [CM]),
 'r11-souta-smile': ("CLOSE-UP over Mikie's blurred gatling shoulder in the near foreground (out of focus, frame left): " + SO + " sitting on the ledge, turned "
                     "toward her (looking frame-left), a small wry crooked smile, half amused, half puzzled; backlight rims his hair.", [CSo, CM]),
 'r02c-lens': ("EXTREME CLOSE-UP INSERT: " + GL + " hanging by one temple arm from Mikie's chrome J-hook, filling the frame; in the curved dark lenses a tiny "
               "reflection of the boy sitting beside her; above, at the top edge and out of focus, only her chin and a slight knowing smile (NO eyes); "
               "glint of sun on chrome, bokeh of sky.", [CM, CSo]),
 'r08-souta-cu': ("TIGHT CLOSE-UP with a strong DUTCH TILT, slightly high angle: " + SO + " staring, eyes widened, eyebrows raised, lips parted: 'agent?'; "
                  "behind him the chain-link fence and dizzy sky; hard rim light.", [CSo]),
 'r03-hook-b': ("OVER-THE-SHOULDER from behind Mikie (her dark wavy hair and navy blazer shoulder big and dark in the foreground, back to camera, face NOT visible): "
                "her chrome J-hook extends into the frame holding " + GL + " dangling from it, offered to " + SO + ", who sits facing her and looks at the "
                "sunglasses, curious and wary; sun behind him.", [CM, CSo]),
 '13-glasses-crop-g': ("MACRO INSERT, side view: Souta's ordinary human hand (navy blazer sleeve) lifts " + GL + " off the tip of Mikie's chrome J-hook (gunmetal "
                       "cuff and navy sleeve entering from the other side); the sun bursts through the dark lenses into a star flare; drifting dust.", [CM, CSo]),
 '14-city-fog': ("POINT OF VIEW THROUGH DARK TINTED ROUND SUNGLASSES: the whole frame is seen through two dark round lenses (thick black round rims at the "
                 "frame edges, everything tinted darker): the town seen from the rooftop, and over it a HUGE, UNMISTAKABLE river of thick INK-BLACK MIST, billowing "
                 "and coiling like smoke, flowing slowly through every street and swallowing the houses, branching into tendrils that wrap around tiny people; "
                 "faint violet glints inside the black; eerie and beautiful, the sky above still bright. The black mist dominates the frame.", []),
 '15-souta-shock': ("LOW ANGLE CLOSE-UP (camera at his chest looking slightly up): " + SO + " now WEARING the round black sunglasses, recoiling, mouth open in "
                    "shock; the curved lenses reflect swirling black mist; behind him the sky has turned uneasy, cool shadow creeping over the warm light.", [CSo]),
 'r04b-ots-mist': ("STANDING BACK VIEW, medium-wide, camera behind her at waist height: " + MI + " stands at the chain-link fence seen FROM BEHIND (no face "
                   "visible), the gatling on her RIGHT side (frame right), the hook on her LEFT (frame left); beyond the fence the town lies under the flowing "
                   "black mist river; her hair and skirt move in the wind; strong backlight, long light shafts.", [CM]),
 'r05-backwide': ("EXTREME WIDE HIGH ANGLE from above and behind: two small figures standing side by side at the rooftop fence, seen from BEHIND - the boy (navy "
                  "blazer) and the woman with the gatling arm and drill leg - tiny against the enormous town flooded by a black mist river that winds to the "
                  "mountains; huge sky and clouds, epic scale.", [CM, CSo]),
 '03-souta-up': ("CLOSE-UP, three-quarter: " + SO + " slowly lowering the round black sunglasses from his eyes, turning to look at her (off frame left), searching, "
                 "unsure; warm light returning on his face; shallow depth of field.", [CSo]),
 'r07b-two': ("TWO-SHOT at the fence, camera behind Mikie's right shoulder at three-quarter rear: " + MI + " in the near frame-left, seen from behind three-quarter "
              "(her face turned away, NOT visible), facing " + SO + " who stands at frame right, holding the sunglasses, looking at her, moved; between them "
              "the golden backlight and the town beyond.", [CM, CSo]),
 'r06b-glasses-back': ("EXTREME CLOSE-UP INSERT of hands only, no faces in frame at all: a boy's ordinary human hand (navy blazer sleeve, white cuff) hangs "
                       + GL + " back onto the tip of a shiny chrome J-hook mounted on a gunmetal cuff with a navy sleeve; the lenses swing and catch the sun; "
                       "background soft bokeh of fence and sky.", [CM]),
 'r06c-glasses-on': ("HERO MEDIUM CLOSE-UP, three-quarter front, standing at the fence, wind in her hair: " + MI + " putting " + GL + " back ON with her chrome "
                     "hook, the dark lenses now fully covering her eyes (eyes NOT visible), a cool confident slight smile, gatling gauntlet lowered at her side; "
                     "sun flare behind her, light shafts, dust. Iconic poster moment.", [CM]),
 '16-envelope-g': ("CLOSE TWO-SHOT, camera at chest height between them, the envelope as the hero of the frame: " + MI + " wearing " + GL + " (frame left) "
                   "holds a large plain SILVER ENVELOPE with a red wax seal (no writing) pinned flat against " + SO + "'s chest (frame right) with the curve of her "
                   "chrome J-hook; the silver envelope is big, sharp and gleaming in the sun in the centre of the frame; he looks down at it, surprised, his hands "
                   "rising to take it; rim light on both.", [CM, CSo]),
 '17-leave': ("MEDIUM-WIDE, camera at waist height behind the boy: in the blurred near foreground Souta's shoulder and the silver envelope in his hand; in focus, "
              + MI + " seen FROM BEHIND walking away toward the grey stair hut door, gatling at her right side, hook at her left, drill leg and white sneaker, "
              "long shadow stretching back toward camera; light shafts.", [CM, CSo]),
 '18-souta-envelope-c': ("MEDIUM CLOSE-UP, three-quarter, " + SO + " alone on the rooftop holding the silver envelope with the red wax seal in both hands, looking "
                         "down at it, a quiet spark of resolve and hope; wind ruffling his hair and tie; huge sky and clouds behind, golden light. Ordinary boy's "
                         "face, natural eyes, no shoujo-manga sparkle.", [CSo]),
}
only = os.environ.get('ONLY', '').split()
ids = []
for k, (p, refs) in CUTS.items():
    if only and k not in only: continue
    it = {"id": f"mikiemv/ac/raw/p1-05-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs + SR, "prompt": AC + SET + p + END}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
