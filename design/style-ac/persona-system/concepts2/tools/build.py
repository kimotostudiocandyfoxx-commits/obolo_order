"""Secret-society starter personas, concept round 2 (client 2026-12-13: the 8 long-robe hoods were all ダサい and looked
the same). 16 clearly different silhouettes on one synthetic model each (8 women, 8 men), in the app's AC look (adStyle:
the people-free loc refs + the full ② prompt). Concepts only — the client picks ~8, then the f/m stand and palm bodies
are painted. Run from the repo root: python3 design/style-ac/persona-system/concepts2/tools/build.py"""
import json, sys
sys.path.insert(0, 'scripts/style-ac')
from lookac import REFS, MODEL, CALM, END  # noqa: E402

OUT = 'design/style-ac/persona-system/concepts2/out'
# (n, gender, ja, silhouette + outfit, colours)
C = [
 (1, 'f', '星屑テックシェル', 'an OVERSIZED boxy waist-length techwear hooded shell jacket with a deep hood up (framing the face) with crossing straps and buckles, one glowing seam line running down the front, slim cargo trousers with strap details, chunky boots — a short, sharp, sporty silhouette', 'graphite black and charcoal with ONE bright neon cyan glowing seam'),
 (2, 'm', '紅の半マント', 'an ASYMMETRIC half-cape covering only the left shoulder and arm, a tall stiff mask-collar standing up to the jaw (the face fully visible above it), a fitted black tunic, slim trousers, tall boots — a sharp lopsided silhouette', 'deep crimson cape, black tunic, thin gold trim'),
 (3, 'f', '夜桜の羽織', 'a HAORI-style short open jacket with an attached hood (hood up loosely), a single occult crest embroidered on the back and chest, a fitted dark top, wide pleated hakama-like trousers, a wide obi-like sash — a Japanese-modern silhouette', 'deep indigo with sakura pink lining and gold crest'),
 (4, 'm', '呪紋ストリート', 'an OVERSIZED white street hoodie (hood up, roomy) with a long ritual stole draped around the neck hanging down to the knees, printed with occult symbols, baggy trousers, chunky sneakers — a big relaxed street silhouette', 'clean white hoodie, deep violet stole with silver symbols'),
 (5, 'f', '白金の結社長', 'a long tailored MILITARY greatcoat with a short hooded capelet over the shoulders (hood down on the capelet), a large order insignia medal on the chest, double-breasted gold buttons, tall boots — a commanding structured silhouette', 'pure white and gold, a touch of royal blue'),
 (6, 'm', '影のカウル', 'a fitted dark bodysuit under a HUGE deep cowl hood that drapes in heavy folds over the shoulders into a short mantle to the chest (face fully visible), armoured gauntlets, fitted boots — a small body under a big dramatic cowl', 'midnight blue and black with silver lines'),
 (7, 'f', '祈りのヴェール', 'a flowing sheer VEIL-hood falling from the crown to the waist, framing the face, with small gold ornaments and hanging gems, over a fitted high-neck dress with a long split skirt — an elegant vertical silhouette', 'white and pale gold with aqua gems'),
 (8, 'm', 'ルーンの外套', 'a wide geometric PONCHO-mantle reaching the hips, woven with bold geometric rune patterns, a hood down on the back, fitted trousers, wrapped boots — a wide triangular silhouette', 'sand beige and terracotta with teal rune pattern'),
 (9, 'f', '流星スカーフ', 'an OVERSIZED cropped bomber jacket with a big detachable hood worn half up, a very long scarf trailing in the wind behind, a pleated short skirt over fitted leggings, platform boots — a dynamic, moving silhouette', 'cream bomber, crimson scarf, black'),
 (10, 'm', '白狼のマント', 'a heavy shoulder MANTLE trimmed with thick white fur, hood down as a fur collar, a fitted dark coat underneath, a belt with a wolf-head buckle, tall boots — a broad-shouldered silhouette', 'charcoal and white fur with ice-blue accents'),
 (11, 'f', '浮遊する紋章', 'a futuristic hood with a thin translucent VISOR band across the forehead (eyes fully visible below it), a smooth short cape, a loose layered long coat with soft panels, glowing sigils floating around her in the air (not held) — a sleek sci-fi silhouette', 'white and pearl with holographic lilac glow'),
 (12, 'm', '決闘者のコート', 'a long, generously cut DUELIST frock coat with heavy skirts with a ONE-SHOULDER short cape on the right shoulder, high collar, many fine buttons, slim trousers, polished boots, a hood down on the cape — a tall elegant silhouette', 'wine red and black with gold'),
 (13, 'f', '仮面舞踏会', 'a MASQUERADE-inspired hood (hood up) with an ornate half-mask hanging down at the neck on a ribbon (the face fully visible), a fitted bodice jacket with puffed shoulders, a high-low skirt, lace gloves — a theatrical silhouette', 'deep emerald and black with gold filigree'),
 (14, 'm', '白衣の結社', 'a long white LAB coat worn open like a cloak, with an occult diagram printed inside the lining, a hood down at the back of the collar, a black turtleneck, slim trousers, sneakers — a clean, mysterious silhouette', 'white coat, black, teal diagram lining'),
 (15, 'm', '電脳の修行僧', 'a CYBER monk: layered monk-style robes cut short at the knee over fitted techwear, prayer beads made of small glowing nodes across the chest, a soft hood down, wrapped forearms, light boots — a calm, layered silhouette', 'saffron orange and graphite with glowing white beads'),
 (16, 'f', 'ゴシック・ケープ', 'a GOTHIC lolita-inspired short hooded cape (hood up) with lace edges and ribbons, a corset-style bodice, a full bell-shaped knee-length skirt with layered petticoat, platform mary-janes — a doll-like voluminous silhouette', 'black and wine red with white lace'),
]

LOOK = ("Strong anime and game CHARACTER DESIGN sensibility: a cool, stylish original character of a mysterious secret society "
        "that a 15–20 year old would think is genuinely cool and want to be; bold readable silhouette, clean shapes, vivid "
        "saturated colours (never muddy, never realistic), expressive but simple anime face. "
        "OVERSIZED and MYSTERIOUS: big, loose, generous proportions, deep hoods and heavy draping fabric, the inside of the hood "
        "in soft shadow while the face itself stays clearly lit and fully visible, an enigmatic, quietly powerful mood. "
        "NO glasses, NO sunglasses, NO eyewear of any kind. ")
HANDS = ("Both hands EMPTY. One hand held out to the side at about waist height, the OPEN PALM facing straight UP, fingers "
         "relaxed, five clean simple fingers; the other hand relaxed at the side or on the hip. ")
CAM = ("Full body from head to feet, standing, slight three-quarter view, confident pose, camera at waist height, dignified; "
       "the face clearly visible and not too small, never hidden by the hood or a mask. ")
BG = "Plain soft painted gradient background with a faint glow behind the figure, no scenery, no floor objects. One person only. "


def main():
    items = []
    for n, g, ja, outfit, colours in C:
        who = 'a stylish young Japanese woman, about 18' if g == 'f' else 'a stylish young Japanese man, about 18'
        p = (CALM + ' ' + LOOK + f"The character: {who}, wearing {outfit}. Colours: {colours}. Original design, not resembling "
             "any existing character or brand; tasteful and fully covered. " + HANDS + CAM + BG)
        items.append({'id': f'c{n:02d}-{g}', 'model': MODEL, 'adStyle': True, 'w': 1024, 'h': 1536, 'size': [1024, 1536], 'refs': list(REFS), 'prompt': p})
    # eyewear (client 2026-12-13): a SEPARATE add-on layer, never painted into bodies or heads. One transparent picture per
    # kind with the three angles side by side (front, 3/4 to the viewer's left, 3/4 to the viewer's right), cut in code.
    EYE = [
     ('round', '丸縁メガネ', 'thin round gold wire-rimmed glasses with clear lenses'),
     ('roundsun', '丸サングラス', 'small round sunglasses with thin black metal rims and dark smoky lenses'),
     ('shades', 'スリムシェード', 'slim narrow dark rectangular shades with a thin black frame, sleek and cool'),
     ('visor', 'カラーバイザー', 'a single curved tinted visor lens across both eyes, frameless, translucent violet-to-teal tint'),
     ('monocle', '神秘のモノクル', 'a single ornate round monocle for the right eye with a fine gold rim, tiny engraved runes and a thin gold chain hanging down'),
    ]
    for eid, ja, desc in EYE:
        items.append({'id': f'e-{eid}', 'model': MODEL, 'w': 1536, 'h': 1024, 'size': [1536, 1024], 'background': 'transparent', 'quality': 'default',
                      'refs': list(REFS),
                      'prompt': (CALM + f" A product-style sheet of ONE design of eyewear ONLY (no face, no head, no person): {desc}. "
                                 "Show the SAME eyewear three times in a row, evenly spaced, the same size, at eye level: LEFT = "
                                 "seen straight from the front; MIDDLE = turned three-quarters to the viewer's left; RIGHT = turned "
                                 "three-quarters to the viewer's right. Temple arms short and simple. Painted in the same painterly "
                                 "touch with soft highlights on the rims and lenses; lenses slightly see-through where tinted. "
                                 "Fully transparent background, no shadow, no table, nothing else.")})
    q = {'note': '依頼主 2026-12-13：秘密結社スターター、コンセプト第2回（16案、シルエットを全部ちがう形に）。本番は変えない。',
         'dir': '../../../' + OUT, 'always': END, 'maxYen': 260, 'expectYen': 10, 'redo': [],
         'ledger': 'design/style-ac/costs.md', 'items': items}
    json.dump(q, open('design/style-ac-hood2-queue.json', 'w'), ensure_ascii=False, indent=1)
    json.dump([{'n': n, 'gender': g, 'ja': ja, 'outfit': o, 'colours': c} for n, g, ja, o, c in C],
              open('design/style-ac/persona-system/concepts2/concepts.json', 'w'), ensure_ascii=False, indent=1)
    print(len(items), 'pictures', len(items[0]['prompt']))


main()
