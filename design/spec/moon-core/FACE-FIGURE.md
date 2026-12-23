# Face figure (stage 2B): one photo -> one finished figure, per user

Status: built behind flags (all OFF by default; ON only in `CORE_ENV=test` through `dev:local`). The real generator was validated on 6 synthetic people (run 51090151919). Nothing here touches the old API. Owner standing authorisation (stages 2/3, up to ¥3,000 in total, ¥900 for 2B): **spent so far on 2B: ¥32.4** (all from the providers' own cost fields).

## 1. The honest measurement: chain vs direct

**Chain (what Method B really needed).** Method B (glasses + ears painted in one generation, ~¥5, ~25 s) took an already made *chibi front head* as input. From a photo the true chain is three sequential generations (numbers = averages of the committed logs, `design/style-ac/planetmini/e2e/out/steps.jsonl` (20 and 28 runs) and `apps/web/public/lab/chibi2d-gl/steps.jsonl`, ¥155/USD):

| step | model | yen | wall time |
|---|---|---|---|
| painted head from the photo | GPT image 2.5 sunburst, high | 10.7 | 40 s |
| chibi front head | GPT image 2.5, medium (+ cut) | 5.3 | 31 s |
| final chibi with glasses + ears (Method B) | GPT image 2.5, medium (+ cut) | 5.0 | 26 s |
| **total** | | **≈ ¥21** | **≈ 97 s** of model time (+ downloads / gates, so 100+ s of waiting) |

Confirmed: too long, and three times the cost. It cannot be parallelised (each step needs the one before).

**Direct (tested).** ONE generation: the photo + the approved robe chibi as references, same model (`openai:gpt-image@2.5-sunburst`, medium, 1024), same robe words as Method B, with the round sunglasses and the chosen animal ears in the prompt; then the background cut, the free local gate (one standing figure, one connected piece, not cut at the edge, standing) and the photo-less critic. Code: `apps/core/src/figure/runware.ts` (`directPrompt` in `prompt.ts`), run by `scripts/chibi2d/face-figure-lab.mts` through the dispatch-only workflow (mode F).

Six synthetic photoreal-ish fictional people (`design/style-ac/planetmini/e2e/out/<id>/photo.webp`), picked to stress hair / skin / covering: e02 dark skin + high-top fade (dog), e03 turban + full beard (bear), e04 hijab (rabbit), e05 ginger curls + freckles + a red cap in the photo (squirrel), e07 long box braids (sheep), e10 platinum ponytail + pale skin (fox).

| | Chain (Method B on the e2e chibi front) | **Direct** (6 people, one try each) |
|---|---|---|
| model calls | 3 generations + 2 cuts + critics | **1 generation + 1 cut (+ 1 small critic)** |
| yen per person | ≈ 21 | **5.16** (generate ¥4.85 + cut ¥0.26 + critic ¥0.05, provider fields) |
| time | ≈ 97 s model time | **29-42 s** wall, mean 34 s with the critic (generate 17-20 s, cut 4-16 s, critic 5.5-7.5 s); ≈ 27 s without the critic |
| first-try success | 12 of 12 on the final step (the earlier run), but only after the two steps before it | **6 of 6** (no re-roll, no gate failure) |
| identity kept (Gemini, photo vs result, 0-10) | not scored by the same critic (not re-spent); by eye: good, skin of dark faces drifts orange-brown, head rounder | **7, 7, 7, 7, 7, 6** (mean 6.8); sameHair / sameSkin / facial all true 6 of 6 |
| glasses cover both eyes | 6 of 6 looked at (same 6 people) | **6 of 6** |
| ears right | 6 of 6 looked at | **6 of 6** (dog, bear, rabbit, squirrel, sheep with horns, fox) |
| robe unchanged (red hooded, cream trim, blue clasp + tassels, boots) | yes | **yes**, 6 of 6 (clasp / tassels a bit smaller) |
| hair / skin / beard / hijab / turban | kept | **kept**: turban colour and wrap, full beard, sage hijab and drape, box braids (black, long), ginger curls + freckles (red cap dropped, hair shown), platinum ponytail; skin tone closer to the photo than the chain on e02 / e07 |
| style | head slightly bigger / rounder (more chibi) | head a little smaller and more refined (closer to 4.3 heads), same painted look |

Contact sheet (photo | chain | direct): `face-figure/direct-vs-chain.jpg`. Lab outputs and the per-call log: `apps/web/public/lab/face-figure/` (`*.D.webp`, `steps.jsonl`, `log.md`, `spent.D.json`).

**Recommendation: ship Direct.** About a fifth of the cost and about a third of the waiting time, and at least as faithful (better on dark skin and hair colour). No faster/cheaper chain was needed, so no further experiment money was spent. Remaining levers if 30 s is still too long: drop the critic (-6 s, -¥0.5; the free local gate stays), or run the critic in parallel with the file writing. Expected average cost with the old 1-in-5 re-roll rate: ≈ ¥6.2 per person; hard cap ¥12 per person (adapter) and ¥3000 total through `FIGURE_TOTAL_CAP_YEN`.

## 2. The pipeline in the core

```
screen: photo taken (object URL, memory) -> animal (ears) chosen -> profile saved early (provisional colour) -> photo sent ONCE (raw bytes, shrunk to <= 1280 px JPEG, EXIF dropped)
core:   gates -> job row (generating) -> generator.generate(photo) -> store ONLY 512x768 + 256x384 webp -> job ready -> photo buffer zeroed
screen: polls GET until ready -> figureUrl -> drawn instead of the stand-in; the member colour applied by the runtime recolour
```

* **Routes / contract:** `PROFILE-CONTRACT.md` ("POST / GET /v1/me/profile/face-photo").
* **Flags:** `FACE_PHOTO_ENABLED` AND `LEGAL_GATE_L1_L12_PASSED` AND `FACE_FIGURE_ENABLED` AND a generator. The gate runs in `onRequest`, i.e. before the body is read: a closed gate never receives a photo. `FIGURE_GENERATOR=fake` is refused outside `CORE_ENV=test`; `runware` needs `RUNWARE_API_KEY` (a secret: only on the deployed service, never in a file), `FIGURE_ROBE_REF_PATH` and the `sharp` package, otherwise the process refuses to start.
* **Generator adapter** (`apps/core/src/figure/types.ts`): `FigureGenerator.generate({photo, earsId, glassesId})`. `FakeFigureGenerator` (tests / dev: fixed figure after a delay, fail modes, records photo SIZES only), `RunwareFigureGenerator` (real). Image operations behind `ImageOps` (`imageOps.ts`, sharp: EXIF-free upright 1024 square, alpha gate incl. one-piece check, trim + 512x768 + thumb).
* **Privacy:** the photo is a Buffer in memory for one attempt; `finally` overwrites it with zeros (also the request's own buffer). Never written to the database (`figure_jobs` has state, cost, counters), the object store, or a log line (logs carry job id, codes, counts). The photo goes to Runware inside ONE generation request (base64 in the body), prepared without metadata. The critic that checks the result sees only the finished picture, never the photo (production); only the lab runner uses a second critic with the photo, on synthetic faces, to measure likeness.
* **Storage:** files `h/<xx>/<userId>/<version>/fig.webp` and `figt.webp` through `MediaBackend.putObject` (new method; fake in tests, a real R2 backend now exists (`apps/core/src/media/r2.ts`, stage 2A; before it, a deployed core failed with `internal`). It needs the `R2_*` settings; without them the real generator refuses to start), media rows (kind image, webp) + `head_assets` tiers `fig` / `figt` (so they are outside the member's quota, like heads); `users.figure_version / figure_key / figure_thumb_key` (migration 0011). A new figure removes the old files and marks the old rows deleted. `removeFigure()` is there for the photo-deletion / account-deletion flows (not wired to them yet).
* **Limits:** 3 generations per member per rolling 24 h (failed ones count), one running job per member, idempotency key, per-person spend cap ¥12 (adapter + service), total cap `FIGURE_TOTAL_CAP_YEN` (default 0 = closed) counting running jobs at their worst case. **Retry:** the adapter re-rolls once with the failure words when the free gate or the critic rejects the picture; the service retries once more only for a provider failure / timeout and never past the per-person cap. A job whose worker died is reported failed (timeout) after its deadline.
* **DTO fields:** `figureUrl`, `figureThumbUrl`, `figureVersion` (nullable, optional) on own profile, public profile, friend ring items and chat members.
* **Job runs in the request's process** (fire and poll). Fine for the test core; on Cloud Run it needs CPU kept on outside requests (`--no-cpu-throttling`) or a queue (Cloud Tasks) before real use. Not built, not hidden: see decisions.

## 3. Recolour on generated figures (checked)

The member-colour recolour is a pure TypeScript pass (`apps/web/lib/memberColor/robeRecolour.ts`) over per-picture masks. For the 12 old art pictures the masks are an offline tile made by `scripts/moonassets/robevariants/rv.py` (colour rules in code). A generated figure has no tile, so the rules were **ported to TypeScript** (`apps/web/lib/memberColor/robeMasks.ts`, 512x768 in, `RobeMasks` out) and run in the browser on the figure's own pixels (270-490 ms in node, once per figure, then cached like the other recoloured pictures). Verified: on the 6 generated figures the TS masks equal the Python masks pixel for pixel (IoU 1.000 for coat, trim, gem, tassels; test `robeMasks.test.ts` pins the Python pixel counts), and the recolour of 4 people x 6 (colour, style) combinations looks right, hair / skin / ears / hijab / glasses untouched (`face-figure/direct-recolour.jpg`). Needs: the figure host answers CORS (`access-control-allow-origin`) because the pixels are read (the test core does; **R2 must be configured the same way**), otherwise the figure is shown un-recoloured.

## 4. Real adapter validation (what workflow change was made)

Only one existing workflow file was edited, **`.github/workflows/chibi2d-glasses-lab.yml`** (dispatch-only, no push or schedule trigger, unchanged secret handling: the Runware key is the GitHub secret `RUNWARE_API_KEY`, never printed):
* new mode `F` of the `mode` input and three new optional inputs `dry` (default 1 = free local checks and an estimate only), `critic`, `likeness`; the existing `animals` input carries `{id: ear animal id}` in mode F;
* sparse checkout adds the adapter source folder and the output folder; the tools step also installs `tsx@4.23.15`; the Run step runs `scripts/chibi2d/face-figure-lab.mts` for mode F (the old modes B / C are unchanged); the save step also adds `apps/web/public/lab/face-figure`.
* `apps/core/test/workflows.test.ts` now allows exactly this workflow to name the adapter folder (and asserts: dispatch-only, no deploy, never the core service).
A separate new workflow file could not be dispatched (GitHub only registers dispatchable workflows that exist on the default branch), which is why the existing one was extended.

## 5. Legal items (for the lawyer list)

1. **External processing terms:** the photo goes to Runware, which calls OpenAI's GPT image model (and Gemini for the critic, picture only). Before real use confirm in writing: no retention of inputs and outputs beyond the request, no training, where processing happens (cross-border transfer from Japan, APPI), and sub-processors. Not verified; nothing real was sent.
2. **Photo consent text:** the adult flow has no consent line (owner round 5: implied for 18+). The photo is sent to third parties, so the lawyer must decide whether an explicit notice / consent version is needed before `LEGAL_GATE_L1_L12_PASSED` is flipped.
3. The stylised figure is derived from a face: personal information (already L-list item); retention = kept until replaced or deleted (deletion flow not wired).
4. Provider moderation can refuse a photo: the job fails with a stable code, nothing else happens; wording for the member is a UI decision.
5. Memory-only handling: no photo on disk or in logs by design; crash dumps / debuggers on the deployed service are an ops matter.
6. Under 18 (L4, guardian check mark) is out of scope here and refused by the route.

## 6. Decisions needed from the owner

1. **`sharp` as a dependency of `apps/core`**: DONE in stage 2A (owner approved; `package.json` + 3 lockfile lines). The Docker image gets it through `pnpm deploy --prod`.
2. **Order of the screens:** Direct paints the ears in, so the animal must be chosen BEFORE the photo is sent; the screen starts the job when the member leaves the ears step (profile saved early with a provisional colour). Changing the animal afterwards means another generation (counts toward the 3 a day) or showing the old figure. OK?
3. **Critic on or off** (+6 s and ¥0.5 vs a safety net; the free gate always runs). Default ON in the adapter.
4. Where the job runs in production: stage 2A deploys it in-process on Cloud Run with CPU always allocated and a 300 s request time (`deploy-core.yml`); a queue (Cloud Tasks) is still the better design before real volume. The real R2 `putObject` exists; the bucket CORS is set by `pnpm --filter @obolo/core r2-cors` (STAGING-RUNBOOK.md).
5. Daily limit 3, total cap, per-person cap ¥12: confirm the numbers.
6. Robe reference file in the core image: DONE in stage 2A (`apps/core/Dockerfile` copies the approved `i2-uranus-gpt.webp` and sets `FIGURE_ROBE_REF_PATH`).

## 7. Tests

`apps/core/test/figure.test.ts` (flags, gates, happy path with the photo-never-stored checks, retry, quality, caps, daily limit, idempotency, replacement, stale job, size / type, multipart, DTOs incl. ring and chat), `figureRunware.test.ts` (mock provider: request shape, key only in the header, cost fields, re-roll with failure words, error messages carry no prompt / key / photo; sharp operations: gate, assets, EXIF removal, skipped without sharp), `workflows.test.ts`; web: `lib/memberColor/robeMasks.test.ts`, `lib/profile/figureClient.test.ts`, `lib/profile/look.test.ts`. End to end with the fake generator: `scripts/e2e/stage2b-figure.mjs`.
