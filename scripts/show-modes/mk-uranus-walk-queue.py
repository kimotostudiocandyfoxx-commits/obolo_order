#!/usr/bin/env python3
"""Write design/uranus-walk-art-queue.json: 天王星の「風船さんぽ」's shared pictures (client 2026-12-08) — Uranus is the one
planet you go round ON FOOT: you walk down its pastel fashion street holding a bunch of balloons, and the street's little
display booths show everyone's goods. Shared art only (no member is painted: your back view, their Uranus figures, their
goods and their colours go in by code; the balloons are drawn in code). GPT-2.5 Sunburst, the Uranus home's own look as
the reference; the two street backdrops at high quality.

  python3 scripts/show-modes/mk-uranus-walk-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a dreamy pastel candy anime world of Uranus: cotton-candy pinks, "
    "baby blues, lavender and butter yellow, glossy toy-like shapes, little stars, hearts and soap bubbles, soft glow, high-end anime film "
    "key-art quality, soft painterly lighting, rich detail, crisp clean edges. NOT photoreal, NOT a 3D render. No people, no characters. "
    "No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
REF = ["apps/web/public/planets/bg-uranus.webp"]
V, H, S = (864, 1536), (1536, 864), (1024, 1024)
items = []


def add(id, ja, size, prompt, cut=False, refs=REF, quality="medium"):
    it = {
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": size[0],
        "h": size[1],
        "size": list(size),
        "quality": quality,
        "always": False,
        "refs": refs,
        "prompt": prompt + (CUT if cut else "") + " " + STYLE,
    }
    if cut:
        it["cut"] = True
    items.append(it)


STREET = (
    "A lively pastel candy FASHION SHOPPING STREET on Uranus at a sweet pink-and-lavender dusk, seen from a pedestrian's eye height "
    "standing in the middle of the street, in strict one-point perspective: a wide glossy pastel tiled promenade (pearly cream and soft "
    "pink tiles with a pale baby-blue stripe pattern) runs from the very bottom edge of the picture straight away from the viewer to a "
    "vanishing point near the middle of the picture. Both sides are lined with cute boutique facades receding into the distance (rounded "
    "pastel shop fronts, striped awnings, glowing shop windows, little balconies with flowers), strings of tiny fairy lights and heart "
    "bunting crossing over the street, a few pastel balloons drifting high in the sky, a big soft Uranus ring arc and stars in the "
    "lavender sky above the far end. The middle of the street is clean and EMPTY all the way (nothing standing on it), wide and open."
)
add("street", "風船さんぽ：天王星のファッション通り（縦・一点透視・道のまんなかは空き）", V,
    STREET + " Vertical 9:16; the vanishing point at about 46% of the height, the street filling the lower half.", quality="high")
add("street-wide", "風船さんぽ：天王星のファッション通り（横・一点透視・道のまんなかは空き）", H,
    STREET + " Horizontal 16:9; the vanishing point at about 48% of the height in the middle, the street filling the lower half, shops on both sides.", quality="high")

BOOTH = (
    "ONE single cute free-standing pastel DISPLAY BOOTH (a tiny boutique kiosk for showing off one item) seen exactly from the FRONT, "
    "standing upright, symmetric: {awning} scalloped awning on top with a little heart sign shape (blank, no text), little round light "
    "bulbs along its edges, a glossy pastel body with gold trim. In the middle of its front, ONE big square DISPLAY WINDOW: the window's "
    "whole glass area is one perfectly flat solid pure magenta (#FF00FF) square with nothing on it. Under the window a small round "
    "pedestal step and two tiny flower pots at its feet. The whole booth in frame, centred, empty margin."
)
add("booth-a", "風船さんぽ：グッズを飾る小さなブース A（正面・切り抜き・窓はマゼンタ）", V,
    BOOTH.format(awning="a cotton-candy pink and white striped"), cut=True)
add("booth-b", "風船さんぽ：グッズを飾る小さなブース B（正面・切り抜き・窓はマゼンタ）", V,
    BOOTH.format(awning="a mint green and baby-blue striped"), cut=True)
add("lamp", "風船さんぽ：ハートの街灯（正面・切り抜き）", V,
    "ONE single cute pastel STREET LAMP seen from the front: a slim curly lavender and gold lamp post with ONE glowing heart-shaped lantern "
    "on top, a tiny ribbon bow and a little hanging flower basket on its arm. Tall and slim, the whole lamp in frame, centred, empty margin.",
    cut=True)
add("tree", "風船さんぽ：わたあめの木のプランター（正面・切り抜き）", S,
    "ONE single cute round pastel PLANTER with a fluffy cotton-candy TREE in it (a puffy pink and lavender round crown with tiny star "
    "lights), the planter a glossy cream pot with a gold band. Seen from the front, the whole thing in frame, centred, empty margin.",
    cut=True)
add("card-walk", "ショー選択カード：風船さんぽ（横長キーアート）", H,
    "A happy sweet key-art: a pastel candy fashion shopping street on Uranus at dusk, a big bunch of colourful shiny balloons (pink, mint, "
    "lavender, yellow, sky blue) floating up in the foreground on curly strings, confetti and little stars in the air, shop windows glowing "
    "along the street, fairy lights overhead. No people. Horizontal 16:9.")

q = {
    "note": "依頼主 2026-12-08（天王星は歩いて回る星：風船さんぽ＝風船を持って天王星のファッション通りを歩くと、通りのブースにみんなのグッズ）。"
    "みんなで使い回す絵だけ（メンバーごとの絵は描かない・風船はコードで描く）。天王星の絵は上限約200円（質優先：通り2枚は high）。",
    "dir": "../../../design/cast/uranus-walk",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/uranus-walk/costs.md",
    "maxYen": 120,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/uranus-walk-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
