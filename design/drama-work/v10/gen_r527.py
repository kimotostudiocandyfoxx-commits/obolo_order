# M-R523 round 2: user notes on the classroom Hollywood pilot.
#  p1-03-three: windows on the FAR wall, chalkboard on the RIGHT, plain wall on the LEFT (keep-fix of hw-p1-03-three-b).
#  p1-03-teacher-scold / s1-d17-teacher-turn: the room was too narrow - re-shoot with a wide room and a long chalkboard.
#  s1-d09-girl-k: desks were turned 90 degrees - every desk and student faces the back RIGHT of the frame.
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_r526 as g
from keep_fix import KEEP, END as KEND
Q = g.Q; R = g.R
WIDE = ("THE CLASSROOM IS WIDE, NOT NARROW: the green chalkboard is very long and spans most of the width of the front wall; exactly SIX columns of single desks "
        "stand across the room from the window wall to the corridor wall, every desk separate with a clear walking aisle between each column (no desks pushed together); the side walls are far apart; use a wide lens so the room feels broad. ")
g.SHOTS['p1-03-teacher-scold'] = g.SHOTS['p1-03-teacher-scold'][:2] + (g.SHOTS['p1-03-teacher-scold'][2] + WIDE,) + g.SHOTS['p1-03-teacher-scold'][3:]
g.SHOTS['s1-d17-teacher-turn'] = ('front', g.TE + " stands in front of the long green chalkboard and turns his head toward the class with a sly grin, one "
    "eyebrow raised, announcing something. ", g.MORN + WIDE,
    "A medium shot from slightly below eye level past the blurred heads of two front-row students in the foreground: the teacher from the waist up, "
    "sharp, slightly left of centre, the long chalkboard stretching far to both sides behind him, the windows on the LEFT with the morning sun raking "
    "across his face, the door far off on the RIGHT, dust in the air.", ['teacher', 'classmates'], False)
g.SHOTS['s1-d09-girl-k'] = ('', "Morning before class. EVERY desk and every seated student, including YUI, faces toward the BACK RIGHT of the frame "
    "(the front of the classroom with the long green chalkboard is off toward the right in the far background); the rows of desks run diagonally "
    "toward the back right. The tall windows with green leaves are along the LEFT side. " + g.SO + " is in the near left foreground, seen from behind "
    "over his shoulder; " + g.YU + " sits at her desk on the right, her desk and chair facing the back right like everyone else, and she turns only her "
    "head and shoulders back toward Souta, grinning and pointing at him teasingly. ", g.MORN,
    "An over-the-shoulder shot past Souta's blurred shoulder and messy hair in the near foreground onto Yui in sharp focus, waist up over her desk; "
    "the classmates behind her sit in diagonal rows facing the back right; backlight and a warm halo around her ponytail, light shafts and dust; desk "
    "tops hide everything below the waist.", ['souta', 'yui', 'classmates'], False)
def keep_three():
    q = json.load(open(Q))
    p = KEEP + ("ONLY the walls of the room: (1) the FAR wall straight ahead in the background (now grey lockers and a cork board) becomes a row of "
        "TALL BRIGHT WINDOWS with fresh green leaves outside, the golden morning sun pouring in through them toward the camera as backlight; "
        "(2) the wall on the frame LEFT (now windows with trees) becomes a plain pale-blue classroom wall with grey lockers and a cork board, no "
        "windows; (3) the green chalkboard stays on the frame RIGHT. The three people, their faces, gear, desks and the classmates stay exactly as "
        "they are." + KEND)
    it = {"id": "mikiemv/ac/raw/hw-p1-03-three-c", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024],
          "always": False, "refs": [R + 'hw-p1-03-three-b.jpg'], "prompt": p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); return it['id']
if __name__ == '__main__':
    g.queue(['p1-03-teacher-scold', 's1-d17-teacher-turn', 's1-d09-girl-k'])
    i = keep_three(); q = json.load(open(Q)); q['only'].append(i); q['redo'].append(i)
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print('queued', q['only'])
