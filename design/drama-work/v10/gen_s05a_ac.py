# MIKIE part, rooftop first half (before the glasses come off) as AC production stills. Plan: cutplan_p1_s05a.md
import os
from ac_common import *
SET = ("Lighting: midday, sun high behind the characters giving strong warm backlight, volumetric light shafts and dust. Setting: a Japanese school rooftop: "
       "green chain-link fence, concrete ledge, a small grey stair hut with a steel door, a sprawling town and soft blue mountains beyond, deep blue sky with "
       "towering white clouds. ")
IMG = ("Lighting: warm dreamy imaginary vignette, soft glowing edges like a memory or daydream. ")
CUTS = {
 'p1-05-01-wide': (SET + "EXTREME WIDE HIGH ANGLE: the whole rooftop small under an enormous sky of towering clouds, the town spread below; " + SO + " a tiny "
                   "lone figure sitting by the fence.", [C('souta')]),
 'p1-05-01b-listen': (SET + "MEDIUM SHOT, three-quarter: " + SO + " sitting on the concrete ledge leaning against the fence, eyes closed, earphones in, "
                      "listening to his own song with a soft private smile, phone in hand; wind in his hair, the town below.", [C('souta')]),
 'p1-05-02-door': (SET + "OVER Souta's shoulder in the soft foreground: across the rooftop the grey steel door of the stair hut bursts open and in the "
                   "blazing backlight stands the dark silhouette of " + MI + ".", [C('souta'), C('mikie')]),
 'p1-05-12-mikie-front-f': (SET + "MEDIUM SHOT from waist up, low three-quarter angle: " + MI + " standing, looking down at him, calm and dignified, "
                            "lips closed; the sky and clouds reflected in her round black sunglasses; wind lifting her hair; sun flare behind her.", [C('mikie')]),
 'p1-05-r07-souta-side': (SET + "CLOSE-UP PROFILE: " + SO + " scratching the back of his head with an embarrassed little smile, talking; sky behind.",
                          [C('souta')]),
 'p1-05-04-sit-f': (SET + "WIDE STRICT SIDE VIEW along the ledge: " + MI + " dropping down heavily to sit right beside " + SO + " on the concrete ledge, "
                    "a puff of dust, her gatling arm thudding down; he jolts sideways in surprise; the town and clouds behind them.",
                    [C('mikie'), C('souta')]),
 'p1-05-05-souta-talk': (SET + "CLOSE-UP, three-quarter front: " + SO + " looking down at his hands, talking quietly, uncertain, a little lost; backlit hair.",
                         [C('souta')]),
 'p1-05-06-mikie-side-f': (SET + "MEDIUM CLOSE-UP STRICT PROFILE: " + MI + " sitting, looking far out over the town, lips closed, round black sunglasses "
                           "glinting, wind in her hair; out-of-focus clouds.", [C('mikie')]),
 'p1-05-11-souta-grin': (SET + "MEDIUM CLOSE-UP: " + SO + " with a wry crooked grin, eyebrows raised, conceding, talking.", [C('souta')]),
 'p1-05-r10-sky': (SET + "HUGE SKY SHOT, camera low behind them: at the very bottom of the frame the tiny backs of the two sitting on the ledge (the boy and "
                   "the woman with the gatling arm), and above them an immense sky of luminous towering clouds filling nearly the whole frame.",
                   [C('mikie'), C('souta')]),
 'p1-05-07-souta-dream': (SET + "CLOSE-UP, frontal: " + SO + " looking up, talking shyly, a hidden dream lighting up his eyes for the first time; warm "
                          "sun on his face, wind.", [C('souta')]),
 'p1-05-08-souta-down': (SET + "HIGH ANGLE MEDIUM SHOT: " + SO + " hugging his knees on the ledge, head bowed, talking glumly; his shadow small on the "
                         "concrete.", [C('souta')]),
 'p1-05-09-curry': (IMG + "CLOSE-UP of a plate of steaming Japanese curry rice, glossy and appetizing, floating in a warm glowing void, like an idea.", []),
 'p1-05-09b-fortune': (IMG + "A mysterious fortune teller's table with a velvet cloth; in the glowing crystal ball floats a tiny plate of curry rice; "
                       "only the fortune teller's ringed hands are visible.", []),
 'p1-05-09c-data': (IMG + "A wall of glowing holographic screens and charts in a dark room, every screen showing the same image of curry rice; no text.", []),
 'p1-05-09d-world': (IMG + "The Earth seen from space; from every continent beams of light converge on one tiny point in Japan, each beam carrying a "
                     "tiny glowing plate of curry rice. Comic and grand.", []),
 'p1-05-10-ramen': (SET + "CLOSE-UP, slightly low angle: " + SO + " with a deadpan, stubborn, sulky face, talking back, one eyebrow cocked.",
                    [C('souta')]),
 'p1-05-r09-point-b': (SET + "OVER " + "Mikie's shoulder (her wavy black hair and navy blazer large and dark in the foreground, face not visible): her "
                       "chrome J-hook points sharply at " + SO + ", the sharp focus on the gleaming hook tip, the boy slightly soft, blinking in surprise.",
                       [C('mikie'), C('souta')]),
}
(queue_board if os.environ.get('FREE') is None else queue)(CUTS, os.environ.get('ONLY', '').split())
