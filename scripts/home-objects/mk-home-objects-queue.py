#!/usr/bin/env python3
"""Write design/home-objects-art-queue.json: the three things on every planet home (client 2026-12-08).

The client: 「全惑星ホームの背景画像に手前の左側にその星に見合った椅子やソファーなどを用意し、そこをタップしたら…手放しで見る
だけで遊べるやつが始まる。左奥側に各星の乗り物を用意する…旅に出る…動かして遊ぶモードに突入する。そして右奥にプロフィール的な
ものを置く。」 Uranus: no vehicle (the one planet where you walk) — a bunch of balloons you take and walk with.

  seat  (front left)  → 見て楽しむ
  ride  (back left)   → 動かして遊ぶ
  mine  (back right)  → your own place (マイ…)

Each is one cut-out object on a flat grey ground (Runware's background removal makes the PNG), painted with the planet's own
home picture as the style reference, seen in the same gentle three-quarter view from a little above so all three sit on
the home's ground. GPT-2.5 Sunburst, medium. `python3 scripts/home-objects/mk-home-objects-queue.py [id ...]` — ids
given: only those go in "redo" (painted again).
"""
import json
import sys

V = "openai:gpt-image@2.5-sunburst"
VIEW = ("Seen in a gentle three-quarter view from slightly above (as from a few steps away, eye level a little above it), turned "
        "slightly toward the RIGHT. The whole object in frame, centred, generous empty margin around it, standing on its own "
        "(a soft small contact shadow right under it is fine).")
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no floor, no scenery, no shadow on the background."
NO = ("NOT photoreal, NOT a 3D render, NOT a plastic toy. No people, no characters, no animals, nobody sitting or riding. No text, no "
      "letters, no numbers, no logos, no watermark, no UI.")

STYLE = {
    "saturn": "a dreamy pastel candy anime world of Saturn: cotton-candy lavender, peach, mint and baby-pink, glossy vinyl records, "
              "rainbow light, soft puffy clouds and little sparkles",
    "jupiter": "a lush golden fairy-tale forest of Jupiter: deep greens, warm honey-gold sunlight, moss, ferns and fireflies, warm "
               "wood and gold trim",
    "mercury": "a fantasy anime night by Mercury's sea: deep navy and teal, green-violet aurora light, warm golden lantern glow, "
               "moonlit highlights",
    "mars": "a neon sci-fi night on Mars: deep crimson and wine-red, violet and hot-magenta neon light, chrome, glowing crystal accents",
    "venus": "a dreamy sunset above the clouds of Venus: warm peach, rose-pink, apricot and gold light, rose-gold metal, soft lavender "
             "shadows",
    "neptune": "Neptune's glowing deep sea: sapphire and teal, bioluminescent cyan, aqua, violet and magenta lights, pearls, coral and "
               "little bubbles",
    "pluto": "a calm moonlit snowy night on Pluto: deep indigo and silver-blue, soft snow, warm amber lantern and fire glow, gothic "
             "dark wood",
    "uranus": "a dreamy pastel candy world of Uranus: cotton-candy pink, baby blue, lavender and butter yellow, glossy toy-like "
              "shapes, little stars and hearts",
}


def style(p: str) -> str:
    return (f"STYLE: match the attached reference picture's art style, palette and lighting exactly - {STYLE[p]}; high-end anime "
            f"film key-art quality, clean line art, soft painterly cel shading, glossy highlights, rich charming detail, crisp clean "
            f"edges, so it looks painted into that very picture. {NO}")


OBJ = {
    # ── 土星 ──
    "saturn-seat": ("土星：DJブースの丸いソファ（すわる→サイファー）",
                    "ONE cute round DJ-BOOTH LOUNGE SOFA: a plush curved half-moon sofa in lavender and peach velvet with tufted "
                    "buttons, heart cushions, wrapping around a tiny round DJ table with a glossy pastel turntable and a little vinyl "
                    "record on it, tiny star lights along the sofa's back. Inviting, cosy, made for sitting and listening."),
    "saturn-ride": ("土星：レコードのカート（のる→レース）",
                    "ONE cute little RECORD KART (a go-kart): its four wheels are small glossy vinyl records with pastel labels, a "
                    "rounded mint and baby-pink body shaped like a little turntable, a tonearm bent into a spoiler at the back, a "
                    "heart-shaped steering wheel and ONE empty padded seat, ready to race."),
    "saturn-mine": ("土星：マイレコード（ジュークボックス）",
                    "ONE cute pastel JUKEBOX: a rounded arch-topped jukebox with a rainbow glowing arch, a glass window showing a "
                    "neat row of colourful vinyl records standing inside, pastel buttons, sparkles, a soft glow. Feels like YOUR "
                    "own record collection."),
    # ── 木星 ──
    "jupiter-seat": ("木星：パーティーの玉座（すわる→パーティー）",
                     "ONE forest PARTY THRONE: a royal throne grown from a mossy old tree stump, a tall back carved with golden "
                     "swirls (like Jupiter's great storm), a deep red velvet cushion, glowing mushrooms and little flowers at its "
                     "feet, a garland of tiny warm fairy lights and paper lanterns draped over its back. Festive and inviting."),
    "jupiter-ride": ("木星：プロペラ機（のる→森の旅）",
                     "ONE cute little vintage PROPELLER PLANE (a small biplane): cream and leaf-green body with golden trim, wings "
                     "shaped a little like leaves, a big polished wooden propeller at the nose, ONE small open round cockpit with "
                     "an empty seat, chunky little wheels, parked on a tuft of grass, ready to take off. Pointing to the right."),
    "jupiter-mine": ("木星：マイアトリエ（イーゼルの小さなアトリエ）",
                     "ONE little forest ARTIST'S CORNER: a wooden easel holding a BLANK canvas (pure cream, nothing painted on it), "
                     "a small stool, pots of paint and brushes in a jar, a vine arch above it with three tiny EMPTY gold picture "
                     "frames hanging from it and a warm lantern. Feels like YOUR own little atelier."),
    # ── 水星 ──
    "mercury-seat": ("水星：小さな桟橋のビーチチェア（すわる→船のパレード）",
                     "ONE cosy wooden BEACH DECK CHAIR on a tiny round wooden pier platform: a navy-and-cream striped canvas deck "
                     "chair, a little side table with a glowing drink, a brass lantern on a post glowing warm gold, the platform's "
                     "edge just touching a ring of calm water ripples. Made for sitting and watching boats go by."),
    "mercury-ride": ("水星：ランタンの小舟（のる→島めぐり）",
                     "ONE small elegant wooden SAILING BOAT for one: a curved varnished hull with gold trim, ONE white triangular "
                     "sail with a thin gold edge, a glowing brass lantern hanging at the bow, a coil of rope, ONE empty cushioned "
                     "seat, floating with a few gentle ripples around its waterline. Pointing to the right, ready to set off."),
    "mercury-mine": ("水星：マイアイランド（小さな島）",
                     "ONE tiny round ISLAND floating on calm water: soft sand, one gently curved palm tree, a cute little cottage "
                     "with a glowing window and a round door, a wooden signpost with BLANK boards, a little mailbox, a lantern. "
                     "Feels like YOUR own island."),
    # ── 火星 ──
    "mars-seat": ("火星：ドライブインの赤いシート（すわる→ドライブインシアター）",
                  "ONE plush pair of joined red velvet CINEMA SEATS (a loveseat for two) with chrome arms and curved backs, a "
                  "striped popcorn bucket in the cup holder, a soft magenta neon glow underneath, stitched with tiny neon trim. "
                  "Made for sitting back and watching a movie."),
    "mars-ride": ("火星：UFO（のる→UFOチェイス）",
                  "ONE cute sleek FLYING SAUCER (UFO): a chrome and dark-cherry saucer with a ring of magenta and violet neon lights "
                  "around its rim, a clear glass dome cockpit on top with ONE empty seat inside, hovering a little above a soft round "
                  "glow on the ground. Ready to fly."),
    "mars-mine": ("火星：マイシアター（チケット売り場）",
                  "ONE small retro cinema TICKET BOOTH: a rounded booth with a glass window, tiny red curtains, a marquee crown on "
                  "top lined with glowing bulbs (the marquee board BLANK, no letters), chrome and crimson body, violet neon trim, a "
                  "velvet rope post beside it. Feels like YOUR own little theater."),
    # ── 金星 ──
    "venus-seat": ("金星：ラジオのそばのビロードのいす（すわる→ダイヤル）",
                   "ONE dusty-rose velvet ARMCHAIR with curved rose-gold legs, standing on a small fluffy cloud, and next to it a "
                   "little round rose-gold side table with a vintage rose-gold RADIO (a big round tuning dial, a fabric speaker "
                   "grille, a warm glow behind the dial). Made for sitting and listening to the radio."),
    "venus-ride": ("金星：雲のサーフボード（のる→雲のサーフィン）",
                   # round 2: the board was pale and half hidden in a big cloud wave — now the board is the star, the cloud
                   # only a small curl under its tail
                   "ONE big glossy SURFBOARD, clearly the main subject, lying almost flat and angled toward the viewer so its "
                   "whole top face shows: pearl-white with a bold rose-pink stripe down its middle, rose-gold rails and a small "
                   "rose-gold star near its nose, a soft shine; it rests on a SMALL low puff of fluffy sunset cloud that curls up "
                   "only a little behind its tail, a few sparkles. The board fills most of the picture's width. Pointing to the "
                   "right, ready to surf."),
    "venus-mine": ("金星：マイラジオ局（小さな放送局）",
                   "ONE tiny round RADIO STATION hut standing on a fluffy cloud: rose-gold and cream walls, a round window with a "
                   "vintage studio microphone inside, a small blank ON-AIR lamp glowing red above the door (no letters), a slim "
                   "radio antenna tower on its roof with a glowing red light at the top and little radio-wave sparkles. Feels like "
                   "YOUR own radio station."),
    # ── 海王星 ──
    "neptune-seat": ("海王星：ホタテ貝のいす（すわる→深海の水族館）",
                     "ONE giant pearly SCALLOP SHELL CHAIR: the opened shell forms a big fan-shaped backrest glowing softly in "
                     "pastel aqua and pink, a plump round pearl cushion as the seat, soft coral and glowing sea anemones at its "
                     "base, a few bubbles rising. Made for sitting and watching the sea."),
    "neptune-ride": ("海王星：黄色い潜水艦（のる→潜水艦ダイブ）",
                     "ONE cute little YELLOW SUBMARINE: a round chubby body, ONE big round porthole window on its side (empty, "
                     "softly lit inside), a periscope and a small lamp on top, a little propeller at the back, rivets and teal "
                     "trim, a few bubbles. Pointing to the right, ready to dive."),
    "neptune-mine": ("海王星：マイゲームセンター（ゲーム機）",
                     "ONE retro ARCADE GAME CABINET standing on a rock among glowing coral: a teal and violet cabinet with neon "
                     "trim, a glowing screen showing only soft abstract colour light (no game, no text), a joystick and round "
                     "buttons, little bubbles and a jellyfish-shaped light on top. Feels like YOUR own game center."),
    # ── 冥王星 ──
    "pluto-seat": ("冥王星：暖炉のそばのひじかけいす（すわる→本の流れ星）",
                   "ONE deep-blue velvet WINGBACK ARMCHAIR beside a small stone FIREPLACE with a warm crackling fire, a small "
                   "stack of old books and a brass reading lamp glowing amber, a round woven rug under them, a few snowflakes "
                   "around. Made for sitting and reading."),
    "pluto-ride": ("冥王星：木のそり（のる→雪原のそり）",
                   "ONE wooden SLED (a sledge) with gracefully curled front runners, polished dark wood with silver fittings, a "
                   "red-and-cream wool blanket folded on its seat, a small glowing lantern hanging from a hook at the front, "
                   "standing on a little patch of snow. Pointing to the right, ready to slide."),
    "pluto-mine": ("冥王星：マイ図書館（本棚のとびら）",
                   "ONE tall gothic BOOKCASE with an arched wooden DOOR built into its middle: shelves full of old books on both "
                   "sides and above, the door slightly open with a warm golden glow spilling out, a small lantern beside it, a "
                   "little snow on its top. Feels like YOUR own library."),
    # ── 天王星 ──
    "uranus-seat": ("天王星：ランウェイ最前列のいす（すわる→ランウェイ）",
                    "ONE front-row FASHION SHOW CHAIR: a cute pastel-pink velvet chair with a heart-shaped back and thin gold legs, "
                    "a little bouquet on its seat corner, a soft spotlight glow and sparkles around it, a tiny cute camera on the "
                    "floor beside it. Made for sitting and watching the show."),
    "uranus-ride": ("天王星：風船の束（もつ→風船さんぽ）",
                    "ONE big bunch of glossy pastel BALLOONS (round, heart-shaped and star-shaped, in pink, mint, lavender, butter "
                    "yellow and baby blue) with curly ribbons gathered and tied to a small pastel gift-box weight on the ground. "
                    "Light, bouncy and happy, waiting to be taken for a walk."),
    "uranus-mine": ("天王星：マイショップ（小さなグッズの屋台）",
                    "ONE little pastel GOODS CART stall on wheels: a striped pink-and-mint awning, a heart-shaped sign (BLANK, no "
                    "letters), small shelves with cute plush toys, badges and tiny goods, a string of little lights. Feels like "
                    "YOUR own little shop."),
}

items = []
for id, (ja, what) in OBJ.items():
    p = id.split("-")[0]
    items.append({
        "id": id,
        "ja": ja,
        "model": V,
        "w": 1024,
        "h": 1024,
        "size": [1024, 1024],
        "quality": "medium",
        "always": False,
        "refs": [f"apps/web/public/planets/bg-{p}.webp"],
        "cut": True,
        "prompt": f"{what} {VIEW}{CUT} {style(p)}",
    })

redo = sys.argv[1:]
q = {
    "note": "依頼主 2026-12-08（全惑星のホーム：手前の左＝すわる→見て楽しむ／左の奥＝乗り物→動かして遊ぶ／右の奥＝自分の場所。天王星は乗り物なし＝風船を持って歩く）。"
            "1つずつ切り抜き。微妙なものは OK になるまで描き直してよい（上限 600 円）。",
    "dir": "../../../design/cast/home-objects",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": redo,
    "ledger": "design/cast/home-objects/costs.md",
    "maxYen": 600,
    "budgetYen": 600,
    "expectYen": 8,
    "items": items,
}
json.dump(q, open("design/home-objects-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items", "redo:", redo)
