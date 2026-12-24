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

## 5. Legal items (status: the owner reports the legal check finished, 2026-12)

The owner reports that the legal check is finished and supplied the consent copy (below). This file does not judge the law; it records what the code now enforces and what must match the copy in practice.

**Consent card (adult flow, before the camera; code: `components/profile/PhotoConsent.tsx`, text version `face-2026-12-v2`).** Exactly the owner's wording: title 【カメラ撮影・アバター作成について】, "今から撮影する顔写真は、今回の2D・3Dアバター作成（1回限り）にだけ使い、作成が終わった瞬間に本アプリから完全に削除されます。", "（写真データがAIの学習に使われたりすることはありません）", and two real checkboxes (18+ and agrees to the one-time processing and erasure; the face is my own). The button 「すすむ」 enables only with both ticked; no camera, no preview, no file input before that. Nothing else is written on the card.
**Server rule (core):** the consent is recorded with the profile PUT (`faceConsent.photoConsent = {version, adultConfirmed, ownFaceConfirmed}`; migration 0014 adds `photo_consent_version`, `adult_confirmed`, `own_face_confirmed` to `face_consents`; append-only, no photo data). `POST /v1/me/profile/face-photo` answers `403 FORBIDDEN` with `details {faceConsent, photo_consent_required}` (no record, a box missing, or an old card) or `photo_consent_outdated` (older text version) BEFORE the body is read. A saved profile with an incomplete card is refused (400 `consent_incomplete`), an unknown version too (`consent_version_unknown`), and under 18 cannot record it (403 `adult_only`). Changing the text = change `FACE_PHOTO_CONSENT_VERSION` (core-types) and the web constant: everybody is asked again.

**What the copy promises, and therefore what must be true:** (a) the photo is erased from THIS APP the moment the figure is made (code: yes, zero-filled in memory, never stored or logged); (b) the photo data is not used for AI training (provider side: must be confirmed). Since text version v2 the copy no longer promises that nobody else stores it: provider retention (e.g. abuse monitoring) is not promised against; whether that wording is enough is the owner's / lawyer's decision. v1 ("完全に削除… 保存されたり…ない") was replaced by v2 on the owner's decision; everybody who accepted v1 is asked again (`photo_consent_outdated`). The copy uses the word AI; the owner explicitly approved it.

Remaining notes: the figure is derived from a face (personal information; kept until replaced or deleted, deletion flow not wired: `removeFigure()` exists); provider moderation can refuse a photo (the job fails with a stable code); crash dumps / debuggers on the deployed service are an ops matter; under 18 is out of scope and refused.

### オーナー用チェックリスト：各サービスの設定・確認（同意文（v2）の約束「本アプリから削除される・AIの学習に使われない」と一致させるため）
写真が実際に送られるのは **Runware だけ**（Runware 経由で OpenAI の画像モデル）です。Gemini（仕上がりチェック）には **写真は送りません**（完成した絵だけ）。本物の顔写真で使う前に、次を確認してください。確認した日と相手の回答（メール・規約のURL）を控えておくこと。

**Runware（https://runware.ai）**
1. 送った入力画像と作った画像を、処理が終わったあとに保存し続けないか（保存期間・自動削除・「保存しない」設定があるか）。
2. 入力画像・出力画像を **AIの学習に使わない** と、規約またはサポートの回答で書面になっているか。
3. 画像のURL（imageURL）が公開のまま残る期間と、消す方法。写真そのものはURLでは送らず、リクエストの本文に入れて送っています。
4. 処理する国・地域と再委託先（日本の個人情報保護法の「外国への提供」の説明に必要）。
5. データ処理契約（DPA）があるか、法務がそれで足りると判断しているか。
6. 管理画面で、リクエストの保存・ログ・「データを共有して改善に使う」系の項目が **オフ** になっているか。

**OpenAI（Runware 経由で使う GPT 画像モデル）**
1. API に送ったデータは学習に使われない、という公式の記載（API data usage policies）を確認。
2. 不正利用の監視のために一定期間（通常は約30日）提供元に残る場合がある点。v2 の文面は「本アプリから」削除と言っているので、**ゼロデータ保持は必須ではなくなりました**。この文面で足りるかは、オーナー／弁護士の判断です。
3. Runware が OpenAI にどの設定（学習に使わない設定）で送っているかを Runware に確認。

**Google（Gemini：仕上がりチェックのみ）**
1. 送るのは完成した絵だけで、写真ではありません。それでも Runware 経由で Gemini が入力を保存・学習に使わないか、確認。
2. 不要なら、チェックを止める設定（アダプターの `critic: false`）も選べます。

**自分たちのサービス（コア）**
1. Cloud Run のログに、リクエストの本文が出ていないこと（いまのコードは本文を一切出しません）。
2. 写真は一時的にメモリ内だけ。作成が終わると 0 で上書きして捨てます。
3. 同意の記録（いつ・どの文面のバージョン・2つのチェック）はデータベースに残ります。写真や顔のデータは入っていません。

## 6. Decisions needed from the owner

1. **`sharp` as a dependency of `apps/core`**: DONE in stage 2A (owner approved; `package.json` + 3 lockfile lines). The Docker image gets it through `pnpm deploy --prod`.
2. **Order of the screens:** Direct paints the ears in, so the animal must be chosen BEFORE the photo is sent; the screen starts the job when the member leaves the ears step (profile saved early with a provisional colour). Changing the animal afterwards means another generation (counts toward the 3 a day) or showing the old figure. OK?
3. **Critic on or off** (+6 s and ¥0.5 vs a safety net; the free gate always runs). Default ON in the adapter.
4. Where the job runs in production: stage 2A deploys it in-process on Cloud Run with CPU always allocated and a 300 s request time (`deploy-core.yml`); a queue (Cloud Tasks) is still the better design before real volume. The real R2 `putObject` exists; the bucket CORS is set by `pnpm --filter @obolo/core r2-cors` (CORE-SETUP-JA.md).
5. Daily limit 3, total cap, per-person cap ¥12: confirm the numbers.
6. Robe reference file in the core image: DONE in stage 2A (`apps/core/Dockerfile` copies the approved `i2-uranus-gpt.webp` and sets `FIGURE_ROBE_REF_PATH`).

## 7. Tests

`apps/core/test/figure.test.ts` (flags, gates, happy path with the photo-never-stored checks, retry, quality, caps, daily limit, idempotency, replacement, stale job, size / type, multipart, DTOs incl. ring and chat), `figureRunware.test.ts` (mock provider: request shape, key only in the header, cost fields, re-roll with failure words, error messages carry no prompt / key / photo; sharp operations: gate, assets, EXIF removal, skipped without sharp), `workflows.test.ts`; web: `lib/memberColor/robeMasks.test.ts`, `lib/profile/figureClient.test.ts`, `lib/profile/look.test.ts`. End to end with the fake generator: `scripts/e2e/stage2b-figure.mjs`.

**Ears update 2026-12-24.** The panda is gone from the ear menu; the fawn deer (`deer`: large soft leaf-shaped ears with pink insides, tiny antler nubs optional, words as in `design/concepts/animal-robe/girls/girls-deer.webp`) takes its place. The ear-count critic still wants `earCount === 2`; the critic prompts say antler nubs, horns and curls are NOT ears. The old `panda` id stays valid in core-types (dormant). Cast member アイ wears deer ears now and must be reset and regenerated (no live run was dispatched).
