import json, sys
out = sys.argv[1]
stage = sys.argv[2]
BASE = ("Paint ONE complete night-sea scene, vertical 9:16, a premium, richly detailed anime feature-film illustration in the "
        "style, colours and lighting of the FIRST reference picture (only its style and mood - never copy its ship). LAYOUT "
        "(take ONLY the arrangement from the SECOND reference picture - never its game-like look, buttons or text): one "
        "person's small island sits in the CENTRE, a little back, on the calm night sea; {island} On the island's highest "
        "terrace there is an EMPTY open-air DJ stage (a DJ booth with two turntables, its front facing the viewer, nobody "
        "there), lit by warm stage lights and a soft neon glow in {colour}. In the FOREGROUND, a wide, gently CURVED wooden "
        "boardwalk pier sweeps from the lower left to the lower right in front of the island, with small lanterns on short "
        "posts and some empty round display stands along it (records will be placed on it later) - the pier occupies the "
        "band from about 66% to 86% of the picture height. Sky: a big full moon at the upper left, green and violet aurora "
        "ribbons, stars; distant softly lit fairy-tale castles on the horizon at both sides; the sea glittering with "
        "reflections of the island's lights. Keep the top 22% of the picture fairly calm sky (a title will sit there). No "
        "people, no characters, no text, no letters, no logos, no UI.")
ISLANDS = {
    "11": ("a sakura island: a small rocky island with blossoming cherry trees, a vermilion torii and stone lanterns, "
           "paper lanterns strung between the trees", "warm pink"),
    "09": ("a gothic island: a dark rocky island with black spires, violet glowing rose windows, iron lanterns and "
           "twisted bare trees with tiny violet lights", "violet"),
}
EDIT = ("Edit the FIRST reference picture: keep EXACTLY the same scene - the same island, stage, pier, lanterns, sea, sky, "
        "moon, aurora and castles, the same camera and framing - and change nothing else. The ONLY addition: the character "
        "of the SECOND reference picture as a cute deformed chibi (big head, small body, about 2.5 heads tall) in the same "
        "anime illustration style, standing BEHIND the DJ booth on the island's stage, FACING THE VIEWER, both hands on the "
        "turntables, happily DJing, lit by the stage lights so it belongs in the scene. The character keeps EXACTLY the "
        "face, hair, hood, ears, sunglasses, outfit and colours of the second reference. SCALE: the character is small "
        "(its whole height at most one eighth of the picture height), clearly on the island's stage. Nothing added to the "
        "sky or the pier. No other people, no text, no letters, no logos.")
items = []
if stage == "1":
    for k, (isl, col) in ISLANDS.items():
        items.append({"id": f"isl-{k}", "prompt": BASE.format(island=isl, colour=col), "w": 1152, "h": 2048, "size": [864, 1536],
                      "refs": [f"apps/web/public/planets/mercury-ship/sea/sea-{k}.jpg", "design/cast/island-test/ref-layout.jpg"], "always": False})
else:
    for k in ISLANDS:
        for who, ref in (("fox", "art/review/saturn/gen-tests/look-photo1-chibi.png"), ("rabbit", "art/review/saturn/gen-tests/look-photo2-chibi.png")):
            items.append({"id": f"klein-{k}-{who}", "model": "runware:400@4", "prompt": EDIT, "w": 864, "h": 1536, "size": [864, 1536],
                          "refs": [f"design/cast/island-test/isl-{k}.jpg", ref], "always": False})
            items.append({"id": f"flash-{k}-{who}", "model": "bytedance:seedream@5.0-flash", "prompt": EDIT, "w": 1152, "h": 2048, "size": [864, 1536],
                          "refs": [f"design/cast/island-test/isl-{k}.jpg", ref], "always": False})
q = {"note": "依頼主 2026-12-05：水星の自分の島（プロフィール・過去の曲）の試し。絵のタッチは再生画面の船の絵に合わせる。isl-*=島の土台（Seedream Pro・1回だけ・DJ ステージは空）／klein-*=会員ごとに klein でキャラを足す（約0.3円）／flash-*=比べるため Flash（約2.9円）。サンプルの姿（キツネ・ウサギ）だけ、会員の写真は使わない。アプリにはまだ入れない。",
     "dir": "../../../design/cast/island-test", "png": False, "always": "", "redo": [], "ledger": "design/cast/island-test/costs.md", "items": items}
json.dump(q, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(items))
