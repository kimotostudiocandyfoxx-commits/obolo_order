"""Client 2026-12-05: the cast's further Mercury songs with their lyric lines timed for real (they were spread evenly).
Each song-<n>.mp3 (public/planets/cast/<key>/) goes to our music GPU service's POST /split — the same step the app uses
for a Runware song (HTDemucs + Whisper matched to the lyrics, apps/api/src/compose/music.client.ts splitSong) — and the
line times it finds are written into design/cast/cast-songs/times.json (key → n → {lines: [[start, end], …]}); the
export (cast-songs-export.py) then uses them instead of the even spread. Run by .github/workflows/cast-songs-align.yml
with an ID token for the music service (MUSIC_URL, MUSIC_TOKEN). ONLY=key[,key…] limits the run."""
import base64, json, os, sys, time, urllib.request

URL = os.environ["MUSIC_URL"].rstrip("/")
TOKEN = os.environ.get("MUSIC_TOKEN", "")
AUTH = {"authorization": f"Bearer {TOKEN}"} if TOKEN else {}
DATA = json.load(open("design/cast-songs-more.json", encoding="utf-8"))["songs"]
PUB = "apps/web/public/planets/cast"
OUT = "design/cast/cast-songs/times.json"
ONLY = {k for k in os.environ.get("ONLY", "").split(",") if k}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
times = json.load(open(OUT)) if os.path.exists(OUT) else {}


def post(path, body, timeout=900):
    req = urllib.request.Request(f"{URL}{path}", data=json.dumps(body).encode(), headers={"content-type": "application/json", **AUTH})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


# wake the GPU service (it scales to zero)
for _ in range(20):
    try:
        with urllib.request.urlopen(urllib.request.Request(f"{URL}/health", headers=AUTH), timeout=120) as r:
            if r.status == 200:
                break
    except Exception as e:
        print("waking", e, file=sys.stderr)
        time.sleep(15)

done = failed = 0
t_all = time.time()
for key, songs in DATA.items():
    if ONLY and key not in ONLY:
        continue
    for i, s in enumerate(songs):
        n = i + 2
        mp3 = f"{PUB}/{key}/song-{n}.mp3"
        if not os.path.exists(mp3):
            continue
        lyrics, sect = [], "verse"
        for l in s["lyrics"]:
            if l.startswith("["):
                sect = "chorus" if "chorus" in l.lower() else "verse"
                continue
            lyrics.append({"section": sect, "text": l})
        t0 = time.time()
        for attempt in range(3):
            try:
                j = post("/split", {"audio": base64.b64encode(open(mp3, "rb").read()).decode(), "lyrics": lyrics, "language": "ja"})
                lines = [[round(float(x["start"]), 2), round(float(x["end"]), 2)] for x in (j.get("lines") or [])]
                # the first /split after the GPU service wakes answers with no lines at all (its lyric matcher is still
                # loading: サーぽん, the first song of every run, came back empty twice) — an empty answer for a song with
                # lyrics is tried again rather than kept
                if not lines and lyrics and attempt < 2:
                    raise RuntimeError("no lines timed (the service is still warming up)")
                times.setdefault(key, {})[str(n)] = {"lines": lines, "seconds": j.get("seconds"), "of": len(lyrics)}
                print(f"{key} {n}: {len(lines)}/{len(lyrics)} lines timed in {time.time() - t0:.0f}s")
                done += 1
                break
            except Exception as e:
                print(f"{key} {n} try {attempt + 1}: {e}", file=sys.stderr)
                time.sleep(20)
        else:
            failed += 1
        json.dump(times, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{done} songs timed, {failed} failed, {time.time() - t_all:.0f}s of GPU calls in all")
