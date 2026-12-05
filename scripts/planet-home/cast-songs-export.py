"""Client 2026-12-05: the cast's further Mercury songs into the app. Reads design/cast-songs-more.json and, for every song
whose mp3 (public/planets/cast/<key>/song-<n>.mp3, cast-songs.py) is there, converts its jacket
(design/cast/cast-song-jackets/<key>-<n>.jpg, the UI art run) to public/planets/cast/<key>/jacket-<n>.webp and writes
apps/web/lib/planetTemplate/castSongsMore.json: key → [{ n, title, lyrics: [[second, line]], chorus: [line index…] }].
The lines are timed evenly between 8 s and 56 s (ACE-Step gives no timing); the [Chorus] lines are marked."""
import json, os
from PIL import Image

DATA = json.load(open("design/cast-songs-more.json", encoding="utf-8"))["songs"]
PUB = "apps/web/public/planets/cast"
RAW = "design/cast/cast-song-jackets"
out = {}
for key, songs in DATA.items():
    for i, s in enumerate(songs):
        n = i + 2
        if not os.path.exists(f"{PUB}/{key}/song-{n}.mp3"):
            continue
        jpg = f"{RAW}/{key}-{n}.jpg"
        webp = f"{PUB}/{key}/jacket-{n}.webp"
        if os.path.exists(jpg):
            Image.open(jpg).convert("RGB").resize((768, 768), Image.LANCZOS).save(webp, "WEBP", quality=86)
        lines, chorus, sect = [], [], ""
        for l in s["lyrics"]:
            if l.startswith("["):
                sect = l.lower()
                continue
            if "chorus" in sect:
                chorus.append(len(lines))
            lines.append(l)
        a, b = 8.0, 56.0
        step = (b - a) / max(1, len(lines))
        out.setdefault(key, []).append({
            "n": n,
            "title": s["title"],
            "lyrics": [[round(a + k * step, 2), t] for k, t in enumerate(lines)],
            "chorus": chorus,
            "jacket": os.path.exists(webp),
        })
json.dump(out, open("apps/web/lib/planetTemplate/castSongsMore.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(sum(len(v) for v in out.values()), "songs exported")
