# M-R522 MIKIE OP, Hollywood pass: every OP slot is re-shot like a blockbuster (scale, depth, camera move, epic light) while the slot keeps
# its lyric timing, place, costume and action. The intro opens far wide and comes closer step by step; the Hokkaido snow road is an
# epic aerial. New stills are named op-hw-<slot>; build.py swaps them in only after the user approves (HW dict).
# Usage: python3 gen_r525.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, MIKIE, END, STYLE
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; A = O + 'ac/'
FACE = O + 'd/ch-mikie-face.jpg'
ST = "Match the brush rendering of the LAST reference image (a style sample only, never copy its scene or people). " + AC.split('Match the brush')[0]
HOLLY = ("Shoot it like the poster moment of a Hollywood blockbuster: huge sense of scale and depth (foreground, middle ground, far background), an anamorphic "
         "widescreen feel with lens flares, volumetric light shafts, atmosphere (haze, petals, snow, rain or dust as the place calls for), a bold camera idea "
         "named below, dramatic backlight and rim light, rich contrast. ")
SAFE = ("Mikie keeps relaxed shoulders, her WHOLE HEAD is always in frame, never cropped. Every skirt is knee-length; low camera angles are taken from far "
        "enough away that they look across at the people, never up a skirt. ")
WJ = "Mikie wears the long WHITE kimono-style jacket with pink cherry-blossom embroidery over a pink blouse, a sparkling necklace and a knee-length floral skirt. "
BZ = "Mikie wears a navy blazer over a pink blouse, a sparkling necklace and a knee-length floral skirt. "
# slot -> (existing cut used for place/action, outfit, camera)
SHOTS = {
 'op-hw-01-estate': ('op9-g01-car-aerial', WJ, "An extreme wide helicopter shot at night from far above and far away: a vast traditional Japanese estate on a "
     "hillside, its great tiled gate glowing with lanterns, rivers of cherry blossom trees, a long stone approach road, the red convertible parked at the gate "
     "and Mikie a tiny figure beside it; city lights and mountains on the far horizon; petals drifting through the moonlight."),
 'op-hw-02-gate': ('op9-g01-car', WJ, "A wide, low, slow push-in from far down the stone approach: the enormous gate towers over everything, the red "
     "convertible beside it, Mikie standing full body small in the middle of the frame between them, backlit by the gate's golden light, a storm of petals "
     "crossing the lens, long shadows toward the camera."),
 'op-hw-03-silhouette': ('op7-f1-face-crop', WJ, "A wide shot from inside the garden looking back at the gate: Mikie walks in as a strong backlit silhouette "
     "full body in the glowing gateway, light rays spilling around her, rows of stone lanterns leading to her; still far from the camera."),
 'op-hw-04-tracking': ('op7-f2-face-crop', WJ, "A medium-wide side tracking shot: Mikie walks along the garden path from right to left, full body, the camera "
     "gliding beside her behind out-of-focus foreground cherry branches and a lantern, her jacket flowing, petals swirling."),
 'op-hw-05-hero-walk': ('op7-f3-face-crop', WJ, "A gentle low-angle hero shot from a few metres ahead: Mikie strides toward the camera, knees-up framing, "
     "the gatling and hook at her sides, the gate and a giant cherry tree behind her, a big lens flare from a lantern."),
 'op-hw-06-waist': ('op9-g07-bust-qa', WJ, "A waist-up shot at eye level with great depth: Mikie turns her head slightly to the camera, behind her the "
     "whole garden falls away to a waterfall and a red bridge, lanterns glowing, shallow depth of field, rim light on her hair."),
 'op-hw-07-hokkaido': ('op-hero-snow', WJ, "An epic aerial crane shot high above the snowfields of Hokkaido at night: an endless straight road cuts through "
     "vast white plains toward distant snowy mountains, a line of street lamps running to the horizon, a magenta and violet glow in the sky like an aurora, "
     "heavy snow falling; Mikie walks alone down the middle of the road, small but clearly readable, a long shadow behind her."),
 'op-hw-08-neon-crane': ('op-neon-b-aerial', WJ, "A crane shot descending between towering neon signs (no readable letters) into a rain-soaked night street: "
     "the camera looks down past the glowing signs, umbrellas below, Mikie walking forward in the middle of the street in her white jacket."),
 'op-hw-09-neon-low': ('op-neon-c-wide', WJ, "A low wide-angle shot from the wet ground: a huge puddle mirrors the neon canyon in the foreground, Mikie walks "
     "toward the camera full body in the centre, steam drifting, the street stretching far behind her."),
 'op-hw-10-pond': ('op6-g05-sit', WJ, "A wide shot across a moonlit koi pond: Mikie sits on a large rock at the far side, full body, mirrored in the still "
     "water, stone lanterns and cherry trees around, a full moon above the garden, mist on the water."),
 'op-hw-11-profile': ('op-op6-g09-side', WJ, "A slow dolly past a blurred stone lantern in the foreground to Mikie's side profile, waist up, the waterfall "
     "and red bridge glowing behind her, petals in the air."),
 'op-hw-12-necklace': ('op6-g11-necklace-crop', WJ, "An extreme close insert of the sparkling necklace on the pink blouse and the embroidered collar, with "
     "a rack-focus feel, starbursts of light on the jewels, petals out of focus. (No face in this insert, so no head is needed.)"),
 'op-hw-13-drive': ('op7-k-car', WJ, "A camera-car shot racing alongside the red convertible on a winding mountain road at sunrise: Mikie drives, seen "
     "full upper body over the door, the gatling resting on the wheel, the valley and the sun flaring behind, motion blur on the road."),
 'op-hw-14-phone': ('op7-k-phone', WJ, "Inside the moving convertible, a close two-plane shot over the dashboard: a phone in a dashboard holder in the "
     "foreground (blank screen), Mikie behind it glancing at it, waist up, sunrise flaring through the windshield."),
 'op-hw-15-leap': ('op6-k5-change', WJ.replace('Mikie wears', 'Mikie, mid-leap, still wears') + "The white jacket is flying off her shoulders, revealing the navy blazer under it. ",
     "A slow-motion wide shot: Mikie leaps out of the open red convertible high into the air, full body, the gate and cherry trees behind, petals frozen "
     "in the air, the camera low and far enough away to see the whole arc."),
 'op-hw-16-run': ('op8-k6-run', BZ, "A low tracking shot from a camera car in front: Mikie sprints toward the camera down a town street, full body, the "
     "drill leg kicking up chunks of asphalt and dust, the red car far behind, sun flaring."),
 'op-hw-17-lead': ('op6-c4-bust', BZ, "A medium-wide hero shot, camera gently low and a little ahead: Mikie charges forward waist up, sunglasses gleaming, "
     "a crowd of uniformed students charging behind her out of focus, sunlight bursting through."),
 'op-hw-18-charge': ('op9-c4-wide', BZ, "A massive wide shot down a long street: Mikie leads dozens of uniformed students charging toward the camera like "
     "an army, dust rising, the sun low behind them, buildings framing the street."),
 'op-hw-19-gym-top': ('op9-c-gym', BZ, "A god's-eye overhead shot looking straight down on a polished gym floor: Mikie at the centre of a big formation of "
     "students in a sharp dance pose, long shadows from the windows like stripes of light."),
 'op-hw-20-field': ('op9-c-field', BZ, "An aerial drone shot sweeping over the schoolyard: a huge crowd of students dancing in formation around Mikie, "
     "cherry trees lining the yard, the school building behind, golden afternoon light."),
 'op-hw-21-impact': ('op3-c4b-feet', BZ, "A SIDE-ON shot at shin height, the camera level with the ground and looking straight across (never up): the frame shows ONLY from the shins down - Mikie's drill leg slamming into the asphalt in slow motion with a ring of debris and dust bursting outward, and boys' running feet in grey uniform trousers and sneakers passing by, sun flare. Nothing above the knees is in the frame: no skirt, no hem, no thighs. (Feet-level insert; heads not needed.)"),
 'op-hw-22-park': ('op9-c5-park-kids', BZ, "A wide shot in a playground at golden hour: Mikie and a row of small children in yellow caps strike the same "
     "pose together, full body, the play structure and cherry trees behind, long shadows toward the camera."),
 'op-hw-23-gym-hero': ('op-hero-6-gym', BZ, "A hero shot in the gym: Mikie raises the gatling high, full body, students blurred in motion all around her "
     "like a vortex, light shafts from the high windows."),
 'op-hw-24-line': ('op9-c6-gym-wide-b', BZ, "A long-lens wide shot down a line of students in the gym, all hitting the same move in sync, Mikie at the "
     "centre, the line receding in perfect rhythm, light glinting on the floor."),
 'op-hw-25-drill': ('op-hero-4-drill', BZ, "A wide slow-motion shot: Mikie stamps the drill into the ground and an explosion of cherry petals and dust bursts "
     "up around her, full body, the school behind, the sun breaking through."),
 'op-hw-26-pose': ('op9-c10-pose-b', BZ, "A wide final group pose at the school gate, the camera far and slightly low: Mikie centre, students striking poses "
     "around her, the gate and cherry trees framing them, sun flare."),
 'op-hw-27-gate': ('op7-c8-solo', BZ, "An extreme wide shot from behind: Mikie stands alone at the open school gate, back to the camera, full body, the "
     "school and a sky of light beyond, petals streaming past, her long shadow toward us."),
}
def find(n):
    for p in (A + 'op-' + n + '.jpg', A + n + '.jpg', O + 'h/op-' + n + '.jpg', O + 'h/' + n + '.jpg', O + 'd/' + n + '.jpg'):
        if os.path.exists('/home/user/obolo_order/' + p): return p
    raise FileNotFoundError(n)
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        src, dress, cam = SHOTS[k]
        p = ("Re-shoot the scene of the FIRST reference image (same place, same people, same action and story beat) with a new, far more cinematic camera. "
             + HOLLY + "The camera: " + cam + " " + dress + "Her face follows the third reference, her gear the second. " + MIKIE + SAFE + ST + END)
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [find(src), L + 'cs-mikie.jpg', FACE, STYLE], "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(SHOTS))
