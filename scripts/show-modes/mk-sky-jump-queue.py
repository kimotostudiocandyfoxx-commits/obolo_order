#!/usr/bin/env python3
"""Write design/sky-jump-art-queue.json: the few shared pictures of the sky jump (client 2026-12-08 — from inside every
動かして遊ぶ ride you jump into the sky and choose where to land). Most of each planet's lift-off is drawn in code
(the ramp's stripes, the light pillar, the wave, the aurora, the balloons); only the things code draws badly are painted:
Mercury's magic circle and one magic wing (mirrored and flapped in code), Neptune's whale, Saturn's jump ramp.
Shared art only (no member is painted). GPT-2.5 Sunburst, each planet's home as the style reference, cut out.

  python3 scripts/show-modes/mk-sky-jump-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - high-end anime film key-art quality, soft painterly lighting, "
    "glowing magical light, rich detail, crisp clean edges. NOT photoreal, NOT a 3D render. No people, no characters. "
    "No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
S, H = (1024, 1024), (1536, 864)
items = []


def add(id, ja, size, prompt, ref):
    items.append({
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": size[0],
        "h": size[1],
        "size": list(size),
        "quality": "medium",
        "always": False,
        "refs": [f"apps/web/public/planets/bg-{ref}.webp"],
        "prompt": prompt + CUT + " " + STYLE,
        "cut": True,
    })


add("mercury-circle", "水星：船の下にひらく魔法の錬成陣（ななめ上から・楕円）", H,
    "ONE glowing MAGIC TRANSMUTATION CIRCLE lying flat on the ground, seen from a low three-quarter angle so it is a wide flat ellipse "
    "filling the picture's width: concentric rings of luminous aurora-cyan and soft gold light, an inner hexagram and a ring of "
    "mysterious glowing rune symbols (abstract shapes, not letters), tiny sparkles and motes of light rising from its lines, a soft "
    "inner glow. Bright lines on its own, no ground, no water.", "mercury")
add("mercury-wing", "水星：船から生える巨大な魔法の羽（片方・左の羽・根もとは右下）", S,
    "ONE single huge MAGICAL FEATHERED WING (a LEFT wing), spread wide open and seen from the front: its root at the lower RIGHT corner "
    "of the picture, the long layered feathers sweeping up and out to the upper LEFT, glowing translucent feathers in aurora colours "
    "(cyan, violet and soft gold) with luminous edges, sparkles drifting off the tips. Only the one wing, nothing attached to it.", "mercury")
add("neptune-whale", "海王星：海面から跳ねあがるやさしいクジラと潮吹き（神秘的・こわくない）", S,
    "ONE big friendly gentle WHALE breaching straight up out of the sea toward the viewer's upper side, seen from the side at a slight "
    "angle, its body rising in a graceful arc, a calm happy closed-eye smile, soft deep-teal and indigo skin with glowing bioluminescent "
    "spots and patterns, a tall bright fountain of sparkling water SPOUTING high up from its blowhole to the top of the picture, a ring "
    "of splash and foam around its body where it leaves the water. Magical and gentle, not scary.", "neptune")
add("saturn-ramp", "土星：レースの道からせりあがるジャンプ台（パステルのレコード調）", S,
    "ONE cute pastel JUMP RAMP for a toy race kart, seen from behind and slightly above as if driving up to it: a smooth curved ramp "
    "rising from the bottom of the picture up to a lip in the middle, its surface striped like the grooves of a glossy pastel vinyl "
    "record (lavender, mint and pink), little glowing light bulbs along both edges, two small checkered flags on the lip, sparkles "
    "around it. The ramp alone, no road around it.", "saturn")

q = {
    "note": "依頼主 2026-12-08（乗り物ごとの上空ジャンプ：旅の途中で上空へ飛び、降りる場所を選んで着地し、旅を続ける）。各惑星の飛び上がりはほぼコードで描き、コードで描きにくいものだけ描く：水星の錬成陣と魔法の羽（片方を左右反転して羽ばたかせる）、海王星のクジラ、土星のジャンプ台。上限300円。",
    "dir": "../../../design/cast/sky-jump",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/sky-jump/costs.md",
    "maxYen": 120,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/sky-jump-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
