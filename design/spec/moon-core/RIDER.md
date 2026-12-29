# RIDER: the user's animal riding Bati (Jupiter) and the jelly (Mercury)

Status 2026-12-29 (revision 2 after the owner's first look: Bati smaller, butt on the back with straight legs, a real cavity on the jelly, Bati sunglasses preview), lab prototype (no server, no kazari). Owner decisions: Jupiter AND Mercury show the user's profile animal riding (Jupiter on Bati, Mercury on the jelly / クラゲ); kazari later (CONSISTENCY-PLAN.md section 6, D1 / D2 / D4). Cost: 0 yen (local software GL only). **Owner still has to approve the pose and the size on an iPad (D1)**; evidence is under `rider/`.

Lab: `/lab/rider?form=jupiter|mercury&animal=dog&color=sakura&look=normal&robe=classic&cam=q34&mode=straddle&fly=1` (`components/lab/rider/RiderLab.tsx`; iPhone portrait first, controls in the bottom panel).
Code: `lib/rider/rider.ts` (mount, seat, rider, flight loop), `lib/rider/ridePose.ts` (pose, foot IK, lag), `lib/rider/bakeRider.ts` (2D sprite bake), `lib/rider/clipCheck.ts` (QA only), test `lib/rider/ridePose.test.ts`. QA harness `scripts/profileart/rider/harness.ts` (window.__r).

## 1. What exists (searched 2026-12-29)
| Thing | Asset | Used how |
|---|---|---|
| Bati, Jupiter form | `public/lab/planet-mini/bati-jupiter-v5.glb` (66 KB) + `-lite` (older v2-v4, base, other planets' forms beside it) | `createBati('jupiter')` (`components/moon3d/avatar.ts`, planet-mini `solo`): pink blob, two ear / antennae, butterfly wing planes hinged at the flanks flapped by code (`flankWings`, `sin(6.5 t)`), bob / squash in its own `tick`. Faces +z. |
| Mercury jelly, 3D | `public/lab/planet-mini/mercury-slime.glb` + `-lite` (planet-mini form `mercury`) | `createBati('mercury')`: a pink jelly bell with a face and tentacles. **The 3D jelly exists, no placeholder anchor was needed.** |
| Mercury jelly, 2D | `public/mercury-jelly` atlas (`lib/jelly`, labs `/lab/mercury-jelly`, `-jelly2`) | not used (2D sprite jelly with a painted rider; unrelated to the 3D rider) |
| Animal rig | `public/animal3d/*.glb`, `lib/animal3d-rig/*`, `loadAnimal3d(animal).setStyle(colour, look, robe)` | the rider; 27 bones, 1 mesh, 1 draw, 10.8-11.5 k triangles |

## 2. Composition (anchors)
* `createMount(form)` builds the mount, measures its BODY (planes = wings and BackSide ink hulls are skipped): box, `width` (Bati 0.541, length 0.705 model units), and puts a **seat node** inside the mount's animated carrier group (the parent of its biggest mesh, the group the mount's tick bobs and squashes). The seat is on the back surface (ray down through the body at `seatZ` of the body length from the back end: Bati 0.42, jelly 0.50).
* `createRider` loads the animal, scales it to `height x body width` (1.0), puts it in a `rider` group that is a **real child of the mount root** (`rig.attach`-style parenting: anything that moves the mount root, the flight loop or the scene graph, carries the rider). Every frame the group's position and rotation are copied from the seat node (the carrier's squash scale is dropped so the rider is never squashed), `group.position.y` is `lift` figure-heights above the surface (Bati 0.12: the pelvis sits ON the back, no visible gap; Mercury -0.13: the pelvis is BELOW the rim, inside the cavity).
* Flight: `flightAt(t, root)` (4 s figure-of-eight with bank / pitch, period 4 s) moves the mount root; the mount's own wing flaps / bob run in its tick; the rider's lag channels (head nod, hem, ears, tail) read the seat's acceleration in the rider frame.
* **Mount scale (rev 2):** Bati is built at `mountScale` 0.82 (children of the mount root scaled), the rider keeps its absolute size (`height x unit`, `unit` = the unscaled body width 0.54), so Bati is 18 % smaller relative to the rider. The jelly stays at 1.
* The mount's back surface is sampled once into a **height field** in the rider-group frame (25 x 25 rays, `buildHeightField`) so the feet can be planted on it for any mount.

## 3. Pose ("ride1", `ridePose.ts`)
Absolute euler angles ('YXZ', bone-local) written every frame (no gait), plus pelvis breathing, a counter-lean against the mount's acceleration, a head nod / glance, ear / tail lag, hem flutter with the wing beat.
* **Jupiter (rev 2): seated with the legs STRAIGHT forward.** Pelvis on the back (`lift` 0.12 of the figure height; zero visible gap in the sheets), both legs extended forward (ankle target 0.26 forward, 0.09 out, 0.03 below the pelvis, `footDy -0.03`, clamped never below the sampled back surface, so the boots rest on / over the back and the neck base; the IK clamps the reach so the knees are straight), toes follow the slope. Arms 0.35 rad forward, elbow 0.35 (scaled by the model's `gait.armSwing`, the sheep clasps; larger angles tear the sleeves), hands rest in front of the lap; reins (`tune.reins`, 1 InstancedMesh) are off by default (they read as ski poles).
* **Mercury (rev 2): sitting INSIDE a cavity.** Pelvis 0.13 figure heights below the cavity rim, thighs a little forward, shanks down (`BOWL_TUNE`, ankle 0.17 below the pelvis), arms 0.45 / 0.2 resting toward the rim, lean 0.06. Only the head, shoulders and arms show above the rim (see 5b).
* `mode: 'side'` (pelvis yaw, both feet to the left) is still in the lab but did not read differently at icon size: not recommended.
Tunables (`RideTune`, `MountTune`) are plain numbers; the lab and the harness override them (`setTune`, `over`, `mount`).

## 4. Size and framing
Rider height = 1.0 x the UNSCALED mount body width (0.54 units for Bati; rev 2 builds Bati at 0.82, so the rider is 1.22 x Bati's body width; the rider's size is unchanged). In the 390 x 844 q34 frames the whole Bati + wings fills about the full width and the rider is about a third of the frame height (see the sheets). Icons: see section 6.
The 3 looks (soft / normal / bold), the 8 colours (sakura, ruri, wakaba shown) and the 3 robe patterns (`classic / whitish / ombre`, from the robe-pattern work, `setStyle(colour, look, robe)`) all work unchanged (shader tints only).

## 5. Clipping (hems, boots) and hem flips, all 8 animals
`lib/rider/clipCheck.ts` skins every vertex of the rider on the CPU in the current pose and counts the vertices INSIDE the mount body (ray parity), by dominant bone part, plus the **flipped hem triangles** (skinned face normal against the bind pose, dot < 0; the plain animal in idle / walk / run measures 0 %). Worst over a 4 s flight loop (k = 1.6, rougher than the lab), depth in mount-root units (Bati's body width is now 0.44):
| animal | Jupiter: verts inside % | worst depth | hem flip % | Mercury: poke-through % | depth | hem flip % |
|---|---|---|---|---|---|---|
| dog | 1.4 | 0.112 (hem) | 20.7 | 3.7 (tail) | 0.051 | 12.8 |
| cat | 3.6 | 0.085 (hem) | 12.4 | 7.5 (tail) | 0.086 | 3.0 |
| rabbit | 2.3 | 0.045 | 14.2 | 0 | 0 | 8.5 |
| sheep | 0.2 | 0.013 | 16.8 | 0 | 0 | 9.0 |
| wolf | 9.9 (tail, hem) | 0.067 | 8.9 | 0 | 0 | 5.8 |
| deer | 1.8 | 0.042 | 9.0 | 0 | 0 | 6.4 |
| hamster | 1.8 | 0.042 | 10.1 | 0 | 0 | 5.7 |
| koala | 1.4 | 0.087 (hem) | 10.0 | 0 | 0 | 5.6 |
Reading (Jupiter): with the pelvis on the back the skirt hem and the tail root sink into the fur by up to 0.11 (the price of "no gap"; dog / cat / koala hem, wolf tail); boots and shanks sink at most 0.06. **Straight legs did NOT reduce the hem flips**: 7-21 % of the hem triangles flip (the earlier bent-knee seat had 5-12 %); a re-check with the ankle 0.03 / 0.10 / 0.16 below the pelvis and a hem scale 0.4 changed them by under 3 points (`ridePose` variants in the QA log). The flips come from the thighs lying forward next to the 4-bone skirt (the skin cannot be changed here: the GLBs are not touched); they show as dark trouser peeks at the lap. A seated skin / hem weights rebuild by the rig owner is the real fix.
Reading (Mercury): the lower body is meant to be inside the cavity; the test counts only rider vertices that go through the bowl wall or floor: 0 for six animals, the dog / cat tails 0.05-0.09 into the wall (inside the jelly, not visible). The old dent-based seat clipped 0.5-1.4 % with boots 0.03.
The sheets also show: from behind the skirt spreads over the back; the Bati's ears stand beside the legs; in a pure SIDE camera the near wing hides part of the rider.

## 5b. Mercury cavity (rev 2)
The jelly GLB is NOT edited (the task allowed it, but a procedural mesh is robust on iOS and keeps the other forms untouched): `buildBowl(R, D)` in `rider.ts` = an open bowl (outer wall, a slightly smaller deeper-pink inner wall, a rounded rim torus), vertex-coloured and merged into ONE mesh (1 draw, 1.07 k triangles, MeshLambert, no transparency, no clipping plane, no depth-only mask needed). It is a child of the jelly's animated carrier (it bobs with the bell), rim radius 0.36 x the body width (0.22 units, about 70 % of the bell width, wider than the old dent), depth 0.6 x the width, rim 0.1 x the width above the crater floor, scaled by 1 / the carrier scale so its size is in mount units. Everything of the rider below the rim is inside the opaque walls (hidden by the outer wall from the side and by the rim from a low camera); the walls end inside the bell, nothing pokes out under the tentacles (checked front / side for 8 animals). Mercury mount cost: **3 draws / 4.2 k triangles** (jelly 2 draws 3.1 k + bowl 1 draw 1.1 k; the requested ~3 k is exceeded by the bowl, it could be cut to about 0.5 k with fewer segments).

## 6. 2D sprite (small icons)
`bakeRiderSprite(renderer, env, rider, px, view, fit)`: the on-device approach of the Meadow friends atlas (`MeadowCanvas bakeFriends`: WebGLRenderTarget, 22 deg camera, hemisphere + sun, transparent clear) and the chat3d snapshots (`SnapshotCache`, key = spec + pixel size + POSE): one render into a px x px target (4x MSAA) + one readback -> canvas -> `SnapshotCache.put(riderSnapKey(form, animal, colour, look, px))` (pose `ride1`, preset `q3`). `fit: 'all'` frames the mount with its wings (the Jupiter icon), `fit: 'rider'` frames the rider and the top of the mount (readable face at 64 px). Evidence: `rider/sprites/sheet-*-{64,128}px-*` (1x on green and white; 3x nearest).
Timing in software GL (NOT a device): 14-25 ms per bake once the rider has been rendered; the FIRST render of a new rider (texture upload + shader) costs about 300 ms, so bake right after the load, off the critical path. The bake env takes the app's lights (`lights: 'meadow'` = the Meadow scene's hemisphere + sun for its sRGB pipeline; the lab uses its own). Memory: 64 x 64 x 4 = 16 KB, 128 x 128 x 4 = 64 KB each; the Meadow atlas style (one 4 x 2 atlas, one instanced draw for all friends) costs one 1 MB target for 8 cells at 256 px.

## 7. Budgets (measured, software GL, `rider/crowd-budget.json`, `motion-sweep-*.json`)
| item | draws | triangles | JS per frame |
|---|---|---|---|
| Bati mount (lite, solo, wings) | 6-8 (view dependent) | 2.9 k | the mount's tick (not split out) |
| Jelly mount + cavity bowl (rev 2) | 3 | 4.2 k (jelly 3.1 k + bowl 1.1 k) | same |
| Bati sunglasses (optional preview) | +4 (2 rims, lens discs, glints, bridge; could be merged to 1-2) | +0.9 k | none (static children of the carrier) |
| rider (animal, skinned) | 1 (+1 with reins) | 10.8-11.5 k | pose + IK + lag + seat follow: 0.09 ms per rider (12 riders: 1.0 ms) incl. mount tick |
| Jupiter scene, 12 LIVE riders | about 12 x 9 = 108 | about 12 x 14 k = 168 k (measured with the ring camera: 52 draws / 151 k in view) | 1.0 ms |
| Jupiter scene, **2 live + 10 baked** (recommended) | about 2 x 9 + 1 instanced draw = 19 | about 28 k + 20 | 0.15 ms |
Memory with `loadAnimal3d` per rider: 12 riders measured 34 geometries / 71 textures: each rider loads its own GLB + masks; the single avatar loader (cached prototype per animal, per-instance skeleton clone, CONSISTENCY-PLAN section 4) is the fix and the rider builds on `loadAnimal3d` only in `createRider` (one line to swap). Recommendation: hero + the tapped friend live, the other friends from the baked sprite atlas (like the Meadow friends), exactly as the plan says. GPU time must be measured on an iPad / iPhone.

## 8. QA log (check, fix, re-check)
1. First compose (arms 0.95, legs hanging, hips on the surface): boots / shanks 0.10-0.17 deep inside Bati; sleeves shredded (wolf, hamster). Fix: arms 0.35 and scaled by `armSwing`; feet planted by IK on the sampled back surface.
2. Seat height 0.10 / 0.16 / 0.22 / hem lift 0 / 0.5 / 0.9: inside 4.0 % -> 1.75 % -> 0.75 % (dog) but the figure floated at 0.22; chose 0.18-0.2 and re-checked on all 8.
3. All 8 (q34 + back): wolf 15 % inside (tail + hem); the knees pointed outwards; fix: feet x 0.17 -> 0.13, z 0.28 -> 0.24, lift 0.2; wolf 3.3 %.
4. Reins (rigid ropes read as sticks) tried at two anchors, sag 0.03 -> 0.09: removed from the default.
5. Hem flips measured (new metric) with hem lift 0 / 0.4 / 0.9 and hem scale 0 / 0.6 / 1: flips are not from the hem swing but from the raised thighs (5-12 % at all settings, 0 % for gait); documented, not fixed (no GLB / weight edits allowed here).
6. Mercury: seat lift 0.2 / 0.3 / 0.38: the bell top is concave, 0.2 clips the wolf 12 %; chose 0.34.
7. `ridePose.test.ts` (7 tests): finite, left / right mirror, arm limit, `armK` for the sheep, lag reaction, IK reaches the target within 2 mm and the knee points forward, unreachable targets clamp, spring settles. tsc on the lab, lib and harness: clean.
8. A hem-flutter bug found by the mirror test: the wing flap term was not mirrored (both sides flared the same way); fixed.

9. **Rev 2 (owner feedback).** Bati x0.82 relative to the rider; pelvis lift 0.20 -> 0.04 / 0.08 / 0.12 with straight legs (inside 7 % / 3.5 % / 1.2 % for the dog, wolf 25 % / 15 % / 9 %): 0.12 chosen (no visible gap in the side view); the straight legs did not lower the flips (see 5). Mercury: first a bowl with the rim at the bell's top rim looked like a tall red bucket and (carrier scale bug: the bowl was built in mount units but parented to a scaled carrier, so it came out about 0.4 x too small) its sizes were off; fixed with `scale = 1 / carrier scale`; then rim 0.5 -> 0.36 x width (0.5 overhung the bell), depth 0.55 -> 0.78 (nothing poked through the floor) -> 0.6 (0.78 stuck out under the tentacles) with the ankle 0.22 -> 0.17 below the pelvis; poke-through 0 for six animals. `clipCheck.bowlClip` replaces the parity test on Mercury.
10. Tests: `ridePose.test.ts` (7) + `glasses.test.ts` (2: the glasses are symmetric, outside the head surface, children of the carrier; the bowl is one small mesh): 9 / 9 pass.

## 9. Evidence (`rider/`)
iPhone 390x844 dsf 3: `jupiter-iphone390x844-x3-{sakura,ruri,wakaba}-3looks.jpg` (8 animals x 3 looks, rows = animals), `mercury-iphone390x844-x3-ruri-3looks.jpg`, `mercury-iphone390x844-x3-sakura-q34-front.jpg`; other widths `jupiter-iphone360x780-x3-sakura-q34.jpg`, `jupiter-iphone430x932-x3-sakura-q34.jpg`; 4 camera views `jupiter-iphone390x844-x2-views-sakura.jpg` (+ `.clip.json`); robe patterns `jupiter-robe-patterns-iphone390x844-x2.jpg`; **iPad** `ipad-jupiter-820x1180-x2-sakura-q34.jpg`, `ipad-jupiter-1024x1366-x2-sakura-q34.jpg`, `ipad-mercury-820x1180-x2-sakura-q34.jpg`; videos (4 s loops, 30 fps, 780x1688): `jupiter-ride-loop-iphone390x844.mp4` (dog, wolf, koala, deer), `mercury-ride-loop-iphone390x844.mp4` (dog, cat, sheep); `motion-sweep-*.json`, `crowd-budget.json`, `sprites/`.
`rider/bati-glasses/`: see section 11.
Rebuild: bundle `scripts/profileart/rider/harness.ts` with esbuild (`--alias:@=apps/web`, same as `scripts/profileart/rig/build-harness.sh`, plus `@obolo/shared` and `zod`), serve it with `scripts/profileart/rig/serve.mjs`, drive `window.__r` (`load`, `step`, `draw`, `clip`, `flips`, `sweep`, `bake`, `crowd`, `flyStep`, `budget`).

## 10. Open items
* **D1 (owner, iPad):** approve the rev 2 pose (Jupiter: seated on the back, legs straight; Mercury: lower body in the cavity), the Bati scale (`mountScale` 0.82) and the rider size (`height`, `lift`, the bowl `r` / `depth` / `dy` in `MOUNT_TUNE`). Hem flips look like dark trouser peeks: acceptable or ask the rig owner for a seated skin.
* The fox is a story character: skipped. No kazari (D2): when added, `rig.attach(mesh, 'head')` works in the riding pose unchanged (the head bone only nods).
* Integration (W4): swap `loadAnimal3d` for the single avatar loader, feed `riderSnapKey` into the Meadow atlas for friends, add the Jupiter hero camera; flying works around the own tree are separate (88 h).
* A real-device GPU / battery measurement is not done.

## 11. Bati sunglasses preview (owner request, NOT product)
`lib/rider/glasses.ts` `attachGlasses(root, form)`: round gold sunglasses like the animals' look decal (thin gold rim torus, dark smoked lens disc, a small white glint at the upper left, a bridge bar), built procedurally and parented to the mount's animated carrier group (so it bobs / squashes with Bati; no GLB is edited). The eye layout per form is a fraction of the body box (`GLASSES_TUNE`: half eye distance, eye height, lens radius, stand-off); each lens is placed by a ray from the front onto the face and stood off the skin by 2 % of the width, both lenses use one mirrored orientation so the pair is symmetric. Toggle: `?glasses=1` on any page that calls `createBati` (`components/moon3d/avatar.ts` for jupiter, mercury and moon), or `glasses=1` in the lab harness. Forms fitted: **jupiter** (ex 0.15, ey 0.22, er 0.088 x the body width), **mercury** (0.12 / 0.32 / 0.085), **moon** (0.17 / 0.45 / 0.115); the other planet-mini forms are not reachable through `createBati`, so they are not covered. Fit check: front, 3/4 and side of each face (lenses cover the eyes like the animals' do, clear of the mouth, nothing sinks into the head, the pair is symmetric), with the dog rider on Jupiter and Mercury, and during the wing flap / flight loop. Cost: 4 extra small draws, about 0.9 k triangles, `glasses.test.ts` covers symmetry and stand-off. Evidence in `rider/bati-glasses/`: `faces-iphone390x844-x3-bare.jpg` (jupiter / mercury / moon, front / 3/4 / side), `faces-closeup-...`, `faces-iphone390x844-x3-with-rider-dog.jpg`, `faces-ipad-820x1180-x2-bare.jpg`, `{jupiter,mercury}-glasses-rider-iphone390x844-x3.jpg`, `ipad-glasses-rider-820x1180-x2.jpg`, `jupiter-glasses-flap-loop-iphone390x844.mp4`, `mercury-glasses-loop-iphone390x844.mp4`. For the owner to judge: size and colour of the lenses, the gold tone (here a deeper orange gold than the animals' decal), a glint on one lens only vs both.
