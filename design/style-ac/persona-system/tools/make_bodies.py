# persona system v5 (client 2026-12-13): the starter set — 8 "secret society" hooded types x women's/men's body,
# each painted once in the PALM pose (GPT-Image, transparent) and turned into the STAND pose (Seedream flash edit).
# Bodies are shared by every member; the member's own head is pasted in later (client-side compositor).
import json
TYPES = [
 ('moonshade', '月影の結社', "a deep charcoal hooded cloak with a soft rounded hood, an asymmetric half-cape thrown over ONE shoulder, a fitted dark tunic and trousers, tall soft boots, a crescent-moon clasp in brushed silver at the collarbone", "the inner lining of the hood"),
 ('ashscribe', '灰の書記', "a long ash-grey hooded robe with a tall structured stand-up collar under the hood, a straight elegant cut, a narrow belt, fine rune embroidery running down the front opening, dark slim trousers and boots", "the rune embroidery thread down the front opening"),
 ('nightcrow', '夜鴉', "a black layered shoulder mantle with a feather-like texture and a sharp pointed hood, a sleek fitted long black coat underneath with clean lines, black gloves-free bare hands, dark boots", "thin piping along the inner edge of the hood and the coat front"),
 ('starreader', '星詠み', "a midnight-blue hooded cloak with a wide soft hood drape, a fine star-chart pattern embroidered in pale silver along the hem, a fitted navy coat beneath and a wide cloth sash", "the wide cloth sash at the waist"),
 ('silveroath', '白銀の誓約', "a bone-white hooded cloak with structured squared shoulders, a fine silver chain clasp across the chest, a pale grey fitted tunic, white trousers and pale boots, crisp and ceremonial", "a narrow vertical stripe band down the centre of the tunic"),
 ('mossenvoy', '森の密使', "a moss-green hooded travel cloak of heavy wool, a dark brown leather harness with small brass buckles across the chest, a brass compass emblem on the harness, earthy fitted clothes and worn leather boots", "the neck scarf under the hood"),
 ('bellkeeper', '紫紺の鐘守', "a deep plum hooded cloak with a layered short capelet over the shoulders and a tall collar rising to the jaw (the face fully visible above it), a small dark bell emblem, a fitted dark coat and boots", "the inner lining of the tall collar"),
 ('cityshade', '影の都市', "a graphite-grey techwear hooded long coat with clean technical panels, an asymmetric diagonal zip, matte straps and pockets, slim dark trousers and modern black boots, sleek and urban", "thin reflective tape lines on the sleeves and the straps"),
]
PERSON = {'f': ('design/style-ac/personas/people/p3-woman-20s.jpg', 'a young woman'), 'm': ('design/style-ac/personas/people/p4-man-20s.jpg', 'a young man')}
STYLE = ["design/style-ac/levelup/ref/loc-city.jpg", "design/style-ac/levelup/ref/loc-classroom.jpg"]
HEAD = ("The HOOD IS UP and frames the face: the face is FULLY visible, uncovered and clearly lit (the hood pushed slightly back so the forehead and the fringe show); "
        "the head faces STRAIGHT toward the viewer; the hair is tucked inside the hood — only the fringe and a little side hair at the cheeks are visible; NO hair on the shoulders or chest. "
        "No mask, no veil, no face covering, no shadow hiding the eyes.")
def palm(t, g):
    key, ja, outfit, accent = t; ref, who = PERSON[g]
    return ("The FIRST reference picture is the person: keep this exact person's face, age, gender presentation and skin tone so they are clearly recognisable. "
      "The OTHER reference frames are ONLY for the painting style (brushwork, canvas texture, colour handling) — never copy their scenery, buildings, furniture or people. "
      "Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light from the upper left with soft bounce. Clearly an illustration, never a photograph. "
      "Camera: at about waist height looking very slightly up, heroic but dignified, never lower than the knees and never looking up under any clothing; the face is clearly legible and not too small. "
      f"The person, {who}, a member of a mysterious, elegant secret society: {outfit}. {HEAD} "
      f"Main colours are the outfit's own deep or neutral colours. ONE accent colour, a clear aurora TEAL, ONLY on {accent} (a small accent, not a one-colour costume); NO other teal or turquoise anywhere in the picture. "
      "Stylish, mysterious and genuinely good-looking, something a teenager would be proud to wear; never a costume-party look, never cheesy, never sinister or scary. "
      "HANDS (most important): both hands are EMPTY — nothing is held in either hand. The character's LEFT hand (it appears on the RIGHT side of the picture) is held out to the side at about waist-to-chest height, elbow gently bent, the OPEN PALM FACING STRAIGHT UP like presenting something, fingers relaxed and together, five fingers, anatomically clean and simple, clearly visible, away from the body and face. The palm is empty: nothing on it, no glow, no object. The other hand rests naturally at the side, also empty, with clean simple fingers. Confident, calm pose. "
      "Full-body figure from head to feet, the whole figure inside the frame with a small margin. ISOLATED character, NO background, NO scenery, NO floor, NO cast shadow: a fully transparent background. Fully covered, modest, tasteful outfit. Original design not resembling any existing character or brand. One person only.")
STAND = ("Edit this painting: the SAME character — keep the face, head, hood, hair, outfit, colours, accent colour, lighting, size, position and the painterly animated feature film style EXACTLY as they are, and keep the head in exactly the same place. "
         "Change ONLY the arms: the raised open-palm hand comes down and both arms now hang relaxed and natural at the sides (or one hand resting lightly on the belt), both hands EMPTY with clean simple five-finger hands. Calm, confident standing pose. "
         "Full body head to feet inside the frame. Plain flat light grey background. One person only, nothing added.")
items = []
for t in TYPES:
    for g in 'fm':
        items.append({'id': f'palm/{t[0]}-{g}', 'model': 'openai:gpt-image@2.5-sunburst', 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'background': 'transparent', 'quality': 'default', 'refs': [PERSON[g][0], *STYLE], 'prompt': palm(t, g)})
for t in TYPES:
    for g in 'fm':
        items.append({'id': f'stand/{t[0]}-{g}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'refs': [f'design/style-ac/persona-system/out/palm/{t[0]}-{g}.jpg'], 'prompt': STAND, 'cut': True, 'always': False})
q = {'note': '依頼主 2026-12-13：ペルソナの新しい仕組み（v5）の最初のセット「秘密結社のフード」8種×女性・男性。手のひら（GPT）と立ち（Seedream flash で手だけ変える）。体はみんなで共通、顔はあとで貼る。本番は変えない。',
     'dir': '../../../design/style-ac/persona-system/out', 'png': False, 'always': 'No text, no labels, no letters, no numbers, no logos.',
     'maxYen': 230, 'expectYen': 9, 'redo': [], 'ledger': 'design/style-ac/costs.md', 'items': items}
json.dump(q, open('design/style-ac-p5bodies-queue.json', 'w'), ensure_ascii=False, indent=1)
json.dump([{'id': t[0], 'ja': t[1], 'outfit': t[2], 'accentPart': t[3]} for t in TYPES], open('design/style-ac/persona-system/starter-types.json', 'w'), ensure_ascii=False, indent=1)
print(len(items))
