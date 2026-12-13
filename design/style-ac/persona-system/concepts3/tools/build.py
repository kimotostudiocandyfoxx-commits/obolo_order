"""Secret-society starter, concept round 3 (client 2026-12-13, after round 2):
 - men: 2, 6, 10, 12, 14 rejected; 4, 8, 15 loved. 5 NEW hooded, dark, oversized, mysterious men's concepts in that vein.
 - women: keep 1, 3, 5, 7, 9, 11, 13, 16 but every hood UP — 5 and 9 repainted with the hood worn (design otherwise kept).
 - the angled-pose head-swap test: the F method (a 512 head crop on Seedream 5.0 flash, pasted back) on 3/4 bodies.
Run from the repo root: python3 design/style-ac/persona-system/concepts3/tools/build.py"""
import json, sys
sys.path.insert(0, 'scripts/style-ac')
from lookac import REFS, MODEL, CALM, END, REPAINT  # noqa: E402

C2 = 'design/style-ac/persona-system/concepts2/out'
OUT = 'design/style-ac/persona-system/concepts3/out'
NEW = [
 (17, '黒曜の祭服パーカー', 'an OVERSIZED black heavyweight hoodie cut long to mid-thigh, the deep hood UP framing the face, worn under a short square ritual tabard hanging front and back printed with a large silver occult sigil, wide straight cargo trousers, chunky black boots — a boxy rectangular street silhouette', 'jet black and charcoal with silver sigils and ONE thin blood-red line'),
 (18, '夜行テックポンチョ', 'a HUGE square black waterproof techwear PONCHO falling past the hips with a big structured hood UP, utility straps and buckles across the chest, thin glowing seam lines along the hood edge and the poncho hem, tapered joggers, high-top sneakers — a wide square silhouette', 'matte black and gunmetal with glowing violet seam lines'),
 (19, '影の巡礼者', 'a LONG black hooded duster coat worn open down to the ankles, its hood UP over a fitted dark top, the hem ragged and windswept, a long braided prayer cord with a small crescent charm around the neck, slim black trousers, worn leather boots — a tall narrow vertical silhouette', 'black and charcoal with fine gold-thread rune embroidery along the hems'),
 (20, '深淵のスタジャン', 'an OVERSIZED cropped black bomber jacket with a big knitted hood UP, a crescent and an eye embroidered on the chest, a long tasselled ritual scarf hanging from the neck to the knees, very wide pleated trousers, platform loafers — a top-heavy short-jacket and wide-leg silhouette', 'black and deep forest green with antique gold embroidery'),
 (21, '月蝕の修道服', 'a modern monk-like hooded ROBE in heavy black cloth: an oversized cowl hood UP with a high snood collar under the chin (face fully visible), a short cape layered over the shoulders, a wide sash at the waist, wide hakama-like trousers, split-toe boots — a calm A-line layered silhouette', 'black with moon-white crescent accents and a thin teal sash edge'),
]
LOOK = ("Strong anime and game CHARACTER DESIGN sensibility: a cool, stylish original character of a mysterious secret society "
        "that a 15–20 year old would think is genuinely cool and want to be; bold readable silhouette, clean shapes, vivid but "
        "dark palette (never muddy, never realistic), expressive but simple anime face. OVERSIZED and MYSTERIOUS: big, loose, "
        "generous proportions, a deep hood WORN UP over the head, heavy draping fabric, the inside of the hood in soft shadow "
        "while the face itself stays clearly lit and fully visible, an enigmatic, quietly powerful mood. Only the fringe and "
        "the side hair show from under the hood. NO glasses, NO sunglasses, NO eyewear of any kind. ")
HANDS = ("Both hands EMPTY. One hand held out to the side at about waist height, the OPEN PALM facing straight UP, fingers "
         "relaxed, five clean simple fingers; the other hand relaxed at the side or in a pocket. ")
CAM = ("Full body from head to feet, standing, slight three-quarter view, confident pose, camera at waist height, dignified; "
       "the face clearly visible and not too small, never hidden by the hood or a mask. ")
BG = "Plain soft painted gradient background with a faint glow behind the figure, no scenery, no floor objects. One person only. "
REHOOD = {
 5: 'the short hooded capelet\'s hood is now pulled UP over her head, framing her face (the military greatcoat, insignia and colours unchanged)',
 9: 'the big detachable hood of the cropped bomber is now pulled fully UP over her head, framing her face (the long scarf, skirt and colours unchanged)',
}
HEADS = {'m': ['design/style-ac/personas/people/p2-teen-boy.jpg', 'design/style-ac/personas/people/p4-man-20s.jpg'],
         'f': ['design/style-ac/personas/people/p1-teen-girl.jpg', 'design/style-ac/personas/people/p3-woman-20s.jpg']}
BODIES = ['c04-m', 'c08-m', 'c15-m', 'c01-f', 'c03-f', 'c13-f', 'c16-f']
SWAP = ("Edit the FIRST picture: it is a crop of a finished character painting (head and shoulders), the head in a THREE-QUARTER "
        "or slightly turned angle. Keep the outfit, the HOOD (its shape, edge, lining and shadow), the collar, shoulders, colours "
        "and the painting itself exactly as they are. Repaint ONLY the face, the hair visible inside the hood opening and the "
        "neck as the person in the SECOND picture — keep that exact person's face, age, gender presentation, skin tone, hair "
        "colour and fringe, clearly recognisable; do not make them younger or older; the rest of their hair is tucked UNDER the "
        "hood (only the fringe and side hair show). Keep EXACTLY the same head angle, tilt and turn as the first picture — do not "
        "turn the face to the front. Paint the new face in exactly the same painterly animated feature film style as the first "
        "picture: the same visible brush strokes, simplified bold shapes, minimal line art, the same light from the same "
        "direction and the same soft hood shadow on the forehead, so head and body read as ONE painting with no seam. Same head "
        "size and position, a calm confident expression. One person only, nothing else added.")


def main():
    items = []
    for n, ja, outfit, colours in NEW:
        p = (CALM + ' ' + LOOK + f"The character: a stylish young Japanese man, about 18, wearing {outfit}. Colours: {colours}. "
             "Original design, not resembling any existing character or brand; tasteful and fully covered. " + HANDS + CAM + BG)
        items.append({'id': f'c{n:02d}-m', 'model': MODEL, 'adStyle': True, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'refs': list(REFS), 'prompt': p})
    for n, what in REHOOD.items():
        p = (REPAINT + CALM + f" Change ONE thing only: {what}. The hood is worn UP and frames the face; only her fringe and side "
             "hair show from under it; the face stays clearly lit and fully visible, the same face, pose, hands and outfit. "
             "NO glasses. " + BG)
        items.append({'id': f'c{n:02d}-f', 'model': MODEL, 'adStyle': True, 'w': 1024, 'h': 1536, 'size': [1024, 1536],
                      'refs': [f'design/style-ac/persona-system/concepts3/refs/c{n:02d}-f.jpg'] + list(REFS), 'prompt': p})
    for b in BODIES:
        for k, who in enumerate(HEADS[b[-1]]):
            items.append({'id': f'swap/{b}-p{who.split("/p")[-1][0]}', 'model': 'bytedance:seedream@5.0-flash', 'w': 1024, 'h': 1024,
                          'size': [512, 512], 'always': False,
                          'refs': [f'design/style-ac/persona-system/concepts3/heads/crops/{b}.png', who], 'prompt': SWAP})
    q = {'note': '依頼主 2026-12-13：秘密結社スターター第3回（男の新案5つ・女のフードを全部かぶる・ななめのポーズで顔のはめ込みの試し）。架空の人だけ。本番は変えない。',
         'dir': '../../../' + OUT, 'always': END, 'maxYen': 150, 'expectYen': 8, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open('design/style-ac-hood3-queue.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'pictures')


main()
