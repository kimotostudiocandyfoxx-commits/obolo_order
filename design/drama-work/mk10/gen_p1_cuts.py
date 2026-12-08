import json
exec(open('/tmp/claude-0/-home-user-obolo-order/ac69fdb9-576b-5981-be84-46c5c21bbc54/scratchpad/mk6/gen_cuts67.py').read().split("items = []")[0])
q = json.load(open(Q)); ids = []
RN = [D + 'bg-rooftop-noon.jpg']; RF = [D + 'bg-rooftop-noon-fence.jpg']; CL = bg('class-front'); CB = bg('class-back')
SHOULDER = " MIKIE's shoulders are relaxed and naturally lowered, with a long elegant neck — never raised, shrugged, hunched or tense."
def add(id, prompt, refs):
    if 'MIKIE' in prompt.upper(): prompt = prompt + SHOULDER
    it = {"id": f"mikiemv/d/{id}", "model": "runware:400@4", "w": 1024, "h": 1024, "size": [1024, 1024], "always": False, "refs": refs[:4], "maxRefs": 4,
          "prompt": f"{STYLE} {prompt}{ONLY if 'MIKIE' in prompt else (' The chrome hook is the only unusual thing; any human hands are normal.' if 'hook' in prompt else NOGEAR)}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
FOG = "a thin wisp of dark grey smoky haze hovering over his head"
NOON = "bright noon sunlight, blue sky with white clouds, short crisp shadows"
# 4 classroom
add('p1-04-leave', f"MEDIUM SHOT in a classroom at lunch break: {S} alone, standing up from his desk with a tired face and a sigh, smartphone in one hand, {FOG}, turning toward the door. Background empty desks, soft daylight.", SO + CB)
add('p1-04-follow', f"MEDIUM SHOT from behind-side in the classroom: {M} walking toward the open classroom door with long strides, her drill foot lifted mid-step, looking ahead toward the corridor, the foreground empty.", MI + CL)
# 5 rooftop noon
add('p1-05-01-wide', f"WIDE ESTABLISHING SHOT of the empty school rooftop exactly as the reference, {NOON}; one small figure, {S}, sits alone on the low concrete base of the green fence on the far left, hunched over a smartphone, {FOG}.", SO + RN)
add('p1-05-02-door', f"MEDIUM SHOT: the dark door of the grey stairwell hut on the rooftop swings open and {M} steps out onto the rooftop in the doorway, sunlight hitting her, deadpan, the drill foot planted on the threshold.", MI + RN)
add('p1-05-03-souta-up', f"BUST-UP, head and shoulders filling the frame: {S} sitting by the rooftop fence, looking up and to the RIGHT with a surprised, wary face, smartphone lowered, the fence and blue sky behind him, {NOON}.", SO + RF)
add('p1-05-04-sit', f"MEDIUM SHOT: {M} dropping down to sit heavily on the low concrete base of the rooftop fence, the drill foot stretched out in front, a little dust puff, facing the camera, deadpan. Nobody else in the frame.", MI + RF)
add('p1-05-05-souta-talk', f"BUST-UP, head and shoulders filling the frame: {S} sitting by the rooftop fence, looking down at the smartphone in his hands while talking, uncertain and tired, {FOG}, {NOON}.", SO + RF)
add('p1-05-06-mikie-side', f"BUST-UP in PROFILE facing LEFT: {M} sitting by the rooftop fence, looking left (off-screen), calm and serious, sunglasses on, the blue sky and the town beyond the fence, {NOON}. Nobody else in the frame.", MIF + RF)
add('p1-05-07-souta-dream', f"CLOSE-UP: {S} sitting by the rooftop fence, eyes lifted to the sky, a small shy hopeful look while confessing, the haze over his head thinning, wind in his hair, {NOON}.", SO + RF)
add('p1-05-08-souta-down', f"CLOSE-UP: {S} sitting by the rooftop fence, head bowed, eyes on the ground, a bitter resigned half-smile, {FOG}, {NOON}.", SO + RF)
add('p1-05-09-curry', "OBJECT SHOT, imagination: a single plate of Japanese curry rice on a plain table in a soft white glowing void, steam rising, many thin glowing arrows from all sides pointing at the plate. No people, no hands.", [D + 'pr-bento.jpg'])
add('p1-05-10-ramen', "OBJECT SHOT, imagination: a steaming bowl of shoyu ramen with chashu, egg and green onion, chopsticks lifting noodles out of it, warm rebellious red-orange light, in a soft void. No faces, only the chopsticks and one hand holding them.", [D + 'pr-bento.jpg'])
add('p1-05-11-souta-grin', f"BUST-UP, head and shoulders filling the frame: {S} sitting by the rooftop fence, looking to the RIGHT, blinking, surprised, lips parted, the beginning of a small grin, {NOON}.", SO + RF)
add('p1-05-12-mikie-front', f"BUST-UP, head and shoulders filling the frame, FRONT VIEW: {M} sitting by the rooftop fence, facing the camera, sunglasses on, deadpan and cool, the green fence and blue sky behind, {NOON}. Nobody else in the frame.", MIF + RF)
add('p1-05-13b-eyes', f"CLOSE-UP, FRONT VIEW: {M} with her sunglasses REMOVED for the first time, her bare eyes visible: calm, warm, piercing dark eyes looking straight into the camera, the chrome hook holding the folded sunglasses down by her chin, {NOON}. Nobody else in the frame.", MIF + RF)
add('p1-05-13-glasses', f"CLOSE-UP: round black sunglasses being put onto the face of {S} by a chrome hook coming from the right edge of the frame; he blinks, surprised, {NOON}.", SO + [D + 'ch-mikie-gear.jpg'] + RF)
add('p1-05-14-city-fog', "POV THROUGH DARK ROUND SUNGLASSES (dark vignette, lens rim visible at the edges): the town seen from the school rooftop at noon, and above every roof, street and tiny person, thick black smoky fog writhing and flowing like a river, ominous. No close people.", RN)
add('p1-05-15-souta-shock', f"CLOSE-UP: {S} wearing round black sunglasses, mouth open in shock, leaning back from the fence, dark smoky reflections in the lenses, {NOON}.", SO + RF)
add('p1-05-16-envelope', f"CLOSE-UP object shot: a chrome hook pressing a silver envelope flat against the chest of a navy school blazer with a red tie; the boy's hand rising to take it. Faces out of frame.", [D + 'pr-envelope.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-souta.jpg'] + RF)
add('p1-05-17-leave', f"MEDIUM-WIDE SHOT FROM BEHIND: {M} walking away across the sunny rooftop toward the grey stairwell hut, the drill foot mid-step, her shadow short, {NOON}. Nobody else in the frame.", MI + RN)
# 6 cafe
add('p1-06-envelope', "CLOSE-UP object shot on a cafe table: a chrome hook placing a silver envelope on top of a closed sketch notebook, beside an iced drink, warm cafe light. No faces, no people other than the hook.", [D + 'pr-envelope.jpg', D + 'pr-notebook.jpg', D + 'ch-mikie-gear.jpg'] + bg('cafe'))
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids))
