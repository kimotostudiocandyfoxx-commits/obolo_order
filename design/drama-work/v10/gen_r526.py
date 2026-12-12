# M-R523 MIKIE classroom, Hollywood pass (pilot of 6 cuts): re-shoot each approved composition-first still (M-R511) with the blockbuster
# camera of the OP pass (M-R522), keeping who sits where and the room's geography; then fix only what breaks with keep-fix edits.
# New stills are ac/raw/hw-<name>; the current stills stay in use until the user approves.
# Usage: python3 gen_r526.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, MIKIE, END, STYLE
from gen_r525 import HOLLY, SAFE, ST, FACE
from ac_common import CLS_GEO, cam, MI, SO, YU, TE, NOMI
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; R = O + 'ac/raw/'
CS = lambda n: L + 'cs-' + n + '.jpg'
MORN = "Golden morning sun from the windows, long light shafts with floating dust. "
NOON = "Bright midday sun from the windows, warm light shafts with floating dust. "
LOCK = ("The FIRST reference image is the approved still of this moment: keep WHO is in it, WHERE each person sits or stands, which way each one "
        "faces, their expressions and actions, and where the chalkboard, windows, doors, lockers and desks are. Only the CAMERA and the LIGHT become "
        "far more cinematic. Every student sits on a chair at a desk facing the FRONT of the room unless the reference shows otherwise. ")
# name -> (camera direction, people notes, light, camera idea, character refs, Mikie in frame)
SHOTS = {
 'p1-01-door-i': ('front', "The class is seated, seen from behind; the front sliding door (front end of the RIGHT wall, beside the chalkboard) has just "
     "slid open and a woman stands in it as a backlit silhouette - MIKIE, recognisable only by her outline: wavy shoulder-length hair, the bulky gatling "
     "gauntlet on her RIGHT forearm, the hook on her LEFT, a knee-length skirt. ", MORN,
     "A low wide-angle shot from the back of the room at desk height, rows of desks and the backs of students' heads receding toward the front; the "
     "doorway on the right front blazes with blinding white-gold light that floods across the floor and cuts through the dust; a few students in the "
     "middle rows are just starting to turn their heads toward the door; the nearest heads and desk tops are soft and out of focus in the foreground.",
     ['classmates'], True),
 'p1-03-three': ('back', "Three desks jammed shoulder to shoulder in a middle row: " + SO + " on frame LEFT, " + MI + " in the middle, " + YU +
     " on frame RIGHT, all three sitting and facing the camera; the rest of the class sits behind them, facing the camera. ", MORN,
     "A symmetrical frontal hero shot at desk-top height from a few metres in front of them, wide lens: the three desk tops fill the bottom of the frame "
     "and hide everything below the waist (no legs or skirts visible); the rows of classmates behind fall away in depth; the window light from frame "
     "RIGHT rims all three with gold; dust glitters in the shafts; a slight push-in feel.", ['souta', 'yui', 'classmates'], True),
 'p1-03-teacher-scold': ('front', TE + " stands at the green chalkboard and points a piece of chalk straight at the class, scolding; students seen "
     "from behind. ", MORN,
     "A long-lens shot from the back of the room over many blurred heads and shoulders in the foreground: the teacher at the far end is sharp, framed "
     "between two students' heads, the chalk aimed at the lens; light shafts from the LEFT windows cross the room; chalk dust floating.",
     ['teacher', 'classmates'], False),
 'p1-04-pan': ('back', "Lunch break: " + SO + " (frame LEFT), " + MI + " (middle) and " + YU + " (frame RIGHT) sit side by side at their jammed "
     "desks facing the camera, each with an open bento box; Mikie's gatling rests on her desk; the classmates behind them eat at their desks, facing the "
     "camera. ", NOON,
     "A medium-wide slider shot at desk-top height: the three bento boxes sharp in the foreground on the desk tops, the three behind them waist-up (desk "
     "tops hide everything below the waist), the class receding in depth behind, strong window backlight from frame RIGHT, steam rising from the rice.",
     ['souta', 'yui', 'classmates'], True),
 's1-d09-girl-k': ('windows', "Morning before class: " + SO + " seated on frame LEFT, turned toward " + YU + " at the next desk on frame RIGHT; she "
     "leans over grinning and points at him teasingly; classmates in their seats behind them. ", MORN,
     "An over-the-shoulder shot past Souta's blurred shoulder and messy hair in the near foreground (frame left) onto Yui in sharp focus, waist up over "
     "her desk; the big windows behind her blaze with backlight, a warm halo around her ponytail, light shafts and dust; desk tops hide everything below "
     "the waist.", ['souta', 'yui', 'classmates'], False),
 's1-d17-teacher-turn': ('front', TE + " in front of the green chalkboard turns his head toward the class with a sly grin, one eyebrow raised, "
     "announcing something. ", MORN,
     "A close-up from slightly below eye level, past the blurred heads of two front-row students in the foreground: the teacher's head and shoulders "
     "sharp, the chalkboard behind him, the morning sun from the LEFT windows raking across his face with a warm rim light, dust in the air.",
     ['teacher', 'classmates'], False),
 'p1-03-three-b': ('windows', "Three desks jammed shoulder to shoulder in a middle row, all three sitting and facing the FRONT of the room: " + SO + " nearest the camera, then " + MI + " in the middle, then " + YU + " farthest, by the windows; the classmates in the rows behind them, also facing the front. ", MORN,
     "A bold low three-quarter shot from the FRONT corner on the corridor side, at desk-top height: the three desks form a strong diagonal line receding toward the blazing windows, Souta large and nearest on frame LEFT, Mikie in the middle, Yui farthest; all three seen in three-quarter view from the front, glancing toward the camera side; the window behind them floods the frame with backlight, golden rim light on all three, a lens flare, dust in the shafts; the desk tops hide everything below the waist (no legs or skirts visible).", ['souta', 'yui', 'classmates'], True),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        d, people, light, camera, chars, mi = SHOTS[k]
        refs = [R + k.replace('-b', '') + '.jpg' if k.endswith('-b') else R + k + '.jpg'] + ([CS('mikie'), FACE] if mi else []) + [CS(c) for c in chars] + [STYLE]
        if not d: refs[0] = R + 'hw-' + k + '.jpg'  # free layout spelled out in `people`: re-shoot from the Hollywood take, no layout lock
        p = ((LOCK + HOLLY + "The camera: " + camera + " " + CLS_GEO + cam(d)) if d else
             ("Re-shoot the scene of the FIRST reference image (same people, same moment) with the layout described here. " + HOLLY + "The camera: " + camera + " "))
        p = (p + people + light
             + ((MIKIE + SAFE) if mi else NOMI + " Every skirt is knee-length and the camera never looks up a skirt. ") + ST + END)
        it = {"id": f"mikiemv/ac/raw/hw-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(SHOTS))
