#!/usr/bin/env python3
"""Write design/pluto-show-art-queue.json: 冥王星のショー's shared pictures (client 2026-12-07) — books crossing a starry snowy
night as shooting stars that open in the air (本の流れ星) and a sled ride down a snowfield under the aurora past glowing
book lanterns (雪原のそり). Shared art only (no member is painted: their Pluto figures, their book covers and their words go in
by code). GPT-2.5 Sunburst, the Pluto home's own look as the reference; the four big skies at high quality.

  python3 scripts/show-modes/mk-pluto-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a dreamy anime film background of Pluto: a calm snowy night, deep "
    "violet and indigo sky full of stars, soft lavender snow with sparkles, warm amber lantern light, faint aurora ribbons in mint, teal and "
    "pink, high-end anime film key-art quality like a cinematic anime movie background, soft painterly lighting, rich detail, crisp clean "
    "edges. NOT photoreal, NOT a 3D render. No people, no characters. No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
REF = ["apps/web/public/planets/bg-pluto.webp"]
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


# ── 本の流れ星 ──
SKY = ("A vast quiet STARRY NIGHT SKY over Pluto: a deep violet-to-indigo sky thick with stars and a soft milky way band, a few faint "
       "shooting-star streaks, very faint aurora ribbons, gentle snow drifting; along the very bottom a low line of soft snowy hills with a "
       "few tiny warm lanterns and a small far library tower silhouette. Most of the picture (the upper three quarters) is open sky with "
       "nothing big in it (room for things to fly across).")
add("sky", "流れ星：冥王星の星空（縦）", V, SKY + " Vertical 9:16.", quality="high")
add("sky-wide", "流れ星：冥王星の星空（横）", H, SKY + " Horizontal 16:9.", quality="high")
add("book-open", "空で開く魔法の本（正面・切り抜き・ページはマゼンタ）", H,
    "ONE single magical OPEN BOOK floating in the air seen straight from the FRONT, wide open flat towards the viewer, an elegant old "
    "hardcover with a deep navy cover edged in gold filigree, a gold ribbon bookmark hanging below, soft golden sparkles and a few loose "
    "glowing pages fluttering off its edges, a warm glow under it. BOTH of its big open PAGES (the left page and the right page, which "
    "are most of the book) are each one perfectly flat solid pure magenta (#FF00FF) area with nothing on them. The whole book in frame, "
    "centred, empty margin.", cut=True)
add("book-closed", "飛ぶ閉じた本（正面・切り抜き・表紙はマゼンタ）", V,
    "ONE single closed magical HARDCOVER BOOK seen straight from the FRONT, upright, a thick old book with a gold-trimmed spine edge on its "
    "left and gilded page edges visible on its right, golden corner guards. Its whole FRONT COVER panel inside the gold frame is one "
    "perfectly flat solid pure magenta (#FF00FF) rectangle (taller than wide, about 3:4) with nothing on it. The whole book in frame, "
    "centred, empty margin.", cut=True)
add("star", "流れ星の頭の光（切り抜き）", S,
    "ONE single bright four-pointed STAR SPARKLE glowing warm white-gold with soft long diffraction spikes and a gentle halo, centred.", cut=True)
# ── 雪原のそり ──
AUR = ("Looking DOWN a long gentle SNOWY SLOPE on Pluto from where a sled would start: a wide smooth lavender-white snowfield running away "
       "into the distance towards low snowy hills and a far library tower with warm windows, a few small snowy pine trees far away, big "
       "beautiful AURORA curtains in mint green, teal and pink across a starry violet sky. The snowfield fills the lower half and is smooth and "
       "empty in the middle (room for things to be placed on it), the horizon at about the middle of the picture.")
add("aurora", "そり：オーロラの雪原（縦）", V, AUR + " Vertical 9:16.", quality="high")
add("aurora-wide", "そり：オーロラの雪原（横）", H, AUR + " Horizontal 16:9.", quality="high")
add("sled", "木のそり（後ろから・切り抜き）", S,
    "ONE single small cute wooden SLED seen exactly from BEHIND and slightly above, as if you were following it: two curved wooden runners "
    "with brass tips curling up at the front, a slatted wooden seat, a tall curved wooden BACKREST at the back facing the viewer (it fills the "
    "lower middle of the sled), a red knitted blanket over the backrest edge, a little brass lantern hanging at one side, a sprinkle of snow "
    "on it. Empty seat, nobody on it. The whole sled in frame, centred, empty margin.", cut=True)
add("post", "本のランタン柱（正面・切り抜き・表紙はマゼンタ）", V,
    "ONE single cosy BOOK LANTERN POST standing in the snow, seen from the FRONT: a short sturdy dark wooden post with a little snowy pointed "
    "roof, a warm glowing brass lantern hanging from a hook at one side, a little stack of snow at its foot; on the front of the post at "
    "the top a wooden display frame like a lectern holding up a book cover, whose COVER area is one perfectly flat solid pure magenta "
    "(#FF00FF) rectangle (taller than wide, about 3:4) with nothing on it. The whole post in frame, centred, empty margin.", cut=True)
for k, look in [("a", "a tall slim snowy pine tree heavy with soft snow, a few tiny warm fairy lights"), ("b", "a round little snowy fir tree with a snow cap and a few glowing blue icicles")]:
    add(f"pine-{k}", f"雪の木{k.upper()}（切り抜き）", V, f"ONE single {look}, on a small mound of snow. The whole tree in frame, centred, empty margin.", cut=True)
add("drift", "雪のふくらみと氷の結晶（切り抜き）", S,
    "ONE single soft rounded SNOW MOUND with a few glowing pale-blue ice crystals poking out and sparkles, seen from the front. Centred, empty margin.", cut=True)
add("snowman", "小さな雪だるま（切り抜き）", S,
    "ONE single small cute SNOWMAN with a knitted scarf in lavender and a tiny lantern beside it, seen from the front. Centred, empty margin.", cut=True)
add("card-meteor", "ショー選択カード：本の流れ星（横長キーアート）", H,
    "A gorgeous key-art: over a calm snowy night on Pluto, glowing old BOOKS fly across the starry violet sky as shooting stars with long "
    "golden tails, one book in the middle opening in the air with its pages fluttering and light spilling out, aurora and far lanterns below. "
    "Horizontal 16:9.")
add("card-sled", "ショー選択カード：雪原のそり（横長キーアート）", H,
    "A cosy thrilling key-art: a little wooden sled seen from behind gliding down a sparkling lavender snowfield under huge mint and pink "
    "aurora curtains, glowing lantern posts holding books standing in the snow along the way, snowy pines, a far library tower. Horizontal "
    "16:9, nobody visible on the sled.")

q = {
    "note": "依頼主 2026-12-07（冥王星のショー：本の流れ星＝本が流れ星になって空を横切り、空中でひらいて冒頭が読める／雪原のそり＝オーロラの下の雪原をそりで滑り、本のランタンに寄ると読める）。"
    "みんなで使い回す絵だけ（メンバーごとの絵は描かない）。冥王星の絵は上限約200円（質優先：大きな空4枚は high）。",
    "dir": "../../../design/cast/pluto-show",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/pluto-show/costs.md",
    "maxYen": 150,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/pluto-show-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
