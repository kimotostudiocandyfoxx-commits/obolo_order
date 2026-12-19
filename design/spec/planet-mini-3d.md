# Planet mini 3D: one robe body, the member's own head, a vehicle per planet (2026-12-16)

> **OUTDATED in part (2026-12-19), see `design/spec/user-head-pipeline.md`:** §4 "Talking" and §9 next step (1) blink / mouth states on the 3D head (owner: 3D keeps one fixed gentle expression, expressions are 2D); §7 the per-member head job (the 3D job never takes the photo, likeness by local SFace instead of Gemini with the photo, Tripo faceLimit 20k for the rich master with M/S/cards derived; step 1's method-D sheet is not a production job, production painted heads are Persona v7 f/r/l); §7 cost (now ≈ ¥52-65 typical, cap ¥120).

Status: stages 1-3 done in the lab (2026-12-16): robe body, 7 member heads (incl. beard, afro, braids, hijab), 7 planet forms in 3D + Saturn kororin icon. Not in production yet. Lab: `/lab/planet-mini`. Pictures: `design/style-ac/planetmini/`.
Runner: `scripts/planet-mini/run.mjs` + `.github/workflows/planet-mini.yml` (dispatch by REST; the Runware key lives only in Actions).
Replaces the hoodie body of `mini3d/exp2`, `exp3` and `member3d/head` (wrong costume). Supersedes the "D planet mini" row of `mini-3d.md`.

## 0. Decisions (client 2026-12-16 + this design)
- Every member's 3D mini = ONE shared 2-heads-tall body in the secret-society robe (hood FOLDED DOWN behind the neck) + the member's own 3D chibi head (hair, face, short neck) + one of 5 ear meshes. No hood-over-head option for members in 3D.
- The 2D 4.3-head figure stays for chat only. Saturn = the kororin ball (own body, exception).
- The planet's vehicle/form is a code-attached prop + a planet pose set on the shared skeleton: NO generation per planet per member. Per member we pay for the head only.

## 1. What makes the loved 2D minis work (looked at all 64 `public/ac/sample/<planet>/pN.webp`)
| trait | measured / seen | rule for 3D |
|---|---|---|
| head : height | head 42-50% of the full figure (2 heads), face in the lower 55% of the head | head scale fixed so head height = 0.45 x figure; never shrink the head for "realism" |
| eyes | eye width ~ 1/5 of head width, set at ~58% down the head, one catch-light, thin upper lash line | chibi head views ask for big eyes + highlight; the 4.3-head (method D) head is too adult on this body (see 4) |
| hands | small mittens, ALWAYS doing something (scroll, gift, controller, strings, waving) | every planet pose has the hands on a prop socket; idle never has dead arms |
| pose energy | asymmetric: tilted 5-15 deg, legs dangling or one knee up, one arm raised, hem fluttering | pose sets are asymmetric; secondary motion on hem, wings, balloons, hair (head bob) |
| prop scale | prop is BIG: wings span ~2x body, balloon bunch ~ figure height, vehicles 1.3-1.8x body width | props sized to the 2D ratio, not to "real" size |
| prop fusion | the figure sits IN / ON / holds the prop; the prop shares the outfit's colours | each vehicle has seat/grip sockets; prop textures use the robe palette (red, cream lattice, blue gem) |
| colour | warm, muted, matte gouache; brown-black outline; gold/blue small accents | unlit colour map + soft 2-3 tone, ink hull for near minis only, no glow, no bloom |
| texture | visible brush strokes on cloth and wings, painted not plastic | bake painted views or keep Tripo's texture where it keeps the strokes; posterise lightly |
| silhouette | reads at 80 px: big head, prop, 2 boots | test renders at 80, 160, 390 px |

## 2. Which model does which job (measured, d1/d2, Gemini 3.8 Flash as a second critic)
Body front with blank head, same prompt and refs (robe 4.3 front+back, 2D mini style): `design/style-ac/planetmini/d1/sheet-b1.jpg`.
| model (Runware) | yen | result | use |
|---|---|---|---|
| GPT Image 2.5 Sunburst `openai:gpt-image@2.5-sunburst` | 3.9-6.2 | robe complete (trim, brooch, beads, tassels, collar), true 2-head, brushy gouache, blank head kept | **body views, head views, planet icons** |
| Seedream 5.0 Flash | 3.1 | good robe, slimmer 2.3-head, face older on icons | backup for angles |
| Nano Banana 2 (Gemini 3.1 Flash Image) `google:4@3` | 10.9 | ignored the blank head (drew a man + balloons, front+back); icons flatter, vector-like | not used for art |
| FLUX.2 klein 9B KV | 0.4 | put the hood UP (wrong) | cheap side/back only after a gate |
| Gemini 3.8 Flash (chat, vision) | ~0.3 | useful rubric critic: agreed with my picks (GPT best robe+cuteness, NB2 fails blank head, klein hood up) | automatic QA / likeness critic |
Icons (Jupiter p2, Uranus p1) on GPT / NB2 / Flash: `d2/sheet-icons.jpg`. GPT wins on cuteness, painted look and likeness; the critic scored GPT 7/7/6/7/7 vs NB2 6/6/5/5/4.

## 3. Body recipe (shared, once)
1. Front master: GPT, refs = robe 4.3 front+back (`src/robe43-front-back.jpg`) + one loved 2D mini (style), blank egg head, A-pose (`d1/out/b1-gpt.webp`).
2. Left + back from the master (GPT, refs = master + robe side/back), right = mirror of left (`d2/out/b2-gpt-*`). `prep_views.py`: same height, feet on one line, white.
3. Tripo 3.1 4-view (`tripo:v3.1@0`, faceLimit 20k, ~47 yen) -> `optimize.mjs` 8k tris -> keep Tripo's texture or `bake.py` (pick per region after a look) -> cut the blank head off at the collar (`neck_socket` = top of the neck stub).
4. Rig: `skin_weights.py` + `build_rig.mjs` with chibi joint positions, 16 bones: root, hips, spine, chest, neck, head(socket), 2x upperArm, 2x foreArm(hand socket), 2x thigh, 2x shin/foot, hem (one bone for the robe skirt swing). Sockets: `neck`, `ear_l/ear_r` (on the head), `hand_l/hand_r`, `back` (wings), `seat` (under the hips).
5. Clips (shared, 30 fps, made in code): idle, walk, fly, swim, sit-ride, cheer, wave. Per planet a pose set = a clip + prop + offsets (table in 6).

## 4. Head recipe (per member, automatic)
- Source: the member's method-D hood-down painted head sheet (already made for the chat figure, ~13 yen, `rig/m43/art/down2-*`).
- Chibi head views: GPT front (refs = head sheet + the house style) asking for the SAME person in chibi proportions, NO animal ears, head + short neck only; then left and back from that front; right = mirror. ~13 yen. Why not the method-D head directly: on a 2-head body the 4.3-head face reads as an adult bobble-head (big realistic eyes-to-face ratio, long neck) and it has the ears baked in (no ear swap). Compared in the lab (`?head=d` vs chibi).
- Tripo 3.1 4-view (~47 yen) -> 3k-4k tris, 1024 WebP.
- Fit: scale to the body's head size (head height = 0.45 x figure), place on `neck_socket`; neck stub of the head sinks 30% into the collar (the folded hood hides the seam all round). Skin tone: the body has no visible skin except hands: hands tinted to the head's sampled skin.
- Ears: 5 code meshes (fox, cat, rabbit, bear, hamster) coloured from the head's sampled hair colour (+ pink inner), on two sockets found by a ray at the head's top (+-35 deg).
- Talking (near camera only): the head worker's projected mouth states / shader blink, registered automatically; in outings minis talk with a head bob + speech bubble (no lips needed at mini size).

## 5. Planet icon set = design lock (cheap pictures BEFORE any 3D vehicle)
One GPT picture per planet (~4-6 yen): a sample member's chibi in the robe fused with the vehicle, white bg. `design/style-ac/planetmini/icons/`. A 3D vehicle is built only from a locked icon.

## 6. Planet pose sets and props (all on the shared skeleton; per member nothing is generated)
| planet | form (icon locked, `planetmini/icons/icon-set.jpg`) | pose set (clip + sockets) | prop build | status |
|---|---|---|---|---|
| Jupiter | butterfly: wings from the back, antennae, hugs a scroll | `fly`: lean 0.36, banking roll, legs tucked and kicking, both hands on the scroll at the chest, head tilted 8 deg | wings = the painted pair (`wings.webp`, GPT 3.7 yen) on two hinged planes at `back`, 3 strokes + glide in 2.4 s; antennae + scroll baked vertex-colour meshes | built, 4+ rounds |
| Uranus | walks holding a bunch of 5 balloons | `walkBalloon`: walk cycle, right arm out and up holding the strings at `hand_R`, bounce, a look up at the balloons every few seconds | balloons = ONE InstancedMesh (one painted texture tinted per balloon) on springs from the hand, strings = one LineSegments | built, 4+ rounds |
| Mercury | sits astride a jellyfish bell, holds two tentacles as reins | `sit` at `seat` on the bell top, hands at rein sockets, `swim` bob | bell = opaque painted lathe (no dither), tentacles = ribbon strips waved in the vertex shader (code, 0 yen) | icon only |
| Mars | in the open cockpit of a round saucer, one hand on the rim, one waving | `sit` (legs hidden in the hull) + `wave` arm | saucer = lathe + painted band texture (code) or the existing `ufo3d` model re-skinned in the robe palette | icon only |
| Venus | surfs a cloud board | `surf`: knees bent, arms out, hem and hair blown back | cloud board = merged spheres + trim strip (code) | icon only |
| Pluto | sits on a big open book whose covers flap | `sit` on the pages, one hand on a page edge, other pointing | book = 2 cover boxes + page block, covers hinge at the spine (code, flapping like wings) | icon only |
| Neptune | pops out of a shell submarine hatch | waist-up in the hatch (legs hidden), `wave` | shell sub = Tripo 4-view from the icon (47 yen, too curved for code) | icon only |
| Saturn | kororin ball (exception, own body) | existing kororin (`lib/kororin`) | robe-red galaxy + folded hood + brooch (icon) | icon only |

Batching (asked): build the remaining vehicles **two planets per batch** (Mars + Pluto: both "sit in/on a code-built vehicle"; Mercury + Venus: both soft, shader-animated; Neptune alone because it needs a Tripo model). All at once does not degrade the generation itself (each vehicle is its own prompt and model), but it does degrade the review: every vehicle needs 4 look-fix rounds from 5 angles with motion, and a batch of 6 means 120 sheets before anything is fixed; two at a time keeps the shared skeleton changes (seat socket, new clip) tested on two cases before they spread.

## 7. End-to-end per member (server jobs, automatic after the profile face photo)
The face photo is used once and never stored in git; every test here uses synthetic people only (`rig/m43/art/people/s*`, `planetmini/h5/out/photo-*`).
| step | job | model / tool | yen | time | gate (auto) | on fail |
|---|---|---|---|---|---|---|
| 0 | look/persona (exists) | existing look pipeline | 0 extra | - | existing | existing |
| 1 | hood-down painted head sheet, 4 views (method D, exists for the chat figure) | GPT Image 2.5 | (13, already paid) | 35 s | existing face gates | existing |
| 2 | chibi head FRONT: same person, chibi proportions, no animal ears, no clothes, hats off, hijab/turban kept | GPT Image 2.5 (ref = step-1 sheet or the photo + house style) | 3.8 | 20 s | Gemini 3.8 Flash critic (~0.3 yen): likeness >= 6/10, no ears, no clothes, single front head; alpha cut one piece | re-roll once with the failure words; then fall back (step 7) |
| 3 | chibi LEFT + BACK from the front (right = mirror) | GPT Image 2.5 | 7.4 | 45 s | hair colour of the 3 views within dE 12; the back has < 5% skin; the side's nose points left | re-roll the failing view once |
| 4 | 4 clean views (same height, white) | runner `views` (sharp) | 0 | 1 s | - | - |
| 5 | 3D head | Tripo 3.1 4-view, faceLimit 12k | 47 | 90 s | `qa_head.mjs`: tris <= 12.5k, open edges <= 1.5%, one piece >= 97%, neck/skull <= 0.62, aspect 0.8-1.7, skin at the front, no garment band | re-run Tripo once (47); then fall back |
| 6 | game head: 4k tris, 1024 WebP, meshopt; neck + skin + hair colour measured, ears/antennae sockets | `optimize.mjs` + fit (the scene's `headOf`, to be moved into the job) | 0 | 5 s | render 4 angles at 256 px, Gemini critic vs the photo: likeness >= 6, "no seam / no floating hair" | flag for a person to look (admin list) |
| 7 | fallback | the 2D planet mini (exists) in outings + the kororin ball | 0 | - | - | - |
- Per member: 3.8 + 7.4 + 47 + critics ~1 = **about 59 yen** (+ 13 for step 1 if not already made; + 47 x ~10% Tripo retries = +5): ~64 yen expected, 300 members ~19,000 yen. Cheaper option measured: side/back on FLUX.2 klein KV (0.8 yen for both) -> ~53 yen (see h6 sheet).
- Latency: ~3 minutes end to end (steps 2-6), off the profile flow (a background job; the member keeps using the 2D mini until the head is ready).
- Storage: one GLB per member, 110-160 KB (4k tris + 1024 WebP), in object storage next to the look (`members/<id>/head3d.glb`), versioned by the look; body, ears, props are shared static files (body 162 KB, wings 120 KB).
- Per planet: nothing per member (props and poses are code); a new planet = one icon + one prop build.
- Privacy: the photo feeds only steps 1-2 (as today's look); renders for the critic are of the painted head, not the photo, except the one likeness check, which sends the photo to Gemini through Runware like the existing look jobs.

## 8. Runtime budget (measured in the lab, swiftshader; draw calls and triangles are the honest numbers)
| scene | draw calls | triangles |
|---|---|---|
| 1 mini, no prop | 7 | 21k (body 6.6k + head 4k, both doubled by the ink hull) |
| 1 Jupiter mini (wings, antennae, scroll) | 13 | 23k |
| 12 Jupiter minis | 109 | 220k (210k without ink) |
| 12 Uranus minis | 68 | 215k |
Before merging the small parts (ears, antennae, scroll, balloons, strings) 12 minis took 198-284 calls; baking plain-coloured parts to one vertex-colour mesh and instancing the balloons cut it by 45-75%.
Rules: ink hull only for the nearest 4; head 3k tris for the 5th-12th; more than 12 -> the 2D planet mini as a billboard (already made per member); a unique head is one mesh + one 1024 texture (~1.4 MB GPU with mips) per member: cap 12 near.

## 9. Look rounds (defects found -> fixed), sheets in `design/style-ac/planetmini/rounds/`
| round | seen | fixed |
|---|---|---|
| r0 body | Tripo body from the 4 GPT views is right first time: trim bands, brooch, beads, tassels, V-trimmed hood folded behind the neck (`b3`) | - |
| r1 heads | camera cut the ears; head a bit small (2.3 heads); ink pass shader error; black shirt remnant under p1's chin; hands pale on dark skin (p2) | camera, skull width 0.37 -> 0.41 of height, ink uses the attribute normal, garment cut at the neck, hand tint |
| r2 props | Jupiter wings were plain planes; Uranus balloons sat on the head like a hat, holding arm hidden; arm rotation signs wrong (A-pose did not lower) | painted wing art (one GPT picture cut in halves), balloon bunch beside the head, arm signs fixed |
| r3-r4 Jupiter | wings too small vs the icon (2D wing = figure height) | wing height 0.72 -> 0.92 of the figure, 3 strokes + glide, banking roll, head tilt |
| r3-r5 Uranus | hand behind the big head from the front | upper arm horizontal + forearm up: the hand clears the head; strings visible from behind |
| r6 perf | 12 minis = 198-284 draw calls | ears, antennae, scroll baked to one vertex-colour mesh; balloons one InstancedMesh + one LineSegments: 68-109 calls |
| r7-r10 other planets | Mars hull flat, gems hidden; Pluto rider sunk in the pages; Mercury rider inside the bell, tentacles stiff, "mushroom"; Venus trim floating; Neptune sub small, rider on top of the hatch; quantised GLB exploded when scaled | deeper hull, lattice band + gems on it; book V + spine + page lines, rider raised; rider astride, frill, oral arms, pale glassy bell; sub 1.3 long, rider in the hatch; float attributes before transforms |
| h6 hard cases | all 4 hard heads pass by eye; the skin gate failed the afro head (fixed light-skin rule) = fairness bug | skin judged against the member's own face colour (QA and runtime) |
| q8 critic (Gemini, strict) | members: likeness 6-7/10, appeal 5.5-6.5; planets vs 2D: closeness 3-6, liveliness 4-5; asks hand skin match, ear roots, skip gait, book seat, jelly frills | all five done in r11; remaining: expressions (no blink/mouth yet), stiff mitten hands, Mercury reins not modelled |

Honest verdict vs the 2D minis: the heads are the win (they ARE the painted chibi heads from every side, incl. hijab, braids, beard), Jupiter and Uranus read as the 2D designs and move; the code-built vehicles (Mercury, Venus, Pluto) are simpler than the painted icons and the poses are calmer than the 2D's frozen "best moment". Next quality steps, in value order: (1) blink + 3 mouth states on the head (the head worker's projected states), (2) Tripo vehicles from the locked icons for Mercury/Venus/Pluto like Neptune (47 yen each, painted look), (3) hand poses (grip/point/open) as 3 small hand meshes swapped at the wrist, (4) a per-planet "hero moment" pose for photos/shares.

## 9b. Client feedback round (2026-12-16 later): head size gate, Saturn, mascot family
- **Head size gate (hard, automatic):** heads are sized by the FACE, not the hair box. `head_meta.py` measures the eyes (YuNet) on the clean front view that fed Tripo (interocular / head-box height, eye height); the fit solves the scale so interocular / eye-to-feet = 0.183 (measured on the approved 2D robe chibi `d2/i2-uranus-gpt`); then `size_check.py` renders every member front-on, measures again and `size_fix.py` corrects `fit` in `heads/meta.json` (2 passes). Before: spread 37.6% (afro head 37% too small, all heads 5-25% small). After: all 7 members within +-5% (p1 +0.4, p2 -4.0, p7 -2.0, beard -0.4, afro +1.7, braids +1.3, hijab +4.9; detector noise is ~3%). Hair volume stays natural (the afro is a big head of hair around a normal face). Sheet `rounds/r13-head-size-before-after.jpg`. Gate rule: no face / implausible eye measure -> skull-width fallback + flag; render R outside +-5% after 2 fixes -> flag.
- **Perceptual size gate (round 2, user: "the afro looks like a huge head"):** (a) face size is now measured EXACTLY: the fitted head is rendered alone (orthographic, 800 px, face ~300 px) and YuNet reads the eyes in world units (`scripts/planet-mini/head_exact.mjs`); fit converges in 2-3 passes to within 1% for all 7 members (the earlier render-sheet loop had ~4% detector noise, and a vertical sky gradient fooled the feet finder). (b) The head SILHOUETTE is capped: hair beyond the skull (1.75 x interocular from the head centre) is squeezed radially so the silhouette is at most +10% over a short-hair head (afro squeezed to 0.41, grey bob 0.69); hair below the chin (long hair, braids, hijab) has its own longer cap (0.81-0.82). The style stays recognisable; the face is untouched. `?hairCap=0` turns it off in the lab. Sheet `rounds/r16-perceptual-size-gate.jpg`.
- **Saturn (user design `saturn-user-design.png`):** the same member head on a kororin ball body: sphere with the painted front (face, blush, brooch, tassels) and back (swirl only) projected on the two halves (GPT, from the user's picture, 7 yen), the folded hood as a lattice-edged collar band round the back and sides, hue rotation of the red swirl per member (face, cream, blue stay), slime hop (anticipation squash, stretch, land squash, wobble) + rocking roll, the head glued on the top behind (peeking). Ball ears: option match / cat (as designed) / none. Recommendation: **none or cat, not match** (two identical pairs of ears read as four ears; with "none" the member's own ears are the identity, with "cat" it is the design's look). Sheets `rounds/r14-saturn.jpg`.
- **Icons redone first** (`i10/before-after-icons.jpg`, 30 yen): Jupiter soft ivory/gold leaf-pattern fairy wings (no dark eye-spots), Mercury a cute opalescent slime-jelly with the family face (rider sunk in the dome), Mars chest-up in the cockpit with a windscreen, Venus a big cloud creature with the family face (rider sunk in), Pluto book with a small bird face (and the no-face book kept). Gemini critic: all meet the feedback, cuteness 6-7, no copy of an existing game character.
- **3D after:** Jupiter wing art redrawn (GPT) on the same hinged wings, gold antenna tips; Mercury slime and Venus cloud are Tripo models from the new icons (47 yen each, 5k tris) with breathing squash, riders sunk to the waist; Mars rider chest-up (hull raised, wider cockpit, glass windscreen); Pluto book-bird face (code, painted family face) as an option next to the plain book. Before/after `rounds/r15-before-after-feedback.jpg`.
- Mascot family: kororin ball, slime jelly, cloud, book bird share one face (dot eyes with a catch-light, small smile, blush).

## 9c. Production review fixes (2026-12-16 later): head from below, hands
- **Head from below:** the chin looked see-through on several members. The cause was the garment cut (non-skin colours under the chin), which removed beard and hijab fabric and opened holes, so the ink shell showed through.
  - Fix: no colour cut by default (a head with garment remnants is flagged; in production it is re-drawn, in the lab it is cut only below the neck line).
  - Any remaining open loop is capped with a fan painted in the member's own skin texel, and the head material is double-sided.
  - New QA gates: open boundary edges after the cap = 0, plus a below-view sheet (30 and 60 deg below, yaw 0 and 60).
  - Result: 6 of 7 heads are fully closed. p1 keeps 6 tiny open edges inside the collar (not visible).
  - Sheet `rounds/r20-head-from-below-before-after.jpg`.
- **Hands:** fingers were crushed (8k decimation) and stretched (skin weights).
  - Fix: the baked hands are removed and replaced by a clean code hand (soft palm, thumb, 4 short separated fingers) on a rigid wrist socket under each forearm bone. It does not stretch in any clip. Hands are tinted to the member's skin and have an ink shell; the idle arms are slightly out so the hands show below the bell sleeves.
  - Remaining: small orange lining bits at the cuffs in close-up.
  - New QA: a hands close-up sheet per clip (idle, wave, cheer, sit, walk) and per planet form.
  - Sheet `rounds/r20-hands-before-after.jpg`.

## 10. Costs (yen, Runware price x 155/USD; all in Actions logs `planetmini/*/out/log.md`)
| part | yen |
|---|---|
| design: model comparison (d1), body angles + icon comparison (d2), icon set + wing art (icons), critics + hat retry (q8) | 18 + 54 + 38 + 4 = **114 / 300** |
| build: body Tripo 47; chibi head views 33 + 43 (hard cases, 2 synthetic photos 16 incl.); head Tripo 7 x 47 = 329 (incl. views of h6); shell sub views + Tripo 56 | 47 + 33 + 43 + 140 + 224 + 56 = **543 / 600** |
| total (first pass) | **657** |
| feedback round: icons 30 (design); Saturn textures 7, Mercury/Venus views 13 (cancelled run, designs changed) + 20, Tripo 2 x 47, wing art 4 (build) | design **144 / 400**, build **680 / 1000** |
Per member in production: ~59 yen (+13 if the method-D sheet is not made yet), ~3 minutes, one 80-160 KB GLB.

## 11. What the client decides
1. Accept the chibi head made FROM the method-D head (big friendly eyes) instead of the method-D head as is (adult on a 2-head body, ears baked in).
2. Accept ~59 yen per member for the 3D head (300 members ~19,000 yen), made in the background after the profile; until it is ready, the 2D mini.
3. Hats are removed on the 3D head; hijab/turban are kept and the animal ears sit on the covering in its colour.
4. Vehicles: Tripo from the locked icon for every planet (47 yen each, once) instead of code for Mercury/Venus/Pluto.
