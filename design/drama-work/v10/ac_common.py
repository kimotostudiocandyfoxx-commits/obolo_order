# Shared prompt pieces for AC production stills (scenes after the rooftop pilot).
import json
Q = '/home/user/obolo_order/design/mv-art-queue.json'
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

CM = L + 'cs-mikie.jpg'
SRX = [L + 'loc-city.jpg', L + 'loc-classroom.jpg']  # style refs without Mikie in them
NOMI = (' MIKIE IS NOT IN THIS SHOT: no woman with sunglasses, gatling arm, hook or drill leg anywhere; only the people described.')

def queue(cuts, only=()):
    q = json.load(open(Q)); ids = []
    for k, (p, refs) in cuts.items():
        if only and k not in only: continue
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": refs + (SR if CM in refs else SRX), "prompt": AC + p + ('' if CM in refs else NOMI) + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')

# M-R509: the approved storyboard frame (h/ or d/) is the composition authority. It goes in as the FIRST reference and the AC look is painted over it.
import os as _os
_B = '/home/user/obolo_order/design/mv-art/out/mikiemv/'
def board(name):
    for d in ('h/', 'd/'):
        if _os.path.exists(_B + d + name + '.jpg'): return 'design/mv-art/out/mikiemv/' + d + name + '.jpg'
    return None
REPAINT = ("REPAINT THE FIRST REFERENCE IMAGE (the approved storyboard frame) as a finished production still. Keep its composition EXACTLY: the same camera "
           "position, angle, lens and framing; the same people in the same places, the same poses, gestures and facing directions; the same layout of the set "
           "(where the blackboard, windows, doors, desks, walls, fence, furniture and props are, and which side of the frame they are on). Do not move, add, "
           "remove or mirror anything. Change only the rendering: ")
NOTES = (" Scene notes for lighting, mood, costume and gear details only (if any wording about camera or layout disagrees with the storyboard frame, "
         "follow the storyboard frame): ")
def queue_board(cuts, only=()):
    q = json.load(open(Q)); ids = []
    for k, (p, refs) in cuts.items():
        if only and k not in only: continue
        b = board(k); assert b, k
        mi = CM in refs
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [b] + refs + (SR if mi else SRX)[:1], "prompt": REPAINT + AC + NOTES + p + ('' if mi else NOMI) + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued (board-locked)')

# ---- SET BIBLE (M-R510): fixed geography taken from the approved storyboard frames. Every cut must agree with it, whatever the camera angle.
CLS_GEO = ("CLASSROOM GEOGRAPHY (must be correct): the green chalkboard and the teacher's wooden desk are on the FRONT wall; the tall WINDOWS (green leaves "
           "outside) run along the LEFT wall as seen by students facing the front; the sliding entrance DOOR is at the front end of the RIGHT (corridor) "
           "wall, next to the chalkboard; a second sliding DOOR is at the back end of the same RIGHT wall; the BACK wall has grey lockers and a cork bulletin board. All students sit facing the front. Souta's desk is in a "
           "middle row; YUI sits at the desk on his LEFT, by the windows; after Mikie arrives, her desk is jammed between them, so from the window the order is "
           "Yui - Mikie - Souta. Morning sun comes in through the windows (from the students' left). ")
def cam(direction):
    """Spell out which side everything lands on for a camera looking in `direction` (front / back / windows / corridor)."""
    return {
     'front': "Camera looks toward the FRONT: chalkboard ahead, windows on frame LEFT, corridor wall and door on frame RIGHT, students seen from behind. ",
     'back': "Camera looks toward the BACK (from near the chalkboard): lockers and bulletin board ahead, windows on frame RIGHT, corridor wall on frame LEFT, "
             "students seen from the front, facing camera. ",
     'windows': "Camera looks toward the WINDOWS (from the corridor side): windows ahead, chalkboard/front on frame RIGHT, back wall on frame LEFT, students "
                "seen in profile facing frame right. ",
     'corridor': "Camera looks toward the CORRIDOR WALL (from the window side): corridor wall ahead, chalkboard/front and the door on frame LEFT, back wall "
                 "on frame RIGHT, students seen in profile facing frame left. ",
    }[direction]

GEOREF = ("The FIRST reference image is the approved storyboard frame: use it to know WHO is in the shot, WHERE each person sits or stands and WHERE the set "
          "pieces are; keep all of that consistent. But re-stage the CAMERA as described below for a more dramatic, cinematic shot (wide lens, strong "
          "perspective, bold angle, depth and foreground framing). ")
def queue_geo(cuts, dirs, only=()):
    """M-R510: storyboard = continuity reference, camera re-staged for drama, set geography spelled out per camera direction."""
    q = json.load(open(Q)); ids = []
    for k, (p, refs) in cuts.items():
        if only and k not in only: continue
        b = board(k); assert b, k
        mi = CM in refs
        v = dirs.get(k, '')
        geo = (CLS_GEO + cam(v)) if v in ('front', 'back', 'windows', 'corridor') else v
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [b] + refs + (SR if mi else SRX), "prompt": AC + GEOREF + geo + p + ('' if mi else NOMI) + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued (geo)')

CAFE_GEO = ("CAFE GEOGRAPHY (must be correct): Yui's table is by the tall street windows. YUI sits on a high-backed TEAL velvet booth bench with her back "
            "against it; the big street WINDOWS run along her LEFT side; across the room behind the other chairs is the wooden counter with bottle shelves, "
            "an espresso machine and hanging pendant lamps. Directly behind Yui's booth, back to back, is the next booth where MIKIE first sits facing the "
            "other way. Later Mikie sits on a wooden chair ACROSS the table from Yui. The friends sit on wooden chairs across from Yui. Low late-afternoon "
            "sun streams in through the windows. ")
def cam_cafe(direction):
    return CAFE_GEO + {
     'yui': "Camera looks at YUI across the table: she faces camera with the teal booth behind her, the windows on frame RIGHT. ",
     'opp': "Camera looks from Yui's booth toward the seat opposite her: whoever sits there faces camera, the windows on frame LEFT, the counter and shelves behind her. ",
     'side': "Camera is inside looking along the table toward the windows: the windows fill the background, YUI on the booth at frame LEFT, the seat "
             "opposite her at frame RIGHT. ",
     'street': "Camera is OUTSIDE on the street looking in through the windows. ",
     'room': "Camera looks across the cafe from the counter side toward the windows and Yui's booth: windows on frame RIGHT, entrance glass door at frame LEFT. ",
    }[direction]

# M-R511 board repaint v2: no camera/layout wording at all (it fought the storyboard); only light + who-is-who costume notes.
CAST = ("People who may appear (match whoever is in the storyboard frame; do not add or remove anyone): " + MI + "; " + SO + "; " + YU + "; " + TE +
        "; ordinary classmates in navy blazers. ")
def light_of(p):
    for k in ('MORN', 'NOON', 'EVE', 'NITE', 'NIGHT'):
        v = globals().get(k)
        if isinstance(v, str) and p.startswith(v): return v
    if not p.startswith('Lighting'): return ''
    cut = min([i for i in (p.find('Setting'), p.find('. ')) if i > 0] or [len(p)])
    return p[:cut].rstrip(', ') + '. '
# M-R512: jaw-dropping impact through light, air and effects only (no camera/layout words, so the composition stays locked).
IMPACT = ("Make it jaw-dropping through LIGHT and ATMOSPHERE only, without moving anything: strong dramatic backlight and sharp rim light, visible light "
          "shafts, high contrast between deep shadows and glowing highlights, floating dust and light particles, depth haze, gleaming metal reflections. ")
def queue_board2(cuts, only=(), extra=None):
    extra = extra or {}
    q = json.load(open(Q)); ids = []
    for k, (p, refs) in cuts.items():
        if only and k not in only: continue
        b = board(k); assert b, k
        chars = [L + 'cs-' + c + '.jpg' for c in ('mikie', 'souta', 'yui', 'teacher')]
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
              "refs": [b] + chars + SR[:1],
              "prompt": REPAINT + AC + IMPACT + light_of(p) + CAST + extra.get(k, '') + END}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued (board v2)')
