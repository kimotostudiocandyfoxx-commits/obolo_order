# User head pipeline: one rich 3D head per user, derived tiers R / M / S / head cards (2026-12-19)

Status: **owner-approved 2026-12-19; e2e test done (§12, GO with 4 fixes); server job = skeleton behind `HEAD3D=testers` (not for real members).**
Owner-readable version: `user-head-pipeline-owner-ja.md`.
Supersedes, where they differ: `planet-mini-3d.md` §4 and §7 (per-member head job), `member-3d.md` (talking face on the 3D head),
`mini-3d.md` (ball as the default body), the 3D character paragraph of `design/HANDOFF.md` §3. Rules it must obey: `design/RULEBOOK.md`
(v1.5) and `design/DECISIONS-LATEST.md` (newest wins). Prices are Runware prices from committed Actions logs (¥155/USD in those logs;
the API's own default is `FX_USD_JPY` = 160, so add ~3 % for production yen).

Owner goal (2026-12-19): every user gets a 3D head (stylised chibi) built once at the start, fitted to the shared planet body. From
that single **rich** head the system derives, automatically, the smaller versions: **M** (plaza hero, near friends), **S** (crowds,
other people's マイ＜惑星名＞) and **head cards** (pre-rendered sprites for small UI). Rich is shown where it costs nothing in frame
time (one figure on screen); switching must be instant, never blocking; if rich cannot arrive in time it is covered by an effect or
simply not shown (order: rich → rich behind an effect → stay on M).

---

## 0. Expression policy (owner decision, 2026-12-19)

- Each 3D head is a free-form generated mesh with **its own topology** (Tripo output, decimated). There are no shared bones or
  blendshapes in the face, so mouth movement, blinking and expressions on the 3D head are unreliable: a wrong-looking face drops the
  user's mood more than no animation does.
- Therefore **3D heads show one fixed, gentle expression** (the one painted into the chibi front view: soft eyes, small closed smile).
  3D animates only the **body, wings, sway, bob and head turn/tilt** (the head is a rigid part on the `neck` socket).
- **Expressive moments use 2D art**: surprise, joy, talking, story scenes, cut-ins and chat use the existing 4.3-head painted assets
  (`member-look.md`: the measured mouth/blink/expression atlas; `lib/rig`; the talk figure). Speech in 3D scenes = speech bubble + head
  bob, never lips.
- Superseded by this: `planet-mini-3d.md` §4 "Talking (near camera only): projected mouth states / shader blink" and §9 "next quality
  step (1) blink + 3 mouth states"; `style-ac/member3d/head/notes.md` "Talking: the painted state atlas projected onto the head".
- **Separate research item (not now):** fit every photo to a **common head template** with shared topology and blendshapes (a
  morphable head: one mesh, per-user shape + texture), which would make blink/mouth reliable. Different look (less free hair), big
  build cost; only worth it if 3D talking ever becomes a product need. Not scheduled.

---

## 1. Current state map (what exists, where, real vs lab)

Legend: **PROD** = runs in the production API for real members; **LAB** = scripts / Actions / `/lab/*` on synthetic people only;
**SAMPLE** = files made once by hand-dispatched runs and committed.

| Step | What exists | Where | Status |
|---|---|---|---|
| Face photo intake | Photo sent once in the look request, handed to the painter, **never stored** (only a 16-hex sha256 is kept in `look.p7.photo`) | `apps/api/src/look/look.service.ts` (`candidates`, M-R148), `persona7.service.ts` (`pull`) | PROD |
| Photo consent / age gate | `canUseMedia`: never under 13 (or no birth year), 13-15 only with guardian consent, 16+ own consent; start-screen "no photo" branch; else the look is drawn from words / an animal (no likeness) | `apps/api/src/voice/media-consent.ts`, `packages/shared/src/batiVoice.ts` (`mediaAge`, `mediaAllowed`) | PROD |
| Painted 2D head from the photo | Persona v7: painted head at angles **f / r / l** (GPT Image 2.5 Sunburst, high), likeness line by **local SFace** face-ID cosine, 3 tries; then 8 persona bodies (Seedream 5.0 pro swap) | `apps/api/src/look/p7/*`, `persona7.service.ts` | PROD behind `PERSONA7` / 〔コスモス後〕 / testers |
| Other 2D derivatives of the look | round icon (512 px), standee, chibi picture, back view, planet figures (768 px PNG per planet), AC persona poses | `look.service.ts`, `figures.ts`, `ac-persona*.ts` | PROD |
| Method-D hood-down head sheet (4 views) | painted for the 4.3-head chat figure; **8 samples done, 13 not baked**; no per-member server job found | `design/style-ac/rig/m43/art/*`, `lib/rig` | LAB / SAMPLE |
| Chibi head views (front, left, back; right = mirror) | GPT front (¥3.8) + GPT left/back (¥7.4) or FLUX.2 klein 9B KV (¥0.8); Gemini 3.8 Flash critic | `scripts/planet-mini/run.mjs` + `.github/workflows/planet-mini.yml`, `design/style-ac/planetmini/h5`, `h6` | LAB |
| 3D head | Tripo 3.1 4-view (`tripo:v3.1@0`), faceLimit 12k (planet mini) or 20k (member3d-head); $0.30 = ¥47, 79-95 s | same runner; `member3d-head-lab.yml` (**push-triggered on its jobs.json**) | LAB |
| Head cleanup | garment cut / hole caps / double-sided, ghost-face removal, face clear | `scripts/planet-mini/ghostface.py`, `faceclear.py`; fit code in `components/lab/planetmini/scene.ts` (`headOf`) | LAB |
| Head QA gates | `qa_head.mjs` (tris, holes <= 1.5 %, one piece >= 97 %, neck <= 0.62, aspect 0.8-1.7, skin at front, no garment band); size gate by the FACE (`head_meta.py` YuNet eyes, `head_exact.mjs` within 1 %, `size_check.py`/`size_fix.py`); hair silhouette cap (+10 %) | `scripts/planet-mini/` | LAB |
| Body fitting | shared robe body (`body-robe.glb`, Tripo 4-view ¥47 once, 8k, own 16-bone rig + clips), head on `neck_socket`, ears 5 code meshes, hand tint from the head's skin, code hands | `apps/web/public/lab/planet-mini/`, `components/lab/planetmini/scene.ts` | LAB (used by `/lab/trip-jupiter`, `/lab/planet/[id]`) |
| Decimation / LOD | offline `scripts/model3d/optimize.mjs` / `finalize.mjs` (gltf-transform + meshopt, WebP); **at runtime** `SimplifyModifier` on the hero Bati/body (3-4.6k) in the meadow | `scripts/model3d/`, `components/meadow/MeadowCanvas.tsx` (`simplifyHero`) | LAB + runtime in the lab plaza |
| Friend kits (S tier today) | instanced tiny bodies 240-640 tris (butterfly, cloud, crane, sit, jelly), pillow head 256 tris (`?head=face`), full 3D head for nearest 3 (`fullheads`) with dithered card→head swap | `lib/trip3d/friendKits.ts`, `components/meadow/friendsV2.ts` | LAB plaza (meadow) |
| Head cards | 8 yaws x 160 px cells **rendered in the browser at scene start** from the 6 sample heads (`FRIEND_MEMBERS`), 4x4 front atlas; Showtime author portrait baked to 256 px at runtime | `MeadowCanvas.tsx` (`bakeV2`, `yawRT`), `components/showtime/stageScene.ts` | LAB plaza |
| Sample heads | 7 synthetic members: `p1, p2, p7, s03p (beard), s06 (afro), s13 (braids), hijab`, 97-157 KB each + `meta.json` (eye measure, fit) | `apps/web/public/lab/planet-mini/heads/` | SAMPLE |
| Storage for 3D | `MediaKind` `head3d`, mime `model/gltf-binary` → `.glb`, `head3dKey(user, v, tier)`; `MediaService.storeHead3d` | `packages/media/src/index.ts`, `apps/api/src/media/media.service.ts` | SKELETON (2026-12-19) |
| Per-member server job | queue job `look.head3d` (Head3dService) after a confirmed look: painted head → chibi views → Tripo (RunwareTripo) → tiers (CommandTierDeriver → `scripts/head3d/derive.mjs`) → `look.head3d` record; caps + re-rolls in `Head3dPipeline`; unit tests with mocks | `apps/api/src/head3d/*` | SKELETON behind `HEAD3D=testers` (testers' own accounts only; default off) |
| E2E runner (lab) | dispatch-only workflow, 15 fictional people, per-step log | `.github/workflows/head3d-e2e.yml`, `scripts/head3d/{e2e,derive,fit,cap,summary}.mjs`, `design/style-ac/planetmini/e2e/` | LAB (§12) |

Production `/jupiter` still renders `PatapataWorld` unless `showsNewHome('jupiter')`; the 3D plaza with heads lives on lab routes
(released to production as lab pages). Every face in it today is one of the 7 synthetic sample heads, including the player's own
(`member` query param, default `p2`).

### Measured quality / failure numbers (committed logs, 2026-12-16)
- Tripo 3D heads: **10 of 10 first-try OK** (h4 3, h6 4, member3d-head 3); 79-95 s each. The shared body also first try.
- Pictures: 1 of 10 GPT calls returned a 500 (h5 `hat-front`), fine on the re-run; 1 hat case needed a re-roll to remove the hat.
- Mesh QA: 6 of 7 heads fully closed after the hole caps; 1 of 7 (p1) flagged for garment remnants (cut by hand in the lab).
- Size gate: spread before 37.6 %, after <= 5 % (render loop), then <= 1 % (exact head render).
- Gemini strict critic: likeness 6-7 / 10, appeal 5.5-6.5. Fairness bug found and fixed (skin gate failed the afro head).
- No measured numbers yet for: real photos, real phones (all benches are swiftshader), per-user job wall time on a server.
- **2026-12-19 e2e test (15 fictional people): see §12** — supersedes the rates above where they differ.

---

## 2. Target pipeline (per user, server job, automatic)

Input is **never the photo**: the 3D job starts from the member's **painted 2D head** that the look pipeline already made (Persona v7
head f/r/l today; the method-D sheet if that job exists later). The photo is used once by the existing 2D look step and is gone
before the 3D job starts. Members without photo consent get a head made from their painted words/animal look, through the same job.

| # | Step | Input → output | Tool / model | ¥ | Time | Automatic gate | On fail |
|---|---|---|---|---|---|---|---|
| 1 | Source | painted head f (+ r/l) of the worn look → 1024 PNG | existing look record | 0 | - | look exists, cut clean | wait for the look |
| 2 | Chibi front | same person, chibi proportions, **gentle fixed expression** (soft eyes, small closed smile), no animal ears, no clothes, hats off, hijab/turban kept; white bg | GPT Image 2.5 Sunburst | 3.8 | 20 s | local SFace cosine vs the painted head (same check Persona v7 uses) >= the look's own line; one head; alpha one piece | re-roll once with the failure words |
| 3 | Left + back (right = mirror) | from the chibi front | GPT 2.5 (proven on all 7 lab heads) / FLUX.2 klein 9B KV (cheaper, only 1 head tested) | 7.4 / 0.8 | 20-45 s | hair colour of views within dE 12; back < 5 % skin; side's nose points left | re-roll the failing view once |
| 4 | Clean views | 4 views same height, white | sharp (`prep_views.py` logic) | 0 | 1 s | - | - |
| 5 | **Rich head (R master)** | 4 views → GLB ~20k tris, 2048 texture | Tripo 3.1 4-view, **faceLimit 20000** (same $0.30 as 12k) | 47 | 80-95 s | `qa_head.mjs` (raw limits), size gate | Tripo once more (47); then fallback |
| 6 | Cleanup + fit | R master → R head: neck cut, hole caps (0 open edges), ghost-face check = 0, hair cap, eye measure → `fit`, skin/hair colours, ear sockets | `qa_head`, `ghostface`, `head_exact` (move into the job), YuNet | 0 | 20 s | all mesh gates; face within 1 % | flag for a person (admin list), member keeps 2D |
| 7 | Derive tiers | R → M, S, cards (see §3) | gltf-transform + meshoptimizer simplify (weighted to keep face/ears), texture resize, WebP, meshopt compression; headless GL render for cards | 0 (CPU) | 30-60 s | per-tier tri / byte caps; cards non-empty, face found on the front card | re-derive once; else M-only |
| 8 | Final look check | 4 angles of M on the body at 256 px | local SFace vs the painted head + a cheap vision critic on **renders only** (no photo) | ~0.5 | 10 s | likeness >= threshold, "no seam / no floating hair" | flag; keep 2D until a person approves |
| 9 | Publish | upload tiers, write the member's `head3d` record (version, urls, fit, colours) | MediaService | 0 | 1 s | - | - |

End to end about 3-4 minutes, entirely in the background after the look is confirmed; the member uses the 2D look / pillow head
until `head3d.status = 'ready'`. Hats are removed, hijab/turban are kept (ears sit on the covering in its colour), as in
`planet-mini-3d.md` §11 (still an owner item there).

### Where it runs
- **Server job** (API queue → a Cloud Run job image with Node 22, sharp, gltf-transform, meshoptimizer, the YuNet/SFace ONNX models the
  API already loads, and headless Chromium/SwiftShader for the card renders, the way `scripts/planet-mini/cap.mjs` renders today).
  Not GitHub Actions (that is the lab runner; it commits results to git, which must never happen with real members' heads).
- **Client**: only loads, never decimates or bakes. The meadow's runtime `SimplifyModifier` pass and the in-browser yaw-card bake
  are lab shortcuts to be replaced by the pre-made tiers (each costs main-thread time on phones and grows with friends visited).

---

## 3. Tiers (budgets per tier; triangles = rendered, incl. any ink hull)

| Tier | Used for (on screen at once) | Head | Body + form | Total per figure | Texture | File (head) |
|---|---|---|---|---|---|---|
| **R** rich | one figure only: Showtime author on the sofa, the visited owner at their ユアツリー, own figure in close-ups (Moon, profile, My-○○ room entrance), "who is this" tap card | 10-14k tris, face area kept dense | rich shared body 8-10k + the planet's hero Bati form as built (5-8k); ink hull on head + body optional | **25-40k** | 2048 WebP (1536 if memory is tight: 2048² RGBA + mips ≈ 21 MB GPU, 1536 ≈ 12 MB) | 350-550 KB |
| **M** medium | own hero in the plaza, the 3 nearest friends (`fullheads`), near minis up to 12 | 3-4k | game body 3.8-6.6k (skinned), simplified Bati | **8-12k** (x2 with ink: ink only for the nearest 4) | 1024 WebP | 110-160 KB (measured) |
| **S** small | other people's マイ＜惑星名＞, crowds (up to 48 kits), far friends | **shrink-wrap head 720 tris** (measured 2026-12-19: a 24×15 UV sphere pulled onto R, its own 256×128 texture re-sampled from R; 10-15 KB) — or the pillow head 256 tris from the card | instanced kit body 240-640 tris | **~1-1.4k** (head 720) | own 256×128 WebP | 10-15 KB |
| **Cards** | far/fringe friends, UI chips, lists, the tap card's mini, Showtime queue | 8 yaws (every 45°) at the game camera's height + 1 front portrait | - | 2 tris | 8 x 128 px strip (cards) + 256 px front + 512 px round portrait | 25-60 KB WebP total |

Rules:
- The plaza budget (RULEBOOK §7: meadow 80 draws, world 15k tris) is unchanged; R appears only in scenes where it is the single
  character (Showtime adds +2 draws; a ユアツリー visit swaps the owner's M for R, everyone else stays S/cards).
- R-PERF-02 holds: one 3D scene at a time; R never opens a second canvas (it is added to the current scene or baked into the
  Showtime author card at 512 px instead of 256).
- The body and Bati forms are shared static files (once for all users); per user only the head tiers and colours change.
- Instancing is unchanged: S kits stay one draw per kit; full heads (M/R) are one mesh + one texture each, capped (M <= 12, R <= 1,
  at most 2 R kept decoded).

### Derivation details
- **Neck line (fix (a), built 2026-12-19):** the job measures the eyes on the clean front view (`head3d/eyes.ts`, the API's local face
  finder) and computes the neck on R (`scripts/head3d/neck.mjs`): the narrowest skin slice below the cheeks, unless it lies more than
  2.2 interoculars below the eyes (a hijab drape, locs or a high ponytail reaching below the chin), then 1.75 interoculars below the
  eyes. Stored as `look.head3d.fit.neckY` and used for every tier (the lab reads `meta.neckY`). e2e: the 3 floating heads (e04, e09,
  e10) and e06 (long hair) now sit on the collar; the other 10 unchanged.
- R from the Tripo master: weld, cap, cut, then simplify to 14k max with `meshopt` error-weighted (face, ears, hairline protected by a
  vertex weight from the eye measure), texture re-encoded WebP 2048 q85.
- M from R: simplify to 3.5k, texture 1024, attributes quantised (meshopt), **floats kept before any transform** (lab lesson r7-r10:
  a quantised GLB exploded when scaled).
- S (e2e 2026-12-19): **edge collapse cannot reach S** on Tripo masters (their many UV islands stop it at 0.7-4.6k tris, 9 of 14 over 800) and a sloppy pass smeared the paint on 8 of 14 heads. The S tier is therefore a **shrink-wrap**: a UV sphere whose vertices are cast onto R's outer surface from the head centre, and an equirectangular 256×128 texture whose texels sample R along the same rays (`derive.mjs` `wrapTier`, ~8 s CPU, 0 missed rays on 14/14). Paint intact at crowd size (frames/tiers.jpg). The pillow head from the card stays as the zero-file fallback.
- R and M by edge collapse with the weld keeping UV seams (gltf-transform `simplify`); tried meshopt `simplifyWithAttributes` directly first — it smeared the face texture at M. Dequantise before deriving (a quantised R keeps its scale on the node).
- Placement: every tier is placed with **the R head's fit** (neck, size, hair squeeze measured once; lab `MemberDef.fitFrom`), so R / M / S of one person line up exactly; the job must store this fit in the record (it is computed at runtime in the lab today).
- Cards: render M (not R: same look at that size, faster) on the shared body pose at 8 yaws, flat W1 lighting (the meadow bake
  lights), transparent bg, 2 px dilation; one strip per user. The plaza client packs the visible users' strips into its runtime
  atlas (one texture upload per newcomer, no render passes).

---

## 3a. Seat: how the head sits on the body (owner 2026-12-19, built)

Owner, on the deep-skin sheet: for everyone the head/neck join looked unnatural (face slightly forward, odd neck size, head not
seated). Diagnosis (frames `e2e/frames/seat/r0-diagnosis-before.jpg`, side views): (1) the head was centred on its **box** in x / z,
so hair volume behind (afro, braids, bob, hijab drape) pushed the face forward; (2) the neck line sat on the socket and Tripo's flat-cut
neck stood on the collar as a long column (the old "jaw" search found the neck itself, so nothing was lowered).

**Rule** (`packages/shared/src/head3dSeat.ts` `seatHead`, one function for the lab scene and the job):
- Anchors on the head's own geometry, never the hair box: the **neck centre** (median of the skin vertices of the neck band near the
  middle), the **skull** (cranium band), the **jaw** (where the front profile steps forward from the neck to the face; a beard counts)
  and the **face** (skin from the jaw up 0.3).
- **Seat axis:** the face's front sits `FACE_AHEAD` = 0.5 skull widths in front of the body axis and the face is centred sideways;
  the axis may move at most `NECK_REACH` = 0.3 skull widths from the neck centre (the stump stays inside the collar).
- **Height:** the head is lowered until only `NECK_SHOWN` = 0.06 skull widths of neck remain under the jaw — the collar covers the
  stump (owner: hiding the neck is fine). The face-based size gate and the fit loop use the seat height.
- **QA** (`seatQa`, `SEAT_LIMITS`): faceAhead 0.4-0.6, neckShown 0-0.1, tilt (face off-centre) ±0.06, neckOff 0-0.3. The automatic
  correction is the clamp above; a head still outside the limits is **flagged** by the job (`Head3dPipeline`: `why: seat: …`), never shown.
- **Stored:** the job computes it on R (`scripts/head3d/seat.mjs`, called by `derive.mjs --eyes`), saves `look.head3d.fit.seat`, and
  every tier R / M / S uses it (the lab reads `meta.seat`; smaller tiers inherit R's seat). Same body socket for every planet form.
- **Checks:** unit tests `packages/shared/src/head3dSeat.test.ts` (plain head, big hair behind, side ponytail, face far ahead → flagged),
  `apps/api/src/head3d/head3d.test.ts` (a failing seat flags the head); regression script `scripts/head3d/seat-check.mjs` over every e2e
  head (exit 1 on any failure) — 19 / 19 within limits.
- **Rounds** (`e2e/frames/seat/`): r0 diagnosis; r1 seat variants (box / neck / between / skull centre); r2 all 19 heads front / ¾ / side
  + M side + Jupiter + Mercury (neck still long → jaw search fixed); r3 final (all 19, before/after, all 8 planet bodies for 6 heads).
  Remaining minor: w01 (thin painted neck) shows a little neck from the side; e09's gold loc tips read as a collar.

### 3a.2 Seat, round 2 (owner 2026-12-19: "the face still sits in front of the body; the neck looks thick")

Supersedes the round-1 numbers above (FACE_AHEAD in skull widths, NECK_SHOWN, neck-centre reach). Now in **body units** on the
measured robe body (`ROBE_BODY` in `packages/shared/src/head3dSeat.ts`; `measureHead` → `seatOnBody` → `seatQa`):
- **Face over the body:** the face's front plane goes at `faceFront` 0.13 (chest front 0.105): the face sits over the chest, not ahead.
- **Chin:** `chinLift` 0.02 above the collar's front edge. Sinking the chin into the tall robe collar hid the mouth (r1 frames), so the
  robe's **front collar rim above 0.578 is cut** in the body (the open collar; the hood behind and its side edges stay and frame the
  cheeks). The lower face (skin, in front of the neck) must stay in front of the remaining collar rim (`rim`, measured), else the head
  is pushed forward (`rimPush`, 0 on all 19 now).
- **Chin found honestly:** the profile step (jaw) is kept within `CHIN_IO` 0.95-1.45 interoculars below the eye line — Tripo's chunky
  neck blocks jutting forward under the chin were taken for the chin on 7 of 19 heads (they sank the face into the robe).
- **Neck = the body's neck:** the head's own neck is trimmed: skin under the jaw squeezed to the body's neck radius `neckR` 0.042
  around the body's neck axis, the nape tapering into it, and cut `neckSink` 0.025 inside the collar. No head-sized neck can show.
- **QA** (`SEAT_LIMITS`, body units): faceOverChest 0-0.09, chinGap 0.005-0.04, jaw found. The job stores the head's measure
  (`look.head3d.fit.measure`, `derive.mjs --eyes` → `seat.mjs measureOf / seatCheck`) and flags a failing head (`why: seat: …`).
- **Checked:** 19 / 19 within limits (`e2e/frames/seat2/seat-check.md`); sheets `final-a.jpg` / `final-b.jpg` (front / ¾ / side /
  M-side / Jupiter / Mercury, side views included), `final-all-planet-bodies.jpg` (8 bodies × 6 heads), `final-RMS-bust.jpg` (R, M, S
  of 8 heads line up). Tests: `head3dSeat.test.ts` (plain head, hair behind, side ponytail, neck block vs eye line, QA failures).
- Not done this round: the 6 extra variety people (no paid run needed so far: the 19 cover afro, long braids, locs, hijab, turbans,
  beards, glasses); one head (e01) has a ±5 % size jitter from the eye finder on its glasses.

### 3a.3 Seat, round 3 (owner 2026-12-19: "now the head sits too far back; without the neck the face and shoulders collide")

Round 1 was too far forward with a thick neck, round 2 too far back with the jaw buried in the collar. Round 3 finds the middle by
looking, calibrated against the robe body's **own placeholder head** (measured before it is cut: chin 0.606, face front 0.145, head
0.394 tall, no neck; `info.nativeHead`, frame `e2e/frames/seat3/native-head.jpg`):
- **Candidate grid** (`grid-front.jpg`, `grid-q3.jpg`, `grid-side.jpg`, `grid-planets.jpg`): `faceFront` 0.13-0.19 × `chinLift`
  0.02-0.06 on e02 (plain), e04 (hijab), e03 (turban + beard), e08 (glasses + beard), d05 (big curls); standing front / ¾ / side,
  Jupiter rider, Mercury jelly. Picked by eye: **`faceFront` 0.17, `chinLift` 0.05** — the nose just ahead of the native face plane,
  the chin clear of the collar on a short neck of the body's own thickness (`neckR` 0.042), about 13 % of the head. Round 2's
  0.13 / 0.02 sank the jaw into the collar on 9 of 19 heads.
- **The collar is whole again** (round 2's open front collar removed). The collar rim profile was re-measured (`ROBE_BODY.rim`); only
  the lower face AHEAD of the neck is held in front of it (sideburns / jaw corners behind the neck sit inside the hood, which frames
  them; pushing the whole head forward for them was round 1's mistake, e03).
- **Chin found on glasses and long chins:** glasses no longer count for the face's front in the jaw search (they raised the jaw to the
  mouth); when the chin still comes out closer than `CHIN_SHORT` 1.1 interoculars to the eyes (the neck rule's line sat inside a long
  chin or a beard), the scan is redone from `NECK_SPAN` 0.1 below the neck line with the long range `CHIN_IO_LONG` 1.1-1.8 (e08,
  e11, e12, w02, d01: the head had sunk so the robe brooch showed at the mouth and e12's chin was cut).
- **Neck back (lab scene):** the nape follows a cone opening upward from the body's neck (`NAPE_SLOPE` 1.2) instead of a 60 % pull;
  neck skin is recognised by hue at any brightness (a lit neck-back read as "not skin" and stood out as a shelf under the hair:
  e08, e12, d01, e05); skin-hued vertices further than `NECK_REACH` 0.38 from the neck axis are hair (e10's blonde ponytail tore
  into spikes); caps close only closed loops and never refill a large few-vertex hole (`nape-fixes.jpg`).
- **QA** (`SEAT_LIMITS`): faceOverChest 0.03-0.10 (band around the native 0.04), chinGap 0.02-0.075, `neckFrac` (visible neck / native
  head height) 0.08-0.22, `rimClear` ≥ 0.005 (lower face in front of the collar rim), jaw found. The lab scene also measures the mesh
  clearance (`info.head_<id>_clear`: least signed distance from the face / beard to the collar and shoulder vertices, < 0 = inside).
- **Checked:** 19 / 19 within limits, mesh clearance > 0 on all (min 0.0047, w02) vs 9 / 19 inside with round 2's seat
  (`seat3/seat-check.md`); `final-1..4.jpg` (front / ¾ / side / M side / Jupiter / Mercury, all 19 incl. deep-skin d01 d03 d04 d05),
  `final-RMS-bust.jpg` (R, M, S identical), `glasses-beard-chin.jpg`. The hidden-neck fallback was not needed. Size fit re-run
  (`fit.mjs`, within ±3 % except d05 −6 % / e12 +5 %, the eye finder's jitter). No paid steps.
- Known minor: a thin flat hair underside shows from the side on d05; a small skin triangle stays behind e08's beard.

### 3a.4 Seat, round 4: no neck, e03 as the gold standard (owner 2026-12-19)

Owner on round 3: e03 (turban + beard) is excellent; the others sit a little back or sink into the shoulders, and from behind a
neck shows. Direction: **no neck at all** — cut the head cleanly, close the hole, seat the head straight on the body.
- **Why e03 worked** (normalised, `seat4/seat-check.md`): with the chin rule every head's chin sat at the same height, so heads with
  a short chin (1.1-1.25 interoculars from eyes to chin) had their EYES up to 0.3 interoculars lower than e03's (1.45, its beard):
  they read as sunk. e03's eye line (0.845) and nose (0.16) are now the gold standard for everyone.
- **Seat by the eyes** (`ROBE_BODY.eyeH` 0.845, `faceFront` 0.16): the eye line (from the clean front view, never hair / glasses /
  beard) goes at 0.845, the nose at 0.16, so the face-size rule is simply interocular = `R_TARGET` × 0.845. A short chin is lifted
  only to `chinMin` 0 (the collar's front edge); a beard / long chin past `CHIN_IO` 1.45 under the eyes may rest on the collar, as
  e03's beard does. `HeadMeasure.eye` stores the eye line and the face plane at the eyes.
- **No neck** (lab scene; every tier gets the R head's cut): skin under a smooth cut surface is removed — 0.05 under the jaw mark at
  the chin, rising 0.5 per head unit toward the back (`NO_NECK`, picked by eye from `cut-variants.jpg`: shallower cut chins off, steeper
  notched the jaw side); the opening is closed by a dished cap tucked up into the head, only along the cut's own rim. Under the cut,
  whatever is not hair goes too (Tripo shirt / shoulder remnants that hid in the robe while heads sat low: e13's pale plate, e02's
  white crumb; hair = darker than skin, the crown's colour, or a cool drape), and small skin / light islands left under it.
- **Mesh clamp:** the face's skin (from the cut up, ahead of the neck) is kept ≥ `CLEAR_MIN` 0.004 from the collar / shoulder vertices
  (signed distance); a head inside is lifted until clear (e01 0.041, e12 0.023, d03 / e04 / e05 / e13 ≤ 0.011).
- **QA** (`SEAT_LIMITS`): nose 0.03-0.10 over the chest, chin −0.001-0.10 over the collar's front edge, profile chin lift ≤ 0.02,
  lower face in front of the collar rim, jaw found. `CHIN_SHORT` 1.15 (e06's chin at 1.11 was its mouth: the cut would take its chin).
- **Checked:** 19 / 19 within limits, mesh clearance ≥ 0.004 on all after the clamp; `final-1..5.jpg` (front / ¾ / side / BACK / TOP /
  S-tier back / Jupiter / Mercury, all 19 incl. d01 d03 d04 d05), `final-all-planet-bodies.jpg` (6 heads × 8 bodies),
  `final-RMS.jpg` (R, M, S identical), `back-remnants-fixed.jpg`. Size fit re-run (±2 % except w02 −5.5 %, d05 +3.8 %). No paid step.
- Known minor: e10 keeps a few loose blonde strand bits behind (in the Tripo mesh, present with the old seat too); e04 shows a small
  fold at the chin where the hijab meets the cut; the mesh clamp runs in the lab scene (the job checks the profile rule only).

### 3a.5 Seat, round 5: flat landmark cut, the nape kept, a body-size neck stub (owner 2026-12-19)

Owner on round 4: some faces float, the cut took the nape / back of the head (e02, e03, e04 from behind), hunched heads lost
shoulder-as-neck wrongly. Round 5 (lab scene `NO_NECK`, seat numbers unchanged: eyes 0.845, nose 0.16):
- **The cut is flat at the skin chin's level** (0.05 under the jaw mark; for a beard / long chin never lower than `CHIN_IO` 1.45
  interoculars under the eyes, so e08's thick neck behind the beard goes): nothing of the back of the head or the nape is removed
  (`napeCut` 0 on all; `grid-cut-slope.jpg`: a slope toward the back removed the nape). Shoulders / garment remnants of hunched
  heads lie under the chin level and go with it; the face above is never cut or pulled.
- **Clean edge:** skin triangles straddling the cut are CLIPPED (`clipTris`: new vertices on the cut, uv interpolated) instead of
  kept or dropped whole — round 4's stair of triangles showed as jagged spikes under d01's nape (`r1-d01-jagged-nape.jpg`).
- **No floating:** a short neck of the BODY's size (`neckR` 0.042, never the head's own) runs from inside the collar up into the
  head, painted with the lit chin's own skin texel (`addNeckStub`; picked against no stub / a lower seat in `grid-stub-eye.jpg`).
  The cap of the cut sits inside the head above it.
- **Skin reference:** the darkest 35 % of the face samples are left out (glasses frames pulled e12's skin reference dark, so its
  skin read as not-skin).
- **QA** (lab info, `seat5/seat-check.md`): `float` (the cut's level over the collar on the final seat, filled by the stub), `napeCut`
  (0), mesh clearance before / after the lift (≥ 0.004 on all, the stub excluded), seat QA 19 / 19 ok.
- **Checked:** `final-1..5.jpg` (front / ¾ / side / BACK / TOP / S-tier back / Jupiter / Mercury, all 19 incl. d01 d03 d04 d05),
  `final-all-planet-bodies.jpg`, `final-RMS.jpg` (R, M, S identical). No paid step.

### 3a.6 Seat, round 6: the cranium leads (owner 2026-12-19)

Owner on round 5: most heads sit too far back (the skull mass behind the body, the face pulled back), some lower faces sunk (e09);
e03 stays the good one. Measured (`seat6/seat-check.md`): with the nose rule, e03's cranium centre sat at z −0.10, most others at
−0.12..−0.16: a big nose or a flat face moved the whole head back.
- **The depth now follows the cranium** (`HeadMeasure.eye.cranium`): its centre at the ear canals (outermost skin round the eye line,
  both sides, believed when they agree within 0.3 interoculars and sit 1.1-1.7 behind the face plane: 8 of 19), else 1.5 interoculars
  behind the face plane (`CRANIUM_DEPTH`). A face plane implausibly far behind the nose (w02: its skin round the eyes hidden) is taken
  at 0.25 interoculars behind the nose. `ROBE_BODY.cranium` −0.07 (0.055 ahead of the body axis), picked by eye from −0.10..−0.04
  (`grid-cranium-side.jpg`, `grid-cranium-q3.jpg`). Eye line (0.845), no-neck cut, nape, neck stub and mesh clamp unchanged.
- **Lower face:** with the head forward no chin / beard is covered by the collar (`lower-face-and-hood.jpg`); the mesh clamp keeps the
  face skin ≥ 0.004 off the collar (lifts: e08 0.046, e01 0.032, e05 0.012). Hair sits over the hood from behind.
- **QA:** `faceOverChest` band widened to 0.03-0.16 (the nose now follows the skull); 19 / 19 ok (job and lab).
- **Checked:** `final-1..5.jpg` (front / ¾ / side / back / top / S back / Jupiter / Mercury, all 19), `final-all-planet-bodies.jpg`,
  `final-RMS.jpg`. No paid step.

### 3a.7 R132 hero fix (owner's iPad, 2026-12-20: "the hero's face polygons are broken")

Not the 65k plaza budget: the plaza never simplifies the hero's head (`simplifyHero` skips the textured mesh under the head bone).
The hero is the lab head `p2` (an old Tripo head with no stored measure). The scene's skin-slice neck finder took a slice at the
eyes' level (0.39) for its neck and the skin cut under it removed the whole lower face; the hair's inside showed where the mouth
had been (`frames/hero/before-r132-p2-p7-s06.jpg`). Fixes (lab scene): the slice finder never looks above 0.9 interoculars under
the eyes (fallback 1.4); a jaw the profile did not find, or one clamped at the eye-line's high end, is not trusted, and the no-neck
cut then goes at the lowest plausible chin (`CHIN_IO[1]`). QA: `info.head_<id>_mouthKept` (share of the mouth band's skin left after
processing) and `scripts/head3d/hero-check.mjs` (the hero p2, the lab heads, e03, e10 on the Jupiter rider from 6 angles, the
Mercury rider, standing; fails under 0.9): 9 / 9 keep their lower face (`frames/hero/after-hero-check.jpg`).

## 4. Storage, caching, versioning

- Media: new `MediaKind` `head3d` (key `head3d/<shard>/<userId>/<version>/<tier>.glb|webp`), mime `model/gltf-binary` added to
  `extForMime`; stored through MediaService on R2 behind the Bunny CDN like every other member file.
- Record on the user (next to the look, e.g. `look.head3d`): `{ v, look, status: 'queued'|'making'|'ready'|'flagged'|'failed',
  tries, yen, r, m, cards, portrait, fit, skin, hair, ears, madeAt }`. `v` changes with every new head; files are immutable
  (`Cache-Control: public, max-age=31536000, immutable`), so a new look = new paths, never a stale CDN copy.
- Per user ≈ 0.55-0.8 MB (R 350-550 KB, M 110-160 KB, cards 25-60 KB). 300 users ≈ 165-240 MB: storage cost is negligible.
- Old versions: deleted 7 days after a newer one is ready (other clients may still hold the old URL in a plaza snapshot).
- **Quota and separation (owner decision 2026-12-19, built):** head files do **not** count against the member's storage quota (store()
  skips the room check and `storage_usage_bytes` for kind `head3d`; `PgStorageStore.used` leaves `head3d` rows out). They are kept
  **strictly apart per member and version**: own kind, own key prefix `head3d/<shard>/<userId>/<version>/<tier>`, own accounting line
  `MediaService.head3dUsage(user) → {bytes, files}`, own removal `MediaService.removeHead3d(user[, version])` (by folder, never by
  guess). Reason (owner): paying members may later change looks / forms freely; per-user, per-version data keeps that from tangling.
- **Versions (built, cheap form of the 7-day grace):** a new head keeps the one before as `prev {v, until: +7 days}`; anything older is
  removed at once (≤ 2 versions per member). An expired `prev` is removed the next time the member's head job runs. Not built: a timed
  sweep for members whose head never changes again (their `prev` stays until then; ≤ ~0.6 MB each) — add to a daily job later.

## 5. Loading and latency (never block, never wait visibly)

1. **Plaza snapshot** returns, per visible user, `{ cards, m, r?, v, fit, colours }` URLs. Cards for everyone are fetched first (tiny,
   parallel, HTTP/2); S kits render immediately with the card / pillow head.
2. **M** is fetched for the nearest few by distance rank with hysteresis (the existing `fullheads` logic) and swapped in with the
   existing dithered dissolve (card → head at the same place, size and yaw). GLB parsing + meshopt decode in a worker; textures via
   `createImageBitmap` off the main thread.
3. **R prefetch on intent**, before the rich moment:
   - Showtime: when the queue is built, prefetch R of the **current and next** authors (2 max in memory).
   - Tap card of a friend: the card pop starts R of that author; flying to their ユアツリー goes behind the brush wipe (R-LOOK-10), which
     covers ~0.6-1 s.
   - Own R: prefetched once per session after the first frame (idle callback).
4. **Timeouts and fallbacks:** the moment starts with M at once. If R is decoded within ~600 ms it replaces M before the figure
   settles; if later, it fades in with the dither dissolve (250-400 ms) only while the figure is not the focus of a gesture; if not
   ready in 3 s, the moment stays on M (no spinner, no pop). Any 404 / decode error → M; M error → card; card error → the 2D look icon.
5. **Caches:** CDN (immutable), browser HTTP cache, an in-memory LRU: decoded R max 2, M max 12-16, card strips for every user seen
   this session. Memory check: R 2048 texture ≈ 21 MB GPU; on devices with `navigator.deviceMemory <= 4` or low tier use the 1536 R or
   M-only.
6. Must not regress: the scene's first frame never waits for any head (the hero shows with the look's pillow/card head and swaps).

## 6. Failure, retry, per-user caps

- Each paid step: one automatic retry with the failure reason added to the prompt; the 3D step: at most **2 Tripo calls per look**.
- Hard cap per user per look: **¥120** (about 2 full runs). Over the cap, or any gate still failing → `flagged`: the member keeps the
  2D look in 3D scenes as the pillow head (from their painted look) and an admin list shows the case; nothing is retried silently.
- New head only when the look changes (the look change already has its own limits/mana); no "re-roll my 3D head" button now.
- Expected rates from the lab (small sample, synthetic people): picture errors ~10 % (retried), Tripo failures 0/10, flags ~1 in 7
  (garment remnants). Budget assumes 10 % picture retries, 10 % Tripo retries, 15 % flagged for a look.
- Job idempotency: keyed by (user, look url, v); a re-run never pays twice for a step whose output exists (the lab runner rule).

## 7. Cost model

Per user (one head for one look). Measured = Runware price in committed logs (`design/style-ac/planetmini/h4|h5|h6/out/log.md`,
`mini3d/exp1`). Server CPU, storage and CDN are estimates.

| Item | Low (klein angles, no retry) | Typical (GPT angles, expected retries) | High (cap reached) | Source |
|---|---|---|---|---|
| Painted 2D head (source) | 0 (already made by the look) | 0 | +13 if no painted head exists | look pipeline |
| Chibi front (GPT 2.5) | 3.8 | 4.2 | 7.6 | measured ¥3.8 |
| Left + back | 0.8 (klein KV) | 8.1 (GPT, 10 % retry) | 14.8 | measured ¥0.8 / ¥7.4 |
| Tripo 3.1 4-view | 47 | 51.7 (10 % retry) | 94 | measured $0.30 = ¥47 |
| Critics (vision, renders only) | 0.3 | 0.6 | 1.2 | spec estimate ~¥0.3 each |
| Server CPU (job, cards) | 0.2 | 0.3 | 0.6 | estimate: ~2 vCPU-min |
| Storage + CDN, first year | 0.1 | 0.2 | 0.3 | estimate: < 1 MB stored, plaza traffic |
| **Per user** | **≈ ¥52** | **≈ ¥65** | **≈ ¥120 (cap)** | |
| **Measured 2026-12-19 (§12)** | ¥61.9 (no re-roll) | **¥63.2 mean of 14 made; ¥60.4 per person incl. the flagged one** | ¥67.6 seen (one front re-roll) | 15 fictional people |
| **300 users** | **≈ ¥15,600** | **≈ ¥19,500** | ≤ ¥36,000 (if every user hit the cap; not expected) | |

- The R tier costs **¥0 extra**: it comes from the same Tripo call (faceLimit 20k at the same price), and M / S / cards are derived
  on our CPU. Asking Tripo again per tier would multiply the cost; never do that.
- In production yen (FX 160) add ~3 %. Each look change costs one more head (same table).
- Cheaper option not yet measured on heads: chibi front on Seedream 5.0 Flash (¥3.2) instead of GPT (style drift risk).
- Measured unit prices (¥155/USD): chibi front + cut-out **¥5.38**, left / back **¥4.85** each, views critic **¥0.46** (front critic inside the front price), **Tripo 20k ¥46.5**, tiers ~10 s CPU. The painted head (Persona v7 words, GPT high) is **¥10.7** but is the look's own step (already paid by the look). Production FX 160 → **≈ ¥65 per user** — the approved figure holds.

## 8. Privacy and safety of face photos  — **needs legal review before launch**

- **Photo:** used only by the existing 2D look step, held in memory, never stored, never logged (today's code). The 3D job never
  receives it. Only a 16-hex sha256 of the photo is kept (to reuse heads painted from the same photo): legal to confirm whether
  that hash counts as personal data and how long it may be kept.
- **Third parties:** the photo reaches Runware (GPT Image / Seedream) today for the 2D look; Tripo (via Runware) and the critics see
  only painted art and renders. Check the providers' retention terms (Runware, OpenAI, ByteDance, Tripo) — legal.
- **Likeness check:** local SFace (on our server) instead of sending the photo to Gemini (the old lab plan in `planet-mini-3d.md` §7
  step 6 sent the photo; dropped here).
- **Consent:** today `canUseMedia` (never under 13; 13-15 guardian consent; 16+ own consent). These age bands differ from RULEBOOK
  R-DATA-17 (under 15 / 15-17 / 18+); the 3D head follows whichever rule the owner + legal confirm (R-OPEN-13). Without consent: the
  head is made from the painted words/animal look (no likeness).
- **Minors and who can see the head:** the 3D head is a likeness-derived avatar. It is shown wherever the member is shown: their own
  plaza, as a friend/poster in others' plazas, Showtime author. Under R-DATA-17 a member under 15 is friends-only, so their head (all
  tiers) must be served only to friends; 15-17 the same unless a guardian allows more. Needs: the plaza/Showtime APIs filter by the
  viewer's relation **before** returning head URLs; CDN URLs are unguessable (UUID path) but public once known — legal to decide if
  signed URLs are required for minors.
- **Deletion:** 〔写真を消す〕 (`removeLook`) and account deletion (`deleteAccount` → `media.removeAllOf`) must remove every head tier
  and version; CDN purge for the deleted paths. Retention: heads live only as long as the look they were made from (+7 days for the
  old version).
  - **Verified 2026-12-19:** account deletion removes every media row of the member (`removeAllOf`), so all `head3d` files go. **Bug found
    and fixed in `removeLook`:** it removed the look pictures, kept sets and talk pictures, but only *deleted the JSON keys* of the other
    `look.*` records — the files they point to stayed in storage: the **Persona v7 painted heads and personas (`look.p7`, painted from the
    photo)**, the AC persona, ship / mini / rider / pose pictures. Now every http(s) URL inside any removed `look.*` / `talk.me` / `dN.look`
    record is removed too (`urlsIn`, own files only); `removeLook` also calls `removeHead3d(user)` (every head version by folder).
    Test: `kept.test.ts`.
  - Open: no CDN purge exists for any deleted file (paths are unguessable and immutable; a cached copy can live at the edge until it
    expires). Old head versions are removed at once when a new head is ready (the 7-day grace is a TODO).
- **TODO: who may see a head (viewer-relation filter, not built; R-DATA-17 / R-OPEN-13 — no age or consent check is built here):**
  1. Plaza snapshot / visit / Showtime APIs return head URLs (`r`, `m`, `s`, `cards`) **only after** a viewer-relation check: owner ≥ 18 →
     anyone; 15-17 → friends unless a guardian allowed more; under 15 → friends only; unknown age → friends only.
  2. The same filter for the 2D look icon / figures (the head is no more sensitive than the painted look; one rule for both).
  3. Viewers who fail the check get the generic hooded guest (no per-user file URL at all), never a blurred copy.
  4. Decide with legal whether minors' head files need signed, expiring URLs instead of public immutable ones (R-OPEN-13).
  5. The `look.head3d` record is never sent to other users as a whole (it holds tries / yen / why); only the URL fields pass.
  6. Tests: an under-15 member's head URL never appears in a non-friend's plaza snapshot; a friend's does.
- **No real people in samples** (R-LOOK-05, HANDOFF §0): every lab head stays synthetic; real members' heads are never committed or
  generated by the GitHub workflows.
- **Moderation:** the chibi front passes the existing image moderation path before Tripo (nudity / symbols on the hair or headwear).

## 9. Conflicts with older documents (recorded, not guessed)

| Document | Says | Now |
|---|---|---|
| `planet-mini-3d.md` §4, §9, `style-ac/member3d/head/notes.md` | talking / blink / mouth states on the 3D head as the next quality step | superseded by §0 (fixed expression; 2D for expressions) |
| `planet-mini-3d.md` §7 step 1 | "method-D head sheet exists for the chat figure" | no production per-member method-D job found; production painted heads are Persona v7 f/r/l (no back view) |
| `planet-mini-3d.md` §7 step 2 / 6, privacy line | photo may feed step 2; Gemini likeness check sends the photo | the 3D job never takes the photo; likeness by local SFace |
| `planet-mini-3d.md` §7 step 5 | Tripo faceLimit 12k, 4k game head | faceLimit 20k for the R master, M derived (same price) |
| `mini-3d.md` | ball (A) as the default outing body; "per-member 3D not viable" | superseded by the robe body + own head (planet-mini-3d) and the friend kits |
| `HANDOFF.md` §3 / §5 | head-swap experiment "running" | finished (notes in `style-ac/member3d/head/notes.md`); folded into this spec |
| `HANDOFF.md` §6 | "3D頭 約58円/人" | ≈ ¥52-65 typical (this §7) |
| RULEBOOK R-DATA-17 vs `mediaAllowed` | 15 / 18 age bands | photo rules in code use 13 / 16; owner + legal (R-OPEN-13) |
| `removeLook` (§8 Deletion) | "removes everything made from the photo" | it left the files of `look.p7` etc. in storage; fixed 2026-12-19 |
| §4 Quota (proposal) | "decide whether head files count" | decided 2026-12-19: not in the quota, own accounting line, per-user / per-version folders (DECISIONS-LATEST §5a) |
| §12 "fix before real members" (a)-(d) | open | (a) neck: built; (b) long-braid tops: built (local `declothe`); (c) garment rule: built; (d) iPad check: page ready, owner runs it |

## 10. Owner items (all five **approved 2026-12-19**)

1. Approve ≈ ¥65 per user (≈ ¥19,500 per 300) for the 3D head, cap ¥120 per user per look.
2. Rich (R) only where one figure is on screen: sofa author, the visited owner at their ユアツリー, own close-ups.
3. 3D shows one fixed gentle face; all expressions stay 2D.
4. Members without photo consent get a 3D head from their painted (non-photo) look.
5. Hats removed on the 3D head; hijab / turban kept (carried over from `planet-mini-3d.md` §11).
6. (approved) e2e test on 10-20 fictional people, ≈ ¥1,000-1,300 → done, ¥1,068.8 (§12).

## 11. Build order (approved; progress 2026-12-19)

1. Shared: `head3d` media kind + mime, user record (**done, skeleton**), admin flag list (todo), quota rule (todo: head files count today).
2. Job: steps 2-9 as a queue job + Cloud Run job image — **skeleton done** (steps 2-5, 7 with caps / re-rolls / mocks tests; testers only).
   Todo: step 6 cleanup + fit in the job (store the R fit in the record), step 8 final check, the cards renderer, the job image
   (HEAD3D_TOOLS / HEAD3D_SCRIPT), old-version grace, admin list.
3. Rich shared body (one-time, 8-10k, from the existing robe Tripo raw) and its rig.
4. Client: tier loader (cards → M → R), LRU, worker decode; replace the meadow's runtime simplify and in-browser card bake;
   Showtime author and ユアツリー owner as R.
5. Gates on synthetic people first (10-20 heads, ≈ ¥1,000-1,300, owner approval needed before spending), then real-device checks
   (iPad: R + plaza fps, memory).

## 12. End-to-end test (2026-12-19, owner OK; ¥1,068.8 paid, cap ¥1,300)

15 **fictional** people (13 from synthetic photos made only as fixtures, 2 non-photo "words" looks; never real photos, never the owner's
pictures). Varied: straight bob + glasses, high-top fade, turban + beard, hijab, red cap (to remove), beanie (to remove), long box braids,
full beard + glasses, shoulder locs, platinum ponytail, afro puff + freckles, bucket hat (to remove) + glasses, long low ponytail,
lavender buns (words), green hair + glasses (words). Chain per person as §2 (painted head with the production Persona v7 words, GPT
high → chibi front + cut + local alpha gate + vision critic → left/back + views critic → 4 clean views → Tripo 3.1 faceLimit 20k → tiers
→ lab fit on the robe body, Jupiter and Mercury). Runner `scripts/head3d/e2e.mjs` on the dispatch-only `head3d-e2e.yml`; log
`design/style-ac/planetmini/e2e/out/steps.jsonl`; frames and tables in `design/style-ac/planetmini/e2e/frames/`
(`contact.jpg` = every person: photo, painted, views, R / M / S, Jupiter, Mercury, 8 cards; `results-tables.md`).

| Measure | Result |
|---|---|
| Heads made | **14 / 15** (93 %); 1 flagged (e07 long box braids: GPT painted a black top under the braids on 4 of 4 fronts, also after a prompt fix; the gates caught it every time) |
| Hats removed | 3 / 3 (cap, beanie, bucket hat); each needed **1 re-roll** — the front critic caught the hat on try 1 every time |
| Hijab / turban kept | 2 / 2, first try |
| Glasses / beards kept | 4 / 4, 2 / 2 |
| Re-rolls | front: 3 of 14 made heads (21 %); left / back: 0; views critic re-roll: 0 |
| API errors | 0 of 105 paid calls (pictures, critics, Tripo) |
| Tripo | 14 / 14 first try; 79-115 s, median 93 s; 19.2-20.0k faces |
| Time per person | painted head 40 s (the look's step) + front 31 s + left/back 24 s (parallel) + critic 6 s + Tripo 93 s ≈ **2.6 min** after the painted head |
| Cost per person (head steps) | **¥61.9** without re-roll, **¥67.4-67.6** with one front re-roll; mean **¥63.2** of the 14 made; **¥60.4** per person incl. the flagged one; + FX → ≈ ¥65 |
| Mesh | 0 open edges on 14 / 14 masters, largest piece ≥ 98.5 %; `qa_head` garment gate fired on 2 heads that look right (very dark skin + dark hair, lavender hair: fairness of the colour rule again) |
| Tiers | R 14k tris 228-432 KB (2048 WebP); M 3.5k (one 4.6k: seams) 82-167 KB; S **720 tris 10-15 KB** (shrink-wrap); cards 8 × 128×160 WebP strip 25-40 KB; derive R+M ~1 s, S ~8 s, cards ~1.1 s per person (SwiftShader) |
| Size gate (face-based) | 14 / 14 within 2.2 % after the render loop (2 needed the loop to also correct the skull-width fallback: hijab, locs — fixed in the lab scene) |
| Placement | **3 / 14 sit too high on the neck** (hijab drape, locs, high ponytail: the runtime neck finder picks a slice below the chin) — to fix in the job's step 6 |
| Scene cost (SwiftShader, Jupiter) | R figure 63k tris / 17 draws, M 42k, S 37k (whole scene incl. Bati form and ink hulls); real devices still unmeasured |

**Decision: GO** for building on (skeleton next, testers only), because cost (¥63 measured vs ¥65 approved), reliability (0 API errors,
Tripo 14/14, hats 3/3 via the automatic re-roll) and tier quality (R/M/S line up, paint intact at every tier) meet the plan. Before real
members: (1) neck placement computed in the job on R and stored (3/14); (2) long-hair rule for clothes under braids/locs (crop below the
chin, or accept a narrow top that the neck cut removes) — 1/15 flagged; (3) the garment gate's colour rule (2 false flags); (4) real
iPad / phone check of R in Showtime and at a ユアツリー.

### 12.1 The four fixes (owner OK 2026-12-19)

| Fix | What was built | Measured |
|---|---|---|
| (a) neck placement | eye measure on the clean front view + neck rule on R, stored in the record (`fit.neckY`); every tier uses it | 4 heads re-placed (hijab, locs, high ponytail, long waves), size gate within 1 % after the loop; 10 unchanged |
| (b) tops under long braids | `declothe` after every cut-out: pure-black pixels (max channel < 12) below 62 % of the height connected to the bottom → transparent; free, local (runner `scripts/head3d/declothe.mjs`, API `gates.ts`) | e07: a GPT *edit* request ("remove the clothing") failed (¥9.4, 2 tries); `declothe` removes the top on 2 of 2 of its fronts; on the 14 other fronts it changes only e09's small black patch (beards, dark hair, turban untouched). e07 then made from its already-paid try-1 front: views (one re-roll: the back showed the top) + Tripo, ¥66.9; **15 / 15 heads** (frames/fixes-a-b.jpg) |
| (c) garment check | `qa_head.mjs`: colours close to the member's own hair colour (top of the head) and paper-white texels on the neck stump (the views' white background baked by Tripo) are never a garment; the triangle gate now allows the 20k master | false flags 2 → 0 (e02 very dark skin, w01 lavender hair); the black-top case is (b)'s job (the colour rule never looked at near-black) |
| (d) real-device R check | lab page `/lab/head3d-bench` (6 cases × 8 s: M / R on Jupiter, R on Mercury, R hijab, S, R switched ×5; fps, slow frames, load ms, tris, draws, memory; a copy button); owner steps in the JA doc §10 | not run here (owner's iPad) |

Paid for the fixes: **¥76.3** (e07 edit attempt ¥9.4 + e07 chain ¥66.9; one mistaken dispatch was cancelled before its paid step). Test total now **¥1,145.1**. e07's own head steps add up to ¥97.9 over three runs (inside the ¥120 cap).

### 12.2 Deep skin tones (owner request 2026-12-19; ¥324.2 of ¥350)

Six more **fictional** people with deep brown to near-black skin (synthetic photos only): d01 coils + full beard + glasses + navy
shirt, d02 black hijab + dark abaya, d03 long box braids + black t-shirt, d04 indigo head-wrap turban + beard + dark robe, d05 big
afro + black top, d06 shaved head + goatee. d01/d03/d04/d05 ran the full chain (¥297.7); d02 pictures only (¥26.5); d06 not run
(budget). Frames: `design/style-ac/planetmini/e2e/frames/deep-skin-contact.jpg`, `deep-skin-tone-fix.jpg`. Skin measured with
`scripts/head3d/skin.py` (YuNet cheek patches, CIE L* / C* / hue).

| Check | Result |
|---|---|
| Made | 4 / 4 full heads first try (one left-view re-roll on d04); d02's views clean |
| Skin lightness | not washed out: photo → painted L* within ±3; painted → chibi L* −0.4 … +5.4; chibi → R render within ±3 |
| Skin colour | the **painted head** (production Persona v7, "warm golden light") adds chroma (C* +17-21) and warms hue (+5-10°) for every skin tone, deep ones included; the **chibi step** added more on the deepest (d01 / d04: L* +3.5 / +5.4, hue +7-8°) — reads lighter and more orange than the photo. **Fixed (free, local):** `matchSkin` moves the chibi views' skin to the painted head's (ΔE ≤ 12 full, faded to 30; hair, eyes, lips, beard, headwear untouched): d01 L* 48.6 → 45.5, hue 52.9 → 48.1; d04 L* 52.5 → 47.1 (= painted). Plus a skin-tone line in the chibi prompt. The painted head's own warm shift is the look pipeline's style, not changed here (owner call if wanted). |
| Face readable | eyes, nose, mouth, glasses, beards clear on all; no feature lost in shadow on R / M / S or cards |
| S shrink-wrap | keeps the tone (same paint re-sampled; renders match R) |
| Fit (Jupiter / Mercury) | 4 / 4 on the collar; size within 1.2 % after the loop; neck rule: all 'skin' (no fallback needed) |
| Gates | garment / QA: 0 false flags (skin refs 118-174 R); `declothe` removed d03's black t-shirt and touched no dark hair, beard or skin; it now **never runs with a hijab / turban** (a black covering may reach the bottom) — d02's black hijab was untouched anyway (0 px) |
| Background cut | dark coils / afro / braid edges kept (no clipped dark rims seen at 4 × zoom on the fronts) |
| Cost | ¥62.0 per head (¥67.5 with the re-roll) — same as lighter skins |
