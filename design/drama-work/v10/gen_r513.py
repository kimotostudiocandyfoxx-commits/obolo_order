# M-R513 batch: OP hero-shot options for Mikie, and fixes from the MIKIE check video
# (lens-reflect face, Souta looking at Mikie on "eh?", phone bases in AC touch). Usage: python3 gen_r513.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, MIKIE, END, STYLE
from keep_fix import KEEP
from ac_common import IMPACT
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
CM = [L + 'cs-mikie.jpg', O + 'd/ch-mikie-face.jpg']
DRESS = ("Mikie (a dignified Japanese woman in her fifties, shoulder-length wavy black hair, the face from the second reference) wears a navy blazer, a pink "
         "blouse, a sparkling necklace and a KNEE-LENGTH floral skirt; relaxed shoulders. Show her WHOLE HEAD in frame, never cropped. Camera at chest or waist "
         "height, never looking up her skirt. ")
HERO = ("An original, jaw-dropping hero shot for the opening of an animated feature: dynamic, cinematic, poster-worthy. ")
SHOTS = {
 'op-hero-1-gate': "She strides straight toward camera out of the school gate, full body, mid-step with the drill leg forward, blazer flaring in the wind, a storm of "
                   "cherry petals swirling around her, a blazing low sun directly behind her making a halo of rim light and long shadows, students on both sides "
                   "parting in soft silhouette. Slight wide-angle lens, camera at chest height.",
 'op-hero-2-gatling': "Three-quarter body, three-quarter view, a slight dutch angle: she swings her right gatling gauntlet up to the side (pointing out of frame, "
                      "not at the viewer), the barrels spinning in a motion blur, glowing arcs of white mayonnaise and dark soy sauce ribboning through the air "
                      "like light trails, hair whipping, cherry petals and sparkling droplets frozen in the air, strong backlight.",
 'op-hero-3-rooftop': "Epic wide shot: she stands at the edge of the school rooftop at golden sunset, full body, small against a huge sky, the city skyline "
                      "stretching to the horizon, wind pulling her hair and blazer, the chrome hook and the drill catching the sun, god rays through towering "
                      "clouds, birds in the distance.",
 'op-hero-4-drill': "Side three-quarter view, full body: she stamps her silver drill leg down onto the schoolyard, a ring-shaped shockwave of dust, sparks and "
                    "cherry petals bursting outward from the impact, gatling gauntlet held back, hook forward, determined stance, camera at waist height, "
                    "dramatic backlight and flying debris.",
 'op-hero-5-neon': "Night: she walks alone toward camera down a rain-soaked neon shopping street, full body, magenta and cyan neon signs (no readable "
                   "letters) reflected in the wet pavement and in her round sunglasses, steam rising, the gatling gauntlet gleaming, a deep blue night.",
 'op-hero-6-gym': "Inside a school gym: she stands at the centre of the polished floor in a single beam of light from the high windows, full body, a wide ring "
                  "of students dancing around her in motion blur, she raises the gatling gauntlet toward the ceiling with confidence, dust glittering in the "
                  "light shafts, camera at chest height slightly off-centre.",
}
items = []
for k, s in SHOTS.items():
    items.append((k, CM + [STYLE],
                  HERO + "Use the first reference image for Mikie's costume and gear and the second for her face; match the brush rendering of the LAST reference "
                  "image (a style sample only, never copy its scene). " + AC.split('Match the brush')[0] + IMPACT + DRESS + s + MIKIE + END))
# fixes
items.append(('c6-r05-lens-reflect', [R + 'c6-r05-lens-reflect.jpg', L + 'prop-sunglasses.jpg', O + 'd/ch-mikie-face.jpg'],
              KEEP + "repair Mikie's face and her sunglasses: the visible lens is a PERFECT CIRCLE inside a clean, even, thin black round frame exactly like "
              "the second reference image (no warped, dented or doubled rim, a straight temple arm going back to her ear), and her cheek, nose and skin "
              "have correct, smooth, natural anatomy matching the third reference. The laughing girl reflected in the lens stays exactly the same." + END))
items.append(('p1-05-08b-souta-eh', [R + 'p1-05-08-souta-down.jpg', L + 'cs-souta.jpg'],
              KEEP + "the boy has LIFTED his head and turned his face toward the LEFT edge of the frame, looking straight at someone sitting there (Mikie, "
              "off-screen) with surprised wide eyes, eyebrows raised, lips slightly parted as if saying \"huh?\". His body, uniform, the rooftop, sky and "
              "the dark smoke above him stay the same." + END))
SOUTA = "Souta (the boy from the second reference: messy black hair, navy blazer, red tie). "
PHONE = ("The smartphone's screen faces the camera squarely and flat (not tilted), in sharp focus, and the screen is PURE BLANK WHITE, evenly lit, with "
         "nothing on it. ")
items.append(('p1-04-ai-phone', [L + 'loc-classroom.jpg', L + 'cs-souta.jpg', STYLE],
              AC + "Lunch break in the sunny classroom from the first reference. Close-up over the desk: " + SOUTA + "holds his smartphone up in both hands "
              "in the lower middle of the frame, his tense face slightly soft-focused above it, an open bento box and chopsticks on the desk, classmates "
              "blurred behind, warm afternoon light shafts through the windows. " + PHONE + END))
items.append(('p1-08-phone-ac', [L + 'loc-souta-room.jpg', L + 'cs-souta.jpg', STYLE],
              AC + "Night in the boy's bedroom from the first reference, a deep blue night lit only by a desk lamp and the city glow through the window. "
              "Close-up: " + SOUTA + "now in a grey hoodie, sits on his bed and holds his smartphone up in both hands in the middle of the frame, his "
              "excited face slightly soft-focused above it, the phone's glow on his face. " + PHONE + END))
q = json.load(open(Q)); ids = []
for k, refs, p in items:
    it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs, "prompt": p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), ids)
