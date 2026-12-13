# M-R524 round 2 (user notes): party = B (ballroom club); Monday is shown to Mikie on a phone held by a sharp K-pop-style man (she has no
# hands); her party necklace = the big necklace of the close-up insert; cut 14 in uniform only; chorus runs re-staged (narrow city street,
# frontal three-abreast, serious girls); the crowd shot becomes a slow epic walk with a crowd rising over the horizon.
# Usage: python3 gen_r530.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_r525 import HOLLY, SAFE, ST, FACE, WJ, BZ, MIKIE, END, STYLE
from keep_fix import KEEP, END as KEND
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
CM = L + 'cs-mikie.jpg'; NECK = R + 'op-hw-12-necklace.jpg'
NK = ("Her necklace is EXACTLY the big necklace of the necklace reference image: a large bib of sparkling diamonds in a deep V shape with many rows "
      "of stones. ")
GIRLS = ("Japanese high-school girls in the same school uniform as Mikie's blazer (navy blazer, white shirt, red ribbon bow, navy plaid skirt reaching "
         "the knees, navy socks, white sneakers), each with a different face and hairstyle, SERIOUS determined faces looking straight ahead (not "
         "smiling); they have NO gear, NO sunglasses, normal human arms and legs. ")
KF = {
 'op-hw2-party-b-k': ('op-hw2-party-b', [NECK], "the woman's necklace becomes EXACTLY the big necklace of the second reference image: a large bib of "
     "sparkling diamonds in a deep V shape with many rows of stones. Everything else stays identical."),
 'op-hw2-14-leap-k': ('op-hw-15-leap', [], "the woman's clothes: remove the long WHITE floral jacket completely (it is not flying off, it is not there "
     "at all); she wears only her navy blazer over the pink blouse and her knee-length floral skirt, the blazer flapping in the wind. Everything else "
     "stays identical."),
}
NEW = {
 'op-hw2-16-party-in': ([R + 'op-hw2-party-b.jpg', CM, FACE, NECK, STYLE], WJ + NK, "Inside the same glamorous BALLROOM CLUB as the FIRST reference "
     "image (crystal chandeliers, giant mirror ball, champagne tower, laser beams, elegantly dressed anonymous guests): Mikie stands at the centre of "
     "the dance floor like the star of the night, waist up, the guests dancing around her in a ring, a shower of gold confetti falling, the mirror "
     "ball throwing light spots over everything. A slow circling medium shot from slightly below, strong backlight, sparkles on her necklace."),
 'op-hw2-19-monday': ([R + 'op-hw2-party-b.jpg', CM, FACE, NECK, STYLE], WJ + NK, "The same ballroom club as the FIRST reference image, late in the "
     "night. A sharp, handsome young man in a sleek K-pop idol style suit (black satin suit, silver chains, styled hair; anonymous, not a real "
     "person) stands beside Mikie and holds his smartphone up toward her face; its screen shows a calendar with the single big word MONDAY. Mikie "
     "(she has no hands, so she does not hold the phone) leans in and looks at the screen, her mouth closed, one eyebrow rising above her "
     "sunglasses in a cool, sudden realisation. An over-the-shoulder two-shot past the man's shoulder, the phone screen glowing in the foreground, "
     "the party blurred behind them."),
 'op-hw2-26-run2': ([CM, FACE, STYLE], BZ, "Early morning on a NARROW CITY SHOPPING STREET: small shops and cafes with warm lit windows on both sides, "
     "overhead wires, a few blurred passers-by, overcast soft morning light with a cool teal and warm orange colour grade. Mikie walks fast toward "
     "the camera in the CENTRE, slightly ahead, and EXACTLY TWO " + GIRLS + "flank her, one on each side, half a step behind her, all three abreast. "
     "A tight frontal medium shot (from the thighs up) with a wide-angle lens, the camera moving backward right in front of them, strong motion blur "
     "on the street and the shops at the frame edges, the three faces sharp."),
 'op-hw2-28-run4': ([CM, FACE, STYLE], BZ, "Morning in a busy CITY CENTRE: a wide avenue between tall buildings, glass towers catching the low sun, "
     "traffic lights, crosswalk stripes on the asphalt. Mikie runs at the centre with EXACTLY FOUR " + GIRLS + "running beside her, two on each "
     "side, all five abreast, full body, charging toward the camera. A dynamic Hollywood action shot: very low camera skimming the asphalt, a strong "
     "wide-angle lens, a slight dutch tilt, the buildings towering up behind them, lens flare from the sun between the towers, dust and petals "
     "kicked up."),
 'op-hw2-35-horizon': ([CM, FACE, STYLE], BZ, "An epic, vast landscape at golden morning: a long straight road over gentle rolling fields toward a far "
     "horizon under a huge glowing sky. Over the crest of the horizon a giant crowd of hundreds of people (high-school students in uniform, children, "
     "adults; anonymous, all different) is appearing and walking slowly toward the camera, filling the road and the fields on both sides; at the "
     "very front, alone and leading them, Mikie walks calmly and slowly toward the camera, full body. A grand ultra-wide shot from a low camera, the "
     "sun rising right behind the crowd, long shadows reaching toward us, dust and petals glowing in the air."),
 'op-hw2-38-lead': ([CM, FACE, STYLE], BZ, "The same epic road and fields at golden morning: Mikie walks slowly and calmly toward the camera at the front "
     "of a huge crowd of hundreds of people (students in uniform, children, adults; anonymous, all different) stretching back to the horizon behind "
     "her. A low, slow push-in hero shot, Mikie from the knees up, sharp, the endless crowd behind her soft and vast, sunrise backlight and rim light, "
     "petals drifting."),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        if k in KF:
            src, extra, ch = KF[k]
            it = {"refs": [R + src + '.jpg'] + extra, "prompt": KEEP + ch + KEND}
        else:
            refs, dress, scene = NEW[k]
            it = {"refs": refs, "prompt": HOLLY + "The scene: " + scene + " " + dress + "Her face follows the face reference, her gear the model "
                  "sheet. " + MIKIE + SAFE + ST + (END.replace('No text, no letters, no numbers,', 'No text anywhere except the single word MONDAY on the phone screen; no other letters, no numbers,') if 'monday' in k else END)}
        it.update({"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False})
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(KF) + list(NEW))
