"""Client 2026-12-05: the cast's further Mercury songs (design/cast-songs-more.json), sung on Runware ACE-Step 1.5 XL SFT.
Writes apps/web/public/planets/cast/<key>/song-<n>.mp3 (n = 2, 3 …; a file already there is skipped) and
design/cast/cast-songs/costs.json (Runware's own cost per song). Run by .github/workflows/cast-songs.yml with
RUNWARE_API_KEY from Secret Manager. ONLY=key[,key…] limits the run to those cast members."""
import json, os, sys, time, urllib.request, uuid

KEY = os.environ["RUNWARE_API_KEY"]
DATA = json.load(open("design/cast-songs-more.json", encoding="utf-8"))["songs"]
OUT = "apps/web/public/planets/cast"
LOG = "design/cast/cast-songs"
ONLY = {k for k in os.environ.get("ONLY", "").split(",") if k}
# AGAIN=1: sing again even where the mp3 exists (client 2026-12-05: every song re-sung in a modern fast DJ style)
AGAIN = os.environ.get("AGAIN", "") in ("1", "true")
SECONDS = 60
os.makedirs(LOG, exist_ok=True)


def call(body):
    req = urllib.request.Request("https://api.runware.ai/v1", data=json.dumps(body).encode(),
                                 headers={"content-type": "application/json", "Authorization": f"Bearer {KEY}"})
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read())


jobs = []
for key, songs in DATA.items():
    if ONLY and key not in ONLY:
        continue
    for i, s in enumerate(songs):
        n = i + 2
        path = f"{OUT}/{key}/song-{n}.mp3"
        if os.path.exists(path) and not AGAIN:
            continue
        lyrics = "[Intro]\n\n" + "\n".join(s["lyrics"]) + "\n\n[Outro]\n"
        task = {"taskType": "audioInference", "taskUUID": str(uuid.uuid4()), "positivePrompt": s["prompt"] + ", catchy chorus, polished modern production",
                "outputFormat": "MP3", "outputType": "URL", "includeCost": True, "deliveryMethod": "async",
                "model": "runware:ace-step@v1.5-xl-sft", "duration": SECONDS, "settings": {"lyrics": lyrics, "vocalLanguage": "ja"}}
        jobs.append((key, n, path, task))

print(f"{len(jobs)} songs to sing")
costs_path = f"{LOG}/costs.json"
costs = json.load(open(costs_path)) if os.path.exists(costs_path) else {}
failed = 0
BATCH = 6
for b in range(0, len(jobs), BATCH):
    batch = jobs[b:b + BATCH]
    for _, _, _, t in batch:
        call([t])
    pending = {t["taskUUID"]: (k, n, p) for k, n, p, t in batch}
    t0 = time.time()
    while pending and time.time() - t0 < 900:
        time.sleep(6)
        for uid in list(pending):
            k, n, p = pending[uid]
            try:
                got = call([{"taskType": "getResponse", "taskUUID": uid}])
            except Exception as e:  # a hiccup: ask again next round
                print("poll", k, n, e, file=sys.stderr)
                continue
            if got.get("errors"):
                print(k, n, "FAILED", json.dumps(got["errors"], ensure_ascii=False)[:400], file=sys.stderr)
                costs[f"{k}-{n}"] = {"error": json.dumps(got["errors"], ensure_ascii=False)[:400]}
                failed += 1
                pending.pop(uid)
                continue
            items = [d for d in got.get("data", []) if d.get("taskUUID") == uid]
            if items and (items[0].get("audioURL") or items[0].get("audioUrl")):
                os.makedirs(os.path.dirname(p), exist_ok=True)
                urllib.request.urlretrieve(items[0].get("audioURL") or items[0].get("audioUrl"), p)
                costs[f"{k}-{n}"] = {"cost_usd": items[0].get("cost"), "seconds": round(time.time() - t0, 1)}
                print(k, n, costs[f"{k}-{n}"])
                pending.pop(uid)
    for uid, (k, n, p) in pending.items():
        print(k, n, "timed out", file=sys.stderr)
        costs[f"{k}-{n}"] = {"error": "timed out"}
        failed += 1
    json.dump(costs, open(costs_path, "w"), ensure_ascii=False, indent=2)

total = sum(c.get("cost_usd") or 0 for c in costs.values())
open(f"{LOG}/last-run.md", "w").write(f"songs: {len(jobs)} asked, {failed} failed; Runware cost so far ${total:.4f}\n")
print(f"done: {len(jobs) - failed} sung, {failed} failed, total ${total:.4f}")
sys.exit(1 if failed == len(jobs) and jobs else 0)
