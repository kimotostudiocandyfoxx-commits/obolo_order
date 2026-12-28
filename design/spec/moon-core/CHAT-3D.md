> **Human avatar removed (2026-12-28):** the human model, its mouth entry (`mouth.json` has the 8 animals only), the human lab options (chat3d lab, waza lab: cat / dog / koala) and the human loader branch were removed with the scrapped human avatar (PROFILE-HUMAN-3D.md). Every mention of the human below is historical; the animals are unchanged. The chat stage's scripted "me" and "yura" are now a koala and a rabbit.

# Chat in 3D: feasibility spike (mouth states, motion, many avatars)

Owner question: the whole product moves to 3D; the chat avatars were 2D because fitting expressions and mouth movement to each person's 3D head was hard. With ONE unified face (the mouth is the same ω for everyone) and eyes hidden by the sunglasses, the expression is only **mouth state + head / body motion**. Can the chat be 3D too?

This is a SPIKE (no product change, no flag, no existing file touched). Everything is new files:
`apps/web/lib/chat3d/*`, `apps/web/components/chat3d/Chat3dLab.tsx`, `apps/web/app/lab/chat3d/page.tsx` (`/lab/chat3d?scenario=list|room|close`), `apps/web/public/chat3d/mouth.json`, `scripts/chat3d/*`, `scripts/e2e/chat3d-*.mjs`, evidence in `design/spec/moon-core/chat-3d/`. The animal3d / human3d loaders and shaders are reused read-only (PROFILE-3D.md, PROFILE-HUMAN-3D.md).

**Numbers from software GL (swiftshader in headless Chromium) are NOT real-device numbers.** Draw calls, triangle / texture counts, cache hit rates, bitmap sizes and the memory *estimates* are exact for the scene; every frame time and every "ms" below is a CPU-emulated GPU and only useful for relative comparisons. No real iPhone / Android was available.

## 1. Verdict: GO (technical feasibility), real-device cost still unmeasured

| question | answer |
|---|---|
| Mouth states (closed ω / small open / wide open / smile) on animals + human | **works**: all 8 animals + the human base, one shared procedural glyph atlas, one patch of the existing shader (section 2) |
| Driven by audio level | **works**: WebAudio `AnalyserNode` test voice -> smoothing state machine -> mouth, 22-25 state changes in 4 s, no flicker (min hold + hysteresis), unit-tested |
| Head / body motion + emotes | **works**, zero draw calls, zero vertex work (group transforms only), 5 emotes (happy, surprised, thinking, nod, tilt) = existing 2D reactions + pitch / yaw + a mouth state |
| Many avatars | **works with the architecture in section 4**: ONE shared WebGL context; message-list avatars are cached bitmaps (1 draw each, once); only the speakers are live (4-person room = 6 draw calls) |
| Mobile budget | texture memory estimate 34 MB (list) / 66-81 MB (room on 390-430 px phones) / 150 MB (room on an 820x1180 iPad with MSAA, over budget: cap the canvas, section 5) |
| Real iPhone frame time, iOS WebGL limits, real speech | **not measured / not tested** (section 6) |

Overall **GO**: nothing found blocks a 3D chat. Conditions: (1) one real-device pass before committing, (2) the unified face (owner's proposal) so the mouth is calibrated once, (3) the baked-albedo optimisation of section 4 before the 4-live-avatar room ships.

## 2. Mouth states

Evidence (iPhone-portrait renders, 360 px tiles of the shared renderer): `design/spec/moon-core/chat-3d/mouth-states-head.jpg` (rows: dog, cat, human skin 3, human skin 8; columns closed / small / wide / smile), `mouth-all-8-animals.jpg` (all 8 animals, closed / wide / smile), `mouth-states-list-size.jpg` (the 120 px list size), `mouth-turned-28deg.jpg` (decal on a turned head), `mouth-sync-dog.mp4` and `mouth-sync-human.mp4` (frame-stepped, 15 fps, the test tone muxed in; the HUD shows the smoothed level, the state and the 4 weights), `mouth-trace-*.json` (time, raw level, state per frame), `analyser-path-*.json` (real-time AnalyserNode run), `emotes-dog.jpg` (5 emotes x 5 frames).

### How the baked ω sits in the model (measured)
- The ω is painted into the albedo atlas (1024^2 jpg) like every other mark; no mask plane carries it on the animals (the human `maskC` is empty on the version in the repo). The atlas is a jigsaw (Tripo charts, 78-914 islands): **a UV-space overlay is unsafe** (the affine map from the face chart leaves the chart and would paint other islands: the robe, the tail). On the dog the face is only a few hundred texels wide, and at the mouth the chart borders the muzzle chart.
- So the glyph is a **planar decal in OBJECT space**: two varyings (`position`, `normal`) are added by patching the shader strings; the fragment shader maps the object position into the ω's frame (centre, half width `hw`, rotation) and draws from the atlas. Works with any chart, any UV, any re-bake. Cost is inside a branch: only pixels inside the glyph box (3.6 hw x 2.4 hw, about 1 % of the figure) pay anything, and a closed mouth (the default) skips everything and shows the baked ω untouched.
- **Calibration** (`lib/chat3d/mouthCalib.ts`, script `scripts/e2e/chat3d-calibrate.mjs`, output `public/chat3d/mouth.json`): ray-cast a grid along -z onto the face, read the albedo texel at every hit, keep ink texels, group them, take the lowest blob under the two lens blobs (sunglasses are on every avatar), measure centre / half width / half height / rotation. **9 / 9 models calibrate automatically** (dog, cat, rabbit, sheep, wolf, deer, hamster, koala, human): `hw` 0.018-0.032 model units (1.8-3.2 % of the figure height), `hh / hw` 0.23-0.33 (the ω is the same shape everywhere, so ONE glyph set fits all), centre y 0.675-0.76, face line up to 0.05 off the bounding-box centre (the models' faces are not centred: the camera presets centre the face). About 11-14 s per model (software, offline). Sheep needed a smaller margin under the lenses (the ω sits right under them). `mouth.test.ts` checks the ranges in CI.
- The human head moves with the contour warp (round / wide / slim): the human entry is calibrated at `contour: 'round'`. **A different contour, or any re-bake of the head, means re-running the calibration.** With the owner's unified face (one contour) it is a one-time number.

### The four states
`closed` = the baked ω (no overlay). `small` = small round "o", `wide` = open "あ" mouth with tongue, `smile` = wide happy mouth with corner ticks. The three open glyphs are painted procedurally in one tiny RGB atlas (3 cells x 360x240 px = 1080x240, 1 MB, opaque like the other textures: R ink line, G interior, B tongue; colours are uniforms), shared by every avatar. The ink colour is the baked ink (animals) or `mouthOf(skin)` (human: dark tones get a lighter mouth, as the baked one does; checked on skin 8).

Erasing the baked ω while an open state shows: texels differing from a **flat fill colour** by more than a small threshold are replaced. The fill is measured once per avatar from a render (one `readPixels` right after creation, `SharedRenderer.measureFill`); a colour computed from the palette (human skin recolour) or taken from the atlas (animals) left visible ghost lines (first two iterations in the log below). Cross-fade: the 4 weights approach the target state (30 / s) and are sharpened with a smoothstep (0.25..0.75): a plain linear fade of two glyphs is a grey smear for 1-2 frames. One frame of faint smear remains in `emotes-dog.jpg` (smile -> closed); a hard switch with a 50 ms hold is the alternative if it shows on a device.

### Audio -> mouth (`lib/chat3d/lipsync.ts`)
Pure state machine `Lipsync.feed(level, dtMs)`: noise gate, peak-normalised (a quiet and a loud speaker use the whole range), attack / release smoothing, **hysteresis** (open at 0.16 / 0.46, close at 0.10 / 0.34), **min hold 90 ms**. Inputs: `analyserLevel(AnalyserNode)` (RMS), or anything shaped like `lib/mic/meter.ts` `level()`, or the 2D chat's text-driven mouth (`stateFromOpen(mouthAtTime(...).open)`, so a message without audio can talk too). The test voice (`makeTestVoice`: sawtooth through two formants, gain-shaped into 2-4-syllable "words" with pauses and accents) is synthetic: no recorded speech exists offline, **the thresholds are tuned on this envelope and must be re-tuned on real Japanese speech and on the mic / call audio paths** (not tested: mic permission, Agora remote track -> `createMediaStreamSource`, `<audio>` -> `createMediaElementSource`; `lib/mic/meter.ts` already documents the iOS context traps). Results: real-time AnalyserNode run 22-25 changes in 4 s with states closed / small / wide; frame-stepped video: 20 changes in 6 s, every open follows a syllable of the plan.

## 3. Head / body motion (`lib/chat3d/motion3d.ts`)
All pure functions of time -> `Pose3` = the 2D chat's `Pose` (x, y, rot, sx, sy, `lib/moonchat/motion.ts`) + pitch + yaw: **idle** (breathing from `idleAt` + a 1.7 s bounce of 0.4 % of the height + a yaw drift), **talk sway** (roll, pitch bob and stretch following the smoothed voice level), **nod**, **tilt**, and **emotes** that reuse the 2D reactions unchanged (`hop`, `jolt`) plus pitch / yaw plus a forced mouth state: happy = hop + smile, surprised = jolt + wide then small, thinking = tilt + look away + small, nod, tilt. Applied as group transforms: x / y / squash from the feet (as in 2D), pitch / yaw / **roll about the neck** (a head tilt; rolling the whole figure about the feet, as the 2D picture does, swings the face out of a head / bust crop: seen in the first emote sheet, fixed). No vertex shader work, no bones, 0 extra draw calls; bounded and rest-at-end is unit-tested (`motion3d.test.ts`). Eyes never change (sunglasses), so there is no blink / lid work at all.

## 4. Rendering architecture for many avatars (implemented in `sharedRenderer.ts`, `snapshotCache.ts`, `avatar.ts`)
- **ONE `SharedRenderer`** (one detached canvas, one WebGL context, `powerPreference: low-power`, scissor viewports). iOS Safari keeps only a handful of live contexts and silently loses the oldest; one context for all chat avatars never competes with the app's other contexts more than once.
- **Message lists, chat lists, ring thumbnails = cached bitmaps**: `snapshot(avatar, preset, px)` renders into a corner of the shared canvas and copies it to a 2D canvas; `SnapshotCache` keeps it by key `(kind, colour, skin, expression, preset, px, asset version)`: memory tier (LRU by bytes, 24 MB = about 400 bitmaps of 120 px) + **Cache API** tier (PNG blobs; survives a reload). The rows then cost one `drawImage`.
- **Live = only the speakers**: `renderTiles` draws N avatars into ONE visible canvas (a call room) with scissor viewports; no readback.
- **Species pool**: a species' geometry + textures load once; every avatar is an instance with its own material that **shares the textures** (4 dogs cost one texture set). The patched shader is identical for all, so there is **1 shader program for all 8 animals** (measured: `programs: 1`).
- **Context loss**: tested with `WEBGL_lose_context` (loss 400 ms, restore): the renderer reports lost / restored (counted), three.js rebuilds GL state, the live canvas resumed rendering (frames continue, 7-8 within 2 s even in software), cached bitmaps are unaffected.
- Fallback: keep `FlatFigure` as the path for no-WebGL / lost-and-not-restored / very low-end devices during the migration.

### Measured (software GL, section 7 for the table)
- List, 20 messages, 6 profiles x 3 expressions = **12 unique bitmaps**: first avatar on screen **434-500 ms** (3 species loaded + shader compile + first snapshot, software); each cold snapshot **12-18 ms avg (max 20-30)**; **1 draw call (animal), 3 (human)**; first pass hits 8 / 20 (duplicates in the same pass), re-mount from memory **100 % hits, 2.6 ms for 20 rows**; after dropping memory, **12 / 12 from the Cache API, 34-38 ms for 20 rows**; bitmaps 691 KB total at dsf 3 (120 px each), 307 KB at dsf 2. Steady-state row cost = `drawImage` of a cached bitmap, 0.1-0.2 ms for 20 rows, the same as an `<img>` in the 2D path.
- Room, 4 avatars (dog, cat, human, dog), 2 speaking: **6 draw calls** (dog 1, cat 1, human 3, dog 1), 45.6 k triangles, 15 textures objects, JS heap 15-16 MB.
- Close-up: 1 draw call, 11 k triangles.
- Compared with the 2D `FlatFigure` path (read from code, not measured here): a 512x768 webp per figure, an SVG overlay and one rAF writing a few attributes per speaker. 3D costs more per **live** avatar (a fragment shader with the OKLab recolour, see risks) and about the same per **cached** avatar; its advantage is one asset set for every pose / expression / angle instead of one picture per state.

### Recommended production architecture
1. `Avatar3dProvider` at the chat root owns the `SharedRenderer`, the `SnapshotCache`, the species pool (LRU, at most about 4 resident species) and the shader pre-compile (`renderer.compile`) during a splash.
2. `<Avatar3dBitmap spec expression size />` for lists (virtualised rows only; render one snapshot per idle frame, show the 2D picture / a silhouette until ready); `<Avatar3dLive>` tiles for the speaker(s) / room.
3. **Bake the recolour once per profile**: the animal / human shader recolours per pixel (OKLab, gamut bisection) from 3 mask planes. For chat, render that once into a 512-1024 px RGB texture per profile (cached like a snapshot), then draw with a plain `texture * decal` shader: removes the three masks from GPU memory (about 4 MB per species), removes the expensive fragment maths from the live frames, and makes memory per profile about 1.4-5.6 MB. Not built in the spike.
4. Mouth contract = `mouth.json` produced by the asset bake (calibration is automatic) + the same decal patch moved into `animalMaterial` / `humanMaterial` as native uniforms (the string patch is a spike shortcut).

## 5. Budgets (mobile)
- Texture memory per species (estimate, RGBA8 + mips): animal **9.8 MB** (albedo 1024 + 3 masks 512), human **12.6 MB** (+ ear atlas + mask), mouth atlas 1 MB shared. List scenario **33.7 MB** (3 species + atlas + a 256 px canvas), room **65.9 / 71.8 / 80.6 MB** at 360 / 390 / 430 px wide (3 species + the visible canvas at 2x: colour + depth + **4x MSAA** is the biggest item), iPad **149.8 MB** (820x1180 at 2x = 1640x2360 canvas with MSAA, over the 100 MB budget). All 8 animals + the human resident = about 91 MB, hence the LRU of species (or the baked route, section 4 point 3). Cap the live canvas to about 1.2 Mpx and the device pixel ratio to 2 (done in the lab), switch MSAA off on large canvases.
- Draw calls: 1 per animal, 3 per human (base + ears + hair / beard / cover shells), 4 live humans = 12. Triangles 11 k per figure.
- JS heap 12-19 MB in every scenario.
- A new heavy item the profile maker adds later (look decals +5 MB per overlay texture, beard / hijab shells) is not in these numbers.

## 6. Risks and what is not tested
- **Real devices**: no iPhone / Android run. The frame times of the lab (166-280 ms per frame on the phone sizes, 520-565 ms on the iPad size) are CPU emulation of a heavy recolour shader on 1.3-3.9 Mpx; a real GPU will be far faster, but nobody knows by how much. A one-hour real-device pass (the lab URL on an iPhone SE / 12 / 15 and a low-end Android) is the first thing to do.
- **iOS WebGL limits**: context count (kept at 1), canvas memory limit (cap the canvas), `OffscreenCanvas` not used on purpose (a detached `<canvas>` works everywhere), background tab / lock-screen context loss (the restore path is tested only with the extension, not with a real iOS reclaim), shader compile hitch on first use (the first avatar takes 400-560 ms in software; precompile during a splash).
- **Beard / hijab / hair shells (human parts)**: they are separate meshes in front of the base; a beard or a cover over the chin hides the decal on the base. Needs the same decal on the shell material or a cut-out. Not tested (the human look decals and the profile-default assets are outside this checkout, the other agent is changing the head).
- **Human head changes** (the other agent): the mouth entry must be re-calibrated after any head re-bake / contour change; `mouth.test.ts` only checks sanity ranges.
- **Expression set**: 4 states + head motion is enough for talk, happy, surprised, thinking; "sad", "angry", "laugh" have no mouth glyph yet (add glyphs to the atlas; they are 3 cells of 360x240). Smile corner ticks are drawn only for the smile glyph.
- **Cross-fade smear** (a few frames), the hard-switch fallback is described above.
- **Thresholds tuned on a synthetic voice** (section 2).
- **Cache**: key must include the asset version (`public/animal3d` re-bake changes the look) and the device pixel ratio; Cache API can be unavailable (private mode): memory only (handled).
- Looks (soft / normal / bold overlays) were not combined with the mouth decal (not expected to overlap; untested).

## 7. Measurements (iPhone portrait 390x844 dsf 3 first, then 360x780, 430x932 (dsf 3) and 820x1180 (dsf 2); software GL; `design/spec/moon-core/chat-3d/measure/results.json` + screenshots `<w>x<h>-<scenario>.jpg`)
| viewport | list: first avatar / cold snapshot avg / remount mem / remount disk | room: frame (sw) / draws / GPU est / ttfa | close: frame (sw) / GPU est |
|---|---|---|---|
| 390x844 | 467 ms / 15.9 ms / 2.6 ms / 34 ms | 252 ms / 6 / 71.8 MB / 430 ms | 196 ms / 50.5 MB |
| 360x780 | 462 ms / 17.9 ms / 2.7 ms / 36 ms | 239 ms / 6 / 65.9 MB / 532 ms | 166 ms / 44.6 MB |
| 430x932 | 434 ms / 15.9 ms / 2.7 ms / 37 ms | 280 ms / 6 / 80.6 MB / 440 ms | 232 ms / 59.2 MB |
| 820x1180 (dsf 2) | 500 ms / 12.2 ms / 2.5 ms / 38 ms | 565 ms / 6 / 149.8 MB / 524 ms | 520 ms / 128.4 MB |

Context loss + restore passed on all four viewports (lost 1, restored 1, frames resume). List cache: 12 unique keys of 20 rows, hit rate 70 % in the same session after the first remount (counting the first cold pass), 100 % for the second pass, 12 / 12 disk hits after dropping memory. (The measure run was taken one build before the neck-roll / weight-sharpening changes of the spike log; they change no counts and no memory, only the pose and the fade curve.) Frame time is the interval between rAF callbacks with software GL doing the real work; `render cpu` (JS time of the draw submission) is 1-2 ms.

## 8. Step plan: migrate the chat after the profile maker is finished
0. **Wait for / require**: the profile maker finished and the head frozen (unified face, one contour, hair / ears / beard / cover parts final). Run `chat3d-calibrate.mjs` once; add `mouth.json` generation to the asset bake.
1. **Real-device pass** of this lab (390 px iPhone, an older iPhone, low-end Android, iPad): frame time of `room`, shader compile time, memory (Safari Web Inspector), a lock / unlock context-loss.
2. Productise `lib/chat3d` into `lib/avatar3d` (decal as native uniforms in the two materials, species pool LRU, shader precompile, snapshot cache with asset version in the key) behind a flag (default off); keep `FlatFigure` as fallback.
3. **Message / chat lists and ring** (cached bitmaps, expression per message: smile on happy tags, small on questions): the lowest risk, biggest visible change.
4. **Close-up / single speaker** (`MoonChatView` speaker): live avatar, text-driven mouth (`lineTrack -> mouthAtTime -> stateFromOpen`), the 2D `motion` tags -> `motionAt` + pitch / yaw (already mapped), emotes.
5. **Voice**: voice messages (`<audio>` -> analyser), recording preview (mic `level()`), calls (remote track -> analyser). Re-tune thresholds on real Japanese speech.
6. **Room / group call** (<= 4 live, others bitmaps), baked recolour texture (section 4 point 3), canvas cap on iPad.
7. Parity review with the owner, then retire the 2D chat path.

## 9. What blocks it / decisions needed
1. **Unified face and one contour confirmed?** (the mouth calibration and the cache key space shrink a lot; `wide` / `slim` contours would each need a calibration.)
2. **Expression set**: are 4 mouth states + head motion enough, or do you want more glyphs (laugh, sad, angry, "ん" pout)? Cheap to add.
3. **Beard / hijab / mask behaviour**: should the mouth show through them (decal on the shell) or is it covered (then a beard avatar never opens its mouth)?
4. **Live avatar cap** (4? 6?) and whether lists may use frozen bitmaps (one expression per message) instead of live 3D.
5. Who runs the real-device pass (an iPhone is needed; nothing here can replace it).

## 10. How to reproduce
Build + serve the harness (esbuild bundle of the real lab component, assets by symlink): `scripts/chat3d/run.sh /tmp/claude-0/chat3d-out/h` then `(cd /tmp/claude-0/chat3d-out/h && python3 -m http.server 8961)`. Then
- `node scripts/e2e/chat3d-measure.mjs <out> http://localhost:8961 390x844x3,360x780x3,430x932x3,820x1180x2` (measurements),
- `node scripts/e2e/chat3d-mouth.mjs <out> http://localhost:8961 dog 6 15` (frame-stepped video with the test tone muxed in, real AnalyserNode run), `chat3d-emotes.mjs`, `chat3d-calibrate.mjs`.
Unit tests: `lib/chat3d/{lipsync,motion3d,mouth}.test.ts` (11 + mouth.json sanity). In Next the page is `/lab/chat3d` (not run under Next here, the harness mounts the same component; `tsc` on the new files is clean).

## 11. Spike log (check -> fix -> re-check rounds)
1. UV overlay idea rejected after reading the atlas (jigsaw charts, mouth chart borders the muzzle chart): object-space decal.
2. Calibration v1 picked the wrong blob (cat: whiskers merged; dog: robe cord): lens-relative selection, finer grid, chart-fit only for the fill shift. Sheep margin fixed in round 2 (8 / 9 -> 9 / 9).
3. Erase v1 (flat fill from the albedo ring): light ghost ring on dog / cat, pink ghost on the human; v2 (fill measured from a render): brown strokes because the pixel read used the un-projected point (bug: `project` returns a clone); v3 correct measure + colour-distance threshold: clean on dog, cat, human skin 3 and 8.
4. Video: first run never opened the mouth (the lab tone flag was off in frame-stepped mode); camera did not centre the face (dog face is 0.04 off-centre) -> face-centred presets; portrait tile framing used the wrong side -> `span` along the shorter side.
5. Emote sheet showed the head swinging out of frame on tilt (roll about the feet) -> roll about the neck. Linear glyph cross-fade smear -> smoothstep sharpening.
6. Memory estimate: first list run counted a full-screen MSAA canvas (122 MB) -> the list canvas is 256 px (33.7 MB); room canvas capped at 2x pixel ratio.

## 12. Skinned avatars (owner decision 2026-12-28: chat figures use the rig)
`lib/chat3d/avatar.ts` no longer draws the bind pose. Per species the prototype keeps the loaded GLB scene; every avatar gets `SkeletonUtils.clone(scene)`: its OWN `SkinnedMesh`, bones, `Skeleton` and bone texture (27 bones = 12 x 12 float RGBA = 2.3 KB, `Avatar.boneBytes()`), while the geometry (with JOINTS / WEIGHTS), albedo, masks and the program are shared (the avatar's `animalMaterial` is still per avatar for colour / mouth weights). A model with no skin falls back to the old plain `Mesh`.
* `Avatar` additions: `skinned`, `rig` (RigPlayer: bones, clips, `attach`), `rigEmote(nod|shake|wave|bounce)`, `setMoveSpeed(v)`, `setBoneAdd(bone, euler)` / `clearBoneAdd()` (HOOK for waza scripts and dances: additive eulers applied after the clip every `update`), `attach(obj, 'head')` (kazari hair / caps), `toWorld` (face points follow the head bone), `pivot`.
* Mouth decal and waza style morph read the REST position / normal (animalMaterial patch points), so the decal stays on the rigid head while the head bone moves; verified with the idle, talking and emote shots. Sunglasses, recolour and looks are untouched.
* Poses: the whole-body channels (`x`, `y`, squash on the root group, `extra` = waza / dance / reaction on root and pivot) are as before. The avatar's OWN head channels (idle drift, talk sway, emote nod / tilt: `pitch`, `yaw`, `rot`) now drive the head bone (+ a quarter on the neck) instead of the whole-figure pivot; the idle's manual 1.7 s bounce is gone (`idle3(t, phase, false)`), breathing is the skeleton's idle clip plus the 2D squash breath. `happy` / `surprised` also play the rig `bounce` (ear flick, small lift).
* Snapshots (message list / call ring): `freeze()` puts a skinned avatar in the IDLE pose at t = 0 (a fresh `Locomotion` solved once, never the bind pose, never time dependent). Cache keys come from `snapKey()` and contain the pose (`SNAP_POSE`) and a version (`v2`), so old bind-pose bitmaps (key `...|v1`) can never answer. The bitmaps stay cached exactly as before.
* Not done: facing the camera when the stage opens (walk-in), skeleton-driven waza (hook only).
Measurements and evidence: CHAT-STAGE.md section 20.
