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
