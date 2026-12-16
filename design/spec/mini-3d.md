# One 3D template for many members (experiment, 2026-12-16)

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
