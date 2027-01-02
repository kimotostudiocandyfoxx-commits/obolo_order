# MARS-DESIGN-V2: 火星 (映像): concept-art round 1 (proposal)

Status: **PROPOSAL + concept-art jobs prepared, 2027-01-02. ¥0 spent, nothing built.** Same template as `NEPTUNE-DESIGN-V2.md` / `PLUTO-DESIGN-V2.md` (read those for structure, the 8-stage growth, the 88 h rule). The owner picks from the images; the design is then frozen and built like Venus / Pluto (own lab scene, closed flags).
Companions: `PLANET-RECIPE-V2.md`, `PAID-ART-PARALLEL.md`.

## 1. Proposed world theme (fan-content world, house style)

* **Content type:** 映像 (video, ムービー魔法) (already in `PLANETS.mars`: planet colour sakura (pink), homes マイシアター / 推しシアター). Short films, MVs and animation made by members. Taste card = poster + ~3 s silent preview; keep = second tap. Distinct from Jupiter (still pictures), Saturn (voice), Mercury (songs): Mars is the only MOVING-PICTURE planet.
* **World:** a sakura-pink desert of soft dunes and mesas, an open-air cinema world.
* **Why this theme:** Warm rosy dusk = the only warm-desert world; Pluto is snowy lilac, Neptune deep blue, Uranus icy sky blue, Mercury sunny turquoise.
* **My place (centre, enterable, past works inside, 88 h flying works float around):** My Theatre (a round-domed little cinema with a projector tower).
* **Ring of 8 oshi places (genre places, radius ~58 like Pluto):** eight screens, one per genre: anime, dance, music video, short film, cooking/life, comedy skit, animation, vlog.
* **Bati (rider = the user's animal on a Bati mount):** candidates balloon / kite-reel / projector cart / popcorn moth (winged friend kit). The Bati keeps its own face; the body cue has no second face.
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

## 3. Concept art jobs (`scripts/profileart/mars-jobs.json`, `approved: true`, `totalCapYen` 120, est ¥8.6 per image)

| id | sheet |
|---|---|
| `marsW1` | 4 composition variants (2x2, landscape): My place in the centre, 8 oshi places in a ring |
| `marsV1` | 4 Bati vehicle options, each with a fox rider (style / identity refs: Bati, Jupiter Bati, glasses, Saturn trike, fox) |
| `marsB1` | 6 My-place building designs (enterable, face-free, hints of the inside) |

Outputs land as `design/concepts/moon/profile-art/mars-<id>.webp` (committed by the workflow, ledger `spent-mars.json`). Style refs are reused from `scripts/profileart/neptune-refs/` (painting style only; prompts tell the model to ignore their snow and colours).

Dispatch (whole round = ¥25.8, use `max_yen=30`):
`gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=mars -f ids=marsW1,marsV1,marsB1 -f max_yen=30 -f dry=0`

## 4. Next (after the owner picks)

Sky / ground tile / oshi-place set / interior / growth strip jobs are added to the same jobs file in round 2, then Tripo for the chosen Bati body (one job, views committed first), exactly as Pluto / Neptune. Registry entry stays `available: false` until the scene is built.

## Owner feedback 2027-01-02

R1 feels a little lonely. Direction: town and countryside mixed together. Round 2 sheets: `marsW2` (4 compositions), `marsB2` (6 My-place buildings).
