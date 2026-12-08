#!/usr/bin/env python3
"""Write design/quality-a1-art-queue.json: the rides' quality pass (client 2026-12-08 「クオリティが上がる部分は随時直して」).
Saturn, Mars, Venus, Pluto rides: each ride's vehicle is the SAME one as on the home (the home's 左奥 picture as the
reference), painted from behind for the ride view; the Saturn race's start gate and its roadside pieces; Venus's radio
towers (things to steer toward); Pluto's ski jump for the sky jump. Shared art only (nobody is painted — the rider is
your own back view, put in the seat in code). GPT-2.5 Sunburst, cut out.

  python3 scripts/show-modes/mk-quality-a1-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference pictures' art style exactly - high-end anime film key-art quality, soft painterly lighting, "
    "glowing magical light, rich detail, crisp clean edges. NOT photoreal, NOT a 3D render. No people, no characters, nobody in it. "
    "No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
S, T, H = (1024, 1024), (1024, 1536), (1536, 1024)
HO = "apps/web/public/planets/home-objects"
items = []


def add(id, ja, size, prompt, refs, quality="medium"):
    items.append({
        "id": id,
        "ja": ja,
        "model": "openai:gpt-image@2.5-sunburst",
        "w": size[0],
        "h": size[1],
        "size": list(size),
        "quality": quality,
        "always": False,
        "refs": refs,
        "prompt": prompt + CUT + " " + STYLE,
        "cut": True,
    })


# --- the vehicles, from behind (the first reference is the home's own vehicle: same design, colours, materials) ---
add("saturn-kart-back", "土星：ホームと同じパステルのレコードカート（真うしろ・少し上から・座席は空）", S,
    "The EXACT same toy race kart as the first reference picture (same pastel mint, pink and lavender body, the glossy vinyl-record "
    "decals, record-disc wheels, the pink cushioned seat, the little heart, the curved mint tonearm bar over the back) but seen from "
    "DIRECTLY BEHIND and a little above, as a player's kart in a racing game: the back of the seat in the middle of the picture, "
    "the EMPTY cushioned seat facing away from us (nobody in it), the two big rear record wheels at the lower left and right corners, "
    "the tonearm bar arching over the seat back, two small glowing exhaust lights at the back. Symmetrical. The kart fills the "
    "lower 80% of the picture width.", [f"{HO}/saturn-ride.webp", "apps/web/public/planets/saturn/race/kart.webp"], "high")
add("mars-ufo-back", "火星：ホームと同じ赤いUFO（うしろ・少し上から・操縦席はガラスなしで空）", H,
    "The EXACT same flying saucer as the first reference picture (deep crimson-red chrome hull, rings of glowing neon-pink lights "
    "along its rim, the glossy dark cockpit seat) but seen from BEHIND and a little above, flying away from us: a wide flat ellipse "
    "filling the picture's width, its top centre an OPEN round cockpit with NO glass dome (the dome removed), one empty round pilot "
    "seat inside facing away from us (nobody in it), a soft pink glow from under the rim, small engine lights at the back edge. "
    "Symmetrical.", [f"{HO}/mars-ride.webp"], "high")
add("venus-board-back", "金星：ホームと同じ夕焼け色のサーフボード（うしろから・先が奥へ）", T,
    "The EXACT same surfboard as the first reference picture (glossy board painted like a pink and peach sunset sky with a gold "
    "rim, a soft rose stripe down its middle and the little gold star near its tail) but seen from BEHIND as a surfer's board in a "
    "game: lying flat and pointing AWAY from us into the distance, its rounded tail at the bottom centre of the picture and its "
    "pointed nose at the top centre, in steep perspective (the tail wide, the nose narrow), a small soft spray of glowing peach "
    "cloud foam trailing off the tail at the very bottom. Nothing standing on it.", [f"{HO}/venus-ride.webp", "apps/web/public/planets/venus-show/board.webp"], "high")

# --- the Saturn race ---
add("saturn-gate", "土星：レースのスタートゲート（パステルのレコード・まんなかに丸い表示板）", H,
    "ONE cute pastel START GATE arch for a toy kart race, seen from the front as the karts drive under it: two tall pillars like "
    "stacks of glossy pastel vinyl records (lavender, mint, pink) with little light bulbs, joined at the top by a curved arch "
    "shaped like a record's tonearm with a big ROUND blank glowing display disc in its centre (empty, plain soft-white, for a "
    "number to be shown later), pastel pennant flags and tiny stars, a checkered strip along the arch. The gate alone, nothing "
    "under it, open in the middle.", ["apps/web/public/planets/bg-saturn.webp", f"{HO}/saturn-ride.webp"])
for k, ja, what in [
    ("a", "巨大なパステルのジュークボックスの塔", "a GIANT pastel JUKEBOX shaped like a tower, glowing arched top with soft rainbow lights, little records inside its window, standing on a pink cloud base"),
    ("b", "わたあめの雲の木（レコードがぶら下がる）", "a fluffy pastel COTTON-CANDY CLOUD TREE (pink and lavender puffs) with small glossy vinyl records and tiny stars hanging from its branches like fruit, on a short swirly trunk"),
    ("c", "レコードを積んだ灯台", "a tall LIGHTHOUSE made of a stack of glossy pastel vinyl records, its top a glowing turntable lamp sending a soft pastel beam, little windows of light"),
    ("d", "ターンテーブルのメリーゴーランド", "a cute pastel CAROUSEL whose roof is a spinning vinyl record and whose base is a turntable, little star lights and pastel horses-shaped kororin seats (empty, no characters), glowing"),
]:
    add(f"saturn-side-{k}", f"土星：コースわきの景色（{ja}）", T,
        f"ONE roadside landmark for a dreamy pastel space-record race course: {what}. Seen from the front at eye level, standing on its own.",
        ["apps/web/public/planets/bg-saturn.webp", "apps/web/public/planets/saturn/race/sky-a.webp"])

# --- Venus: radio towers to steer toward ---
for k, what in [
    ("a", "a slender ROSE-GOLD RADIO TOWER standing on a small sunset cloud island, rings of warm glowing light around its mast, a big glowing beacon orb at its top, little dangling lights, soft radio-wave rings of light around the top"),
    ("b", "a cute floating BALLOON SPEAKER: a striped pink-and-cream hot-air balloon whose basket is a round vintage radio speaker with a glowing gold grille, soft rings of sound-light and little glowing music-note sparkles around it"),
]:
    add(f"venus-beacon-{k}", "金星：遠くからでも見える目印（ラジオ塔／風船スピーカー）", T,
        f"ONE landmark seen from afar over a sea of sunset clouds: {what}. Seen from the front, standing alone, glowing so it can be seen from far away.",
        ["apps/web/public/planets/bg-venus.webp", "apps/web/public/planets/venus-show/balloon.webp"])

# --- Pluto: the sky jump's ski jump ---
add("pluto-skijump", "冥王星：上空ジャンプのスキージャンプ台（雪・ランタン・うしろから）", S,
    "ONE snowy SKI-JUMP RAMP for a little wooden sled, seen from behind and a little above as if sliding down to it: a smooth "
    "curved snow ramp rising from the bottom of the picture to a lip in the middle, packed snow with sled tracks, little glowing "
    "lanterns on posts along both edges, snow sparkles. The ramp alone.", ["apps/web/public/planets/bg-pluto.webp", f"{HO}/pluto-ride.webp"])

q = {
    "note": "依頼主 2026-12-08（クオリティの提案を随時直す）。土星・火星・金星・冥王星の旅：ホームと同じ乗り物をうしろから（土星のカート・火星のUFO・金星のボード）、土星のスタートゲートとコースわきの景色4つ、金星の目印2つ、冥王星のスキージャンプ台。上限350円。",
    "dir": "../../../design/cast/quality-a1",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/quality-a1/costs.md",
    "maxYen": 200,
    "expectYen": 8,
    "items": items,
}
json.dump(q, open("design/quality-a1-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
