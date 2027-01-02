# MERCURY-DESIGN-V2: 水星 (曲): concept-art round 1 (proposal)

Status: **PROPOSAL + concept-art jobs prepared, 2027-01-02. ¥0 spent, nothing built.** Same template as `NEPTUNE-DESIGN-V2.md` / `PLUTO-DESIGN-V2.md` (read those for structure, the 8-stage growth, the 88 h rule). The owner picks from the images; the design is then frozen and built like Venus / Pluto (own lab scene, closed flags).
Companions: `PLANET-RECIPE-V2.md`, `PAID-ART-PARALLEL.md`.

## 1. Proposed world theme (fan-content world, house style)

* **Content type:** 曲 (song, ソング魔法) (already in `PLANETS.mercury`: planet colour mint, homes マイアイランド / 推しアイランド). Songs made by members (kind song, consumedAt later). Distinct from Saturn (voice clips / records) and Venus (radio programmes): Mercury = full SONGS you hear on an islet stage.
* **World:** a sunny shallow tropical lagoon of sandbars and islets ABOVE the water surface.
* **Why this theme:** Mercury is already a released reef lab; this is a V2 redesign proposal that keeps the sea-surface idea but makes it sunny and above water so it does not clash with Neptune (deep sea, bubbles).
* **My place (centre, enterable, past works inside, 88 h flying works float around):** My Island (a conch / lighthouse stage with a music-box hall).
* **Ring of 8 oshi places (genre places, radius ~58 like Pluto):** eight genre islets: vocaloid, rock, anime songs, acoustic singing, pop, ballad, jazz, electronic (the lab already has vocaloid / jrock / anison / hikigatari).
* **Bati (rider = the user's animal on a Bati mount):** candidates dolphin / duck boat / seagull / drum raft (the lab jellyfish Bati stays as fallback). The Bati keeps its own face; the body cue has no second face.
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

## 3. Concept art jobs (`scripts/profileart/mercury-jobs.json`, `approved: true`, `totalCapYen` 120, est ¥8.6 per image)

| id | sheet |
|---|---|
| `mercuryW1` | 4 composition variants (2x2, landscape): My place in the centre, 8 oshi places in a ring |
| `mercuryV1` | 4 Bati vehicle options, each with a fox rider (style / identity refs: Bati, Jupiter Bati, glasses, Saturn trike, fox) |
| `mercuryB1` | 6 My-place building designs (enterable, face-free, hints of the inside) |

Outputs land as `design/concepts/moon/profile-art/mercury-<id>.webp` (committed by the workflow, ledger `spent-mercury.json`). Style refs are reused from `scripts/profileart/neptune-refs/` (painting style only; prompts tell the model to ignore their snow and colours).

Dispatch (whole round = ¥25.8, use `max_yen=30`):
`gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=mercury -f ids=mercuryW1,mercuryV1,mercuryB1 -f max_yen=30 -f dry=0`

## 4. Next (after the owner picks)

Sky / ground tile / oshi-place set / interior / growth strip jobs are added to the same jobs file in round 2, then Tripo for the chosen Bati body (one job, views committed first), exactly as Pluto / Neptune. Registry entry stays `available: false` until the scene is built.

## Owner feedback 2027-01-02

**Mercury is already built. Do not redesign it**: the R1 concept sheets are not used and no further art is to be made from this document.
