# MIKIE part, scenes 6 (cafe), 7 (night comms), 8 (each with the envelope) as AC production stills. Plan: cutplan_p1_s678.md
import os
from ac_common import *
EVE = ("Lighting: after school, late afternoon, low amber-gold western sun pouring through big cafe windows, long warm light shafts, soft dust. ")
CAFE = ("Setting: a cozy modern cafe (from the cafe location sheet): wooden tables, teal velvet booths with high backs, hanging plants, big windows. ")
NITE = ("Lighting: night, deep blue room lit by a warm orange lamp, city lights outside. ")
FA = "FRIEND A (from her model sheet: cheerful girl with a short black bob, school uniform with knee-length skirt)"
FB = "FRIEND B (from her model sheet: cool girl with long straight brown hair, school uniform with knee-length skirt)"
DRINK = "a tall trendy pastel drink with a straw"
SB = "Yui's sketchbook"
CF = [LO('cafe')]
CUTS = {
 'c6-00-exterior': (EVE + "EXTERIOR WIDE, street level: the cafe's big glass front glowing in the low sun, reflections of the street on the glass; through "
                    "the window three schoolgirls at a window table.", [C('yui'), C('friend-a'), C('friend-b')] + CF),
 'c6-3girls': (EVE + CAFE + "HIGH ANGLE MEDIUM-WIDE: " + YU + ", " + FA + " and " + FB + " at a window table, each with " + DRINK + ", phones on the table.",
               [C('yui'), C('friend-a'), C('friend-b')] + CF),
 's7-03-friendA-b': (EVE + CAFE + "CLOSE-UP: " + FA + ", sitting on a wooden CHAIR across the table from Yui (NOT on the teal booth; behind her the counter and bottle shelves), holding up " + DRINK + " toward camera, bubbly, talking excitedly.", [C('friend-a')] + CF),
 'p1-06-wince': (EVE + CAFE + "CLOSE-UP: " + YU + " sipping through the straw, her face twisting for a split second at the sour taste.", [C('yui')] + CF),
 'p1-06-oishii-w': (EVE + CAFE + "MEDIUM SHOT across the table: " + YU + " forcing a bright smile, talking, holding the drink; the two friends' shoulders "
                    "soft in the foreground.", [C('yui'), C('friend-a'), C('friend-b')] + CF),
 'p1-06-feed-f': (EVE + CAFE + "OVER THE PHONE: in the foreground " + FB + "'s hand holding out a phone (screen shows only a colourful hand-drawn picture, "
                  "no text), talking; " + YU + " alone on her teal booth and " + FA + " on a wooden chair across the table, both leaning in to look (the two friends sit on chairs opposite Yui).", [C('friend-b'), C('yui'), C('friend-a')] + CF),
 'p1-06-friendA-laugh': (EVE + CAFE + "MEDIUM CLOSE-UP: " + FA + ", sitting on a wooden CHAIR across from Yui (NOT on the booth; counter and shelves behind her), laughing with a hand over her mouth, a little mean, talking.", [C('friend-a')] + CF),
 'p1-06-yui-forced': (EVE + CAFE + "SIDE PROFILE CLOSE-UP: " + YU + " laughing along a beat too late, talking, her eyes not laughing.", [C('yui')] + CF),
 'c6-leave-g': (EVE + CAFE + "MEDIUM-WIDE: " + FA + " and " + FB + " standing up with their bags, waving, talking; " + YU + " still sitting, waving back.",
                [C('friend-a'), C('friend-b'), C('yui')] + CF),
 'c6-yui-alone': (EVE + CAFE + "WIDE: " + YU + " alone at the window table, small in the frame, her smile fading, two empty chairs; long amber shafts.",
                  [C('yui')] + CF),
 's7-22-drink': (EVE + "EXTREME CLOSE-UP INSERT: " + DRINK + " on the wooden table, almost untouched, condensation drops glowing in the sun.", CF),
 'c6-yui-sketch': (EVE + CAFE + "MEDIUM CLOSE-UP: " + YU + " pulling a worn sketchbook out of her bag, glancing around.", [C('yui')] + CF),
 's7-12-drawface': (EVE + CAFE + "CLOSE-UP: " + YU + " drawing with a pencil, completely absorbed, eyes alive and shining, a small happy smile.",
                    [C('yui')] + CF),
 'p1-06-monster-g': (EVE + "TOP-DOWN INSERT of an open sketchbook page: a lively pencil-and-marker drawing of a funny little DRINK MONSTER (a pastel cup "
                     "with a straw, arms and a hilariously sour puckered face); her pencil at the edge; warm sunlight across the paper. No text.", []),
 'c6-mikie-back2': (EVE + CAFE + "BACK-TO-BACK BOOTHS: " + YU + " facing camera on her booth, sketching, and directly behind her, over the high "
                    "booth back, the back of " + MI + "'s wavy black head (she sits in the next booth facing the other way, face NOT visible); the two "
                    "sit back to back; amber light.", [C('yui'), C('mikie')] + CF),
 'c6-mikie-turn': (EVE + CAFE + "MEDIUM CLOSE-UP over the booth back: " + MI + " slowly turning her head over her shoulder toward camera, round black "
                   "sunglasses catching the sun, lips closed.", [C('mikie')] + CF),
 'c6-r08-mikie-backcu': (EVE + CAFE + "OVER " + "Yui's shoulder (her brown ponytail large and soft in the near foreground): " + MI + " turned around "
                         "over the high booth back behind her, gatling arm and chrome hook resting on the booth top, round black sunglasses, lips closed.", [C('mikie'), C('yui')] + CF),
 'c6-r06-yui-cup': (EVE + CAFE + "CLOSE-UP: " + YU + " holding the drink with both hands, looking down at it, talking defensively, sulky.", [C('yui')] + CF),
 'c6-sit-side': (EVE + CAFE + "STRICT SIDE VIEW of the window table: " + MI + " sitting down in the seat opposite " + YU + ", her gatling gauntlet resting "
                 "on the table; Yui leaning back, wary; window light between them.", [C('mikie'), C('yui')] + CF),
 's7-24-mikiefront': (EVE + CAFE + "OVER " + "Yui's shoulder (blurred ponytail and shoulder in the near foreground, covering the lower half of Mikie's face so her mouth is NOT visible): " + MI + " sitting opposite on a wooden CHAIR (no booth behind her; the counter and shelves behind her), pushing the drink toward "
                      "her with the curve of her chrome J-hook; strong backlight from the window puts Mikie's lower face in shadow; sunglasses glint.",
                      [C('yui'), C('mikie')] + CF),
 's7-27-soften': (EVE + CAFE + "CLOSE-UP: " + YU + " thinking, then her face softening into an honest little smile, talking.", [C('yui')] + CF),
 's7-26-lenses': (EVE + CAFE + "EXTREME CLOSE-UP of " + MI + "'s round black sunglasses, the frame cropped from the tip of her nose up to her eyebrows (her mouth and chin are OUT of frame): in each dark lens a tiny reflection of Yui "
                  "across the table.", [C('mikie'), C('yui')] + CF),
 'c6-r01-ots-yui': (EVE + CAFE + "OVER " + "Mikie's shoulder (navy blazer and wavy hair dark in the foreground, face not visible): " + YU + " across the "
                    "table, listening, eyes widening slightly.", [C('mikie'), C('yui')] + CF),
 'c6-r02-two-window': (EVE + "FROM OUTSIDE ON THE STREET, looking in through the big cafe window with golden street reflections, " + MI + " and " + YU + " facing each other "
                       "at the window table, Mikie in profile; the scene framed like a painting.", [C('mikie'), C('yui')] + CF),
 'p1-06-here': (EVE + CAFE + "CLOSE-UP: " + YU + " hugging her sketchbook to her chest, talking shyly, eyes lowered, then lifting.", [C('yui')] + CF),
 'c6-r04-low-drink': (EVE + CAFE + "TABLE-LEVEL CAMERA: the pastel drink sharp in the foreground; beyond it " + YU + " on her teal booth at frame LEFT and " + MI + " on a wooden chair at frame RIGHT (sunglasses, profile), both soft.", [C('mikie'), C('yui')] + CF),
 'c6-r09-mikie-med-side': (EVE + CAFE + "MEDIUM SHOT STRICT PROFILE: " + MI + " sitting at the table, looking at Yui, lips closed, calm; sunglasses; "
                           "window light rimming her hair.", [C('mikie')] + CF),
 'c6-yui-listen': (EVE + CAFE + "MEDIUM CLOSE-UP: " + YU + " listening intently, her hand resting on the open sketchbook, light coming back into her face.",
                   [C('yui')] + CF),
 'p1-06-hook-point-b': (EVE + "CLOSE INSERT: the tip of Mikie's chrome J-hook (gunmetal cuff, navy sleeve) gently pointing at the drink-monster drawing in "
                        "the open sketchbook; sun glint on chrome. No text.", [C('mikie')] + CF),
 'p1-06-yui-laugh-b': (EVE + CAFE + "MEDIUM CLOSE-UP: " + YU + " bursting into a real surprised laugh, talking, eyes bright.", [C('yui')] + CF),
 'c6-r05-lens-reflect': (EVE + CAFE + "EXTREME CLOSE-UP INSERT of one round black sunglass lens filling the frame: reflected in it, Yui laughing at the "
                         "table in the golden window light.", [C('mikie'), C('yui')] + CF),
 'c6-r03-mikie-profile': (EVE + CAFE + "CLOSE-UP STRICT PROFILE: " + MI + " gazing out of the window, lips closed, the low sun flaring behind her "
                          "sunglasses; warm and mysterious.", [C('mikie')] + CF),
 'c6-r07-ots-mikie': (EVE + CAFE + "OVER " + "Mikie's shoulder from the other side (dark wavy hair in the near foreground, face not visible): " + YU +
                      " tilting her head, puzzled, talking.", [C('mikie'), C('yui')] + CF),
 'p1-06-envelope': (EVE + "CLOSE INSERT: Mikie's chrome J-hook laying a large plain SILVER ENVELOPE with a red wax seal (no writing) on top of the open "
                    "sketchbook; the envelope gleams in the sun.", [C('mikie'), L + 'prop-envelope.jpg'] + CF),
 'c6-mikie-exit': (EVE + CAFE + "WIDE from behind Yui's table: " + MI + " seen FROM BEHIND (so her gatling is on frame RIGHT, hook on frame LEFT) walking out through the glass door into the blazing low sun, "
                   "gatling on her right side, hook on her left, drill leg; the door swinging; Yui small in the foreground.", [C('mikie'), C('yui')] + CF),
 'p1-06-mazu': (EVE + CAFE + "CLOSE-UP: " + YU + " taking another sip and scrunching her face, sticking her tongue out a little, talking, then half-smiling.",
                [C('yui')] + CF),
 'c6-yui-resolve': (EVE + CAFE + "HIGH ANGLE from above the table: " + YU + " opening her sketchbook wide with both hands, the silver envelope beside it, a "
                    "small determined smile; the golden light pooling on the pages.", [C('yui'), L + 'prop-envelope.jpg'] + CF),
 's8-10-mikie': (NITE + "WIDE, from behind: " + MI + " standing at the big window of her home workshop (from the location sheet), seen FROM BEHIND, "
                 "looking out over the night city; gatling on her right side, hook on her left.", [C('mikie'), LO('mikie-home')]),
 's8-09-earpiece': (NITE + "EXTREME CLOSE-UP INSERT: a small black earpiece in a woman's ear under wavy black hair, its tiny light glowing; city bokeh "
                    "behind; only the ear and hair, no face.", [C('mikie'), LO('mikie-home')]),
 's8-12-mikieclose': (NITE + "REFLECTION SHOT: the night window glass, in which " + MI + "'s face with round black sunglasses is faintly reflected over "
                      "the city lights, lips closed, calm.", [C('mikie'), LO('mikie-home')]),
 'p1-08-yui-desk': (NITE.replace('deep blue room', 'cozy bedroom') + "MEDIUM SHOT: " + YU + " (in a soft home cardigan) at her desk in her bedroom (from "
                    "the location sheet), holding the silver envelope with the red wax seal in both hands, staring at it under the warm desk lamp.",
                    [C('yui'), LO('yui-room'), L + 'prop-envelope.jpg']),
 'p1-08-bed': (NITE + "HIGH ANGLE: " + SO + " lying on his bed in his blue night bedroom (from the location sheet), holding the silver envelope above his "
               "face, staring at it.", [C('souta'), LO('souta-room'), L + 'prop-envelope.jpg']),
 'p1-08-yui-tv': ("Lighting: night, the room lit mostly by the flickering colourful glow of a TV. MEDIUM SHOT from beside the TV: " + YU + " in her bedroom "
                  "pointing a remote control, her face lit up by the screen; the silver envelope on the desk behind her.",
                  [C('yui'), LO('yui-room'), L + 'prop-envelope.jpg']),
}
D = {'c6-00-exterior': 'street', 'c6-3girls': 'yui', 's7-03-friendA-b': 'opp', 'p1-06-wince': 'yui', 'p1-06-oishii-w': 'yui', 'p1-06-feed-f': 'yui',
     'p1-06-friendA-laugh': 'opp', 'p1-06-yui-forced': 'side', 'c6-leave-g': 'yui', 'c6-yui-alone': 'yui', 'c6-yui-sketch': 'yui', 's7-12-drawface': 'side',
     'c6-mikie-back2': 'yui', 'c6-mikie-turn': 'yui', 'c6-r06-yui-cup': 'yui', 'c6-sit-side': 'side', 's7-24-mikiefront': 'opp', 's7-27-soften': 'yui',
     'c6-r01-ots-yui': 'yui', 'c6-r02-two-window': 'street', 'p1-06-here': 'yui', 'c6-r04-low-drink': 'side', 'c6-r09-mikie-med-side': 'side',
     'c6-yui-listen': 'yui', 'p1-06-yui-laugh-b': 'yui', 'c6-r03-mikie-profile': 'side', 'c6-r07-ots-mikie': 'yui', 'c6-mikie-exit': 'room',
     'p1-06-mazu': 'yui'}
DIRS = {k: cam_cafe(v) for k, v in D.items()}
from ac_common import queue_geo
_m = os.environ.get('MODE', 'geo'); _o = os.environ.get('ONLY', '').split()
queue_geo(CUTS, DIRS, _o) if _m == 'geo' else queue_board(CUTS, _o) if _m == 'board' else queue(CUTS, _o)
