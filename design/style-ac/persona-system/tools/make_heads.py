# persona system v5: a member's HEAD SET — painted once on a fixed bust template (front angle), then cut out by code
# (the magenta shirt is keyed away) and pasted onto any body by the client-side compositor. Expressions are edits of
# the member's own neutral head, so identity and hair stay the same.
import json
STYLE = ["design/style-ac/levelup/ref/loc-city.jpg", "design/style-ac/levelup/ref/loc-classroom.jpg"]
MEMBERS = {'p7': 'design/style-ac/personas/people/p7-woman-70s.jpg', 'p8': 'design/style-ac/personas/people/p8-nb-20s.jpg', 'p2': 'design/style-ac/personas/people/p2-teen-boy.jpg'}
T = 'design/style-ac/persona-system/out/head/template.jpg'
STYLE_WORDS = ("Painterly animated feature film look: a moving oil/gouache painting with clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, "
               "rich warm-cool painterly colour, warm golden key light from the upper left with soft bounce. Clearly an illustration, never a photograph.")
EXPR = {
 'smile': 'a warm, open, happy smile showing a little teeth, eyes softened',
 'surprised': 'a surprised expression: eyebrows raised, eyes wide, mouth a little open in an O',
 'cool': 'a cool, determined, confident look: a slight one-sided smile, steady eyes looking straight at the viewer, chin very slightly down',
}
items = [{'id': 'head/template', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': STYLE,
  'prompt': ("The reference frames are ONLY for the painting style — never copy their scenery or people. " + STYLE_WORDS +
   " A head-and-shoulders portrait of a calm young adult with short neat hair, the head facing STRAIGHT toward the viewer, eyes level, neutral calm expression, "
   "the head centred in the upper middle of the picture and filling about one third of the picture height, both shoulders fully visible. "
   "They wear a plain crew-neck t-shirt in ONE flat solid saturated MAGENTA colour (#FF00FF) with no pattern, no print and no folds of another colour. "
   "Plain flat light grey background. One person only."), 'cut': True, 'always': False}]
for m, ref in MEMBERS.items():
    items.append({'id': f'head/{m}-neutral', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [T, ref],
      'prompt': ("Edit the FIRST picture: keep its framing, head size, head position, straight-on head angle, the flat magenta t-shirt, the light and the painterly animated feature film style exactly. "
        "Repaint ONLY the head, face, hair and neck as the person in the SECOND picture — keep that exact person's face, age, gender presentation, SKIN TONE (do not lighten or darken it), "
        "hair style, hair length, hair colour and glasses, clearly recognisable; do not make them younger or older. Calm neutral expression, eyes looking at the viewer. "
        "Same visible brush strokes and canvas texture as the first picture. Plain flat light grey background. One person only, nothing added."), 'cut': True, 'always': False})
    for e, words in EXPR.items():
        items.append({'id': f'head/{m}-{e}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024, 'size': [1024, 1024], 'refs': [f'design/style-ac/persona-system/out/head/{m}-neutral.jpg'],
          'prompt': ("Edit this painting: the SAME person — keep the face identity, skin tone, head size, head position, angle, hair, glasses, the magenta t-shirt, lighting and the painterly animated feature film style exactly as they are. "
            f"Change ONLY the facial expression to {words}. Plain flat light grey background. One person only, nothing added."), 'cut': True, 'always': False})
q = {'note': '依頼主 2026-12-13：ペルソナ v5 の試作。メンバーの「顔セット」（正面・表情4つ）。架空の人だけ。本番は変えない。',
     'dir': '../../../design/style-ac/persona-system/out', 'png': False, 'always': 'No text, no labels, no letters, no numbers, no logos.',
     'maxYen': 70, 'expectYen': 4, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open('design/style-ac-p5heads-queue.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
