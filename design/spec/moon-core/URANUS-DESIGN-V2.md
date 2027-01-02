# URANUS-DESIGN-V2: 天王星 (3Dデータ): concept-art round 1 (proposal)

Status: **PROPOSAL + concept-art jobs prepared, 2027-01-02. ¥0 spent, nothing built.** Same template as `NEPTUNE-DESIGN-V2.md` / `PLUTO-DESIGN-V2.md` (read those for structure, the 8-stage growth, the 88 h rule). The owner picks from the images; the design is then frozen and built like Venus / Pluto (own lab scene, closed flags).
Companions: `PLANET-RECIPE-V2.md`, `PAID-ART-PARALLEL.md`.

## 1. Proposed world theme (fan-content world, house style)

* **Content type:** 3Dデータ (model3d, クラフト魔法) (already in `PLANETS.uranus`: planet colour sky (pale blue), homes マイアトリエ / 推しアトリエ). Members' own 3D makings (turntable preview). Taste card = turntable spin ~3 s; keep = second tap. Distinct from all others: the only planet of OBJECTS you can turn around, which also fits Bluena/Bati being 3D.
* **World:** a calm pale-blue tilted planet with thin rings in the sky and floating blocks, a craft-studio world.
* **Why this theme:** Icy pale blue and frosted plain = the clean, cool, bright world; the only one with planet rings in the sky.
* **My place (centre, enterable, past works inside, 88 h flying works float around):** My Atelier (a round tower studio with a big turntable window).
* **Ring of 8 oshi places (genre places, radius ~58 like Pluto):** eight ateliers by craft kind: characters, dioramas, vehicles, buildings, plants/food, fashion, robots, fantasy creatures.
* **Bati (rider = the user's animal on a Bati mount):** candidates gyro-top / wind-up toy / saucer ring / block stack (winged friend kit). The Bati keeps its own face; the body cue has no second face.
* **House style:** soft cute pastel storybook, matte gouache on cream paper, animal avatars, no emoji, no glow / bloom, no black outlines, face-free buildings (round or arched windows spaced apart), nothing moon-like, no people, no readable text.
* Ground = small-planet sphere like every other planet.

## 2. Distinct from the other planets

| Planet | Content | Look |
|---|---|---|
| Jupiter | pictures | green meadow |
| Saturn | voice / records | dunes, records |
| Mercury | songs | sunny lagoon |
| Venus | radio | cloud bowl |
| Pluto | books | snowy lilac |
| Neptune | games | deep sea, bubbles |
| Mars | video | rosy desert cinema |
| Uranus | 3D makings | pale-blue frosted craft sky |

## 3. Concept art jobs (`scripts/profileart/uranus-jobs.json`, `approved: true`, `totalCapYen` 120, est ¥8.6 per image)

| id | sheet |
|---|---|
| `uranusW1` | 4 composition variants (2x2, landscape): My place in the centre, 8 oshi places in a ring |
| `uranusV1` | 4 Bati vehicle options, each with a fox rider (style / identity refs: Bati, Jupiter Bati, glasses, Saturn trike, fox) |
| `uranusB1` | 6 My-place building designs (enterable, face-free, hints of the inside) |

Outputs land as `design/concepts/moon/profile-art/uranus-<id>.webp` (committed by the workflow, ledger `spent-uranus.json`). Style refs are reused from `scripts/profileart/neptune-refs/` (painting style only; prompts tell the model to ignore their snow and colours).

Dispatch (whole round = ¥25.8, use `max_yen=30`):
`gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=uranus -f ids=uranusW1,uranusV1,uranusB1 -f max_yen=30 -f dry=0`

## 4. Next (after the owner picks)

Sky / ground tile / oshi-place set / interior / growth strip jobs are added to the same jobs file in round 2, then Tripo for the chosen Bati body (one job, views committed first), exactly as Pluto / Neptune. Registry entry stays `available: false` until the scene is built.

## Owner feedback 2027-01-02

Buildings should be hot-air-balloon shaped. Round 2 sheets: `uranusW2` (4 compositions), `uranusB2` (6 My-place buildings).

## 5. CHOSEN design (owner 2027-01-02, replaces sections 1-4 where they differ)

* Source picture: two designs of `uranusB2`, kept as `scripts/profileart/uranus-refs/ownerPick.jpg` (crops `myBalloon.jpg`, `oshiBalloon.jpg`; layout ref `smallPlanet.jpg` = `uranusW2` bottom-right).
* **マイバルーン** (centre, enterable, past works inside): the plump stitched patchwork balloon that sits on the clouds. **推しのバルーン** (ring of 8): the patchwork balloon with the tilted planet ring, hanging a small round house.
* Content = members' 3D works (figures, dioramas). Ground = cloud and blue-mint moss sphere. Sky = pale blue and lilac clouds with planet rings.
* **Bati: two candidates are built in 3D** (`uranusV1` top-left = spinning top, bottom-left = saucer), **the owner picked the spinning top (2027-01-02)**: it is the default everywhere (registry `uranustop`, lab, stills, video). The saucer stays only behind `?bati=saucer`.

### Which parts come from where (lesson from Venus: hero objects are painted image-to-3D, never code stand-ins)

| Part | Made by |
|---|---|
| My Balloon body, arch, door, steps, shelf, pots, deck, telescope, flag pole | Tripo `uranusT1` from `uranusZ1` |
| Mooring ropes, stakes, flag cloth | code meshes with the painted rope / wood bands of `uranusR1` |
| Oshi balloon + collar + house: base A (owner's exact design), B (wide balloon, workshop counter), C (tall balloon, balcony) | Tripo `uranusT2a/b/c` from `uranusZ2a/b/c`; used 3 / 3 / 2 times |
| Patch colours of the 8 | palette swap of the patch hues above the collar, done while the shared atlas is drawn |
| Planet ring (4 colourways), ropes, brass balls | code meshes painted with `uranusR1`; they break in image-to-3D |
| Spiral stair | one Tripo `uranusT3` from `uranusZ3`, shared by all 8; if it fails: code treads with the painted wood band |
| Bati bodies | Tripo `uranusTB1/TB2` from `uranusV2a/V2b`, no glasses (`GLASSES_TUNE`), no rider |
| Bati rings + pearl | separate code discs painted with `uranusV3`, so the ring turns slowly while the face stays forward |
| Clouds near and far | painted cards `uranusC1`; cloud islets with rock towers Tripo `uranusT4` |
| Growth 0-8 | the same model scaled + parts switched on (concept strip `uranusX1`, hold) |

Genres: A = characters, fantasy creatures, plants and food; B = dioramas, buildings, vehicles; C = fashion, robots.

### Jobs

Wave A (images): G1 G2 Z1 Z2a Z2b Z2c Z3 V2a V2b V3. Wave B (images): P1 P2 R1 C1 K1 K2 K3 K4 I1 I2 I3 (X1 on hold). Wave C (Tripo, hold until the views are split): T1 T2a T2b T2c T3 TB1 TB2, then T4-T10 (props, two sample past works). All ids carry the prefix `uranus`.
22 images = 189.2 yen, 14 Tripo = 651 yen, already spent 48.8 yen: 889 yen. `totalCapYen` stays at 120 until the coordinator raises it.

### Older Uranus work (kept as it is)

* `app/uranus` + `components/uranus/Atelier.tsx`: the live 2D room a member decorates; `drawer.ts` keeps books on the device. Not touched.
* `components/lab/uranusTown/Showcase.tsx` -> `components/goods3d/GoodsViewer`: drag to turn, pinch to come closer. First candidate for "look at and turn a past work".
* `components/lab/uranusTown/sphere/balloonHouse.ts`, `townScene.ts`, `components/lab/uranus3d`, `uranusWalk3d`: code-built balloon houses and painted-card towns from 2026-12. Not reused for the look (this is the code-stand-in style the owner rejected on Venus).
* `public/lab/planet-mini/bati-uranus.glb` and `bati-uranus-v2.glb`: older Uranus Bati models, comparison only.

## 6. Built (lab, closed): `/lab/uranus-balloon`, 2027-01-02

Code: `lib/uranusBalloon/*` (pure, tested), `components/uranusBalloon/*`, `lib/rider/uranusBatiMount.ts`. Offline harness: `scripts/uranusplay`. Registry `uranus`: `available: false`, area `uranusBalloon` off. The older `/uranus` screens are untouched; `PLANETS.uranus.home` still says マイアトリエ because the old screens use it, the new scene uses マイバルーン / 推しのバルーン.

* **Flow:** start -> ride -> door -> inside (past works on a turning table, tap = look closely and turn by finger) -> out; oshi balloons float in the sky and come down when the visitor is within about 20 units, 1st tap = the work turns in front, 2nd tap = keep.
* **Sphere:** `PLANET` / `curve` in kit.ts, K = `kFor(2.2, 1.3)` and 2.3 times more round to the sides (`SIDE`), so the planet's edge shows beside My Balloon on a narrow phone. Taps use `rayOnPlanet`. Tall buildings use `bendRigid` (kit.ts): the foot follows the ground, the rest moves as one piece. Plain per-vertex bending sank the flag pole behind the deck.
* **The camera never turns**, so bushes, pots, plinths, clouds and islets are painted cut-outs (`cards.webp`), one draw.
* **Oshi:** three bodies, patch colours swapped in the shader by chroma, ring cloth by row of `bands.webp`, one 2048 atlas.
* **Colour:** `GRADE` in kit.ts restores what image-to-3D washed out.
* **Growth 0-8:** the balloon scales up; no door before stage 2 (its plain side faces the visitor), pots 3, plinths 5, ropes 6, deck 7, flag 8.
* QA switches: `?bati=top|saucer ?stage= ?start=nook|door ?inside=1 ?own=N ?empty=1 ?calm=1 ?tier= ?cam=up,back,aimY,aimZ,fov ?manual=1`.

* **Size:** `tier=high` and `mid`, 6 standing points each: at most 67k triangles on a phone, 76k on an iPad (limit 80k), 25 draws. Floating works share a budget of 6000 triangles (`FLY_TRIS`).

* **Sound** (`lib/uranusBalloon/cues.ts`, `components/uranusBalloon/sound.ts`): the planets' existing effects bus, no new files. Code-made effects: tick, puff, poyo, bell, chime, flutter, bubble, chip, page, and a soft wind that follows the speed. One recording: `/sfx/lab/sparkle.mp3` (効果音ラボ, listed in docs/sfx/LICENSES.md) when a work is kept. Silent before the first tap and at the app-wide 効果音の音量 オフ.
* **Doors (the mechanism is Jupiter's, JUPITER-REFERENCE 3.5):** no buttons on the planet. Tap a door from anywhere: the Bati dashes there (about 1.3-2 s), the painted patchwork cloth closes (0.42 s), inside. My Balloon's door works at every growth stage. Holding a finger on the ground rides on.
* **Fresh works (< 88 h)** float round My Balloon and, while you are there, beside each oshi balloon (`FLOATS`, never before the door). The card, 3 s keep, pouch, maker, visiting, map, home, tap order, steering and keys are the shared layer (`lib/planet/plaza`, `components/planet/plaza`). Uranus's own: the 3D work comes near under the building, a slow drag turns it (the count waits), a quick flick throws it away (`keep.ts`). Hold a finger = ride that way, let go = stop. No card row.
* **Seats** (`SEATS`): a plump patchwork cushion, two in front of My Balloon and one in the shade under every oshi balloon. The Bati settles on it and the fresh works turn in the sky one after another (shared Showtime). **Rocket** (`ROCKET`): lands on the ring path left of the start, leaves from where the visitor stands (shared play).
* **Ride:** cruise 5.8, turn 1.6, accel 6.8 (`lib/planet/feel.ts`).
* **Inside (Uranus's own way):** the works stand on a turning table. Drag = spin, tap a work = it comes close, turns round once, a finger turns it to every side. `uranusI1` for My Balloon; `uranusO1` (`cabin.webp`) for the 8 oshi cabins, its four cloth colours swapped per genre in the shader, one prop group per genre from `uranusO2` (`props.webp`). An oshi cabin holds the 88 of `lib/oshi/gallery.ts` and has the one 推す heart. でる top left.
* **Layout (owner rule for every planet, 2027-01-02; replaces any earlier placing of the oshi balloons in this file):** `oshiRingAt`, 8 places, 45 degrees apart, one radius 40 = 25/9 x My Balloon up to its deck rail (14.4; only the telescope and the flag pole, 18, are higher). Each balloon floats straight above its own place at height 18-20 and comes down there; it is never moved to fill the start picture. A balloon drifts up only when it would stand in front of, or straight behind, the one being visited. The visitor starts at z 21.5, inside the south gap, so that My Balloon keeps its size in the start view.
* **Plants:** hedges round all 8 landing places; a card that stands between the camera and the visitor folds down.

Open: a real iPhone / iPad pass, live friends, furniture, core data (`model3d` works), the legal list for 3D uploads.
