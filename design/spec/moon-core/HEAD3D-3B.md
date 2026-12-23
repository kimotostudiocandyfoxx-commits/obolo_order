# Stage 3B: the member's own 3D head (built in the new core, flag off by default)

Status 2026-12-23. Owner decisions: the old API is not ported; the core is the production; the 3D head is made from the member's FINISHED stage-2B figure (round sunglasses + chosen animal ears painted in), never from the photo; adult flow only; real photo processing stays behind FACE_PHOTO_ENABLED + LEGAL_GATE_L1_L12_PASSED + FACE_FIGURE_ENABLED; the head is also behind HEAD3D_ENABLED. The 3D head is fitted to EACH member's own 2D figure (size and position), not to a fixed anchor.

## 1. Route and measured cost (synthetic people only; Runware cost fields, ¥155/USD)
figure -> head crop (free) -> head-only front (GPT 2.5, cut, free gate, critic) -> left + back (GPT, parallel) -> views critic -> Tripo 3.1 4-view (20k faces) -> derive R / M / S (CPU) -> fit.
| run | people | result | ¥ per head | time |
|---|---|---|---|---|
| lab script (figure-lab.mjs, run 51247631717) | e02 dog / e05 squirrel / e10 fox | 3 of 3 first try | 60.7 / 60.7 / 60.6 | ~155 s |
| REAL core adapters (core-lab.mts: RunwareHead3dModeller + GltfTransformDeriver + fit) | e10, e03 turban+bear, e07 braids+sheep | 3 of 3 first try | 60.5 / 60.4 / 60.4 | model 153-165 s + derive 12-14 s |
Spend on 3B: **¥363.4** (¥182.1 + 3 x ¥60.4-60.5). Sunglasses and ears survive as geometry + texture (views: `head3d-3b/views-e02-e05-e10.jpg`). Tiers: R 14k tris 290-380 KB, M 3.5k 100-140 KB, S 720 tris 11-14 KB. Known defect: on e02 (dog ears) Tripo puts a third ear-like tuft on the crown (also in R). Not run: more people, a re-roll of a failed head.

## 2. Body, fit and acceptance
* Reuse the existing Moon body (`friend_body_stand.glb`, 1150 tris, shader gait, tint). New: its REST pose has the arms DOWN like the 2D figure (`WALK.armDown`, a rotation about each shoulder in the vertex shader, weighted like the arm swing; walk / run still swing; no mesh change).
* Fit `{s, dy, dx, yaw}` per head, code only (`apps/core/src/head3d/fit.ts`): sunglasses are found in the head's front view and in the 2D figure; `s` from the lens distance, `dy`/`dx` from the glasses position, `yaw` from the glasses against the 2D head's own centre (small, clamped). Web applies it in `loadHead` (`lib/user/head3dFit.ts`), clamps s 0.85-1.3, dy +-0.08, dx +-0.04, yaw +-0.08.
* Acceptance (production hero code, fixed frame, errors in % of figure height):
| head | size | glasses height | sideways | silhouette IoU |
|---|---|---|---|---|
| e02 | -0.8 | -0.45 | +1.1 | 0.75 |
| e05 | -2.4 | -1.59 | +1.1 | 0.78 |
| e10 (lab) | -2.3 | +1.41 | -0.05 | 0.77 |
| e03 (real adapter) | +1.8 | +0.87 | +0.32 | 0.825 |
| e07 (real adapter) | -4.1 | +0.62 | +2.04 | 0.822 |
| e10 (real adapter) | -2.1 | +1.30 | +0.46 | 0.764 |
Before any fit: size -9 to -13 %, height +5 %. IoU before the arms-down pose: 0.72. Left: e07 head size is 4.1 % small (target 3 %); sideways 2.04 on e07. Cannot match: painted vs toon shading.

## 3. Core job (apps/core/src/head3d, migration 0015)
* States idle / queued / running / ready / failed; one live job per member (DB unique index); in-process concurrency gate (HEAD3D_MAX_CONCURRENT); daily limit, per-person cap (¥120), total cap (default 0 = closed), Idempotency-Key, ONE retry for upstream / timeout inside the cap, stale job -> failed(timeout), kill switch re-read when a queued job starts.
* Started by the figure job itself (`onFigureReady`, figure picture only) or by `POST /v1/me/profile/head3d`; `GET` for the state. DTO `head3d {state, version, urls{r,m,s,card}, fit, colours}` on own profile, public profile, ring, chat members (nullable). Files `h3/<shard>/<user>/<version>/{r,m,s}.glb` + `card.webp`, media + head_assets rows, outside the member's quota.
* **Production worker (decision for the test phase):** in-process like the figure job, so the Cloud Run service needs CPU kept on outside requests (`--no-cpu-throttling`, the setting stage 2A already uses) and a request/instance time above the job time (~3 min). A queue (Cloud Tasks) comes later; the job is idempotent and state is in the DB, so the change is local to `startHead3dJob`.
* Dependencies added to apps/core: @gltf-transform/core, extensions, functions 4.5.1, meshoptimizer 1.3.0 (+6.7 MB in node_modules).
* Not built: 8-yaw card strips (the `card` tier is one 256 px front portrait), 7-day grace for old versions, wiring `removeHead3d` to the deletion flows.

## 4. Web (flag-off by default, mock unchanged)
With `?core=1` (+ NEXT_PUBLIC_CORE_URL) the Moon plaza asks the core for the own profile and the friend ring (`lib/core/coreHeads.ts`, 1.5 s limit, at most 12 friend heads), registers each fit and passes the head urls to the hero (`createMoonBodyHero(..., headUrl)`) and the friends kit (`coreHeads`: own slot after the six stand-in heads; S tier first, M when near). Any failure = today's stand-in heads. Lab hook without a core: `/lab/moon3d?head3d=<glb>&fit=s,dy,dx,yaw`. Member colour / robe are unchanged (existing tint code). Still: `head3d-3b/plaza-iphone-portrait-e10.jpg` (390x844 x2).
Perf (dev server, swiftshader, 2 runs each): first draw 1.56-1.66 s with and without the head; the hero head is not on the first-draw path. Requests +2 glb, +0.29 MB with an own head (dev build, unminified).
