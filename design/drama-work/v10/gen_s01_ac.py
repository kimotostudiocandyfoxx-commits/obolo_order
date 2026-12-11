# MIKIE part, scenes 0 (intro: the mist) and 1 (late -> transfer student) as AC production stills. Plan: cutplan_p1_s01.md
# Ids keep the board image names: mikiemv/ac/raw/<name> ; crop_ac.py -> mikiemv/ac/<name>.jpg which build.py prefers.
import json, os
Q = '/home/user/obolo_order/design/mv-art-queue.json'; q = json.load(open(Q))
L = 'design/mv-art/out/mikiemv/look/'
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal "
      "line art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: wide-angle lens with strong perspective, dramatic camera angle, "
      "volumetric light, deep shadows with bounce light, atmospheric depth, foreground elements framing the shot, the composition of a movie poster. "
      "Tasteful, dignified framing; the camera never looks up a skirt. Match the rendering of the style reference frames exactly. Use the model sheets for "
      "faces, hair, costumes and gear, and the location sheets for the sets. ")
END = (" Wide horizontal cinematic frame; keep all important content inside the central 85% of the height (it will be cropped to 16:9). Anatomically correct. "
       "No text, no letters, no numbers, no logos, no brand marks, no watermark, no border. Anonymous generic people only, no real persons.")
NIGHT = "Lighting: deep teal-blue night, cold blue-white glow of phone and screen light on faces, "
MIST = ("thin wisps of INK-BLACK MIST with faint violet glints inside (the mist is the villain of the film: it rises from phone and TV screens and flows like smoke) ")
MORN = "Lighting: early morning, cool blue shadows warming into pale white-gold sunlight, "
CLS = ("Setting: a Japanese high-school classroom (from the classroom location sheet): rows of wooden desks, green chalkboard, big windows with "
       "fresh GREEN leaves outside (no cherry blossoms), golden morning sun slanting in as long light shafts with floating dust. ")
MI = ("MIKIE (from her model sheet: elegant woman about fifty, drawn flattering, shoulder-length wavy black hair, ROUND BLACK SUNGLASSES covering her eyes, open "
      "navy blazer, pink blouse, sparkling necklace, floral knee-length skirt; her RIGHT forearm is a gunmetal multi-barrel GATLING gauntlet with two small sauce "
      "tanks, her LEFT forearm ends in a single chrome J-HOOK (one simple J curve) on a gunmetal cuff, NO human hands; her RIGHT lower leg is a silver spiral "
      "DRILL, her LEFT leg a navy sock and white sneaker; relaxed lowered shoulders, graceful)")
SO = ("SOUTA (from his model sheet: ordinary 16-year-old boy, messy black hair, natural-sized dark eyes with no sparkle, navy blazer, white shirt, loose red tie, "
      "grey plaid trousers)")
YU = ("YUI (from her model sheet: 16-year-old girl, brown hair in a high ponytail, navy blazer, beige cardigan, red ribbon bow, navy plaid skirt reaching the "
      "knees, navy socks)")
TE = ("THE TEACHER (from his model sheet: kind tired man about sixty, grey hair, beige sweater vest, white shirt, brown tie, grey trousers)")
SR = [L + 'ac1-entrance.jpg', L + 'ac2-reveal.jpg']
C = lambda n: L + 'cs-' + n + '.jpg'
LO = lambda n: L + 'loc-' + n + '.jpg'
CUTS = {
 # ---- scene 0: the mist (night -> dawn)
 's0-08-phone': (NIGHT + "pitch-dark bedroom. EXTREME CLOSE-UP at pillow level: a smartphone lying face up on rumpled sheets lights up again and again, its "
                 "cold glow painting the sheets; in the soft foreground a sleeping hand; from the edges of the glowing screen rise " + MIST + ", barely "
                 "visible. Quiet, ominous.", [LO('souta-room')]),
 'intro-a': (NIGHT + "WIDE, slightly low angle: a deserted open-plan office at night, rows of empty chairs, a sleek industrial robot arm working alone at a "
             "desk under one cold lamp; through the tall windows a city of towers, and drifting between the towers " + MIST + ". Lonely, uncanny.", []),
 'intro-b': (NIGHT + "LOW ANGLE, wide lens: a man in a dark suit escorted by two police officers, his face lost in white glare; around them a wall of press "
             "photographers and dozens of camera flashes bursting like stars, smartphones raised; " + MIST + " curling up from the phone screens. Chaotic, "
             "overwhelming.", []),
 'intro-c': (NIGHT + "MEDIUM-WIDE from behind a crowd: a couple hiding under a black umbrella in the rain, faces hidden, swarmed by reporters and raised "
             "phones; the flashes blow the frame out to white in places; rain streaks; " + MIST + " seeping from the phones into the rain.", []),
 'p1-00-living': (NIGHT + "WIDE, eye level, symmetrical: a family living room, a father, a mother and two children sitting apart on a sofa and the floor, each "
                  "lit only by their own phone, nobody looking at each other, TV glowing; from every screen rises a thin thread of " + MIST + ", all threads "
                  "drifting toward the ceiling. Silent and sad.", []),
 'p1-00-train': (NIGHT + "PERFECT SIDE VIEW down the length of a packed commuter train carriage: every passenger, standing and sitting, heads bowed over "
                 "glowing phones; " + MIST + " pooling around their feet like dry ice and flowing along the floor of the carriage; city lights streak past "
                 "the windows.", []),
 'p1-00-crossing': ("Lighting: pre-dawn deep blue, street lamps and screens. EXTREME TOP-DOWN BIRD'S-EYE VIEW straight down onto a huge scramble crossing "
                    "(from the city location sheet): hundreds of tiny people with glowing phones crossing in every direction, and the INK-BLACK MIST with "
                    "violet glints gathering from all of them into ONE flowing stream that snakes across the crossing like a river beginning. Graphic, "
                    "stunning composition.", [LO('city')]),
 'p1-00-smoke': ("Lighting: pre-dawn. LOW ANGLE looking UP between tall buildings: towering columns of INK-BLACK MIST with violet glints surging upward from "
                 "the streets into the sky, spiralling, the camera rushing up with them; tiny lit windows; a sense of a vortex. Dynamic, dramatic.",
                 [LO('city')]),
 'p1-00-river': ("Lighting: DAWN, a thin band of pale gold and rose on the horizon under a deep blue sky. EPIC AERIAL VIEW high above a sprawling Japanese town "
                 "and its river valley: an enormous RIVER OF INK-BLACK MIST with violet glints winds through every street and between the houses toward the "
                 "mountains, thicker than the real river, glowing faintly at its edges; the first sun rays touch the mountain tops. The signature image of "
                 "the film: awe-inspiring, beautiful and terrifying.", [LO('city')]),
 's0-07-sleep': (NIGHT + "MEDIUM, high angle from the ceiling corner: " + SO + " asleep at his desk in his dark bedroom (from the location sheet), headphones "
                 "on, cheek on his folded arms, laptop and phone glowing; one thin tendril of " + MIST + " drifts from the phone and touches his hair. Blue "
                 "moonlight through the window.", [C('souta'), LO('souta-room')]),
 # ---- scene 1: late -> the transfer student (morning)
 's0-09-eyes': (MORN + "EXTREME CLOSE-UP of " + SO + "'s eye snapping open, filling the frame, pupil sharp, a stripe of morning light across it; messy hair "
                "strands in the foreground.", [C('souta')]),
 'p1-01-wake': (MORN + "WIDE ANGLE from a high corner of his bedroom (location sheet): " + SO + " flinging off his blanket in a panic, mid-air, mouth open "
                "shouting, headphones flying off, phone clutched in one hand; morning light blasting through the curtains; dust motes.",
                [C('souta'), LO('souta-room')]),
 's1-d02-gate': (MORN + "LOW ANGLE from behind at waist height: " + SO + " sprinting through the open school gate (from the school location sheet) away from "
                 "the camera, school bag flying, tie flapping; tall trees with fresh GREEN leaves (no cherry blossoms), long morning shadows, the school "
                 "building ahead glowing.", [C('souta'), LO('school')]),
 's1-d03-shoes': (MORN + "SIDE CLOSE-UP INSERT at the shoe lockers (school location sheet): a boy's hand (navy blazer sleeve) yanking indoor shoes out of a "
                  "wooden shoe locker cubby, motion blur, morning light through the glass doors behind.", [LO('school')]),
 's1-d04-feet': (MORN + "FLOOR-LEVEL TRACKING SHOT down a long school corridor (location sheet): a boy's running feet in white indoor shoes and grey plaid "
                 "trouser hems, the polished floor reflecting the window light, the corridor stretching away in steep perspective.", [LO('school')]),
 's1-d05-doorhand': (MORN + "CLOSE-UP from INSIDE the empty front corner of the classroom (no adults): a boy's hand gripping the edge of the sliding classroom door, sliding it open a crack; "
                     "corridor light spilling in.", [LO('classroom')]),
 's1-d06-peek': (MORN + "CLOSE-UP through the narrow gap of the sliding door: " + SO + "'s face, one eye and half his sweaty worried face peeking in, holding "
                 "his breath; light rim on his hair.", [C('souta'), LO('classroom')]),
 's1-d08-sit': (MORN + CLS + "DESK-LEVEL CAMERA: " + SO + " collapsing into his seat (one desk in from the windows, Yui's empty-looking window desk beside him), slumped, exhaling with relief, talking; classmates soft "
                "in the background.", [C('souta'), C('classmates'), LO('classroom')]),
 's1-d09-girl-k': (MORN + CLS + "OVER " + "Souta's blurred shoulder in the foreground: " + YU + " at the next desk, chin on her palm, a teasing smirk, "
                   "talking, sunlight in her ponytail.", [C('yui'), C('souta'), LO('classroom')]),
 's1-d13-yui-pov-c': (MORN + CLS + "CLOSE-UP PROFILE: " + YU + " looking forward, the window light making her hair glow gold, a faint smile; green leaves "
                      "outside in soft focus.", [C('yui'), LO('classroom')]),
 's1-d11-teacher-in': (MORN + CLS + "HIGH WIDE SHOT from the back corner of the classroom: " + TE + " walking in through the front door carrying a register, "
                       "talking; rows of students turning, the whole room in long sun shafts.", [C('teacher'), C('classmates'), LO('classroom')]),
 's1-d12-teacher': (MORN + CLS + "MEDIUM SHOT, eye level, frontal: " + TE + " standing behind the teacher's desk, hands on the desk, talking seriously; "
                    "chalkboard behind him.", [C('teacher'), LO('classroom')]),
 's1-d17-teacher-turn': (MORN + CLS + "CLOSE-UP, slightly low angle: " + TE + " leaning in with a sly grin, one eyebrow raised, talking, announcing a "
                         "surprise; window light on his face.", [C('teacher'), LO('classroom')]),
 's1-d20-faces': (MORN + CLS + "WIDE ANGLE from the front corner by the chalkboard at desk height, the teacher's desk edge in the blurred foreground: a whole class of students only (classmates "
                  "sheet), no adults, no newcomer yet, lifting their heads at once, excited, chattering to each other; sun shafts across them.", [C('classmates'), LO('classroom')]),
 's1-d15-dream': (MORN + CLS + "MEDIUM CLOSE-UP: " + SO + " with his chin on his hand, gazing dreamily out of the window, talking softly to himself, a goofy "
                  "hopeful smile; dreamy soft glow.", [C('souta'), LO('classroom')]),
 's1-d16-meh': (MORN + CLS + "MEDIUM CLOSE-UP from Souta's side: " + YU + " giving him a flat, unimpressed side-eye, talking; sunlit.",
                [C('yui'), LO('classroom')]),
 's1-d12b-teacher-call': (MORN + CLS + "OVER THE BACKS OF STUDENTS' HEADS in the foreground: " + TE + " at the front turning toward the closed sliding door, "
                          "gesturing to it, calling out, talking.", [C('teacher'), C('classmates'), LO('classroom')]),
 'p1-01-door-i': (MORN + CLS + "FROM INSIDE THE CLASSROOM toward the front sliding door as it slams open: the doorway blazing with blinding white-gold "
                  "backlight, and in it only a dark SILHOUETTE of a woman with a strange heavy multi-barrel arm on one side and a hook on the other; dust "
                  "bursting in the light. Mysterious, suspense.", [C('mikie'), LO('classroom')]),
 's1-d19-drill': (MORN + "FLOOR-LEVEL INSERT, camera low and horizontal, frame cut off just below the knee (no skirt in frame): a silver spiral DRILL lower "
                  "leg stamps down onto the wooden classroom floor, the floorboards cracking and splinters flying, beside it a white sneaker with a navy "
                  "sock; dust exploding in the backlight.", [C('mikie')]),
 's1-d21-doorway': (MORN + CLS + "HERO ENTRANCE, WIDE, camera at waist height in the classroom: " + MI + " standing in the open doorway in full figure, "
                    "backlit by a blaze of white-gold light, long shadow stretching across the floor toward the camera, light shafts and dust; students' "
                    "heads in the soft foreground. Iconic.", [C('mikie'), C('classmates'), LO('classroom')]),
 's1-d23-walk': (MORN + CLS + "TRUE SIDE PROFILE, camera at desk height, she moves from frame left to frame right past the heads of stunned students in the foreground: " + MI + " seen in strict side view (her RIGHT side toward camera: gatling arm and drill leg nearest the camera), walking across the front of the classroom "
                 "toward the teacher's desk, gatling arm swaying, drill leg mid-step; students leaning away, eyes wide.",
                 [C('mikie'), C('classmates'), LO('classroom')]),
 's1-d24-calm2': (MORN + CLS + "LOW DRAMATIC TWO-SHOT from beside the chalkboard: " + MI + " in the near foreground with her BACK to the camera (face not visible), facing the class; seen from behind, her GATLING forearm is on frame RIGHT and her chrome hook on frame LEFT, the drill leg on frame RIGHT; " + TE + " beside her calmly gesturing, talking; beyond them the whole class of ordinary students staring (Mikie appears only ONCE, in the foreground; no other woman in sunglasses), "
                  "the windows' sun shafts across the room.", [C('teacher'), C('mikie'), LO('classroom')]),
 's1-d25-glasses-b': (MORN + CLS + "EXTREME CLOSE-UP of " + MI + "'s face from the nose up only, frontal: the round black sunglasses fill the frame; in each "
                      "dark lens a tiny reflection of the whole classroom of open-mouthed students; dignified calm; window light rim on her hair.",
                      [C('mikie'), LO('classroom')]),
 's1-d22c-backs': (MORN + CLS + "WIDE from the very back of the classroom: in the soft dark foreground the back of " + SO + "'s messy head, beyond the rows "
                   "of students' backs " + MI + " standing at the front by the teacher's desk facing the class, with " + TE + " standing beside her, golden sun shafts falling from the windows "
                   "between them. The moment his life changes.", [C('souta'), C('mikie'), LO('classroom')]),
}
from ac_common import queue, queue_board
DIRS = {'s1-d08-sit': 'back', 's1-d09-girl-k': 'windows', 's1-d13-yui-pov-c': 'windows', 's1-d11-teacher-in': 'front', 's1-d12-teacher': 'front',
        's1-d17-teacher-turn': 'front', 's1-d20-faces': 'back', 's1-d15-dream': 'back', 's1-d16-meh': 'windows', 's1-d12b-teacher-call': 'front',
        'p1-01-door-i': 'corridor', 's1-d21-doorway': 'corridor', 's1-d23-walk': 'front', 's1-d24-calm2': 'back', 's1-d22c-backs': 'front',
        's1-d05-doorhand': 'corridor', 's1-d06-peek': 'corridor'}
from ac_common import queue_geo
# MODE: geo (default, M-R510) | board (repaint the storyboard as is) | free (text only)
_m = os.environ.get('MODE', 'geo'); _o = os.environ.get('ONLY', '').split()
queue_geo(CUTS, DIRS, _o) if _m == 'geo' else queue_board(CUTS, _o) if _m == 'board' else queue(CUTS, _o)
