# MIKIE part, scenes 3 (seat) and 4 (lunch) as AC production stills. Plan: cutplan_p1_s34.md
import os
from ac_common import *
NOON = ("Lighting: bright midday, high white-gold sun through the windows, fresh green leaves outside reflecting soft green light, ")
CUTS = {
 'p1-03-teacher': (MORN + CLS + "MEDIUM SHOT from the window side, waist up: " + TE + " scratching his head, looking around the crowded classroom with a "
                   "troubled face, talking; rows of packed desks behind.", [C('teacher'), C('classmates'), LO('classroom')]),
 'p1-03-gap-g3': (MORN + CLS + "OVER-THE-SHOULDER from directly behind " + MI + " (her wavy black hair and navy blazer shoulder large in the near foreground, "
                  "face NOT visible): her chrome J-hook points across the room at the narrow gap between two desks by the window where " + SO + " and " + YU +
                  " sit, both looking back at her, frozen.", [C('mikie'), C('souta'), C('yui'), LO('classroom')]),
 'p1-03-deskdrop-f': (MORN + CLS + "HIGH ANGLE from above: " + MI + " slamming a school desk down with her gatling gauntlet into the tiny gap between "
                      "Souta's and Yui's desks; impact shockwave, dust and paper bursting up, the two students jolting in their seats. Comic power.",
                      [C('mikie'), C('souta'), C('yui'), LO('classroom')]),
 'p1-03-three': (MORN + CLS + "DRAMATIC LOW FRONTAL WIDE, desk height, symmetrical, from the front of the class: three desks jammed shoulder to shoulder: " + SO +
                 " (frame left) and " + YU + " (frame right, window side) squeezed rigid and pale, sneaking glances, and in the middle " + MI + " sitting perfectly "
                 "calm and upright, gatling arm resting on the desk; a warm reddish tint, sun shafts. A funny tableau.",
                 [C('souta'), C('mikie'), C('yui'), LO('classroom')]),
 'p1-03-sm-bust': (MORN + CLS + "TIGHT TWO-SHOT from Souta's corridor side, backlit by the windows: " + SO + " in profile NEAREST the camera, large in the foreground (he sits on the corridor side of her) staring stiffly ahead, sweating, and right next "
                   "to him, close behind, " + MI + "'s calm profile with the round black sunglasses.", [C('souta'), C('mikie'), LO('classroom')]),
 'p1-03-my-bust': (MORN + CLS + "TIGHT TWO-SHOT from the window side: " + YU + " in the foreground, eyes sliding sideways, frozen, and the back of " + MI +
                   "'s wavy black head and gatling shoulder right next to her.", [C('yui'), C('mikie'), LO('classroom')]),
 'p1-03-teacher-scold': (MORN + CLS + "OVER the blurred heads of students in the foreground: " + TE + " at the chalkboard pointing a piece of chalk straight "
                         "at the camera, frowning, talking.", [C('teacher'), C('classmates'), LO('classroom')]),
 'p1-03-souta-startled': (MORN + CLS + "CLOSE-UP: " + SO + " jolting upright in his seat, eyes wide, talking with an awkward apologetic grimace.",
                          [C('souta'), LO('classroom')]),
 'p1-04-pan': (NOON + CLS.replace('golden morning sun', 'midday sun') + "VERY WIDE EYE-LEVEL SHOT across the whole classroom at lunch break: groups of "
               "students eating bento boxes and chatting at pushed-together desks, laughing, phones out; at the window side " + MI + " sits eating "
               "alone with perfect posture, " + SO + " and " + YU + " beside her.", [C('classmates'), C('mikie'), C('souta'), C('yui'), LO('classroom')]),
 'p1-04-mayo-c2': (NOON + "EXTREME CLOSE-UP INSERT: a neat Japanese bento box on a school desk; from a small tank on Mikie's gunmetal gatling gauntlet a thick "
                   "white ribbon of mayonnaise squeezes out onto the rice in a spiral (no bottle, no brand, the tank is part of the gauntlet); glossy "
                   "highlights.", [C('mikie'), L + 'prop-gear.jpg']),
 'p1-04-soy-c1': (NOON + "EXTREME CLOSE-UP INSERT: from the second small tank on the gunmetal gatling gauntlet a jet of dark soy sauce splashes onto the bento, "
                  "droplets flying and sparkling in the sunlight, frozen mid-air.", [C('mikie'), L + 'prop-gear.jpg']),
 'p1-04-yui-stop': (NOON + CLS + "MEDIUM CLOSE-UP: " + YU + " chopsticks frozen halfway to her mouth, staring sideways at Mikie's bento with horrified "
                    "disbelief, lips pressed shut.", [C('yui'), LO('classroom')]),
 's4-09-boy': (NOON + "CLOSE-UP INSERT on a school desk: a smartphone lighting up with a notification, buzzing, next to a bento box; a boy's hand reaching for "
               "it; screen content not readable.", [LO('classroom')]),
 'p1-04-panic': (NOON + CLS + "MEDIUM SHOT from the corridor side, windows behind them: " + SO + " clutching his loud phone against his chest with both hands in panic, talking, blushing; behind him, "
                 "in soft focus at her desk, " + MI + " sitting and glancing at him sideways over her sunglasses-covered eyes (eyes not visible).",
                 [C('souta'), C('mikie'), LO('classroom')]),
 'p1-04-whisper': (NOON + CLS + "OVER Souta's slumped shoulder and back in the near foreground: several classmates in the front rows turn around, covering "
                   "their mouths, giggling and whispering to each other, glancing at him.", [C('classmates'), C('souta'), LO('classroom')]),
 'p1-04-haze-side-c': ("Lighting: the midday light turns cold and grey-blue around him. MEDIUM CLOSE-UP from the side: " + SO + " head bowed over his desk, "
                       "ashamed; above his head hangs a small heavy cloud of " + MIST + "; in the near blurred foreground " + MI + "'s profile with round "
                       "black sunglasses, watching him.", [C('souta'), C('mikie'), LO('classroom')]),
 'p1-04-leave': (NOON + CLS + "WIDE from behind: " + SO + " walking out of the classroom toward the open BACK door at the back of the corridor wall, shoulders hunched, small in the "
                 "frame; classmates eating, not looking.", [C('souta'), C('classmates'), LO('classroom')]),
 'p1-04-follow': (NOON + "WAIST-HEIGHT SHOT in the sunny school corridor (school location sheet), from behind: " + MI + " walking away after him, gatling "
                  "arm swinging, drill leg striding, white sneaker, long shadow; light shafts through the windows.", [C('mikie'), LO('school')]),
}
DIRS = {'p1-03-teacher': 'front', 'p1-03-gap-g3': 'back', 'p1-03-deskdrop-f': 'back', 'p1-03-three': 'back', 'p1-03-sm-bust': 'windows',
        'p1-03-my-bust': 'corridor', 'p1-03-teacher-scold': 'front', 'p1-03-souta-startled': 'back', 'p1-04-pan': 'back', 'p1-04-yui-stop': 'back',
        'p1-04-panic': 'windows', 'p1-04-whisper': 'front', 'p1-04-haze-side-c': 'corridor', 'p1-04-leave': 'back', 'p1-04-soy-c1': 'windows',
        'p1-04-mayo-c2': 'windows'}
from ac_common import queue_geo
_m = os.environ.get('MODE', 'geo'); _o = os.environ.get('ONLY', '').split()
queue_geo(CUTS, DIRS, _o) if _m == 'geo' else queue_board(CUTS, _o) if _m == 'board' else queue(CUTS, _o)
