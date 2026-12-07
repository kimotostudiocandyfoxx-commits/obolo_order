"""Jupiter show round 3 (client 2026-12-07): the forest floor for 「森の旅」, the throne and party stage for 「パーティー」."""
import json

STYLE = (" STYLE: match the attached reference pictures' art style exactly - a bright, cute POP anime illustration of a magical forest planet "
         "(pastel greens, warm golden light, soft glowing particles, clean line art, soft cel shading, glossy highlights), highly detailed "
         "like a top anime film. NOT realistic, NOT photoreal, NOT a 3D render. No text, no letters, no numbers, no logos, no watermark, no UI.")
REFS = ["apps/web/public/planets/bg-jupiter.webp", "design/cast/jupiter-show/concept-a.jpg"]


def it(i, ja, w, h, p, cut, refs=REFS):
    return {"id": i, "ja": ja, "model": "openai:gpt-image@2.5-sunburst", "w": w, "h": h, "size": [w, h], "quality": "medium",
            "always": False, "refs": refs, "prompt": p + STYLE, "cut": cut}


q = {
    "note": "依頼主 2026-12-07（木星ショータイム：A・Bをつなぐ「森の旅」の森の地面、「パーティー」の玉座と会場）。上限30円、1枚約2.4円。",
    "dir": "../../../design/cast/jupiter-show", "png": False, "always": "", "quality": "medium", "redo": [],
    "ledger": "design/cast/jupiter-show/costs.md", "maxYen": 30, "expectYen": 2.4,
    "items": [
        it("floor-back", "森の旅：森の地面の背景（横につながる）", 1536, 864,
           "a wide side-view background of the FOREST FLOOR deep inside Jupiter's magical forest, seen from low near the ground: huge mossy "
           "tree roots and trunks rising out of the top of the picture, soft god-rays of golden light falling through gaps, giant glowing "
           "mushrooms, ferns and little flowers, fireflies, a soft mossy path running horizontally along the lower third. The whole picture "
           "is filled (no empty background). The left and right edges continue naturally so it can repeat sideways seamlessly. No "
           "characters, no planes, no butterflies.", False),
        it("floor-front", "森の旅：森の地面の手前（大きな根っこと草）", 1536, 864,
           "a foreground strip for a side-scrolling game on the FOREST FLOOR: big curling tree roots, mossy stones, giant clover leaves, "
           "mushrooms and glowing flowers along the very BOTTOM EDGE of the picture only (filling about the lowest 28%), close to the "
           "camera, rich detail. Everything above is EMPTY plain flat light-grey (#C8C8C8). Cut by the left and right edges naturally "
           "(it will repeat sideways). No characters.", True),
        it("throne", "パーティー：森の豪華な玉座（空席）", 1024, 1024,
           "a single gorgeous FOREST THRONE seen from the front, centred: a big carved golden-wood throne with a tall back shaped like a "
           "giant leaf crown, red velvet cushions, vines with glowing flowers, little lanterns and gems, two small butterflies on top; the "
           "SEAT IS EMPTY (someone will sit there later). It stands on a small round mossy stage with a few flowers. Everything around it "
           "is plain flat light-grey (#C8C8C8).", True, ["apps/web/public/planets/bg-jupiter.webp"]),
        it("party", "パーティー：森のパーティー会場（夕暮れ）", 864, 1536,
           "a vertical background of a festive forest PARTY in Jupiter's magical forest at dusk: a big round clearing surrounded by glowing "
           "giant trees, colourful string lights and paper lanterns hanging between branches, a sparkling disco ball made of leaves and "
           "gems hanging from a branch, confetti in the air, a red carpet path running from the far back to the front centre. The FRONT "
           "CENTRE and lower middle of the picture is an open clear area on the carpet (a throne and characters will be placed there "
           "later), so keep it free of objects. Warm party glow, purple-gold dusk sky with Jupiter's swirling bands. No characters.",
           False, ["apps/web/public/planets/bg-jupiter.webp"]),
    ],
}

if __name__ == "__main__":
    json.dump(q, open("design/jupiter-show3-art-queue.json", "w"), ensure_ascii=False, indent=1)
