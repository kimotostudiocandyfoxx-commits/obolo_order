import json, re, sys
# client 2026-12-13: chat style v2 — (a) AC "divine" with JoJo-stand impact, (b) battle-manga touch. 8 synthetic people.
root, mode = sys.argv[1], sys.argv[2]   # ac | mangatest | manga <model>
palm = json.load(open(f'{root}/design/style-ac-palm-queue.json'))
outfit = {}
for it in palm['items']:
    if not it['id'].startswith('stand/'): continue
    m = re.search(r'The person, as a heroic fantasy character, (.*?) HAND RULE', it['prompt'], re.S)
    outfit[it['id'].split('/')[1]] = m.group(1).strip()
ID = ("The reference picture is this exact character: keep the same face, age, gender presentation, skin tone, hair style and colour, and exactly the same outfit, colours and props "
      "so they are clearly recognisable as the same person. Change ONLY the pose, the expression and the camera framing. ")
AC = ("Painterly animated feature film look (like a moving oil/gouache painting: thick, clearly visible painterly brush strokes and canvas texture across the whole figure, "
      "not a smooth digital render, simplified bold shapes, minimal line art, rich painterly colour). ")
MANGA = ("Bold BATTLE MANGA illustration style: thick confident black ink outlines with strong line weight variation, heavy dramatic black shadows (high-contrast chiaroscuro), "
         "cross-hatching and screentone dot shading, sharp angular folds in the clothes, intense manga eyes, a hand-inked graphic look like a legendary 1990s–2000s battle manga cover in full colour "
         "(flat vivid colours under the inks), NOT painterly, NOT soft, NOT 3D. ")
POSE = {
 'l1': ("POSE (signature stand, everyday talk — already absurdly stylish): a bizarre, iconic, ultra-stylised fashion-magazine stand in the spirit of legendary manga posing — "
        "the whole body twisted into a strong S-curve, hips thrust to one side, shoulders turned the other way, head tilted back looking down the nose at the viewer, "
        "one hand splayed across the face with fingers spread between the eyes, the other arm bent behind the head with the elbow high, one leg crossed in front of the other on tiptoe, "
        "clothes and hair swept by a wind, a cool, superior, faintly smug expression, mouth slightly open as if speaking. Strange, elegant and unforgettable. "),
 'l2': ("POSE (dramatic reaction, excitement and laughter): an EXTREME gravity-defying manga stand — the torso twisted almost 180 degrees, back deeply arched, "
        "one arm pointing straight at the viewer with a foreshortened index finger very close to the camera, the other hand flared open behind the head, "
        "one knee lifted high, the cape and hair exploding upward, eyes wide, a huge laughing shout. Absurdly grand and funny in its seriousness. "),
 'l3': ("POSE (ultimate special move, climax cut-in): lunging hard toward the camera with EXTREME foreshortening — one open palm thrust right at the lens, filling a big part of the frame, "
        "unleashing a blazing burst of energy in the character's main colour, the other arm pulled far back, feet planted wide, the outfit and hair blasted outward, "
        "teeth bared shouting the name of the move, eyes blazing, an aura erupting around the whole body. "),
}
CAM_AC = "Dramatic LOW worm's-eye camera angle, wide-angle lens, strong perspective, movie-poster heroics. Warm rim light from behind, neutral key light on the front so the outfit keeps its own colours. "
CAM_MG = "Dramatic LOW worm's-eye camera angle, wide-angle lens, strong perspective, battle-manga cover composition, hard rim light. "
FRAME = "Full body from head to feet inside the frame with a small margin, the face clearly visible. One person only. "
BG_T = "ISOLATED character, NO background, NO scenery, NO floor, NO cast shadow, NO text, NO speech bubbles, NO sound-effect letters: a fully transparent background; glows fade cleanly to transparency without dark fringe. "
BG_P = "ISOLATED character on a perfectly plain flat light grey background, no scenery, no floor, no shadow, no text, no letters. "
ppl = sorted(outfit)
items = []
def add(p, lv, style, mdl):
    ref = f'design/style-ac/palm/stand/{p}.jpg'
    pr = ID + (AC if style == 'ac' else MANGA) + f"The character is {outfit[p]} " + POSE[lv] + (CAM_AC if style == 'ac' else CAM_MG) + FRAME
    tag = f'{p}__{style}__{lv}__{mdl}'
    if mdl == 'sun':
        items.append({'id': tag, 'model': 'openai:gpt-image@2.5-sunburst', 'w':1024,'h':1536,'size':[1024,1536],'background':'transparent','refs':[ref],'prompt': pr + BG_T,'always': False})
    else:
        items.append({'id': tag, 'model': 'bytedance:seedream@5.0-flash', 'w':1248,'h':1664,'size':[1248,1664],'refs':[ref],'prompt': pr + BG_P,'cut': True,'always': False})
if mode == 'ac':
    for p in ppl:
        for lv in POSE: add(p, lv, 'ac', 'sun')
    name, cap = 'chatstyle2-ac', 110
elif mode == 'mangatest':
    for p in [x for x in ppl if x.startswith(('p1-','p4-'))]:
        for lv in POSE:
            for m in ('sun','flash'): add(p, lv, 'manga', m)
    name, cap = 'chatstyle2-mangatest', 60
else:
    m = sys.argv[3]
    for p in [x for x in ppl if not x.startswith(('p1-','p4-'))]:
        for lv in POSE: add(p, lv, 'manga', m)
    name, cap = 'chatstyle2-manga', 90
q = {'note': '依頼主 2026-12-13：チャットの演出 v2（神々しい・インパクト強め／バトル漫画）。試しの8人（架空）。',
     'dir': '../../../design/style-ac/chatstyle2', 'png': False, 'always': '', 'quality': 'medium',
     'maxYen': cap, 'expectYen': 5, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
out = f'{root}/design/style-ac-{name}-queue.json'
json.dump(q, open(out,'w'), ensure_ascii=False, indent=1)
print(out, len(items))
