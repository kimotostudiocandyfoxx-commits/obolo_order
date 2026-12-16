# Planet mini 3D: one robe body, the member's own head, a vehicle per planet (2026-12-16)

Status: design (stage 1) + build in progress. Lab: `/lab/planet-mini`. Pictures: `design/style-ac/planetmini/`.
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

## 6. Planet pose sets and props (code first, generated only when code cannot paint it)
(see the table filled in during the build)

## 7. End-to-end per member (server jobs)
(see section filled in during the build)
