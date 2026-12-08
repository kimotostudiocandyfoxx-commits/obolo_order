#!/usr/bin/env python3
"""Write design/quality-a2-art-queue.json: the quality pass on the rides of Jupiter, Mercury, Neptune and Uranus
(client 2026-12-08 「クオリティを上げるためにした方がいいところ…バンバン直していって」).

The rides now use the SAME vehicle as the home's 左奥 picture (the home objects are the design reference, attached):
  - Jupiter: the leaf-green biplane, from the side (facing right) and from behind, its cockpit empty (your figure is
    put in by code at a measured seat)
  - Neptune: the round yellow-and-blue submarine from the side (facing right), its big round window glass painted solid
    magenta (made see-through by the export; your figure sits behind it)
  - Mercury: the home's little sailboat from the side (facing left), empty (your figure sits in it)
Plus: Jupiter's party gift box (in place of the orange "?" square) and Uranus's pastel passers-by (shared, no cast).
Shared art only, nothing per member. GPT-2.5 Sunburst, cut out.

  python3 scripts/show-modes/mk-quality-a2-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - high-end anime film key-art quality, soft painterly lighting, "
    "rich detail, crisp clean edges. NOT photoreal, NOT a 3D render. "
    "No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no ground, no shadow on the background."
S, H = (1024, 1024), (1536, 864)
items = []


def add(id, ja, size, prompt, refs, cut=True, quality="medium"):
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
        "prompt": prompt + (CUT if cut else "") + " " + STYLE,
        "cut": cut,
    })


HO = "apps/web/public/planets/home-objects"

add("jupiter-plane-side", "木星：ホームと同じ葉っぱのプロペラ複葉機・真横（右向き・操縦席は空）", S,
    "The EXACT SAME aircraft as the attached reference picture (same design: a cream-white biplane with two leaf-green wings "
    "patterned with big painted leaves, brass trim, a wooden propeller, a green engine cowling, small wheels), now seen EXACTLY "
    "FROM THE SIDE, flying to the RIGHT (propeller at the right edge), in the air with the wheels tucked under, no grass. "
    "The open cockpit in the middle of the body is EMPTY (no pilot, no person), its rim clearly visible. "
    "The whole plane fills the picture's width with a small margin.", [f"{HO}/jupiter-ride.webp"])
add("jupiter-plane-rear", "木星：ホームと同じ葉っぱのプロペラ複葉機・真うしろ（操縦席は空）", S,
    "The EXACT SAME aircraft as the attached reference picture (same design: a cream-white biplane with two leaf-green wings "
    "patterned with big painted leaves, brass trim, a green tail, small wheels), now seen EXACTLY FROM BEHIND and slightly above, "
    "flying away from the viewer: both wing pairs spread symmetrically left and right, the tail fin in the middle, a hint of the "
    "spinning propeller blur beyond the nose. The open cockpit is EMPTY (no pilot, no person), its round rim clearly visible "
    "in the middle. Symmetrical, centred.", [f"{HO}/jupiter-ride.webp"])
add("neptune-sub-side", "海王星：ホームと同じ丸い黄色と青の潜水艦・真横（右向き・丸窓はマゼンタ）", S,
    "The EXACT SAME submarine as the attached reference picture (same design: a round chubby yellow hull with glowing cyan "
    "light-veins, deep-blue rivets and trim, a periscope with a glowing lens on top, a small brass lamp, a blue propeller at the "
    "back), now seen EXACTLY FROM THE SIDE facing RIGHT (propeller on the left). One BIG ROUND porthole window in the middle of "
    "the hull, framed by a thick blue riveted ring: the glass of that big window is painted as ONE SOLID FLAT PURE MAGENTA "
    "(#FF00FF) disc, completely uniform, no reflections, no details inside it. A few small bubbles around the propeller.",
    [f"{HO}/neptune-ride.webp"])
add("mercury-boat-side", "水星：ホームと同じ小さな帆船・真横（左向き・空っぽ）", S,
    "The EXACT SAME little boat as the attached reference picture (same design: a small dark-wood rowing boat with one tall "
    "mast and a big pale triangular sail shimmering with aurora colours, a navy cushion on the seat, a small brass lantern on a "
    "post at the stern), now seen FROM THE SIDE, sailing to the LEFT (bow at the left), sail full of wind, on no water at all. "
    "The seat in the middle is EMPTY (no person). Its hull bottom is clean and complete.", [f"{HO}/mercury-ride.webp"])
add("jupiter-gift", "木星：パーティーのプレゼント箱（葉っぱのリボン・ふたが少し浮いて光がもれる）", S,
    "ONE magical PARTY GIFT BOX from a fairy forest: a square box wrapped in cream paper with tiny gold leaf patterns, tied with a "
    "wide leaf-green satin ribbon and a big bow, its lid lifted slightly with warm golden light and sparkles spilling out of the "
    "gap, a few small leaves and petals floating around it. Seen from the front, slightly above.", ["apps/web/public/planets/bg-jupiter.webp"])
for i, (who, look) in enumerate([
    ("a girl with a shopping bag", "walking to the left, a pastel pink coat, a bag swinging"),
    ("a boy with headphones", "walking to the right, a mint hoodie, hands in pockets"),
    ("two friends laughing together", "walking to the left side by side, lilac and peach outfits"),
    ("a girl holding a heart balloon", "walking to the right, a sky-blue dress, a pink heart balloon"),
]):
    add(f"uranus-walker-{'abcd'[i]}", f"天王星：通りを歩く人（パステルのシルエット・{who}）", S,
        f"ONE soft PASTEL SILHOUETTE figure for a cute fashion street: {who}, {look}, full body, about 4 heads tall, stylish and "
        "cheerful. Drawn as a soft flat pastel shape with a gentle gradient and a thin glowing light rim, NO facial details at all "
        "(a smooth blank face), simple and elegant, like a fashion-illustration crowd figure. One figure (or the pair) only.",
        ["apps/web/public/planets/uranus-walk/street.webp"])

q = {
    "note": "依頼主 2026-12-08（クオリティを上げる提案をバンバン直して）。旅の乗り物をホームと同じものに（木星の複葉機・海王星の潜水艦・水星の帆船）、木星パーティーのプレゼント箱、天王星の通りを歩く人。メンバーごとの絵はなし。上限350円の枠内。",
    "dir": "../../../design/cast/quality-a2",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/quality-a2/costs.md",
    "maxYen": 120,
    "expectYen": 9,
    "items": items,
}
json.dump(q, open("design/quality-a2-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
