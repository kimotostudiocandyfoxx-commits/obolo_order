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
TIMES_PATH = "design/cast/cast-songs/times.json"
TIMES = json.load(open(TIMES_PATH, encoding="utf-8")) if os.path.exists(TIMES_PATH) else {}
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
        # client 2026-12-05: the real line times from our music service's alignment (cast-songs-align.py) where it found
        # them; any lines it missed share out what is left after the last timed one; no times at all: spread evenly
        found = (TIMES.get(key, {}).get(str(n)) or {}).get("lines") or []
        a, b = 8.0, 56.0
        starts = [round(float(x[0]), 2) for x in found[: len(lines)]]
        if starts:
            last = starts[-1]
            end = max(last + 2.0, float((TIMES[key][str(n)].get("seconds") or 60)) - 2.0)
            rest = len(lines) - len(starts)
            step = (end - last) / max(1, rest + 1)
            starts += [round(last + (k + 1) * step, 2) for k in range(rest)]
        else:
            step = (b - a) / max(1, len(lines))
            starts = [round(a + k * step, 2) for k in range(len(lines))]
        # the alignment can match a repeated line out of order (a time earlier than the line before it): keep only the
        # times that go forward and fill the others in between their neighbours
        if found:
            keep = []
            for k, t in enumerate(starts):
                if not keep or t > starts[keep[-1]] + 1.5:
                    keep.append(k)
            fixed = list(starts)
            for k in range(len(starts)):
                if k in keep:
                    continue
                prev = max([j for j in keep if j < k], default=None)
                nxt = min([j for j in keep if j > k], default=None)
                lo = fixed[prev] if prev is not None else 0.0
                hi = fixed[nxt] if nxt is not None else max(lo + 2.0 * (k - (prev or 0)), 58.0)
                span = (nxt if nxt is not None else len(starts)) - (prev if prev is not None else -1)
                fixed[k] = round(lo + (hi - lo) * (k - (prev if prev is not None else -1)) / span, 2)
            starts = fixed
        out.setdefault(key, []).append({
            "n": n,
            "title": s["title"],
            "lyrics": [[starts[k], t] for k, t in enumerate(lines)],
            "chorus": chorus,
            "jacket": os.path.exists(webp),
            **({"timed": True} if found else {}),
            **({"titleVoice": True} if os.path.exists(f"{PUB}/{key}/stitle-{n}.mp3") else {}),
        })
json.dump(out, open("apps/web/lib/planetTemplate/castSongsMore.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(sum(len(v) for v in out.values()), "songs exported")
