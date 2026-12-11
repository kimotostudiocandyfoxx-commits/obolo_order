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
 'p1-06-feed-f': (EVE + "TIGHT INSERT, only two things in frame: in the sharp foreground a girl's hand (navy blazer sleeve) holding out a phone whose "
                  "screen shows only a colourful hand-drawn picture (no text); behind it, soft, " + YU + "'s face leaning in to look, a polite smile; "
                  "warm cafe bokeh. Nobody else in frame.", [C('yui')] + CF),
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
 's7-24-mikiefront': (EVE + "TIGHT TABLE-TOP INSERT, no faces in frame: across the wooden table Mikie's chrome J-hook (gunmetal cuff, navy "
                      "sleeve) slowly slides the tall pastel drink toward camera; at the far edge her gunmetal gatling gauntlet rests on the table; "
                      "golden window light and long shadows on the wood.", [C('mikie')] + CF),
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
