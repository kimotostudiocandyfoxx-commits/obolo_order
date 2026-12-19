# One 3D template for many members (experiment, 2026-12-16)

> **OUTDATED in part (2026-12-19), see `design/spec/user-head-pipeline.md` and `planet-mini-3d.md`:** the recommendation "A (ball) as the default outing body" and "per-member 3D is NOT viable" (now: shared robe body + each member's own 3D head, friend kits for crowds); the face-decal approach is dropped. The benchmark numbers and the instancing rules stay valid.

Lab: `/lab/mini3d` (`apps/web/components/lab/mini3d`). Question: does "one shared mesh, many characters" stay light, what breaks it, and which form for which planet and distance? Outings only; homes stay 2D (方針A).

## What was built (all measured, code in the lab)
Shared mesh + per-instance data, every animation in the vertex shader from one time uniform (no skinned meshes, no per-member mesh or texture):
- per instance: position, phase, scale, tint (recolours the sky of the painted master, gold stays gold), face index, ear kind (length / width / spread / roundness of one ear mesh: fox, cat, rabbit, bear, hamster), speed, variant.
- **A kororin ball** (`lib/kororin` painting `public/kororin/hood/master.webp` as the ball's texture, read by the object-space xy so back and front match and no atlas is needed; hood, ears, thin limbs growing out of the ball, jelly bell, butterfly wings). The member's small painted face (hood-down head, `member-43d/faces`, lower 62% only so the ball's own hood and ears are not doubled) is a camera-facing decal under the hood.
- **B 4.3-head body**, **D planet mini (2-head, balloon or wings)**: shared body, face decal picked per view (front, q3, side, back; mirrored by turn direction) from the 4 painted head views of each member (8 members x 4 views atlas, 96x144 cells). Accessory per planet: balloon (sway in shader), butterfly wings (flap in shader), jelly ride (bell + tentacles in shader).
- **C 2D 4.3-head**: (C1) one instanced billboard per member choosing the painted hooded body by view (the cheapest 2D), (C2) a cost model of the real rig (`lib/rig/gl.ts`: about 6 parts per figure, CPU skinning of ~300 vertices, one draw call per part).
- Ablations (what breaks it): N separate meshes, N unique textures, SkinnedMesh with 5 bones each, transparent blend, shadow map, ink outline pass, respawn (attribute rewrite), limb grow cycle.
- Painted look: sRGB once, no tone mapping, flat 2-tone shading, no glow. Ink outline is the optional pass (inverted hull).

**Real bodies (done, 2026-12-16 later round).** Three turnaround sheets (blank face oval, Seedream 5.0 pro, 15 yen each) and Hunyuan 3.1 rapid from the FRONT view (35 yen each; Trellis-2 as a 2-4 yen comparison) for the Uranus balloon mini, the Jupiter butterfly mini and the 4.3-head hooded body: `design/style-ac/mini3d/out`. Total 265 of 300 yen, of which 105 yen was a mistake: the first run fed the whole 2x2 sheet as the single input and Hunyuan returned a four-figure mesh (use `crop.py` and one view). Shrunk with the modeller's `optimize.mjs` (1024 WebP, meshopt) to `apps/web/public/lab/mini3d/{uranus-mini,jupiter-mini,body43}.glb` (250-420 KB). B and D in the lab now use these (`?real=0` brings back the code stand-ins; `?body=uranus|jupiter|body43` shows one real body).
- Triangles: the simplifier stops at 8.2k (Uranus), 17.8k (Jupiter), 10.4k (4.3-head) because of the many UV islands; the 3-6k target was NOT reached. The recipe of the modeller (re-bake the painted views onto a clean low mesh with `bake.py`) is the next step and was not run.
- Faithfulness: the painted look survives (gold balloons with brush marks, butterfly wings, hair strands, hooded cloak), but Hunyuan's mesh is blocky at 8k (faceted balloons) and its back and sides are guessed from one view (Uranus hair back is striped, the Jupiter back is plausible). The blank-face turnaround worked: every mesh has a clean skin oval.
- Face-swap seams (looked at, 3 rounds): (1) full head picture over the mesh head doubled the hair (picture hair brown, mesh hair black); fixed by cropping the decal to the face (lower 62%), hair stays the mesh's; (2) per-member hair colour is therefore not possible unless the mesh hair is recoloured too (done for the red robe by hue, hair is left alone); (3) side and 3/4 views: the decal is a flat painted profile floating in front of the mesh head (visible when the body turns, fine when it faces the camera or goes away); (4) the decal is not occluded by the balloon or wing in front (it is always on top), which is wrong only for the Uranus balloon bunch in front of the head from the side.
- Cost of the real bodies (software GL, relative; draw calls 3 + ears/face, JS 0.25 ms at every N): N=8 / 12 / 20 live: Uranus 66k / 99k / 165k tris, frame 26 / 37 / 57 ms; 4.3-head 84k / 126k / 210k, 31 / 46 / 73 ms; Jupiter 143k / 215k / 358k, 45 / 67 / 107 ms (the ball with wings was 23k / 34k / 57k tris, 18 / 28 / 41 ms). N=100 stress: 0.8M / 1.8M / 1.05M tris. So the generated bodies are 3-8x heavier than the ball: fine at 8-12 near on a phone GPU (100-200k tris), and the far crowd must be the billboard or the ball. `?mode=split&n=10&planet=uranus`: 214k tris, 12 calls, 36 ms for all four forms together.

## Numbers
Swiftshader (software GL, no GPU) at 390x780, dpr 1, orthographic camera. The renderer is capped at 60 fps, so "60" means "not the limit here". Absolute fps is meaningless; read **draw calls, triangles, JS ms per frame** (command encoding + our update), and the relative frame time. Raw data: `design/style-ac/mini3d/bench-main.json`, `bench-lowpoly.json`; the script `bench.mjs`.

JS ms per frame (render encode + update) and draw calls, instanced 3D, by crowd size:

| N | calls (ball+limbs / body+balloon) | tris (ball+limbs) | JS ms | frame ms (software) |
|---|---|---|---|---|
| 8 | 5 / 7 | 21k | 0.2 | 18 (60 fps) |
| 12 | 5 / 7 | 32k | 0.25 | 25 |
| 20 | 5 / 7 | 54k | 0.3 | 38 (body+balloon 21) |
| 100 (stress) | 5 / 7 | 268k | 0.3 | 96 (body 61) |
| 300 (stress) | 5 / 7 | 805k | 0.4-2 | 204 (body 139) |

- JS cost and draw calls **do not grow with N** for the instanced form (calls fixed at 4-7, JS 0.15-0.5 ms from N=8 to 300). What grows is triangles and pixels (GPU work): software frame time is ~linear in tris (about 0.27 ms per 1000 tris here). A real phone GPU is far faster; measure with `?debug=1&n=12` on the iPhone.
- Low-poly ball/head (`?seg=lo`, 560 instead of 2240 tris): ball+limbs 1.0k tris per member; N=100 96 -> 58 ms, N=300 204 -> 110 ms. This is the lever for far members.
- Realistic caps (8 / 12 / 20 live minis, design rule: collected ones are removed, new ones spawn ahead out of sight, seeded from the member pool): 21-54k tris, 5-7 draw calls, under 0.5 ms JS. `?respawn=1` (rewrite one instance's data and re-upload the buffers every 0.5 s) costs nothing measurable (JS 0.25 ms at N=12, same as without). Off-screen ones still cost vertex work in the single draw: despawn or sleep anything out of range (cull by writing scale 0 or shrinking `instanceCount`), keep far ones as the 2D billboard.
- Limb extrusion ("nyuru") adds 256 tris per member (+10%) and 1 draw call; the grow animation is a uniform, free. Wings +5%. Jelly bell+tentacles is cheaper than the ball (1.7k fewer tris per member).

2D forms (same crowd, same size):

| form | N=20 | N=100 | N=300 |
|---|---|---|---|
| C1 instanced billboard (1 call, 2 tris each) | 1 call, 60 fps | 1 call, 58 | 1 call, 58 |
| C2 rig-like (CPU skinning, 6 draws/figure) | 120 calls, JS 0.6 ms | 600 calls, JS 2.9 ms | 1800 calls, JS 8.3 ms, 12 fps |
| DOM images moved by JS | JS 0.1 | JS 0.3 | JS 0.7, 54 fps |
| DOM images, CSS keyframes only | 0 JS | 0 JS | 29 fps (compositor) |

What breaks "same model many times = light" (N=20 / N=100, software frame ms, instanced ball+limbs = 38 / 96):

| change | calls | frame ms N=20 / 100 | verdict |
|---|---|---|---|
| N separate meshes, shared texture | 20 / 100 | 25 / 60 (see note) | draw calls grow with N; on a phone CPU 100 calls is the first thing to hurt |
| N unique 256px textures | 20 / 100 | 29 / 65, 100 textures = about 35 MB of GPU memory with mipmaps | memory and upload, not frame time; breaks at ~50 |
| SkinnedMesh per member | 20 / 100 | 33 / 95, JS 0.06 / 0.2 ms + a bone texture each | the usual way; calls and bone uploads grow with N |
| transparent blend (one call, unsorted) | 5 / 5 | 34 / 84 | cheap in calls but wrong order between members (visible halos); sorting would need N meshes |
| shadow map (1024) | 3 / 3 | 34 / 78 vs 20 / 48 unshadowed | tris doubled and a second pass; +60% |
| ink outline pass (inverted hull) | 6 / 6 | 55 / 136 (x1.45) | doubles the ball's tris; do it only for the 6-12 near members |
Note: in software GL the N-mesh cases look faster only because their balls are the simple 2240-tri sphere without hood, ears and limbs (216k vs 268k tris at N=100); the calls column is the honest cost.

Dither "transparency" (screen-door discard) for the jelly bell avoids sorting entirely but reads grainy and washed out on the pale ground; it does not match the gouache look. Use an opaque painted bell with a lighter rim instead.

## Quality, honest
Looked at in 3 rounds (frames in `design/style-ac/mini3d/frame*.jpg`; A | B | C | D, 10 members, same camera):
1. Round 1: face decal hidden (it sat inside the ball: moved in front of the surface), top-down 45 degree camera hid faces (lowered to 38). Face image doubled the ball's own ears (cropped to the face).
2. Round 2: A (ball) reads as a kororin; the member's face under the hood is the identity cue and works; ears are small and weak at ball scale (the hood hides them) so ear kind is hard to tell; variation by colour alone is strong.
3. Round 3: the code stand-ins B and D were crude (see the real-body section for the generated meshes).

- A keeps individual identity through face + colour + ears; it loses pose and personality (no arms in poses, no gaze, no turning), only wander/hop/limbs. Good for "many small things that move" (Jupiter wings, Mercury jelly, Uranus walkers).
- B/D vs the loved 2D minis: faithfulness depends entirely on the Hunyuan mesh and its baked paint, not tested here. The face-swap seam is the risk: a flat decal on a 3D head is wrong from the side; mitigation = blank-face oval in the turnaround so the decal replaces it, decal faces the camera only in a 90 degree cone, and the head decal swaps to the painted side/back view (done) with a short crossfade (not done).
- C (2D rig or billboard) is the most faithful and the lightest as billboard, but cannot walk around an object in 3D (no true turn, parallax) and the real rig is costly per figure (6 draws, CPU skinning).

## Recommendation (planet x form x distance), after the real bodies
| planet / outing | near (6-12 interactive) | far / extras (8-20 more) | note |
|---|---|---|---|
| Uranus town (walk, balloon) | D Uranus balloon mini 3D (8k tris, 1 body, ~50 yen done) for the 6-8 nearest; balloon colour per member | C1 billboard (or A low-poly ball) | faceted balloons: re-bake/clean before shipping; keep to 8-12 |
| Jupiter (butterfly) | A ball with shader wings (23k tris for 8, looks right, 5 calls) | A low-poly ball | D butterfly mini 3D is lovely (wings flap in the shader) but 17.8k tris per member: 8 near at most, after a re-bake to 6k |
| Mercury (jelly) | A ball in an opaque jelly bell | A low-poly | no generated body yet; avoid dither |
| Saturn / race | A kororin ball | same | |
| Mars (UFO) / Venus / Neptune / Pluto | C1 billboard now, D mini per planet later | C1 | one 3D body per planet (~50 yen) when it earns it |
| Any close-up or chat | the 2D 4.3-head rig | | B 4.3-head 3D is not recommended: face decal visible from the side, 10k tris, hair colour cannot follow the member |

**Recommend one: A (ball) as the default shared outing body** (cheapest, no generation, identity by face + colour + ears, planet skins in the shader), **C1 billboards as the far LOD, and D only for Uranus (and Jupiter at 8 near) after the re-bake.** The generated D bodies are the most faithful to the loved 2D minis, but they cost 3-8x the ball and their only per-member identity is a flat face decal.

## Rules this implies
- One mesh per skin; per-member data only in instance attributes (4 vec4s). No SkinnedMesh, no per-member texture or material, no per-member transparency, shadow only for the near few (or a blob decal).
- Live cap 8-12 near, up to 20; despawn/sleep outside range; seeded respawn rewrites 1-2 instances (cost ~0). 100-300 is a stress test only.
- Budget at 20 members: about 50k tris (25k with the low-poly ball), 5-7 calls, under 0.5 ms JS: leaves the town (134 calls, 25k tris) well inside the "6-12 shops" budget.
- Check on the iPhone: `/lab/mini3d?debug=1&n=12`, `&mode=split&n=10&planet=uranus|jupiter|mercury`, `&seg=lo&n=100`, `&mode=bb&n=100`, `&ablate=skinned&n=100`.

Costs: 265 of 300 yen (151 + 114; 105 of it wasted on the whole-sheet mistake).

---

# Two experiments on per-planet minis (2026-12-16, later round)

Code: `scripts/mini-exp/run.mjs` + `.github/workflows/mini-exp.yml` (dispatch, key only in Actions; logs `design/style-ac/mini3d/exp{1,2}/out/log.md`, per-picture cost `costs.jsonl`), `scripts/mini-exp/prep_views.py`. Lab page: `/lab/mini3d-clean` (turntables: earlier Hunyuan | Tripo raw | Tripo + baked paint; `?wire=1`, `?speed=0&yaw=90`, `?panels=old,bake`).

## Experiment 1: the same mini from several angles (cost vs quality)

Setup: sources = two sample members (p2 curly boy, p3 bob-haired girl) on Jupiter (butterfly) and Uranus (balloons), from `/ac/sample/<planet>/pN.webp` as the one reference (the front master). Same prompt for every model ("draw EXACTLY THE SAME character ... seen from SIDE / THREE-QUARTER / BACK", green key, then `runware:109@1` cut). Rounds: R1 side only on 9 models (p2); R2 3/4 + back on the 7 that worked (p2); R3 member p3 on the 4 best + prompt v2 (3/4 "clearly turned, must NOT look frontal", "no white sticker border") re-run for p2 3/4. 70 pictures, **¥100.5 of ¥120**. Sheets (one per model; rows = member x planet; columns = source, side, side mirrored, 3/4, back): `design/style-ac/mini3d/exp1/sheet-<model>.jpg`; raw pictures `exp1/out/<model>-<src>-<angle>.webp`.

Measured price per picture (Runware `cost` + cut ¥0.1; ¥160/USD):

| model (Runware id) | yen / picture | verdict |
|---|---|---|
| Seedream 5.0 Flash (`bytedance:seedream@5.0-flash`) | 3.18 | best identity and cleanest cut; side and back correct; 3/4 only turns with prompt v2. The reference. |
| FLUX.2 klein 9B KV (`runware:400@6`) | 0.40 | close second: same face/outfit/props, side and back right; white sticker rim with v1 prompt (gone with v2); 3/4 stays near-frontal on symmetric butterfly; a few faded backs (Uranus p3). **Winner for angles.** |
| FLUX.2 klein 9B (`runware:400@2`) | 0.53 | like KV, one 500 error (retry), rim |
| FLUX.2 klein 4B (`runware:400@4`) | 0.43 | style drifts (manga eyes, pink blush), otherwise usable |
| P-Image-Edit (`prunaai:2@1`) | 1.50 | side ok, Uranus back repainted dark: unreliable |
| Qwen-Image 2.1 Turbo (`alibaba:qwen-image@2.1-turbo`) | 2.35 | good, but 75% of Flash price: no gain |
| Qwen-Image-Edit-Plus (`runware:108@22`) | 2.67 | slow (35-45 s), Uranus back became a different character |
| Qwen-Image-Edit (`runware:108@20`) | 3.18 | sticker style, one 500 error: dropped |
| Boogu Image Edit (`boogu:image@0.1-edit`) | - | API refuses `width/height`; not tested (could be retried without size) |

Findings: (1) every model keeps the identity from one reference far better than expected; the differences are style drift, white rim, and 3/4 collapsing to front. (2) Back and side are easy; true 3/4 is the weak angle on all models, so do not rely on it (8-direction turning can be side + mirror + front). (3) Mirroring the side view is free and exact for these symmetric costumes (a held scroll/box switches hands: acceptable at mini size).

Cost (a "planet" = one planet's mini of one member; angles are made FROM the Flash front master; per planet; ¥160/USD):

| plan | pictures / planet | ¥ / planet | ¥ / member, 8 planets | ¥ / 300 members (8 planets) | lazy: 3 visited planets, per 300 |
|---|---|---|---|---|---|
| today: Flash front only | 1 | 3.18 | 25.5 | 7,640 | 2,870 |
| 4 angles all on Flash | 4 | 12.7 | 101.9 | 30,570 | 11,460 |
| 4 angles all on Qwen Turbo (front incl.) | 4 | 9.4 | 75.2 | 22,560 | 8,460 |
| Flash front + 3 angles (side, 3/4, back) on klein 9B KV | 4 | 4.38 | 35.1 | 10,520 | 3,950 |
| **Flash front + side, back on klein KV + mirror (4 directions)** | 3 | 3.98 | 31.9 | 9,560 | 3,590 |
| Flash front + side on klein KV + mirror (front, left, right) | 2 | 3.58 | 28.7 | 8,600 | 3,230 |

Add-on only (angles on top of today): klein KV 3 angles = ¥1.2 / planet, ¥9.6 / member, ¥2,880 / 300; side+back+mirror = ¥0.8 / planet, ¥6.4 / member, ¥1,920 / 300. Flash for the same 3 angles would be ¥9.55 / planet, ¥76 / member, ¥22,900 / 300.

**Recommended pipeline:** keep Flash for the front master only (it is the identity anchor and is already paid). Make side and back with klein 9B KV from the master, with prompt v2 (no sticker rim), then mirror the side for the other direction, and only when the member first visits that planet (lazy; angle set cached per member x planet). Cost per member goes from ¥3.2 to ¥4.0 per visited planet (+25%), about ¥3,600 per 300 members at 3 planets, vs ¥11,500 for all-Flash angles. Keep 3/4 out (or draw it only for chat close-ups on Flash). Gate: auto-check the cut (existing checks) and one retry on klein before falling back to Flash for that angle. Not tested: klein as the front master (the Saturn chibi already uses klein 4B), 8 planets other than Jupiter/Uranus, a real iPhone look at the turning.

## Experiment 2: Jupiter mini as 3D from a clean 4-view

Character: p2 (Jupiter) without wings/antennae/scroll, hood up. Look rounds (pictures, Flash, ¥3.1 each): R1 (`x2a-*`) came out glossy 3D-render style (lost the painted look and lighter skin); R2 (`x2b-*`, prompt "flat gouache, visible brush strokes, NOT a 3D render" + the original as second reference) kept the paint and is consistent across views. Views are single pictures (front master, left, back, 3/4) AND a one-row 4-view sheet (`x2b-sheet.webp`: this worked, 4 consistent views; the 2x2 of the earlier failure was not retried). The 3D input = front + left + back + mirror of left, scaled so the full height is equal in every view (`prep_views.py`, white background, `exp2/views/`). The earlier sheet failure (four figures) did not recur because each view was a separate image.

3D: Tripo 3.1 multi-view (`tripo:v3.1@0`, faceLimit 20000, ¥47, 84 s) -> `optimize.mjs` to 8,000 tris -> `bake.py` (orientation found automatically, IoU 0.97; `--pow 8` so each texel takes the view that faces it squarely) -> WebP 1024 + meshopt. Round 1 of the bake (5k tris, pow 3) smeared the face; round 2 (8k, pow 8) is crisp.

| | triangles | file | texture |
|---|---|---|---|
| earlier Hunyuan, one front view (with wings, other character) | 17,838 | 416 KB | 1024 WebP |
| Tripo raw (its own texture) | 8,000 (from 19.9k) | 126 KB | 1024 WebP |
| Tripo + baked paint | 8,000 | 194 KB | 1024 WebP |

Pictures: `design/style-ac/mini3d/exp2/compare.jpg` (earlier Hunyuan front/side/back, then the baked clean model at 0/90/180/270), views `exp2/views/`, pictures `exp2/out/x2*.webp`, models `apps/web/public/lab/mini3d/clean/jupiter-clean-{raw,bake}.glb`. Cost: pictures ¥30.7 (2 rounds), Tripo ¥46.5, total **¥77 of ¥150**.

Faithfulness and seams: hood, hair curls, jacket folds and brush strokes survive from every angle; back and sides are as painted (not guessed), a clear gain over the one-view Hunyuan (blocky, back invented). Weak spots: (1) eyes show a faint double contour (the face is painted flat on a guessed mesh; ~1-2 texel misregistration) and the smile line is slightly smeared; (2) hands and shoes are lumpy at 8k; (3) the hood-to-neck junction has a soft dark seam; (4) the bake is a little more saturated than the picture (sat 1.04). Raw Tripo is smoother and cleaner on the face but loses the brush texture on the hood.

Production-ready would need: (a) cost: ¥77 now for one character; per member this is NOT viable at ¥47 + ¥15 each, so use ONE shared clean body and the face swap from `mini-3d.md` above (head decal), or accept 3D only for the cast; (b) a face-free head (blank oval) in the views so the member face decal replaces the soft eyes; (c) 4k-5k tris with the face and hands kept denser (weighted simplify); (d) a 2-pixel dilation of the texture islands against seams, and a view-confidence blend at the borders; (e) fix the size and orientation convention (front +z, feet y=0) in finalize; (f) device test of 8k tris x 8-12 minis (about 100k tris, see the numbers above) on a real iPhone.
