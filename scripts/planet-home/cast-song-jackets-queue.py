"""Client 2026-12-05: a jacket for each of the cast's further songs (design/cast-songs-more.json) — Seedream 5.0 Flash with
the character's chibi as the reference, square, the important content in the middle (the island and the ship show it as
a round record). Writes design/cast-song-jackets-art-queue.json for the UI art workflow; the pictures land in
design/cast/cast-song-jackets/ and are exported to public/planets/cast/<key>/jacket-<n>.webp by cast-song-jackets.py."""
import json

data = json.load(open("design/cast-songs-more.json", encoding="utf-8"))["songs"]
# round 2 (2026-12-05): each song its own scene (round 1 gave a character's two covers the same pose), full-bleed
SCENES = json.load(open("design/cast-song-scenes.json", encoding="utf-8"))

MOOD = {
    "trance": "euphoric neon trance rave lights", "kawaii": "sparkly pastel kawaii hearts and candy", "chip": "retro 8-bit pixel game sparkles",
    "lofi": "soft dreamy night colours, gentle glow", "funk": "groovy disco lights and gold", "boombap": "street graffiti night, vinyl and boombox",
    "rock": "electric guitar sparks and stage lights", "waltz": "elegant ballroom gold and roses", "ambient": "calm misty moonlight",
}


def mood(prompt: str) -> str:
    p = prompt.lower()
    for k, v in [("trance", "trance"), ("kawaii", "kawaii"), ("bubblegum", "kawaii"), ("idol", "kawaii"), ("chiptune", "chip"), ("lofi", "lofi"), ("ambient", "ambient"), ("chill", "lofi"),
                 ("funk", "funk"), ("disco", "funk"), ("hip hop", "boombap"), ("boom bap", "boombap"), ("rock", "rock"), ("punk", "rock"), ("waltz", "waltz"), ("chamber", "waltz")]:
        if k in p:
            return MOOD[v]
    return "magical night colours"


items = []
for key, songs in data.items():
    for i, s in enumerate(songs):
        n = i + 2
        items.append({
            "id": f"{key}-{n}",
            "model": "bytedance:seedream@5.0-flash",
            "prompt": (
                f"A square music single cover artwork for the Japanese song titled 「{s['title']}」 ({s['prompt'].split(',')[0]}). "
                f"The character from the reference picture as the star of the cover, keeping exactly its look, face, colours and outfit, "
                f"in a rich anime illustration style, expressive and charming. The scene: the character {SCENES[f'{key}-{n}']}. "
                f"Mood: {mood(s['prompt'])}. The illustration FILLS THE WHOLE SQUARE edge to edge with the scene's background "
                f"(no white or plain background, no circle, no round badge, no vignette frame); the character and the main motif "
                f"stay near the centre. No text, no letters, no logos, no title, no watermark, no frame or border."
            ),
            "w": 1024, "h": 1024, "size": [1024, 1024],
            "refs": [f"apps/web/public/planets/sample/chibi-{key}.webp"],
            "always": False,
        })

queue = {
    "note": "依頼主 2026-12-05：住人・キモリン・MIKIE の新しい曲（各2曲）のジャケット。Seedream Flash・キャラのちびを見本・正方形・大事なものは真ん中（島と船では丸く切る）・文字なし。",
    "dir": "../../../design/cast/cast-song-jackets",
    "png": False,
    "always": "",
    "redo": [it["id"] for it in items],  # round 2: every cover repainted once
    "ledger": "design/cast/cast-song-jackets/costs.md",
    "items": items,
}
json.dump(queue, open("design/cast-song-jackets-art-queue.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(items), "jackets")
