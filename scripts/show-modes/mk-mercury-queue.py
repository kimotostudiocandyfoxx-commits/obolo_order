"""Writes design/mercury-show-art-queue.json: the shared art of Mercury's show modes (client 2026-12-07).

船のパレード: the night harbour (upright and wide). 島めぐり: the sea seen from above, three island bases and a lighthouse
(cut out). Members' own pictures are reused (their home mini on the boat, their island picture): nothing per member here.
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a dreamy, high-quality fantasy anime night scene of Mercury's sea "
    "(deep navy and teal water, green-violet aurora ribbons, a big full moon, fairy-tale castles glowing gold on the far cliffs, sparkling light on the water), "
    "clean line art, soft cel shading, glossy highlights, highly detailed like a top anime film. NOT realistic, NOT photoreal, NOT a 3D render. "
    "No text, no letters, no numbers, no logos, no watermark, no UI elements."
)
REF = ["apps/web/public/planets/bg-mercury.webp"]


def item(i, ja, w, h, prompt, cut=False):
    d = {"id": i, "ja": ja, "model": "openai:gpt-image@2.5-sunburst", "w": w, "h": h, "size": [w, h], "quality": "medium",
         "always": False, "refs": REF, "prompt": f"{prompt} {STYLE}"}
    if cut:
        d["cut"] = True
    return d


ISLE = ("seen from above at a three-quarter angle, isolated in the centre on a plain flat light-grey background, about 70% of the picture width, "
        "nothing touching the edges, NO water around it, NO sea, only the island itself on the grey background. Square.")

ITEMS = [
    item("harbour", "船のパレード：夜の港（縦）", 864, 1536,
         "A night HARBOUR on Mercury's aurora sea, seen from a low pier-side camera: wooden piers with warm lanterns run along the left and right edges at the bottom, "
         "a calm wide water lane fills the lower 55% of the picture (empty open water, no boats, so DJ boats can be placed on it later), gentle reflections of lanterns "
         "and aurora on the water, a lighthouse far away on the right cliff, festive string lights between poles, the aurora sky and moon in the upper part. Vertical 9:16."),
    item("harbour-wide", "船のパレード：夜の港（横）", 1536, 864,
         "A wide night HARBOUR on Mercury's aurora sea: wooden piers with warm lanterns along the bottom-left and bottom-right corners, a broad calm open water lane across "
         "the lower half (empty water, no boats), festive string lights, a lighthouse far on a cliff, the aurora sky and moon above. Horizontal 16:9."),
    item("sea", "島めぐり：海（真上から・つなげる）", 1024, 1024,
         "Looking STRAIGHT DOWN from high above at a calm deep night sea: dark navy-teal water with soft gentle wave patterns, faint green-violet aurora light and "
         "starry moonlight glittering on the surface, even and uniform everywhere with no land, no boats, no objects and no strong features, so it can be tiled. Square."),
    item("isle-a", "島めぐり：島A（切り抜き）", 1024, 1024,
         "A small round fantasy ISLAND: golden sand beach ring, a few palm trees, a cosy lantern-lit cottage with a glowing window, flowers and a small campfire, "
         "a short wooden PIER sticking out toward the BOTTOM-RIGHT, " + ISLE, cut=True),
    item("isle-b", "島めぐり：島B（切り抜き）", 1024, 1024,
         "A small fantasy ISLAND of mossy rocky cliffs with a tiny glowing crystal tower and fairy lights, a short wooden PIER sticking out toward the BOTTOM-LEFT, " + ISLE, cut=True),
    item("isle-c", "島めぐり：島C（切り抜き）", 1024, 1024,
         "A lush garden ISLAND with a big round tree full of glowing lanterns and a tiny DJ party stage with speakers and colourful lights, a short wooden PIER sticking "
         "out toward the BOTTOM, " + ISLE, cut=True),
    item("lighthouse", "島めぐり：灯台（切り抜き）", 864, 1536,
         "A cute tall fantasy LIGHTHOUSE on a small rock, white and teal stripes with gold trim, a glowing lamp room at the top, seen from a three-quarter angle, "
         "isolated in the centre on a plain flat light-grey background, nothing touching the edges, NO water, NO sky, only the lighthouse and its rock. Vertical.", cut=True),
]

QUEUE = {
    "note": "依頼主 2026-12-07（水星のショー：船のパレードの夜の港、島めぐりの海・島・灯台）。みんなで使い回す絵だけ（メンバーごとの絵は描かない）。上限35円・1枚約2.4円の見込み。",
    "dir": "../../../design/cast/mercury-show",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/mercury-show/costs.md",
    "maxYen": 35,
    "expectYen": 2.4,
    "items": ITEMS,
}

if __name__ == "__main__":
    with open("design/mercury-show-art-queue.json", "w", encoding="utf-8") as f:
        json.dump(QUEUE, f, ensure_ascii=False, indent=1)
        f.write("\n")
