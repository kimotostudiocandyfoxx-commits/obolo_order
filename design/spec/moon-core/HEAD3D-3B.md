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

## 5. The body from the 2D body (owner decision 2026-12-23: do not reuse the Moon body)
Route (¥63.3, one pass, no re-roll): a generated figure (e02, short hair) -> head-less FRONT (GPT 2.5, neck stump, open hood; variant A) ¥3.6 -> left + back from it ¥9.6 -> Tripo 3.1 4-view ¥46.5 (`scripts/head3d/body-lab.mjs`, workflow `script=body`). Variant B (a plain skin ball as a placeholder head) was drawn too (¥3.6) and rejected: head-less + neck stump is cleaner and the hood stays open. Views and the model: `design/style-ac/planetmini/e2e-fig/out/body/b1/`, sheets in `head3d-3b/`: `body-turnaround-headless.jpg`, `body-fig-3d-back.jpg`.
* `scripts/head3d/body-derive.mjs`: front -> +z, feet at 0, scaled so the clasp is at the 2D figure's clasp height (0.4026 = 373.6 px of 730 x FIGURE_H), 4000 tris, 1024 webp, plain floats (264 KB): `apps/web/public/lab/head3d/body/body-fig.glb`.
* The 2D bodies of the generator vary by about +-4 % (clasp height 350-418 px of ~733), so a single 3D body cannot match all of them exactly; it uses the median.
* Rig (the cheapest route that works): the same vertex-shader pose as the Moon body (no skeleton), with the soft region weights computed from this mesh by `FIG_BODY.rig` (`lib/trip3d/moonWalk.ts`, new `BodyProfile`: pivots, weights, neck anchor). Idle, walk and run work (frame check `body-fig-run.jpg`); the sit pose on the sofa is the plaza group's own pose and is unchanged (not re-checked on the new body). Routes NOT tried: Tripo auto-rig / animation (the body is not a standard humanoid under a robe; not tried, not paid for); weight transfer from a skeleton (the Moon body has none).
* Neck: head-less body, the user's head is attached at the neck anchor (`FIG_BODY.neck` 0.47, the same chin seat as before so the head fit constants did not change); the hood sits behind the head by itself. Skin of hands and neck stump follow the member's skin colour (a geometric gate on the colour rule), the robe follows the member colour (`aRobe`, fragment shader, from the same 'strong' tone as the 2D recolour; the cream trim pattern also turns, see `body-fig-member-colour-red-sky-pink.jpg`).
* Flag: `?body=fig` (hero + friends); the Moon body stays the default until accepted.
* Acceptance (same camera, 2D figure vs 3D body + head, errors in % of figure height; IoU aligned at the feet centre):
| head | size | glasses height | sideways | IoU (Moon body, arms down) | IoU (figure body) |
|---|---|---|---|---|---|
| e02 | -0.8 | -0.46 | -2.5 | 0.75 | 0.84 |
| e05 | -2.4 | -1.6 | +1.8 | 0.78 | 0.86 |
| e10 | -2.0 | +1.3 | -0.2 | 0.77 | 0.82 |
| e03 | +1.8 | +0.86 | +0.45 | 0.83 | 0.89 |
| e07 | -4.0 | +0.62 | +2.07 | 0.82 | 0.82 |
IoU target 0.9 is NOT reached (0.82-0.89). What is left: hair and ears (the 3D hair is a model, not the painting), the 2D figures' slight three-quarter turn and lean, the robe hem width, and about +-4 % body variation between figures. Sheet: `acceptance-fig-body-5-heads.jpg`. Known artefacts: brown smudges on the sleeves come from the Tripo texture; the e02 crown tuft.

## 6. Round 2 (owner feedback 2026-12-23): sideways head offset and the 3D robe recolour
**Sideways.** The head is now placed against the body's own centre line, not the figure's box: `measureFigure` finds the clasp gem (top-most blue cluster) and `fit.dx` copies the 2D offset between the glasses and the gem (`glassesXFromGem`) to the 3D body, whose gem is at x = 0. A figure drawn leaning or turned keeps its own head offset. Sideways error (glasses minus clasp, 3D vs 2D, % of figure height): e02 +0.78, e05 +0.77, e10 -0.24, e03 -0.46, e07 +0.03 (target < 1.5: met). Head size / glasses height are unchanged (size -0.7 / -2.5 / -2.1 / +1.8 / -4.2, height +1.6 / -1.5 / +1.3 / +0.9 / +0.7). IoU (feet-aligned) 0.91 / 0.82 / 0.84 / 0.83 / 0.78: it went down on four figures because the 2D bodies lean and the 3D body is upright; the head now follows the 2D offset from the clasp, not from the feet.
**Robe recolour = the 2D recolour.** `lib/memberColor/robe3d.ts`: the same recipe, palette and strengths as `recolourPixels` (whitish R3 / full F2, all 8 colours), evaluated per texel in the figure body's fragment shader against a MASK ATLAS (`public/lab/head3d/body/body-fig.mask.png`: R coat, G trim, B gem, A tassels + cords). The masks are made by `scripts/head3d/body-masks.mjs` with the rv.py / robeMasks.ts colour rules in OKLab on the atlas, with the picture-position terms replaced by the mesh (each texel knows its 3D position: gem = the blue component at clasp height, tassels = those below, hands / neck stump excluded by geometry, boots and trousers excluded by height). Skin is protected twice: the masks never cover it and the skin gate / colour override runs after. The robe texture's sleeve smudges are repainted (`body-fig.glb` now carries the cleaned texture). Tests: `robe3d.test.ts` holds the shader maths (TypeScript mirror) against `recolourPixels` for 8 colours x 2 styles x 4 regions x 9 texels (within 2/255); the GLSL is a hand copy of that mirror (not unit-tested; checked by the grids).
Check passes done: (1) first masks: cream trim missed (the atlas' trim is peach, not cream) and boots flagged; (2) seam lines from empty mask texels (gutter padding added) and rectangular boxes from the first tassel hull (colour exclusion added), 17-attribute shader failure on weak GPUs (packed to 16); (3) cream lightness window, small cuff islands, dull lining ink. Final per-region colour difference, 3D vs the 2D recolour of the same figure (OKLab dE x 100, region means; files `robe-regions-e05.json`, `robe-regions-e02.json`): coat 3-10 (full) / 15 (whitish), trim 2-5.5 (full) / 3-10 (whitish), gem 5-37, tassels 8-40; skin (hands, face, neck pixels of the plain render) changes by < 1.0. Grids: `robe-grid-8x2-e05-2D-vs-3D.jpg`, `robe-grid-8x2-e02-2D-vs-3D.jpg`, plaza stills `plaza-iphone-robes-sky-full-sakura-whitish.jpg`.
**What is not good yet:** the left tassel's dark navy stays blue in several colours (its texels are not in the tassel mask); some red lattice bits remain at hem corners / inner edges of the trim (small unmasked islands); whitish coat is 15 off the 2D value in the mean (the 3D body is lit and its texture is rougher than the 2D painting); gem and tassel means differ a lot because the regions are tiny and shaded; trousers / boots are untouched as planned; the sit pose is not re-checked.
