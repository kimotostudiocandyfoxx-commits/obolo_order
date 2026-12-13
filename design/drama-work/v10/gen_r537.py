# Self-introduction at the chalkboard (replaces s1-d25-glasses-b, the sunglasses-reflection close-up): MIKIE faces the class, front view.
# Three framings to compare: close / medium / wide.  New stills: ac/raw/hw-s1-d25-intro-*.   Usage: python3 gen_r537.py [name ...]
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r526 as g
from gen_r527 import WIDE
from gen_r534 import SLIM
Q, R, CS = g.Q, g.R, g.CS
BASE = ("A scene in a Japanese high-school classroom in the morning. The long green chalkboard spans the front wall; the tall windows are on the "
        "LEFT wall as seen by the seated students; in every shot here the camera looks toward the chalkboard, so the windows are on frame LEFT. MIKIE, the new transfer student, stands in front of the chalkboard behind the teacher's desk (the lectern), "
        "facing the class and the camera squarely, standing straight and calm with relaxed shoulders, giving her self-introduction: her lips are "
        "gently closed, a composed, dignified expression; her gatling gauntlet hangs relaxed at her side and the hook rests lightly on the lectern. "
        "She wears the school-transfer outfit: a navy blazer over a pink blouse, a sparkling necklace, a KNEE-LENGTH floral skirt. Nothing is "
        "written on the chalkboard (blank, only faint chalk smudges). ")
S = {
 's1-d25-intro-close': ("The camera: a frontal close-up at her eye level, Mikie from the chest up, centred, sharp; the blank chalkboard behind her "
     "soft; warm morning sun from frame LEFT (the windows) raking across her face and sunglasses with a golden rim light; dust in the air. ",
     ['teacher']),
 's1-d25-intro-mid': ("The camera: a frontal medium shot at standing eye level from the middle of the room, past the blurred heads of two "
     "front-row students in the near foreground at the bottom corners; Mikie from the knees up behind the lectern, centred and sharp; the "
     "teacher stands a step to her side (frame LEFT) holding a book, looking at the class; light shafts from the windows on frame LEFT. ",
     ['teacher', 'classmates']),
 's1-d25-intro-wide': ("The camera: a wide frontal shot from the back of the room at seated-student eye level, the rows of students seen from "
     "behind (all at desks facing the chalkboard, the nearest heads blurred), Mikie standing full body in the centre in front of the long "
     "chalkboard, the teacher beside her on frame RIGHT; the whole wide room visible, light shafts from the windows on frame LEFT. " + WIDE,
     ['teacher', 'classmates']),
}
# Round 2 (user): keep the composition of hw-s1-d22c-backs (over the backs of Souta (frame RIGHT) and Yui (frame LEFT) in the near
# foreground, the aisle down the middle, Mikie at the lectern with the teacher on her right-hand side of frame) - only the push-in changes.
KEEPC = ("The FIRST reference image is the approved composition: keep the SAME camera direction and layout exactly - the backs of two students' "
         "heads big and blurred in the near foreground (a girl with a long ponytail on frame LEFT, a boy with messy hair on frame RIGHT), the "
         "aisle between the desks running down the middle toward the front, the windows with light shafts on frame LEFT, MIKIE standing behind "
         "the lectern in the centre facing the class, the teacher standing beside her on frame RIGHT with his hands folded. ")
LK = {
 's1-d25-intro-lock-a': "Push in a little: a slightly longer lens from the same spot, so Mikie and the teacher appear about one and a half times "
     "larger than in the reference (Mikie from the thighs up above the lectern), the two foreground heads still at the bottom corners, blurred. ",
 's1-d25-intro-lock-b': "Push in further: a long lens (about 100mm) from the same spot, Mikie from the waist up, centred and sharp, the teacher "
     "partly in frame on the RIGHT, the two foreground heads only as soft dark shapes in the bottom corners. ",
}
def queue_lock(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        refs = [R + 'hw-s1-d22c-backs.jpg', CS('mikie'), g.FACE, CS('teacher'), CS('souta'), CS('yui'), g.STYLE]
        p = (KEEPC + LK[k] + BASE + SLIM + g.MIKIE + g.SAFE + " Every skirt is knee-length and the camera never looks up a skirt. " + g.ST + g.END)
        it = {"id": f"mikiemv/ac/raw/hw-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024],
              "always": False, "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        cam_, chars = S[k]
        refs = [CS('mikie'), g.FACE] + [CS(c) for c in chars] + [R + 'hw-s1-d24-calm2.jpg', g.STYLE]
        p = (g.HOLLY + BASE + cam_ + SLIM + g.MIKIE + g.SAFE + " Every skirt is knee-length and the camera never looks up a skirt. "
             "The LAST-but-one reference image shows this classroom (match its room, light and style). " + g.ST + g.END)
        it = {"id": f"mikiemv/ac/raw/hw-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024],
              "always": False, "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    a = sys.argv[1:] or list(S)
    (queue_lock if a[0] in LK else queue)(a)
