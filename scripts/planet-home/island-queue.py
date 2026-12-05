"""
Mercury island bases (client 2026-12-05, way (b)): one island per kept player ship, painted once on Seedream Pro.
The island page (マイアイランド / 〇〇のアイランド) shows the person's island, their mini boat moored at the dock and their
songs as round records on the pier; the big spinning disc of the song being played rises over the island's middle, so
the middle stays an open, pretty spot (no DJ booth, no person).

  python3 scripts/planet-home/island-queue.py design/island-art-queue.json
"""
import json, sys

out = sys.argv[1]
BASE = ("Paint ONE complete night-sea scene, vertical 9:16, a premium, richly detailed anime feature-film illustration in the "
        "style, colours and lighting of the FIRST reference picture (only its style, palette and mood - never copy its ship). "
        "LAYOUT (take ONLY the arrangement from the SECOND reference picture - never its game-like look, buttons, text, "
        "records, DJ or character): one person's small island sits in the CENTRE, a little back, on the calm night sea; "
        "{island} In the MIDDLE of the island there is an OPEN, pretty clearing or terrace (softly lit, a little garden or "
        "plaza) with NOTHING standing in its centre - no DJ booth, no turntables, no stage equipment, no statue, no tower in "
        "the centre: the space just above the island's middle (about 30% to 55% of the picture height) must stay fairly open "
        "sky and soft glow, because a big round glowing record will float there later. On the island's front-right shore a "
        "small wooden DOCK / landing with two mooring posts and a little lantern, where a small boat can moor (the dock is "
        "EMPTY, no boat). In the FOREGROUND, a wide, gently CURVED wooden boardwalk pier sweeps from the lower left to the "
        "lower right in front of the island, with small warm lanterns on short posts along it and nothing else on it "
        "(records will be placed on it later) - the pier occupies the band from about 66% to 86% of the picture height. Sky: "
        "a big full moon at the upper left, green and violet aurora ribbons, stars; distant softly lit fairy-tale castles on "
        "the horizon at both sides; the sea dark navy with a fine glittering ripple pattern reflecting the island's lights "
        "in {colour}. Keep the top 22% of the picture fairly calm sky (a title will sit there). No people, no characters, no "
        "boats, no records, no discs, no text, no letters, no logos, no UI.")

# the kept player ships (packages/shared/src/mercuryShip.ts SHIP_SCENES), each island in its ship's mood
ISLANDS = {
    "01": ("a lantern island: a small rocky island with crimson pavilions and golden dragon carvings, hundreds of glowing "
           "red and amber paper lanterns strung between curved eaves", "warm amber and red"),
    "02": ("an ice-crystal island: translucent glowing ice and crystal spires, frosted rocks, little icicles sparkling "
           "cyan", "icy cyan"),
    "03": ("a star-chart island: midnight-blue rocks with brass astrolabe ornaments, small observatory domes, constellation "
           "lines faintly glowing in the air", "deep blue and gold"),
    "04": ("a whale island: the island is the back of a gentle sleeping giant whale covered in moss and little trees, "
           "with glowing turquoise spots along its skin", "warm orange and turquoise"),
    "06": ("a steampunk island: brass pipes, cogwheels and a small brass clock tower at the island's edge, warm gas lamps "
           "and soft steam", "warm brass gold"),
    "07": ("a neon island: sleek dark rocks with glass pavilions traced by magenta and cyan neon lines, holographic "
           "lights", "magenta and cyan neon"),
    "08": ("a white-gold palace island: white marble terraces with small golden domes and colonnades at the island's "
           "edges, gold lanterns", "soft gold"),
    "09": ("a gothic island: a dark rocky island with black spires at its edges, violet glowing rose windows, iron "
           "lanterns and twisted bare trees with tiny violet lights", "violet"),
    "10": ("a coral-and-pearl mermaid island: pink coral arches, mother-of-pearl shells, strings of pearls and glowing "
           "sea anemones", "pink and pearl"),
    "11": ("a sakura island: a small rocky island with blossoming cherry trees, a vermilion torii at the side and stone "
           "lanterns, paper lanterns strung between the trees", "warm pink"),
    "12": ("a desert-oasis island: golden sand, palm trees, small carved Arabian domes and arches at its edges, brass "
           "lanterns and a little oasis pool", "warm gold"),
    "13": ("a jellyfish island: soft glowing jellyfish-like mushrooms and bioluminescent coral, translucent violet "
           "light, little floating glowing orbs", "violet and blue"),
    "14": ("a viking island: nordic rune stones, carved wooden dragon posts at its edges, round shields and warm "
           "braziers", "fiery orange"),
    "16": ("a pop party island: pastel pink and mint pavilions at its edges, bunches of balloons, string lights and "
           "candy-coloured decorations", "pastel pink"),
    "17": ("a cloud-dream island: the island rests on soft glowing clouds, pearly white rocks, small white feathered "
           "wings ornaments and tiny stars", "pale blue and white"),
    "18": ("an aurora island: silver birch trees and pale rocks with ribbons of aurora light curling around them, mint "
           "glowing flowers", "mint green"),
    "19": ("a moonlit Venetian island: black-and-gold baroque arches and a golden crescent-moon arch at its side, "
           "candelabras and warm candlelight", "warm gold"),
    "20": ("an ancient-ruins island: weathered stone ruins and broken columns at its edges overgrown with glowing vines, "
           "small floating rune stones", "lime green"),
    "21": ("an art-deco jazz island: a small black-and-gold art-deco pavilion at its side with marquee light bulbs and "
           "sunburst ornaments", "warm gold"),
    "22": ("an obsidian island: glassy black volcanic rock cracked with glowing magma veins, ember sparks, a few dark "
           "trees", "fiery orange"),
    "23": ("an origami island: white and gold folded-paper trees, paper cranes hanging on strings, washi paper "
           "lanterns", "soft gold"),
}

items = [{"id": f"island-{k}", "prompt": BASE.format(island=isl, colour=col), "w": 1152, "h": 2048, "size": [864, 1536],
          "refs": [f"apps/web/public/planets/mercury-ship/sea/sea-{k}.jpg", "design/cast/island-test/ref-layout.jpg"], "always": False}
         for k, (isl, col) in ISLANDS.items()]
redo = sys.argv[2].split(",") if len(sys.argv) > 2 and sys.argv[2] else []
if redo:
    items = [x for x in items if x["id"] in redo]
q = {"note": "依頼主 2026-12-05：水星の島のページ（マイアイランド／〇〇のアイランド）の島の土台。再生画面の船ごとに1つ、Seedream Pro で1回だけ。島の真ん中は空けておく（曲の円盤がそこに浮かぶ）、右手前に小さな船着き場（その人のミニボートをつなぐ）、手前に曲のレコードを並べる桟橋。人・船・文字なし。",
     "dir": "../../../design/cast/island", "png": False, "always": "", "redo": redo, "ledger": "design/cast/island/costs.md", "items": items}
json.dump(q, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(items))
