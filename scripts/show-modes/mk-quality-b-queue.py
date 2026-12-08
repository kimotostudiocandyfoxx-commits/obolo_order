#!/usr/bin/env python3
"""Write design/quality-b-art-queue.json: the quality pass's shared pictures (client 2026-12-08, 「クオリティが上がる部分は
随時直していって」) — no character is painted (the art-style decision is still open):

  - Neptune: 6 game-cover templates, one per game genre (アクション / パズル / レース / リズム / シューティング / クイズ); the
    game's title is laid over them in code, so they carry no letters.
  - Pluto: the open book's paper (a page texture) and its gold corner ornament (cut out).
  - Every mode: a decorative title plate for its logo (16, cut out) — the Japanese title is drawn in code over it (the model's
    kana is not reliable), so the plates carry no letters.
  - Every planet: an empty-state picture (8) — an empty display waiting for the member's first work.

GPT-2.5 Sunburst, each planet's own home background as the style reference.

  python3 scripts/show-modes/mk-quality-b-queue.py
"""
import json

NO_TEXT = "No text, no letters, no numbers, no logos, no watermark, no UI. No people, no characters, no animals."
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
V, H, S = (864, 1536), (1536, 864), (1024, 1024)
COVER = (768, 1024)
BG = lambda p: [f"apps/web/public/planets/bg-{p}.webp"]
items = []


def add(id, ja, size, prompt, refs, cut=False, quality="medium"):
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
        "prompt": prompt + (CUT if cut else "") + " " + NO_TEXT,
    }
    if cut:
        it["cut"] = True
    items.append(it)


# ---- Neptune: game cover templates ---------------------------------------------------------------------------------
NEP = (
    "STYLE: match the attached reference picture's art style - Neptune's magical bioluminescent deep sea, teal, cyan, deep blue and violet, "
    "glowing plankton and soft light rays, high-end anime film key-art quality, rich painterly detail, crisp edges, NOT photoreal, NOT 3D render. "
    "A vertical 3:4 retro-arcade GAME COVER ART (like the box art of an arcade game), dramatic and exciting, with a clean darker calm area across "
    "the upper third left empty for a title to be laid over it later, and a bright glowing focal scene in the lower two thirds. "
)
GENRES = [
    ("action", "アクション", "an underwater platform adventure: glowing coral ledges and floating stone platforms rising in steps, a treasure chest glowing at the top, sparkles, a sense of jumping and speed"),
    ("puzzle", "パズル", "an underwater puzzle: glowing jewel-like blocks and shells of different colours stacked in a neat grid inside a giant clam, light lines connecting matching pieces"),
    ("race", "レース", "an underwater race: a glowing neon race track winding through a kelp forest and coral arches, light speed streaks, checkered buoys, a finish arch far away"),
    ("rhythm", "リズム", "an underwater rhythm game: glowing jellyfish pulsing like speakers, concentric light rings and musical-note shaped bubbles, a stage of shells with spotlights"),
    ("shooting", "シューティング", "an underwater shooting game: a sleek little glowing submarine-shaped craft (no pilot visible) firing bright light beams at drifting glowing orbs, bursts of light"),
    ("quiz", "クイズ", "an underwater quiz show: a glowing stage made of shells with three big round glowing buttons, a giant question-mark-shaped coral sculpture (a shape, not a letter) and spotlights"),
]
for gid, ja, scene in GENRES:
    add(f"cover-{gid}", f"海王星：表紙のないゲームの表紙（{ja}）", COVER, NEP + "The scene: " + scene + ".", BG("neptune"))

# ---- Pluto: the open book ------------------------------------------------------------------------------------------
add("book-paper", "冥王星：開いた本の紙（紙の質感）", S,
    "A single sheet of beautiful old storybook PAPER seen perfectly flat and straight-on, filling the whole picture edge to edge: warm ivory "
    "cream paper with a soft fibrous texture, very faint deckle, a gentle warm vignette towards the edges, a few tiny pale gold flecks. "
    "Completely blank, evenly lit, no fold, no shadow, no objects. Soft painterly anime-film rendering.", BG("pluto"))
add("book-corner", "冥王星：本のページの金の角飾り（切り抜き）", S,
    "ONE ornate antique GOLD CORNER ORNAMENT for a storybook page, an L-shaped filigree flourish with tiny stars, a crescent moon and "
    "snowflake curls, shiny gold leaf with soft highlights, shaped to fit the TOP-LEFT corner of a page (the two arms run along the top edge "
    "and the left edge). Seen flat from the front, centred, empty margin. Soft painterly anime-film rendering.", BG("pluto"), cut=True)

# ---- the 16 mode title plates --------------------------------------------------------------------------------------
PLATE = (
    "ONE ornate decorative TITLE PLATE / emblem for a game mode's logo, seen flat from the front, wide horizontal shape, symmetric: a big "
    "empty smooth central banner area (one calm flat colour, clearly empty, where a title will be written later) framed by {deco}. "
    "Glossy, jewel-like, premium anime game logo quality, crisp clean edges, soft glow. The whole plate in frame, centred, empty margin. "
    "STYLE: match the attached reference picture's colours and mood."
)
MODES = [
    ("saturn", "cypher", "土星：サイファー", "a pastel vinyl record behind it, chrome microphone and sparkles, candy pink and lavender neon"),
    ("saturn", "race", "土星：レコードレース", "a checkered pastel finish flag, a vinyl record wheel and speed streaks, pastel rainbow colours"),
    ("jupiter", "party", "木星：パーティー", "a golden crown, confetti, fireworks and forest leaves, warm gold and emerald green"),
    ("jupiter", "trip", "木星：森の旅", "butterfly wings, ferns, little glowing mushrooms and a tiny propeller plane silhouette, emerald and amber"),
    ("mercury", "parade", "水星：船のパレード", "a ship's wheel, aurora ribbons, lanterns and ocean waves, teal, aqua and moonlight silver"),
    ("mercury", "islands", "水星：島めぐり", "a tiny tropical island with a palm, a compass rose and waves, aqua blue and sunny gold"),
    ("mars", "drivein", "火星：空のドライブインシアター", "a retro marquee with light bulbs, film reels and a neon star, hot pink, red and purple neon"),
    ("mars", "ufo", "火星：UFOチェイス", "a glossy flying saucer, light beams and neon stars, magenta, violet and chrome"),
    ("venus", "dial", "金星：ダイヤルを回す", "an antique rose-gold radio dial with sound waves and music notes (shapes), sunset pink and peach"),
    ("venus", "surf", "金星：雲のサーフィン", "a pastel surfboard, fluffy clouds and a curling cloud wave, sunset peach, coral and gold"),
    ("neptune", "aquarium", "海王星：深海の水族館", "an aquarium arch, jellyfish, bubbles and glowing coral, teal, cyan and violet"),
    ("neptune", "dive", "海王星：潜水艦ダイブ", "a little yellow submarine porthole, bubbles and a sonar ring, deep blue and teal with yellow"),
    ("pluto", "meteor", "冥王星：本の流れ星", "an open storybook with shooting stars streaming out, snowflakes and a crescent moon, midnight blue, silver and gold"),
    ("pluto", "sled", "冥王星：雪原のそり", "a wooden sled, aurora ribbons, lanterns and snowflakes, icy blue, green aurora and warm lantern gold"),
    ("uranus", "runway", "天王星：ランウェイ", "camera flash sparkles, a runway spotlight, hearts and a pastel planet ring, cotton-candy pink, lavender and gold"),
    ("uranus", "walk", "天王星：風船さんぽ", "a bunch of shiny colourful balloons on curly strings, hearts and little stars, pastel pink, mint and butter yellow"),
]
for planet, mode, ja, deco in MODES:
    add(f"logo-{planet}-{mode}", f"ロゴの台座：{ja}", H, PLATE.format(deco=deco), BG(planet), cut=True)

# ---- the 8 empty states --------------------------------------------------------------------------------------------
EMPTY = (
    "A gentle, welcoming EMPTY DISPLAY waiting for its first artwork, in the world of {world}: {display}, completely EMPTY in the middle "
    "(a plain soft glowing blank area where a picture will be shown later), softly spotlit from above, a few floating sparkles, a calm and "
    "hopeful mood, the surroundings fading softly to the edges. Vertical 3:4. "
    "STYLE: match the attached reference picture's art style, high-end anime film key-art quality, rich painterly detail, NOT photoreal."
)
EMPTIES = [
    ("saturn", "pastel candy clouds and vinyl records", "a pastel record-shaped display stand with a blank glowing round frame"),
    ("jupiter", "a sunlit magical forest", "an empty golden picture frame on a mossy easel among ferns and fireflies"),
    ("mercury", "an aurora sea at night", "an empty frame on a little wooden pier with lanterns, the aurora reflected on the water"),
    ("mars", "a neon drive-in city", "an empty glowing cinema screen frame with marquee light bulbs on a neon stage"),
    ("venus", "a sunset sea of clouds", "an empty rose-gold radio-shaped frame floating on soft sunset clouds"),
    ("neptune", "a bioluminescent deep sea", "an empty ornate arcade cabinet screen frame among glowing coral and jellyfish"),
    ("pluto", "a snowy library night", "an empty open book on a lectern with blank glowing pages, lanterns and falling snow"),
    ("uranus", "a pastel fashion street", "an empty boutique display window frame with a pastel awning, hearts and balloons"),
]
for planet, world, display in EMPTIES:
    add(f"empty-{planet}", f"作品が0〜1個のときの絵：{planet}", COVER, EMPTY.format(world=world, display=display), BG(planet))

q = {
    "note": "依頼主 2026-12-08（クオリティが上がる部分は随時直す・キャラは描かない）。海王星の表紙6・冥王星の本2・モードのロゴ台座16・空っぽの絵8。"
    "文字はぜんぶコードで重ねる（絵には文字を入れない）。",
    "dir": "../../../design/cast/quality-b",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/quality-b/costs.md",
    "maxYen": 300,
    "expectYen": 5,
    "items": items,
}
json.dump(q, open("design/quality-b-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
