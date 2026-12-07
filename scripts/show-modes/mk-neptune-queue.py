#!/usr/bin/env python3
"""Write design/neptune-show-art-queue.json: 海王星のショー's shared pictures (client 2026-12-07) — the glass aquarium tunnel
in the deep sea with arcade cabinets swimming by like glowing fish (深海の水族館) and the dive from the sunlit water to the
abyss in a little submarine (潜水艦ダイブ). Shared art only (no member is painted: their Neptune bubble figures and their games'
covers go in by code). GPT-2.5 Sunburst medium, the Neptune home's own look as the reference.

  python3 scripts/show-modes/mk-neptune-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a dreamy anime film background of Neptune's deep sea: deep sapphire "
    "and teal water, glowing bioluminescent cyan, aqua, violet and magenta lights, soft god-rays from far above, drifting bubbles and tiny "
    "glowing motes, high-end anime film key-art quality like a cinematic anime movie background, soft painterly lighting, rich detail, crisp "
    "clean edges. NOT photoreal, NOT a 3D render. No people, no characters. No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
REF = ["apps/web/public/planets/bg-neptune.webp"]
V, H, S = (864, 1536), (1536, 864), (1024, 1024)
items = []


def add(id, ja, size, prompt, cut=False, refs=REF):
    it = {
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": size[0],
        "h": size[1],
        "size": list(size),
        "quality": "medium",
        "always": False,
        "refs": refs,
        "prompt": prompt + (CUT if cut else "") + " " + STYLE,
    }
    if cut:
        it["cut"] = True
    items.append(it)


# ── 深海の水族館 ──
add("deep", "水族館：トンネルの外の深い海（縦）", V,
    "Looking out into open deep blue water of Neptune's sea from inside an aquarium: soft god-rays slanting down from far above, distant "
    "silhouettes of coral towers and glowing anemones on a faraway seabed in the lowest part, a few far jellyfish glowing faintly, sparkling "
    "bubbles and motes. The middle of the picture is open water with nothing in it (room for big things to swim there). Vertical 9:16.")
add("deep-wide", "水族館：トンネルの外の深い海（横）", H,
    "Looking out into open deep blue water of Neptune's sea from inside an aquarium: soft god-rays slanting down from far above, distant "
    "silhouettes of coral towers and glowing anemones on a faraway seabed along the bottom, a few far jellyfish glowing faintly, sparkling "
    "bubbles and motes. The middle of the picture is open water with nothing in it (room for big things to swim there). Horizontal 16:9.")
for k, size, shape in [("v", V, "tall vertical 9:16"), ("h", H, "wide horizontal 16:9")]:
    add(f"tunnel-{k}", f"水族館：ガラスのトンネルの枠（{'縦' if k == 'v' else '横'}・ガラス部分はマゼンタ）", size,
        f"The INSIDE of an underwater glass AQUARIUM TUNNEL seen looking straight along it, {shape}: elegant curved arches of polished "
        "pearl-white and silver ribs with tiny glowing cyan rivet lights frame the view, a few arch ribs receding into the distance, a soft "
        "glowing walkway floor along the bottom edge with little round floor lamps. EVERY glass pane between the ribs (all of the view out "
        "into the water, which is most of the picture) is one perfectly flat solid pure magenta (#FF00FF) colour with nothing on it. Only the "
        "ribs, the arch frames and the walkway floor are painted.")
for k, look in [
    ("a", "a deep navy and pearl-white body with glowing cyan neon trim, translucent shimmering fins like a tropical fish on its sides and a flowing translucent tail fin at its back, little glowing portholes"),
    ("b", "a violet and teal lacquered body with glowing magenta neon trim, frilly translucent jellyfish-like fins along its sides and soft glowing tendrils trailing from its base, little star lamps"),
    ("c", "a turquoise and gold body with glowing aqua neon trim, shell-like scalloped panels like a nautilus, translucent pectoral fins and a fan tail, little pearl lamps"),
]:
    add(f"cabinet-{k}", f"泳ぐゲーム筐体{k.upper()}（切り抜き・画面はマゼンタ）", V,
        "ONE single magical ARCADE GAME CABINET that swims like a big glowing deep-sea fish, seen straight from the FRONT, upright and centred, "
        f"the whole cabinet in frame with margin around it: {look}. A glowing marquee panel at its top (blank, no letters). Its big SCREEN in "
        "the upper middle is one perfectly flat solid pure magenta (#FF00FF) rectangle (taller than wide, about 3:4) with nothing on it. "
        "Below the screen a control deck with a joystick and two round glowing buttons. Gorgeous, cute, magical.", cut=True)
for k, look in [("a", "a large round bell jellyfish glowing soft cyan and violet with long flowing ribbon tentacles"), ("b", "a small pink-magenta jellyfish with frilly glowing edges and fine trailing threads")]:
    add(f"jelly-{k}", f"光るクラゲ{k.upper()}（切り抜き）", S, f"ONE single bioluminescent JELLYFISH: {look}, translucent and luminous. Centred with empty margin.", cut=True)
add("fish", "光る小魚の群れ（切り抜き）", H,
    "A small SCHOOL of about twenty little glowing fish swimming together to the RIGHT in a loose flowing shoal, slim silver-cyan bodies with "
    "luminous aqua stripes and tiny glowing eyes. The shoal fills the middle band of the picture.", cut=True)
add("manta", "光るマンタ（切り抜き）", H,
    "ONE single graceful MANTA RAY gliding to the RIGHT seen from slightly below, deep indigo with glowing cyan bioluminescent patterns along "
    "its wings and edges. The whole manta in frame, centred, empty margin.", cut=True)
add("whale", "遠くのクジラ（切り抜き）", H,
    "ONE single huge gentle WHALE swimming to the RIGHT far away, a soft blue-teal silhouette with faint glowing lines and spots, seen from the "
    "side. The whole whale in frame, centred, empty margin.", cut=True)
# ── 潜水艦ダイブ ──
for k, look in [
    ("a", "a round cute yellow-and-cream submarine with a pearl-white trim, little side fins, a spinning propeller at its back, a periscope, round rivets, a bright headlamp at its nose"),
    ("b", "a sleek rounded teal-and-pearl submarine with gold trim, little glowing cyan lamps along its side, stubby fins, a propeller at its back, a bright headlamp at its nose"),
]:
    add(f"sub-{k}", f"小さな潜水艦{k.upper()}（横向き・切り抜き・窓はマゼンタ）", H,
        f"ONE single small adorable SUBMARINE for one person, seen exactly from the SIDE facing RIGHT: {look}. On its upper middle a LARGE ROUND "
        "COCKPIT WINDOW (big, about a third of the submarine's length) whose glass is one perfectly flat solid pure magenta (#FF00FF) circle "
        "with nothing on it, framed by a thick polished brass porthole ring. The whole submarine in frame, centred, empty margin.", cut=True)
add("seabed", "深海の海底の帯（横につながる・切り抜き）", H,
    "A long horizontal strip of the DEEP ABYSS SEABED seen from the side: dark blue-violet rocks and soft sand, glowing bioluminescent coral, "
    "tube worms and anemones in cyan, magenta and violet, little glowing mushrooms and sea pens, filling the LOWER THIRD of the picture edge "
    "to edge (left edge to right edge, so it can repeat sideways); the rest is empty.", cut=True)
add("reef", "明るい浅瀬の岩とサンゴ（横につながる・切り抜き）", H,
    "A long horizontal strip of a SUNLIT SHALLOW REEF seen from the side: colourful coral, sea fans and soft rocks in turquoise, coral pink and "
    "gold, swaying sea grass, filling the LOWER THIRD of the picture edge to edge (left edge to right edge, so it can repeat sideways); the "
    "rest is empty.", cut=True)
for k, look in [("a", "a tall dark rock spire with glowing violet anemones and a little ledge"), ("b", "a wide rocky arch with hanging glowing seaweed and small cyan crystals")]:
    add(f"rock-{k}", f"岩{k.upper()}（切り抜き）", S, f"ONE single deep-sea {look}, seen from the side. The whole rock in frame, centred, empty margin.", cut=True)
add("kelp", "ゆれる海藻（切り抜き）", V,
    "A tall cluster of three long swaying KELP strands growing up from a small rock, green-teal with soft golden light on the leaves. The "
    "whole kelp in frame, centred, empty margin.", cut=True)
add("angler", "深海のチョウチンアンコウ（切り抜き）", S,
    "ONE single cute DEEP-SEA ANGLERFISH facing RIGHT with a glowing aqua lure dangling in front of it, round dark violet body with soft glowing "
    "spots, big friendly eyes. The whole fish in frame, centred, empty margin.", cut=True)
add("card-aquarium", "ショー選択カード：深海の水族館（横長キーアート）", H,
    "A gorgeous key-art: inside a glass aquarium tunnel in Neptune's deep sea, glowing arcade game cabinets with fish fins and tails swim by "
    "outside the glass like big luminous fish among jellyfish and a manta ray, their screens glowing, god-rays from above. Horizontal 16:9.")
add("card-dive", "ショー選択カード：潜水艦ダイブ（横長キーアート）", H,
    "A thrilling key-art: a small cute submarine with a bright headlamp diving down from sunlit blue water into the deep dark abyss, where "
    "glowing arcade game cabinets stand on the seabed among bioluminescent coral, a cone of light from the submarine, bubbles. Horizontal 16:9, "
    "the submarine upper left, nobody visible in it.")

q = {
    "note": "依頼主 2026-12-07（海王星のショー：深海の水族館＝ガラスのトンネルの外を泳ぐゲーム筐体、潜水艦ダイブ＝浅瀬から深海へ潜って海底の筐体にドッキング）。"
    "みんなで使い回す絵だけ（メンバーごとの絵は描かない）。海王星の絵は上限約200円（質優先）。",
    "dir": "../../../design/cast/neptune-show",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/neptune-show/costs.md",
    "maxYen": 120,
    "expectYen": 3.2,
    "items": items,
}
json.dump(q, open("design/neptune-show-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
