# Character sheets, round 2: the supporting cast in the AC look (same layout as gen_charsheets.py). Output: mikiemv/look/cs-<name>.jpg
import json, sys
Q = '/home/user/obolo_order/design/mv-art-queue.json'; q = json.load(open(Q)); O = 'design/mv-art/out/mikiemv/'; L = O + 'look/'; D = O + 'd/'; H = O + 'h/'
LOOK = ("Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas "
        "texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph. ")
SHEET = ("CHARACTER MODEL SHEET on a plain warm light-grey painted background, evenly lit: left, a FULL-BODY view from the front, head to toe; middle, a FULL-BODY view "
         "from the back, head to toe; right, two head-and-shoulders close-ups stacked (front view, and three-quarter view). Same character in every view, consistent "
         "proportions and colours. Keep the character design (face, hair, build, costume, colours) of the FIRST reference image exactly, only redrawn in the style. "
         "No text, no labels, no letters, no numbers, no logos. ")
GROUP = ("CROWD LINE-UP SHEET on a plain warm light-grey painted background, evenly lit: the people of the FIRST reference standing side by side in a row, full body head "
         "to toe, front view, each one a distinct individual, with the same faces, hair and clothes as the reference, redrawn in the style. No text, no labels, no "
         "letters, no numbers, no logos. ")
SR = [L + 'ac1-entrance.jpg', L + 'cs-souta.jpg']
C = {
 'teacher': (SHEET, "THE HOMEROOM TEACHER: a tired but kind Japanese man in his late fifties, grey-streaked short hair, beige sweater vest over a white shirt with a brown tie, grey trousers, brown shoes, carrying a green attendance book.", [D + 'ch-teacher.jpg']),
 'friend-a': (SHEET, "YUI'S FRIEND A: a cheerful 16-year-old Japanese schoolgirl with a short black bob and a big smile; navy blazer, beige cardigan, red ribbon, modest plaid pleated skirt whose hem reaches the KNEES, covering the thighs completely (a long, conservative school skirt), navy socks, brown loafers; holds a smartphone. She is the LEFT girl of the first reference.", [D + 'ch-friends.jpg']),
 'friend-b': (SHEET, "YUI'S FRIEND B: a cool, trendy 16-year-old Japanese schoolgirl with long straight chestnut-brown hair; navy blazer, beige cardigan, red ribbon, modest plaid pleated skirt whose hem reaches the KNEES, covering the thighs completely (a long, conservative school skirt), navy socks, brown loafers; holds a smartphone. She is the RIGHT girl of the first reference.", [D + 'ch-friends.jpg']),
 'judge-a': (SHEET, "JUDGE A, the stern chief judge: a powerful Japanese man in his seventies with swept-back silver hair, tinted brown aviator glasses, black double-breasted suit, black shirt and black tie, gold wristwatch; severe face.", [D + 'ch-judge-a.jpg']),
 'judge-b': (SHEET, "JUDGE B, the producer: a Japanese man in his forties with glasses, short beard, black baseball cap worn backwards, black jacket over a white T-shirt, black trousers, white sneakers; thoughtful.", [D + 'ch-judge-b.jpg']),
 'judge-c': (SHEET, "JUDGE C, the host: a polished Japanese man in his fifties with neat black hair, navy suit, white shirt, bright yellow tie, holding a handheld microphone and cue cards; showman smile, easily flustered.", [D + 'ch-judge-c.jpg']),
 'no5': (SHEET, "CONTESTANT No.5: a slim, athletic 19-year-old K-pop trainee with silvery lavender-grey swept hair, handsome sharp idol face, black sleeveless top, thin silver chain necklace, black skinny trousers, black boots; a blank white contestant badge clipped on (nothing written on it). NOT a school uniform.", [D + 'ch-passer-a.jpg', D + 'p2-17-09-no5-cu.jpg']),
 'gatekeeper': (SHEET, "THE GATEKEEPER of the secret headquarters: a tall figure in a long black hooded robe with intricate dark-gold embroidery, the hood deep so the face is NEVER visible - only darkness and two faint glowing golden eyes inside the hood (also in the close-ups); mysterious and calm, not a monster.", [D + 'day1-monban.jpg']),
 'classmates': (GROUP, "Japanese high-school classmates in navy blazers, white shirts, red ties or red ribbons; girls in modest knee-length plaid skirts; ordinary, varied faces and hairstyles.", [D + 'ch-mob.jpg']),
 'contestants': (GROUP, "audition contestants, young K-pop trainees in casual practice clothes (hoodies, denim jackets, cardigans) each with a blank white contestant badge (nothing written on it).", [D + 'ch-contestants.jpg']),
}
only = sys.argv[1:] or list(C); ids = []
for k in only:
    head, p, refs = C[k]
    sr = [L + 'ac1-entrance.jpg', L + 'cs-rina.jpg'] if k == 'no5' else SR
    it = {"id": f"mikiemv/look/cs-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs + sr, "prompt": LOOK + head + p}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
