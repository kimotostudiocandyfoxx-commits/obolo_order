# RIDER: the user's animal riding Bati (Jupiter) and the jelly (Mercury)

Status 2026-12-29, lab prototype (no server, no kazari). Owner decisions: Jupiter AND Mercury show the user's profile animal riding (Jupiter on Bati, Mercury on the jelly / クラゲ); kazari later (CONSISTENCY-PLAN.md section 6, D1 / D2 / D4). Cost: 0 yen (local software GL only). **Owner still has to approve the pose and the size on an iPad (D1)**; evidence is under `rider/`.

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
* `createRider` loads the animal, scales it to `height x body width` (1.0), puts it in a `rider` group that is a **real child of the mount root** (`rig.attach`-style parenting: anything that moves the mount root, the flight loop or the scene graph, carries the rider). Every frame the group's position and rotation are copied from the seat node (the carrier's squash scale is dropped so the rider is never squashed), `group.position.y` is `lift` figure-heights above the surface (Bati 0.20, jelly 0.34 because the bell top is concave).
* Flight: `flightAt(t, root)` (4 s figure-of-eight with bank / pitch, period 4 s) moves the mount root; the mount's own wing flaps / bob run in its tick; the rider's lag channels (head nod, hem, ears, tail) read the seat's acceleration in the rider frame.
* The mount's back surface is sampled once into a **height field** in the rider-group frame (25 x 25 rays, `buildHeightField`) so the feet can be planted on it for any mount.

## 3. Pose ("ride1", `ridePose.ts`)
Primary: **straddle-lite = seated with the feet resting on the mount's back** (chosen from 5 rounds, see QA log). No gait is solved: `ridePose` writes absolute euler angles ('YXZ', bone-local) every frame, plus:
* pelvis on the seat (`lift`), slight forward lean 0.14 rad (spine / chest counter-lean against the mount's acceleration; the head lags = **nod**), glance every ~11 s, breathing;
* **legs: 2-bone IK** (the gait solver's maths, `legIK`): ankles planted on the height field at (x +-0.13, z +0.24) figure heights from the pelvis, 0.85 x ankle height above the surface, knee pole forward / up / out, foot pitched with the surface slope, a 0.012 swing; thighs end up about 55-65 deg forward, so boots rest ON the fur and nothing hangs inside the mount;
* **arms (hands holding)**: upper arm 0.35 rad forward, elbow 0.35, hands slightly in (`armIn`), scaled by the model's `gait.armSwing` (sheep clasps: 0.15) so the sleeves do not tear (ANIMAL-RIG.md: tearing starts about 0.7 rad / 40 deg). Hands rest in front of the lap; optional reins (`tune.reins`, 1 InstancedMesh = 1 draw) to the mount's shoulders were tried and looked like ski poles, so they are **off by default** (set `tune.reins = true` to see them);
* **hem**: the 4 hem bones follow the thighs (front panels lift 0.9 x 0.75 x thigh) and flare, flutter with the wing beat and the vertical acceleration (`flutter`, `hemK` scale);
* **ears / tail** stream back with the speed and the pitch lag; **idle** is the breathing + the nod + the tail drift when the mount hovers.
* `mode: 'side'` (sideways seat: pelvis yaw -0.5, both feet to the left) exists in the lab but did not read differently from straddle-lite at icon size (side-by-side sheet in the QA log), so it is **not recommended**.
Tunables (`RideTune`, `MountTune`) are plain numbers; the lab and the harness can override them (`setTune`).

## 4. Size and framing
Rider height = 1.0 x the mount's body width: on Bati 0.54 units = 84 % of the body height (Bati lite is 0.65 tall without wings; the wings span 1.30). In the 390 x 844 q34 frames the whole Bati + wings fills about the full width and the rider is about a third of the frame height (see the sheets). Icons: see section 6.
The 3 looks (soft / normal / bold), the 8 colours (sakura, ruri, wakaba shown) and the 3 robe patterns (`classic / whitish / ombre`, from the robe-pattern work, `setStyle(colour, look, robe)`) all work unchanged (shader tints only).

## 5. Clipping (hems, boots) and hem flips, all 8 animals
`lib/rider/clipCheck.ts` skins every vertex of the rider on the CPU in the current pose and counts the ones INSIDE the mount body (ray parity), by dominant bone part, and the **flipped hem triangles** (skinned face normal against the bind pose, dot < 0). Final numbers, iPhone harness, worst of a 4 s flight loop (k = 1.6, a rougher flight than the lab's), depth in mount units (Bati width 0.54):
| animal | Jupiter: verts inside % | worst depth | hem flip % | Mercury: inside % | depth | hem flip % |
|---|---|---|---|---|---|---|
| dog | 1.4 | 0.072 (hem) | 10.4 | 0.5 | 0.034 | 6.4 |
| cat | 1.6 | 0.057 | 7.1 | 0.8 | 0.038 | 4.8 |
| rabbit | 4.5 | 0.042 (boot / shank) | 11.5 | 1.3 | 0.023 | 8.7 |
| sheep | 2.2 | 0.016 | 9.9 | 0.5 | 0.015 | 8.5 |
| wolf | 4.8 | 0.040 (boot / tail) | 8.2 | 1.2 | 0.035 | 6.7 |
| deer | 3.4 | 0.035 | 7.6 | 0.8 | 0.018 | 5.6 |
| hamster | 3.4 | 0.040 | 6.4 | 0.7 | 0.022 | 5.0 |
| koala | 2.1 | 0.057 (hem) | 5.8 | 0.2 | 0.015 | 4.6 |
Reading: boots and shanks sink at most 0.04 (7 % of the body width) into the fur (a soft sole print on a fluffy mount; the dog / cat / koala hem back panels 0.06-0.07 on Bati: the skirt hem touches the back); on the jelly everything is below 0.04. **Hem flips: 5-12 % of the hem triangles** (reference with the same metric: the plain animal in idle / walk / run = 0 %). They come from the thighs raised about 60 deg next to the skirt (the skirt is skinned to 4 hem bones, only 4-bone skinning, the weights cannot be changed here: the GLBs are not touched) and show as dark trouser peeks at the lap in the sheets; wolf / deer / koala are not worse than the others. Possible mitigations if the owner dislikes it: a lower thigh (feet closer / the seat a little higher: variant `z.12 l.24` halves the flips for the wolf), or hem weights rebuilt by the rig owner for a 'seated' skin.
The 3D sheets also show: from behind the skirt spreads cleanly over the back; the Bati's ears stand between the rider's knees; in a pure SIDE camera the near wing hides part of the rider (the usual Jupiter camera is behind / 3/4).

## 6. 2D sprite (small icons)
`bakeRiderSprite(renderer, env, rider, px, view, fit)`: the on-device approach of the Meadow friends atlas (`MeadowCanvas bakeFriends`: WebGLRenderTarget, 22 deg camera, hemisphere + sun, transparent clear) and the chat3d snapshots (`SnapshotCache`, key = spec + pixel size + POSE): one render into a px x px target (4x MSAA) + one readback -> canvas -> `SnapshotCache.put(riderSnapKey(form, animal, colour, look, px))` (pose `ride1`, preset `q3`). `fit: 'all'` frames the mount with its wings (the Jupiter icon), `fit: 'rider'` frames the rider and the top of the mount (readable face at 64 px). Evidence: `rider/sprites/sheet-*-{64,128}px-*` (1x on green and white; 3x nearest).
Timing in software GL (NOT a device): 13-22 ms per bake once the rider has been rendered; the FIRST render of a new rider (texture upload + shader) costs about 300 ms, so bake right after the load, off the critical path. The bake env takes the app's lights (`lights: 'meadow'` = the Meadow scene's hemisphere + sun for its sRGB pipeline; the lab uses its own). Memory: 64 x 64 x 4 = 16 KB, 128 x 128 x 4 = 64 KB each; the Meadow atlas style (one 4 x 2 atlas, one instanced draw for all friends) costs one 1 MB target for 8 cells at 256 px.

## 7. Budgets (measured, software GL, `rider/crowd-budget.json`, `motion-sweep-*.json`)
| item | draws | triangles | JS per frame |
|---|---|---|---|
| Bati mount (lite, solo, wings) | 6-8 (view dependent) | 2.9 k | the mount's tick (not split out) |
| Jelly mount | 2 | 3.1 k | same |
| rider (animal, skinned) | 1 (+1 with reins) | 10.8-11.5 k | pose + IK + lag + seat follow: 0.06 ms per rider (12 riders: 0.69 ms) incl. mount tick |
| Jupiter scene, 12 LIVE riders | about 12 x 9 = 108 | about 12 x 14 k = 168 k (measured with the ring camera: 56 draws / 156 k in view) | 0.7 ms |
| Jupiter scene, **2 live + 10 baked** (recommended) | about 2 x 9 + 1 instanced draw = 19 | about 28 k + 20 | 0.15 ms |
Memory with `loadAnimal3d` per rider: 12 riders measured 41 geometries / 104 textures: each rider loads its own GLB + masks; the single avatar loader (cached prototype per animal, per-instance skeleton clone, CONSISTENCY-PLAN section 4) is the fix and the rider builds on `loadAnimal3d` only in `createRider` (one line to swap). Recommendation: hero + the tapped friend live, the other friends from the baked sprite atlas (like the Meadow friends), exactly as the plan says. GPU time must be measured on an iPad / iPhone.

## 8. QA log (check, fix, re-check)
1. First compose (arms 0.95, legs hanging, hips on the surface): boots / shanks 0.10-0.17 deep inside Bati; sleeves shredded (wolf, hamster). Fix: arms 0.35 and scaled by `armSwing`; feet planted by IK on the sampled back surface.
2. Seat height 0.10 / 0.16 / 0.22 / hem lift 0 / 0.5 / 0.9: inside 4.0 % -> 1.75 % -> 0.75 % (dog) but the figure floated at 0.22; chose 0.18-0.2 and re-checked on all 8.
3. All 8 (q34 + back): wolf 15 % inside (tail + hem); the knees pointed outwards; fix: feet x 0.17 -> 0.13, z 0.28 -> 0.24, lift 0.2; wolf 3.3 %.
4. Reins (rigid ropes read as sticks) tried at two anchors, sag 0.03 -> 0.09: removed from the default.
5. Hem flips measured (new metric) with hem lift 0 / 0.4 / 0.9 and hem scale 0 / 0.6 / 1: flips are not from the hem swing but from the raised thighs (5-12 % at all settings, 0 % for gait); documented, not fixed (no GLB / weight edits allowed here).
6. Mercury: seat lift 0.2 / 0.3 / 0.38: the bell top is concave, 0.2 clips the wolf 12 %; chose 0.34.
7. `ridePose.test.ts` (7 tests): finite, left / right mirror, arm limit, `armK` for the sheep, lag reaction, IK reaches the target within 2 mm and the knee points forward, unreachable targets clamp, spring settles. tsc on the lab, lib and harness: clean.
8. A hem-flutter bug found by the mirror test: the wing flap term was not mirrored (both sides flared the same way); fixed.

## 9. Evidence (`rider/`)
iPhone 390x844 dsf 3: `jupiter-iphone390x844-x3-{sakura,ruri,wakaba}-3looks.jpg` (8 animals x 3 looks, rows = animals), `mercury-iphone390x844-x3-ruri-3looks.jpg`, `mercury-iphone390x844-x3-sakura-q34-front.jpg`; other widths `jupiter-iphone360x780-x3-sakura-q34.jpg`, `jupiter-iphone430x932-x3-sakura-q34.jpg`; 4 camera views `jupiter-iphone390x844-x2-views-sakura.jpg` (+ `.clip.json`); robe patterns `jupiter-robe-patterns-iphone390x844-x2.jpg`; **iPad** `ipad-jupiter-820x1180-x2-sakura-q34.jpg`, `ipad-jupiter-1024x1366-x2-sakura-q34.jpg`, `ipad-mercury-820x1180-x2-sakura-q34.jpg`; videos (4 s loops, 30 fps, 780x1688): `jupiter-ride-loop-iphone390x844.mp4` (dog, wolf, koala, deer), `mercury-ride-loop-iphone390x844.mp4` (dog, cat, sheep); `motion-sweep-*.json`, `crowd-budget.json`, `sprites/`.
Rebuild: bundle `scripts/profileart/rider/harness.ts` with esbuild (`--alias:@=apps/web`, same as `scripts/profileart/rig/build-harness.sh`, plus `@obolo/shared` and `zod`), serve it with `scripts/profileart/rig/serve.mjs`, drive `window.__r` (`load`, `step`, `draw`, `clip`, `flips`, `sweep`, `bake`, `crowd`, `flyStep`, `budget`).

## 10. Open items
* **D1 (owner, iPad):** approve the pose (straddle-lite, feet resting on the back) and the size (rider = 1.0 x body width); say if a bigger / smaller rider or a lower / higher seat is wanted (`height`, `lift` in `MOUNT_TUNE`). Hem flips look like dark trouser peeks: acceptable or ask the rig owner for a seated skin.
* The fox is a story character: skipped. No kazari (D2): when added, `rig.attach(mesh, 'head')` works in the riding pose unchanged (the head bone only nods).
* Integration (W4): swap `loadAnimal3d` for the single avatar loader, feed `riderSnapKey` into the Meadow atlas for friends, add the Jupiter hero camera; flying works around the own tree are separate (88 h).
* A real-device GPU / battery measurement is not done.
