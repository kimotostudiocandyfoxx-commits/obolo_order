# M-R516 OP: snow road on the first lyric line (composition from the user's MV frame, look/ref-snow-road.jpg), neon street on the
# second line in the white garden jacket (three camera options), and the garden side-profile cut in the AC touch.
# Usage: python3 gen_r516.py
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, MIKIE, END, STYLE
DRESS = ("Mikie (a dignified Japanese woman in her fifties, shoulder-length wavy black hair, the face from the second reference) wears a navy blazer, a pink "
         "blouse, a sparkling necklace and a KNEE-LENGTH floral skirt; relaxed shoulders. Show her WHOLE HEAD in frame, never cropped. Camera at chest or waist "
         "height, never looking up her skirt. ")
from ac_common import IMPACT
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'
q = json.load(open(Q)); ids = []
def put(k, refs, p):
    it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False, "refs": refs, "prompt": p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
ST = "Match the brush rendering of the LAST reference image (a style sample only, never copy its scene or people). " + AC.split('Match the brush')[0]
put('op-hero-snow', [L + 'ref-snow-road.jpg', L + 'cs-mikie.jpg', O + 'd/ch-mikie-face.jpg', STYLE],
    "Use the FIRST reference image for the location and the composition only: a long straight road through deep snow fields in Hokkaido at night, "
    "seen from slightly above, high snow banks on both sides, a row of street lamps with cold white light going to the horizon, falling snow, a faint "
    "magenta glow on the horizon and on the snow bank, a long shadow on the snow. Mikie walks toward the camera down the middle of the road, full body, "
    "the same size and place as in the first reference. Her costume and gear follow the SECOND reference (not the first): " + DRESS + MIKIE +
    "Her face follows the third reference. " + ST + IMPACT + "Wide horizontal frame, the road and the lamps leading the eye to her. " + END)
WJ = ("Mikie (the face of the third reference) wears the outfit of the FIRST reference: a long WHITE kimono-style jacket with pink cherry-blossom "
      "embroidery over a pink blouse, a sparkling necklace, a KNEE-LENGTH floral skirt; round black sunglasses; relaxed shoulders; whole head in frame. ")
NEON = ("Night: a rain-soaked neon shopping street, magenta and cyan neon signs (no readable letters), wet pavement mirroring the lights, steam rising "
        "from a grate, paper lanterns, people with umbrellas as soft silhouettes. ")
CAM = {
 'op-neon-a-dynamic': "Camera: a dynamic, dramatic angle: wide-angle lens close to her at chest height, a strong dutch tilt, she strides toward us "
                      "and past the lens, the gatling gauntlet big in the foreground, rain streaks and neon flares cutting across the frame.",
 'op-neon-b-aerial': "Camera: an aerial drone shot looking steeply down on the narrow neon street from high above: the glowing signs and rooftops "
                     "frame the street, umbrellas like dots, and Mikie alone in the middle of the wet street, small but clearly readable, her white "
                     "jacket shining among the dark umbrellas, the drill leaving a ripple in a puddle.",
 'op-neon-c-wide': "Camera: a wide, deep establishing shot at eye level from far down the street: the neon canyon of signs stretching into the "
                   "distance, Mikie walking toward us in the centre, full body, small in the frame, the whole street reflected on the wet ground.",
}
for k, c in CAM.items():
    put(k, [O + 'ac/op-op9-g07-bust-qa.jpg', L + 'cs-mikie.jpg', O + 'd/ch-mikie-face.jpg', STYLE],
        "An original, jaw-dropping shot for the opening of an animated feature. " + NEON + WJ + MIKIE + c + " " + ST + IMPACT + END)
put('op-op6-g09-side', [O + 'd/op6-g09-side.jpg', O + 'ac/op-op9-g07-bust-qa.jpg', O + 'd/ch-mikie-face.jpg', STYLE],
    "Repaint the FIRST reference image (a square storyboard) as a finished WIDE 16:9 still: keep Mikie's side profile, pose and the koi pond garden at "
    "night with stone lanterns, extending the garden naturally to the left and right. Her outfit follows the second reference (white embroidered "
    "kimono-style jacket, pink blouse, necklace), face the third reference. " + MIKIE + ST + IMPACT.replace('strong dramatic backlight', 'strong dramatic backlight in the warm lantern colours') + END)
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), ids)
