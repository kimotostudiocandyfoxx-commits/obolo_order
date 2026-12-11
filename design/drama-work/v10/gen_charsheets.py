# Character sheets in the chosen look (M-R506: painterly oil/gouache feature film + blockbuster cinematography, GPT image).
# Each sheet: full body front, full body back, face close-ups. No text. Output: mikiemv/look/cs-<name>.jpg
import json
Q = 'design/mv-art-queue.json'; q = json.load(open(Q)); L = 'design/mv-art/out/mikiemv/look/'; D = 'design/mv-art/out/mikiemv/d/'
LOOK = ("Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas "
        "texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph.")
SHEET = (" CHARACTER MODEL SHEET on a plain warm light-grey painted background, evenly lit: left, a FULL-BODY view from the front, head to toe; middle, a FULL-BODY view "
         "from the back, head to toe; right, two head-and-shoulders close-ups stacked (front view, and three-quarter view). Same character in every view, consistent "
         "proportions and colours. No text, no labels, no letters, no numbers, no logos.")
STYLE_REFS = [L + 'ac1-entrance.jpg', L + 'ac2-reveal.jpg']
C = {
    'mikie': ("MIKIE: an elegant woman of about fifty drawn flattering like an elegant actress, never saggy or masculine; shoulder-length wavy black hair; ROUND BLACK "
              "SUNGLASSES in the front full-body and back views, and in the close-ups one WITH the sunglasses and one WITHOUT them showing kind, deep, calm eyes; open navy "
              "school blazer over a pink blouse, sparkling necklace, floral knee-length skirt; her RIGHT forearm is a thick gunmetal multi-barrel GATLING gauntlet, her LEFT "
              "forearm ends in a chrome J-hook on a gunmetal cuff (NO human hands at all); her RIGHT lower leg is a big silver spiral DRILL, her LEFT leg a navy sock and a "
              "white sneaker; shoulders relaxed and naturally lowered, long elegant neck, upright graceful posture.",
              [D + 'ch-mikie-face.jpg', D + 'ch-mikie-gear.jpg', D + 'ch-mikie.jpg']),
    'souta': ("SOUTA: an ordinary 16-year-old Japanese high-school boy, slim, messy black hair falling over his forehead, natural-sized dark eyes (no shoujo-manga sparkle), "
              "straight brows; navy school blazer, white shirt, loose red tie, grey plaid school trousers, black school shoes; a little slouched, kind and unsure.",
              [D + 'ch-souta.jpg', D + 'ch-souta-face.jpg']),
    'yui': ("YUI: a 16-year-old Japanese high-school girl, brown hair in a ponytail, natural eyes, a sharp-tongued but warm face; navy school blazer over a beige cardigan, "
            "white shirt, red ribbon, modest plaid pleated skirt whose hem reaches the KNEES, covering the thighs completely (a long, conservative school skirt), navy socks, brown loafers; carries a small sketchbook.",
            [D + 'ch-yui.jpg', D + 'ch-yui-face.jpg']),
    'misako': ("MISAKO: an elegant, powerful 98-year-old woman with total stage presence, dignified and stylish, never frail; silver-black hair in a neat high bun, black "
               "cat-eye sunglasses (in the close-ups, one WITH the sunglasses and one with them lowered showing sharp, kind eyes), long burgundy wool coat over black clothes, "
               "several long pearl necklaces, a gold brooch.",
               [D + 'ch-misako-face.jpg', D + 'ch-misako-a.jpg']),
    'rina': ("RINA: an 18-year-old K-POP idol trainee, slim and athletic, long dark brown hair in a high ponytail, bright eager eyes; grey zip-up hoodie over a white top with "
             "a contestant badge, black track pants, white sneakers.",
             [D + 'ch-rina.jpg']),
}
ids = []
for k, (p, refs) in C.items():
    it = {"id": f"mikiemv/look/cs-{k}", "model": "openai:gpt-image@2.5-sunburst", "w": 1536, "h": 1024, "size": [1536, 1024], "always": False,
          "refs": refs + STYLE_REFS, "prompt": f"{LOOK}{SHEET} {p}"}
    q['items'][:] = [x for x in q['items'] if x['id'] != it['id']] + [it]; ids.append(it['id'])
q['only'] = ids; q['redo'] = ids
open(Q, 'w').write(json.dumps(q, ensure_ascii=False, indent=2) + '\n'); print(ids)
