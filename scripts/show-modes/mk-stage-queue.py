"""Writes design/cypher-stage-art-queue.json: the Saturn cypher's per-beat stage backgrounds
(client 2026-12-07: ラッパー = night street, エモ = rainy neon city, アゲアゲ = festival stage, チル = sunset rooftop)."""
import json
import os

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a cute POP anime illustration with clean line art "
    "and soft cel shading, glossy highlights, highly detailed like a top anime film background, but COOL and stylish. "
    "NOT realistic, NOT gritty, NOT photoreal, NOT a 3D render. No people, no characters, no animals. No text, no letters, "
    "no numbers, no logos, no watermark, no UI. Vertical 9:16."
)
STAGE = (
    "In the lower middle (centre at about 62% of the height) a ROUND STAGE: a big glossy vinyl record lying flat as the "
    "floor, seen from a slightly high angle, clearly a circle with fine grooves and a glowing label; its middle is empty "
    "and calm (characters will stand in a ring there later). Keep the upper-middle area fairly calm too (big words will "
    "appear there). "
)
ITEMS = [
    ("street", "ラッパー背景2：土星の夜の路地裏",
     "a hip-hop NIGHT STREET / back alley on Saturn: " + STAGE + "Around it: brick walls with abstract colourful "
     "spray-paint swirls (no letters), fire-escape stairs, glowing neon tubes in gold and hot pink, a chain-link fence, "
     "steam from a vent, warm street lamps, puddles reflecting neon, big boombox speakers stacked at the side. Saturn's "
     "rings glow huge in a deep indigo night sky above the rooftops. Colours: deep indigo, warm gold, hot pink, a little teal. "),
    ("emo", "エモ背景：雨のネオン街の土星",
     "a RAINY NEON CITY at night on Saturn, emotional and dreamy: " + STAGE + "Around it: soft rain falling in light "
     "streaks, wet glossy ground reflecting violet and pink neon signs (abstract glowing shapes only, no letters), tall slim "
     "buildings with lit windows, an empty street, floating glowing droplets, a purple-blue haze, Saturn's rings faintly "
     "visible through clouds above. Colours: lavender, violet, electric blue, soft pink. Melancholic but beautiful. "),
    ("ageage", "アゲアゲ背景：土星のフェスのステージ",
     "a huge MUSIC FESTIVAL main stage on Saturn at dusk turning to night: " + STAGE + "Behind it: a big festival stage "
     "frame with colourful LED panels (abstract patterns, no letters), laser beams in pink, cyan and yellow fanning into the "
     "sky, confetti and balloons in the air, flags and bunting, fireworks blooming, Saturn's rings glowing big and "
     "pastel-bright in the sky. Colours: hot pink, cyan, sunny yellow, candy purple. Euphoric party energy. "),
    ("chill", "チル背景：夕焼けの屋上の土星",
     "a calm SUNSET ROOFTOP on Saturn: " + STAGE + "Around it: a cosy rooftop with fairy lights on strings, potted plants, "
     "a small vintage turntable and crates of records at the side, a low wall, a soft orange-pink-purple sunset sky with "
     "fluffy clouds, Saturn's rings glowing gently across the sky, a few first stars, a distant pastel city skyline. "
     "Colours: peach, coral, soft lilac, warm gold, a touch of mint. Relaxed lo-fi mood. "),
]

queue = {
    "note": "依頼主 2026-12-07（土星サイファー）：ビートごとのステージの背景。ラッパー=夜の路地裏、エモ=雨のネオン街、"
            "アゲアゲ=フェス、チル=夕焼けの屋上。土星のポップなアニメのタッチのまま、かっこよく。上限15円・1枚約2.3円の見込み。",
    "dir": "../../../design/cast/cypher",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/cypher/costs.md",
    "maxYen": 15,
    "expectYen": 2.3,
    "items": [
        {
            "id": f"stage-{key}",
            "ja": ja,
            "model": "openai:gpt-image@2.5-sunburst",
            "w": 864,
            "h": 1536,
            "size": [864, 1536],
            "quality": "medium",
            "always": False,
            "refs": ["apps/web/public/planets/bg-saturn.webp"],
            "prompt": prompt + STYLE,
        }
        for key, ja, prompt in ITEMS
    ],
}

with open(os.path.join(ROOT, 'design', 'cypher-stage-art-queue.json'), 'w', encoding='utf-8') as f:
    json.dump(queue, f, ensure_ascii=False, indent=1)
print('wrote design/cypher-stage-art-queue.json')
