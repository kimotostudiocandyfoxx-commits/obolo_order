# M-R520 MISAKO part, audition studio redesign: fewer flat front-on cuts. Every cut is built on the new location sheets
# (look/loc-audition-hall, loc-audition-backstage) and character sheets, with diagonal judge shots that keep the other judges in the
# background, over-the-shoulder shots, far wides of the studio, high and low angles. New cuts are named p2-x-<beat>.
# Usage: python3 gen_r520.py [name ...]   (queues all when no names; does not run anything on import)
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_board2_any import AC, END, STYLE
Q = '/home/user/obolo_order/design/mv-art-queue.json'
O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'
HALL, BACK = L + 'loc-audition-hall.jpg', L + 'loc-audition-backstage.jpg'
CS = {k: L + f'cs-{k}.jpg' for k in ('misako', 'judge-a', 'judge-b', 'judge-c', 'rina', 'no5', 'contestants')}
WHO = {
 'misako': "MISAKO (her sheet): an elegant 98-year-old Japanese woman, black hair in a high bun with a few grey strands, black cat-eye sunglasses, a long burgundy wool coat, black sweater, long multi-strand pearl necklaces, a small gold brooch, black trousers, black heeled ankle boots; calm, dignified, never exaggerated.",
 'judge-a': "JUDGE A (his sheet): a stern older man with swept-back white hair, tinted brown sunglasses, black suit over a black shirt, gold watch.",
 'judge-b': "JUDGE B (his sheet): black cap worn backwards, round black glasses, short beard, black jacket over a white T-shirt.",
 'judge-c': "HOST C (his sheet): neat black hair, navy suit, yellow tie, white pocket square, a handheld microphone and small white cue cards (blank).",
 'rina': "RINA (her sheet): a young woman with brown hair in a high ponytail, grey zip hoodie over a white top, black cargo trousers, white sneakers, a white contestant badge on a lanyard (blank).",
 'no5': "NO.19 (his sheet): a young male idol trainee with silver hair, black sleeveless top, black trousers.",
 'contestants': "Other contestants (their sheet): young trainees in casual dance wear with blank white badges.",
}
SET = ("Location: the audition studio of the location sheet (first reference): a CLOSED TV studio with NO audience at all (only empty dark seating far back), "
       "a round glossy black stage with a soft spotlight circle, tall LED panels glowing deep blue, violet and magenta in painterly abstract patterns (no letters), "
       "a lighting truss with beams cutting through haze, two camera cranes; the long dark judges' desk with three brown leather chairs, small brass desk lamps "
       "with warm light, gooseneck microphones and blank score sheets, facing the stage. Seen FROM THE STAGE, Judge B sits on the left, Judge A in the middle "
       "and Host C on the right. ")
WINGS = ("Location: the dark stage wing at the side of the same studio (second reference: backstage): black flight cases, cables, a curtain edge, folding "
         "chairs where waiting contestants sit; the bright stage and LED glow spill in from one side. No audience. ")
EXT = ("Location: the glass audition building of the second reference (its glass entrance, stone steps, planters and small trees, wet stone plaza) at night, "
       "deep blue sky, warm golden light pouring out of the glass, city towers with lit windows and magenta and cyan neon around (no readable letters). ")
DESK = ("The ONLY people at the judges' desk are the three judges: JUDGE B (backwards black cap), JUDGE A (white hair) and HOST C (short neat black hair, navy suit); nobody with long hair sits there. ")
LOOK = ("Big-screen anime feature drama: bold cinematic composition with real depth (foreground, middle ground, background), a clear camera idea, strong "
        "light: volumetric beams in haze, rim light, glossy floor reflections, deep shadows. ")
SHOTS = {
 # 10 Rina's turn
 'p2-x-00-exterior': (EXT, [], "A sweeping high crane shot looking down at the glass audition building and its wet plaza: a short queue of young contestants with "
     "badges waits on the steps, tiny figures, the glass tower glowing gold against the blue night."),
 'p2-x-10-01-wide': (SET, ['rina'], "An extreme wide from the very back of the dark studio, behind and above the judges' desk: the three judges are seen from "
     "behind against the lamps in the foreground (from behind: B's backwards cap on the right, A's white hair in the middle, C's short black hair on the left), and far away on the glowing stage RINA sings into a handheld microphone in the spotlight, small, "
     "LED panels blazing behind her."),
 'p2-x-10-03-dance': (SET, ['rina', 'judge-a', 'judge-b', 'judge-c'], "From the side of the stage at floor level: RINA in mid dance move in the foreground "
     "right, her ponytail flying, and across the glossy floor the judges' desk with its three lamps sits small in the background left."),
 'p2-x-10-05-judgeb': (SET, ['judge-b', 'judge-a'], "A diagonal three-quarter shot of JUDGE B speaking warmly with open hands, seated at the desk, framed from "
     "the front-left; JUDGE A sits beside him in soft focus in the background, arms crossed; the desk lamp lights B's face, the stage glow rims them."),
 'p2-x-10-06-rina': (SET, ['rina', 'judge-a'], "Over the shoulder of JUDGE A from behind the judges' desk (his white hair, shoulder and the desk lamp blurred "
     "in the foreground left): RINA stands on the stage in the middle distance, hands pressed together in thanks, beaming, in the spotlight."),
 'p2-x-10-07-judgea': (SET, ['judge-a', 'judge-c'], "A diagonal three-quarter shot of JUDGE A from the front-right, arms crossed, a small approving nod; "
     "HOST C sits further along the desk in soft focus behind him, the lamps glowing in a row that recedes."),
 'p2-x-10-08-judgec': (SET, ['judge-c', 'judge-a', 'judge-b'], "HOST C at the end of the judges' desk, seen three-quarter from the front-left, microphone "
     "raised, friendly; along the desk behind him JUDGE A and JUDGE B sit in soft focus under their lamps."),
 'p2-x-10-09-bow': (SET, ['rina'], "A high angle from the lighting truss straight down at the glossy stage: RINA bows deeply in the middle of the spotlight "
     "circle, her shadow and reflection around her, light beams falling past the camera."),
 # 11 waiting
 'p2-x-11-02-no5': (SET, ['no5'], "A dramatic low angle from the stage floor: NO.19 in a powerful dance move against the blazing LED wall, light beams and "
     "haze behind him, the judges' desk lamps tiny in the far background."),
 'p2-x-11-01-wait': (WINGS, ['rina', 'contestants', 'no5'], "A side view along a row of folding chairs in the dark stage wing: waiting contestants sit in "
     "a line receding into the dark; RINA sits in the near middle, tense, NO.19 further down the row; bright stage light spills in from the right."),
 'p2-x-11-03-glance': (WINGS, ['rina', 'no5'], "Over RINA's shoulder in the dark wing: she glances sideways at NO.19, who sits a few chairs away, calm and "
     "confident, lit by the stage spill; Rina's ponytail and badge are sharp in the foreground."),
 'p2-x-11-04-call': (SET, ['judge-c', 'judge-a'], "Over the shoulder of HOST C from behind (his navy suit and the microphone in his raised hand in the "
     "foreground): he calls toward the big studio door at the far side of the dark stage; JUDGE A in soft focus at the edge."),
 # 12 MISAKO enters
 'p2-x-12-01-walk': (SET, ['misako', 'judge-a', 'judge-b', 'judge-c'], "A low tracking side shot: MISAKO walks across the glossy stage floor from left "
     "to right, coat swinging, perfectly calm, her reflection under her; in the background the three judges at their lamp-lit desk stare at her."),
 'p2-x-12-03-host': (SET, ['judge-c', 'misako'], "HOST C in the foreground, three-quarter from the front-right, stammering with the microphone, a bead of "
     "sweat, cue cards slipping; far behind him MISAKO stands small and still in the spotlight on the stage."),
 'p2-x-12-04-name': (SET, ['misako'], "A low-angle medium shot of MISAKO on the stage, standing tall with her hands in her coat pockets, chin slightly raised, "
     "the spotlight from straight above making a halo in the haze, the LED wall blazing violet and magenta behind her."),
 'p2-x-12-05-row': (SET, ['judge-a', 'judge-b', 'judge-c', 'misako'], "From the side end of the judges' desk, looking along it: the three judges in a row "
     "in profile, leaning forward in disbelief, lamps lighting their faces; across the dark gap MISAKO stands small on the glowing stage at the far left."),
 # 13 the music
 'p2-x-13-01-still': (SET, ['misako', 'judge-a', 'judge-b', 'judge-c'], "An enormous wide from high in the back of the empty dark seating: the whole "
     "studio, the truss full of beams, the LED walls, the tiny judges' desk with its three lamps, and MISAKO a small still figure in the spotlight on the "
     "stage; music seems to fill the haze."),
 'p2-x-13-02-angry': (SET, ['judge-a', 'judge-b'], "A low dramatic angle at desk level: JUDGE A half rises, one hand slapping the desk, pointing at the stage "
     "and shouting, the desk lamp rattling, score sheets lifting; JUDGE B flinches beside him in soft focus."),
 'p2-x-13-03-nolyrics': (SET, ['misako', 'judge-a'], "Over the shoulder of JUDGE A (his white hair and black shoulder blurred in the foreground right; JUDGE B's backwards cap at the "
     "far left edge): MISAKO stands on the stage in the middle distance, perfectly calm, looking straight back at him."),
 'p2-x-13-04-judgeb': (SET, ['judge-b', 'judge-a', 'judge-c'], "JUDGE B three-quarter from the front-right, fingers at his round glasses, thinking; JUDGE A "
     "and HOST C behind him along the desk in soft focus, the lamps glowing."),
 'p2-x-13-05-nodance': (SET, ['misako'], "MISAKO in side profile on the stage, a medium-wide shot from stage right: she stands still, hands in her coat "
     "pockets, the LED wall burning violet behind her and a single beam slicing down past her."),
 'p2-x-13-06-judgec': (SET, ['misako', 'judge-c', 'judge-a', 'judge-b'], "Over MISAKO's shoulder from behind on the stage (her bun and burgundy coat blurred "
     "in the foreground left): looking down at the judges' desk, HOST C at the right is lost for words, JUDGE A and JUDGE B beside him."),
 'p2-x-13-09-shh': (SET, ['misako'], "A close three-quarter shot of MISAKO with one finger raised to her lips, her cat-eye sunglasses reflecting the stage beams, "
     "the LED glow and haze behind her."),
 'p2-x-16-01-host': (SET, ['judge-c', 'judge-a', 'judge-b'], "Along the judges' desk from HOST C's end: C half stands in the foreground, microphone in hand, "
     "staring at the stage; JUDGE A and JUDGE B in a row beyond him, all frozen; the lamps and the stage glow light them."),
 'p2-x-15-01-genre': (SET, ['misako'], "A very low hero angle from the stage floor: MISAKO stands tall, coat lifting in a gust of air from the sound, the spotlight "
     "and a fan of beams bursting behind her, the LED wall blazing; the triumphant moment."),
 # 14-16 the speech
 'p2-x-14-10-rant': (SET, ['judge-a', 'judge-b', 'judge-c'], "From the stage looking at the desk at a low angle: JUDGE A stands behind the desk ranting, "
     "both fists on it, leaning forward; JUDGE B and HOST C sit beside him, uneasy; the lamps light him from below."),
 'p2-x-14-04-profile': (SET, ['misako'], "A side tracking shot: MISAKO walks slowly along the front edge of the stage, profile, looking toward the judges out of "
     "frame, LED panels and beams behind her, her reflection on the glossy floor."),
 'p2-x-14-11-judgeb': (SET, ['judge-b', 'judge-a'], "JUDGE B three-quarter from the front-left, leaning in and pleading with open hands; JUDGE A behind him in soft "
     "focus, still angry."),
 'p2-x-15-02-silent': (SET, ['misako', 'judge-a', 'judge-b', 'judge-c'], "A high angle from above and behind MISAKO on the stage: past her shoulder and bun "
     "we look down at the three judges at their desk, speechless, the lamps making three warm pools on the dark desk."),
 'p2-x-r07-slam': (SET, ['judge-a', 'judge-b'], "An extreme low angle at the desk surface: JUDGE A's fist slams down in the foreground, score sheets flying, "
     "the lamp jolting; above it his furious face, JUDGE B leaning away behind him."),
 'p2-x-15-05-dream': (SET, ['misako'], "MISAKO in a medium three-quarter shot from stage right, speaking with quiet conviction, one hand slightly raised, the "
     "spotlight making a halo in the haze, the LED wall glowing deep blue and violet."),
 'p2-x-r08-host': (SET, ['judge-c', 'judge-a', 'judge-b', 'misako'], "A wide side angle of the judges' desk: HOST C stands up with the microphone, startled, "
     "JUDGE A and JUDGE B seated beside him; MISAKO small on the stage at the edge of the frame."),
 'p2-x-16-02-terms': (SET, ['judge-b', 'misako'], "Over the shoulder of JUDGE B (his backwards cap and shoulder blurred in the foreground left): MISAKO on the "
     "stage in the middle distance, holding up one hand calmly as she states her terms. Only Judge B is in the foreground; no other person in front of the camera."),
 'p2-x-r06-cheeky': (SET, ['misako'], "A close three-quarter shot of MISAKO STANDING on the stage (never sitting), a small cheeky smile, head tilted, one hand "
     "touching her pearls, sunglasses gleaming; behind her the stage beams and the LED wall glow, the judges' desk is not in the frame."),
 # the five cuts still on the old stage (M-R520 follow-up)
 'p2-x-10-02-sing': (SET, ['rina'], "A close medium shot of RINA singing with full heart into a handheld microphone, eyes half closed, ponytail swinging, "
     "lit by a warm spotlight from above with violet and blue LED glow and beams in the haze behind her."),
 'p2-x-11-05-door': (SET, [], "From the dark stage looking toward the side wall of the studio: the big studio door bursts open and blinding white light "
     "pours across the glossy floor in a long wedge; a small figure in a long coat stands as a black silhouette in the doorway, no face visible."),
 'p2-x-12-02-rina': (WINGS, ['rina'], "RINA sitting on a folding chair in the dark stage wing, leaning forward in shock, staring toward the stage door "
     "off-frame, her face lit by the white light spilling in; other contestants dim behind her."),
 'p2-x-12-05c-cards': (SET, ['judge-c', 'judge-a'], "A close shot at desk height: HOST C fumbles his small white cue cards, two cards slipping out of his "
     "fingers onto the glossy desk, microphone in the other hand, a nervous smile; JUDGE A beside him in soft focus; the desk lamp lights his hands."),
 'p2-x-13-02b-angry': (SET, ['judge-a'], "JUDGE A in side profile, very close, shouting toward the stage, a vein at his temple, his tinted sunglasses "
     "catching the beams; behind him the dark empty seating and lighting rigs."),
}
def queue(names):
    q = json.load(open(Q)); ids = []
    for k in names:
        loc, who, shot = SHOTS[k]
        refs = [BACK if loc in (EXT, WINGS) else HALL] + [CS[w] for w in who][:4] + [STYLE]
        chars = ('Characters: ' + ' '.join(WHO[w] for w in who) + ' ') if who else 'No named characters. '
        p = AC + LOOK + loc + (DESK if loc is SET else '') + chars + 'The shot: ' + shot + END
        it = {"id": f"mikiemv/ac/raw/{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False, "refs": refs, "prompt": p}
        q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
    q['only'] = ids; q['redo'] = ids
    open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(len(ids), 'queued')
if __name__ == '__main__':
    queue(sys.argv[1:] or list(SHOTS))
