"""Client 2026-12-05: repaint two flawed cast song jackets (bossg-2 had a thin border, onimonk-3 game-style corner icons).
Copies their items from design/cast-song-jackets-art-queue.json with a stricter prompt into
design/cast-song-jackets-fix-art-queue.json (listed in redo). Run the UI art workflow with that queue, then
cast-songs-export.py."""
import json

q = json.load(open("design/cast-song-jackets-art-queue.json", encoding="utf-8"))
EXTRA = (
    " ABSOLUTELY NO border, no frame, no thin outline around the picture, no inner margin, no vignette ring;"
    " NO user interface: no game HUD, no icons, no buttons, no corner badges, no hearts or score symbols, no stickers."
    " Full-bleed painting edge to edge."
)
items = []
for it in q["items"]:
    if it["id"] in ("bossg-2", "onimonk-3"):
        it = dict(it)
        it["prompt"] = it["prompt"].replace("Japanese boom bap hip hop", "Japanese phonk club music").replace(", no frame or border.", ".") + EXTRA
        items.append(it)
out = {k: v for k, v in q.items() if k != "items"}
out["note"] = "依頼主 2026-12-05：きずのあった2枚（bossg-2 の細いふち、onimonk-3 のゲームのような角のアイコン）を描き直す。"
out["redo"] = [i["id"] for i in items]
out["items"] = items
json.dump(out, open("design/cast-song-jackets-fix-art-queue.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print([i["id"] for i in items])
