#!/usr/bin/env python3
"""Write design/venus-show-art-queue.json: 金星のショー's shared pictures (client 2026-12-07) — the retro radio over the
sunset clouds (ダイヤルを回す) and the cloud sea, the cloud boards, waves and floating islands (雲のサーフィン). Shared
art only (no member is painted). GPT-2.5 Sunburst medium, the Venus home's own look as the reference.

  python3 scripts/show-modes/mk-venus-queue.py
"""
import json

STYLE = (
    "STYLE: match the attached reference picture's art style exactly - a dreamy anime film background of Venus, a world above a sea of "
    "fluffy sunset clouds (warm peach, rose-pink, apricot and gold light, soft lavender shadows, glowing sun near the horizon, a few sparkles), "
    "high-end anime film key-art quality like a cinematic anime movie background, soft painterly lighting, rich detail, crisp clean edges. "
    "NOT photoreal, NOT a 3D render. No people, no characters, no animals. No text, no letters, no numbers, no logos, no watermark, no UI."
)
CUT = " Everything around it is plain flat light-grey (#C8C8C8), nothing else in the picture, no shadow on the background."
REF = ["apps/web/public/planets/bg-venus.webp"]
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


add("dial-sky", "ダイヤル：夕焼けの雲の上の空（縦）", V,
    "A calm open sky high above a vast sea of fluffy sunset clouds on Venus, seen from the air: the sun glowing low near the horizon in the "
    "lower third, layered rose and peach cloud banks below, a few soft wispy clouds and tiny sparkles in the sky above. The middle of the "
    "picture is open sky with nothing in it (room for a big object to float there). Vertical 9:16.")
add("dial-sky-wide", "ダイヤル：夕焼けの雲の上の空（横）", H,
    "A calm open sky high above a vast sea of fluffy sunset clouds on Venus, seen from the air: the sun glowing low near the horizon, layered "
    "rose and peach cloud banks below, soft wispy clouds and tiny sparkles above. The centre of the picture is open sky with nothing in it "
    "(room for a big object to float there). Horizontal 16:9.")
for k, look in [
    ("a", "a polished warm walnut-wood and cream-ivory body with rose-gold art-deco trim, rounded cathedral-arch top, soft sunset reflections on its glossy surfaces"),
    ("b", "a pastel rose-pink and cream lacquered body with gleaming gold art-deco fins and trim, rounded top, small sparkling gem lamps at its shoulders, soft sunset reflections"),
]:
    add(f"radio-{k}", f"レトロなラジオ{k.upper()}（切り抜き・画面はマゼンタ、ダイヤル窓は緑）", V,
        f"ONE single gorgeous RETRO TABLE RADIO, seen straight from the front, standing upright and centred, the whole radio in frame with margin "
        f"around it: {look}. Its upper part has a large ARCHED SCREEN area that is one perfectly flat solid pure magenta (#FF00FF) shape with "
        "nothing on it. Below the screen, in the middle of its front, a BIG ROUND TUNING DIAL WINDOW whose glass face is one perfectly flat solid "
        "pure green (#00FF00) circle with nothing on it, framed by a thick polished gold bezel ring. Two ornate gold knobs on either side of the "
        "dial, a fine fabric speaker grille, little feet. Elegant, magical, luxurious, like a treasured antique radio from a fairy tale.", cut=True)
add("cloud-front", "手前の雲の帯（横につながる・切り抜き）", H,
    "A long horizontal bank of big soft fluffy sunset cumulus clouds seen from the side, lit warm peach and gold from the low sun behind, "
    "lavender-pink shadows underneath, filling the LOWER HALF of the picture edge to edge (left edge to right edge, so it can repeat "
    "sideways); the upper half is empty.", cut=True)
add("cloud-mid", "中景の雲の帯（横につながる・切り抜き）", H,
    "A long, lower, flatter horizontal band of distant sunset clouds seen from the side, soft rose and apricot with gentle golden rim light, "
    "filling the LOWER THIRD of the picture edge to edge (left edge to right edge, so it can repeat sideways); the rest is empty.", cut=True)
add("surf-sky", "雲のサーフィン：雲の海と地平線（縦）", V,
    "A low-angle view skimming just above a boundless rolling SEA OF SUNSET CLOUDS on Venus, like an ocean made of clouds with gentle swells "
    "rolling towards the viewer: the glowing sun sitting on the far horizon at about 40% from the top, a golden path of light reflecting "
    "across the cloud sea towards us, the cloud swells nearest the bottom large and soft. Open, airy, joyful. No objects, no islands. Vertical 9:16.")
add("surf-sky-wide", "雲のサーフィン：雲の海と地平線（横）", H,
    "A low-angle view skimming just above a boundless rolling SEA OF SUNSET CLOUDS on Venus, like an ocean made of clouds with gentle swells "
    "rolling towards the viewer: the glowing sun sitting on the far horizon at about 42% from the top, a golden path of light across the "
    "cloud sea towards us, the nearest swells large and soft. Open, airy, joyful. No objects, no islands. Horizontal 16:9.")
for k, look in [
    ("a", "a sleek surfboard made of dense glowing white-gold cloud, its edges wisped like cotton candy, a thin rose-gold rim line and a soft warm glow underneath, a little trail of cloud wisps behind it"),
    ("b", "a sleek pearl-white surfboard with a pastel peach-to-rose gradient and a gold stripe, wrapped in soft fluffy cloud at its tail and edges, a warm glow underneath"),
]:
    add(f"board-{k}", f"雲のサーフボード{k.upper()}（後ろから・切り抜き）", S,
        "ONE single CLOUD SURFBOARD with nobody on it, seen from BEHIND and slightly above (the camera behind the board looking forward along "
        f"it, the nose pointing away from us into the distance, strong perspective: the tail big and near, the nose small and far): {look}. "
        "The whole board in frame, centred, empty margin around it.", cut=True)
for k, look in [("a", "a tall rounded cumulus puff"), ("b", "a wide low cluster of three soft puffs"), ("c", "a small round puff with a wispy tail")]:
    add(f"puff-{k}", f"雲のかたまり{k.upper()}（切り抜き）", S,
        f"ONE single fluffy sunset cloud: {look}, lit warm peach and gold from one side, lavender-rose shadow on the other, soft and voluminous. "
        "Centred with empty margin around it.", cut=True)
for k, look in [("a", "seen from the front-left, curling to the right"), ("b", "seen from the front-right, curling to the left")]:
    add(f"wave-{k}", f"雲の波（巻く波・切り抜き）{k.upper()}", H,
        f"ONE single big BREAKING WAVE MADE OF CLOUD, {look}: a tall curling crest of soft fluffy sunset cloud like a surfing wave, glowing gold "
        "and peach on its lit face, rose-lavender inside the curl, sparkling spray of tiny cloud wisps at its lip. The whole wave in frame, "
        "empty margin around it.", cut=True)
add("isle-a", "遠くの浮島：ラジオ塔（切り抜き）", S,
    "ONE single small floating island of cloud far away carrying a slender white RADIO TOWER LIGHTHOUSE with a glowing glass dome and a "
    "little antenna on top, warm lit windows, small golden lamps. The whole island in frame, centred, empty margin.", cut=True)
add("isle-b", "遠くの浮島：ドームの放送局（切り抜き）", S,
    "ONE single small floating island of cloud carrying a cute round GLASS DOME RADIO STATION with a gold frame, warm light inside, a tall "
    "thin antenna with a blinking light, a satellite dish. The whole island in frame, centred, empty margin.", cut=True)
add("balloon", "遠くの気球（切り抜き）", S,
    "ONE single elegant hot-air balloon with cream and rose-gold stripes and a small gondola with warm lamps, a long thin antenna on the "
    "gondola. The whole balloon in frame, centred, empty margin.", cut=True)
add("card-dial", "ショー選択カード：ダイヤルを回す（横長キーアート）", H,
    "A gorgeous key-art: a magical retro art-deco radio with a big glowing round tuning dial floating above a sea of sunset clouds on Venus, "
    "glowing sound-wave ribbons and tiny sparkles flowing out of it into the sky, the sun low behind. Horizontal 16:9, the radio slightly "
    "left of centre.")
add("card-surf", "ショー選択カード：雲のサーフィン（横長キーアート）", H,
    "A joyful key-art: an empty glowing cloud surfboard carving across a rolling sea of sunset clouds on Venus, leaving a sparkling trail, "
    "glowing ribbons of light like sound waves rolling in over the cloud swells, the sun on the horizon. Horizontal 16:9, no rider.")

q = {
    "note": "依頼主 2026-12-07（金星のショー：ダイヤルを回す＝夕焼け雲の上のレトロなラジオ、雲のサーフィン＝雲の海とボード・波・浮島）。"
    "みんなで使い回す絵だけ（メンバーごとの絵は描かない）。金星の絵は上限約200円（質優先）。",
    "dir": "../../../design/cast/venus-show",
    "png": False,
    "always": "",
    "quality": "medium",
    "redo": [],
    "ledger": "design/cast/venus-show/costs.md",
    "maxYen": 120,
    "expectYen": 3.2,
    "items": items,
}
json.dump(q, open("design/venus-show-art-queue.json", "w"), ensure_ascii=False, indent=2)
print(len(items), "items")
