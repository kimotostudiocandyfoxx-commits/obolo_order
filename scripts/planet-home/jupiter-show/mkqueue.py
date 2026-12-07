"""Jupiter ショータイム (A そらをとぶ / B 大樹をのぼる): the paint queue for the planes, butterflies, the A layers,
the B trunk and the reveal frame. Run from the repo root: python3 scripts/planet-home/jupiter-show/mkqueue.py"""
import json

STYLE = ("STYLE: match the attached reference pictures' art style exactly - a bright, cute POP anime illustration of a magical "
         "forest planet (pastel greens, warm golden light, soft glowing particles, clean line art, soft cel shading, glossy "
         "highlights), highly detailed like a top anime film. NOT realistic, NOT photoreal, NOT a 3D render. No text, no letters, "
         "no numbers, no logos, no watermark, no UI.")
GREY = "Plain flat light-grey background (#C8C8C8) everywhere around it, no shadow on the background, nothing else in the picture."
R = ["apps/web/public/planets/bg-jupiter.webp"]
RA = R + ["design/cast/jupiter-show/concept-a.jpg"]
RB = R + ["design/cast/jupiter-show/concept-b.jpg"]


def it(i, ja, w, h, refs, prompt, cut=False):
    d = {"id": i, "ja": ja, "model": "openai:gpt-image@2.5-sunburst", "w": w, "h": h, "size": [w, h], "quality": "medium",
         "always": False, "refs": refs, "prompt": prompt}
    if cut:
        d["cut"] = True
    return d


def bfly(colour, ja):
    return ("a single cute glowing magical BUTTERFLY seen from the front/top with both wings fully spread symmetrically, centred, "
            f"{colour} wings with soft gradient patterns and tiny glowing dots, a small round cute body with curly antennae, faint "
            "sparkle at the wing edges. Nothing hanging from it. " + GREY + " " + STYLE)


items = [
    it("plane-side", "木製プロペラ機・横向き（右向き、操縦席は空）", 1024, 1024, RA,
       "a single cute small WOODEN PROPELLER PLANE seen EXACTLY FROM THE SIDE, facing RIGHT, centred: light honey-coloured wooden "
       "planks, a round friendly chubby body, a wooden propeller at the right nose, small rounded wings, little green leaf "
       "decorations, a tiny leaf-shaped tail flag, two tiny round wheels. The open cockpit seat on top is EMPTY (a pilot will be "
       "added later) with a rounded cockpit rim. Original design, not any brand. " + GREY + " " + STYLE, True),
    it("plane-rear", "木製プロペラ機・後ろから（上へ飛ぶ、操縦席は空）", 1024, 1024, RB,
       "the SAME kind of cute small WOODEN PROPELLER PLANE (light honey-coloured wooden planks, round chubby body, small rounded "
       "wings with leaf decorations, a leaf-shaped tail fin) seen EXACTLY FROM BEHIND and slightly from below, as if it is flying "
       "upward away from us, centred, wings spread left and right, the tail fin in the middle front, the open cockpit seat EMPTY "
       "and visible from behind (a pilot will be added later), the propeller only a faint spinning blur ahead. Original design. "
       + GREY + " " + STYLE, True),
    it("bfly-pink", "蝶・ピンク", 1024, 1024, R, bfly("pastel PINK and peach", "ピンク"), True),
    it("bfly-sky", "蝶・水色", 1024, 1024, R, bfly("pastel SKY-BLUE and mint", "水色"), True),
    it("bfly-gold", "蝶・金色", 1024, 1024, R, bfly("warm GOLDEN-YELLOW and cream", "金色"), True),
    it("a-far", "A：遠景（木星の空と巨大な世界樹）", 1536, 864, RA,
       "a wide panoramic far background for a side-scrolling game on Jupiter's forest planet: a swirling golden-cream and peach "
       "sky with soft Jupiter-like bands and a big gentle swirl, tiny floating moons, glowing particles, and far away on the "
       "horizon a gigantic glowing world tree and rolling hills of soft round distant trees in hazy blue-green, waterfalls "
       "glinting. Even, calm composition across the whole width (it will scroll and repeat sideways), nothing big at the left and "
       "right edges, the lower quarter is soft distant forest haze. No characters, no planes, no butterflies. " + STYLE
       + " Wide 16:9."),
    it("a-mid", "A：中景（丸い木々の並び）", 1536, 864, RA,
       "a horizontal row of cute round fluffy forest trees for a side-scrolling game's middle parallax layer: several "
       "round-crowned trees of different sizes and greens standing side by side along the BOTTOM HALF of the picture, with little "
       "glowing mushrooms and flowers at their feet, their crowns reaching about the middle of the picture, roots and ground at the "
       "very bottom edge. The UPPER HALF is EMPTY plain flat light-grey (#C8C8C8). The left and right ends are cut by the edges "
       "naturally (it will repeat sideways). No characters, no planes, no butterflies. " + STYLE, True),
    it("a-front", "A：手前（大きな葉っぱと花）", 1536, 864, RA,
       "a foreground strip for a side-scrolling game: big lush leaves, ferns, giant clovers and cute glowing flowers growing along "
       "the very BOTTOM EDGE of the picture only (filling about the lowest 30%), a few long leaves reaching up at intervals, close "
       "to the camera, rich detail. Everything above is EMPTY plain flat light-grey (#C8C8C8). Leaves are cut by the left and "
       "right edges naturally (it will repeat sideways). No characters. " + STYLE, True),
    it("b-trunk", "B：大樹の幹（縦につながる）", 864, 1536, RB,
       "looking straight at a gigantic mossy WORLD-TREE TRUNK that runs vertically through the whole picture from the bottom edge "
       "to the top edge, filling the centre third of the width: thick bark with soft moss, little round glowing windows and doors, "
       "hanging lanterns, small mushrooms, ivy, a few short branches with leaves reaching left and right at different heights; on "
       "both sides warm golden misty forest air with floating light particles and distant leafy branches. The trunk continues past "
       "the top and bottom edges with the same width and look (it will repeat vertically). No characters, no planes, no "
       "butterflies. " + STYLE + " Vertical 9:16."),
    it("frame", "アートを飾る金の額（中は空）", 1024, 1024, R,
       "a single ornate GOLDEN PICTURE FRAME seen straight on, centred, square-ish, carved with leaves, vines, little flowers and "
       "two tiny butterflies at the top corners, glossy gold with warm highlights and a few small glowing gems. The INSIDE of the "
       "frame is EMPTY plain flat light-grey (#C8C8C8) and the outside around it is the same plain flat light-grey. " + STYLE,
       True),
]

q = {"note": "依頼主 2026-12-07（木星ショータイム A そらをとぶ・B 大樹をのぼる）：プロペラ機（横・後ろ）、蝶3色、Aの背景3層、Bの幹、アートの額。上限35円、1枚約2.4円。",
     "dir": "../../../design/cast/jupiter-show", "png": False, "always": "", "quality": "medium", "redo": [],
     "ledger": "design/cast/jupiter-show/costs.md", "maxYen": 35, "expectYen": 2.4, "items": items}
json.dump(q, open("design/jupiter-show2-art-queue.json", "w"), ensure_ascii=False, indent=1)
print(len(items), "items")
