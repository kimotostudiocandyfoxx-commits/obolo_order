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
CLS = ("Setting: a Japanese high-school classroom (from the classroom location sheet): rows of wooden desks, green chalkboard, big windows on the left with "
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
