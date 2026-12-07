#!/usr/bin/env python3
"""Write design/uranus-show-art-queue.json: 天王星のショー's shared pictures (client 2026-12-07) — a glamorous pastel fashion
runway where everyone's figure walks and poses while their goods shine on the big screen (ランウェイ), and a big capsule
gacha machine you turn by hand (ガチャ). Shared art only (no member is painted: their Uranus figures, their goods and their
colours go in by code; the capsules are drawn in code). GPT-2.5 Sunburst, the Uranus home's own look as the reference;
the four big backdrops at high quality.

  python3 scripts/show-modes/mk-uranus-queue.py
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


# ── ランウェイ ──
RUN = ("A glamorous evening FASHION SHOW RUNWAY on Uranus seen from the audience end, in one-point perspective: a long glossy pastel "
       "catwalk (pearly white with a soft pink glowing edge line on both sides and little star lights along it) runs from the very bottom "
       "of the picture straight away from the viewer up to the stage entrance in the upper middle, an arch with a shimmering curtain of "
       "light. Above the entrance hangs ONE big SQUARE screen in a glossy pastel frame with little bulbs; the screen's whole display area is "
       "one perfectly flat solid pure magenta (#FF00FF) square with nothing on it. Beside the catwalk on both sides, rows of cute audience "
       "seats in soft silhouette (dark lavender shapes, no faces), a few tiny camera flash sparkles, pastel spotlights from the ceiling "
       "crossing in the air, a violet evening sky with stars and floating hearts high above. The catwalk itself is clean and empty.")
add("runway", "ランウェイ：天王星のファッションショー会場（縦・画面はマゼンタ）", V, RUN + " Vertical 9:16; the screen in the upper third, the catwalk filling the lower two thirds.", quality="high")
add("runway-wide", "ランウェイ：天王星のファッションショー会場（横・画面はマゼンタ）", H, RUN + " Horizontal 16:9; the screen in the upper middle, the catwalk in the middle running to the bottom edge, audience on both sides.", quality="high")
# ── ガチャ ──
ROOM = ("The cosy GACHA CORNER inside a cute pastel candy toy shop on Uranus: a soft pink and baby-blue room with shelves of plush toys "
        "and capsules softly out of focus at the sides, garlands of tiny lights, balloons and stars, a round pastel rug on the floor with a "
        "warm soft spotlight from above on its EMPTY middle (room for a big machine to stand there). Calm, sweet and glowing.")
add("room", "ガチャ：天王星のおもちゃ屋さんのガチャコーナー（縦）", V, ROOM + " Vertical 9:16; the empty lit spot in the lower middle.", quality="high")
add("room-wide", "ガチャ：天王星のおもちゃ屋さんのガチャコーナー（横）", H, ROOM + " Horizontal 16:9; the empty lit spot in the lower middle.", quality="high")
add("machine", "大きなカプセルガチャの機械（正面・切り抜き・ハンドル穴はマゼンタ・出口は緑）", V,
    "ONE single big beautiful CAPSULE TOY (gacha) MACHINE seen exactly from the FRONT, standing upright: on top a big round clear glass "
    "DOME full of colourful two-tone toy capsules (pastel pink, mint, lavender, yellow, sky blue halves with white tops), a little star on "
    "top of the dome; under it a glossy pastel pink and cream body with gold trim, heart and star decorations and little bulbs. In the "
    "middle of the body's front, a round socket where a turning knob will be fitted: that socket is one perfectly flat solid pure magenta "
    "(#FF00FF) circle with nothing on it. Below it near the bottom of the body, the capsule EXIT: a rounded square opening whose inside is "
    "one perfectly flat solid pure green (#00FF00) area with nothing in it, with a little tray lip under it. NO handle, NO knob drawn. "
    "The whole machine in frame, centred, empty margin.", cut=True)
add("knob", "ガチャのハンドル（正面・切り抜き）", S,
    "ONE single chunky toy CAPSULE MACHINE TURNING KNOB seen exactly from the FRONT, perfectly symmetric about its centre: a big round "
    "glossy gold and pink hub with a heart in the middle and ONE thick rounded bar handle across it (two arms, left and right, straight "
    "through the centre), shiny highlights. Flat front view, centred exactly in the picture, empty margin.", cut=True)
add("card-runway", "ショー選択カード：ランウェイ（横長キーアート）", H,
    "A gorgeous key-art of a glamorous pastel fashion show on Uranus: a glossy glowing catwalk under crossing spotlights, camera flashes "
    "sparkling from the audience, a big glowing screen above the stage, hearts and confetti in the air, the catwalk empty and lit as if "
    "the next model is about to step out. Horizontal 16:9.")
add("card-gacha", "ショー選択カード：ガチャ（横長キーアート）", H,
    "A thrilling sweet key-art: a big pastel capsule toy machine in a cosy candy toy shop, one capsule just popped open in front of it "
    "with a burst of light, stars and sparkles spilling out (nothing visible inside the light), more capsules rolling on the rug. "
    "Horizontal 16:9.")

q = {
    "note": "依頼主 2026-12-07（天王星のショー：ランウェイ＝みんなのフィギュアがランウェイを歩いてポーズ、後ろの大画面にその人のグッズ／ガチャ＝ハンドルを回すとカプセルが出て、ひらくとだれかのグッズ）。"
    "みんなで使い回す絵だけ（メンバーごとの絵は描かない・カプセルはコードで描く）。天王星の絵は上限約200円（質優先：背景4枚は high）。",
    "dir": "../../../design/cast/uranus-show",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/uranus-show/costs.md",
    "maxYen": 150,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/uranus-show-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
