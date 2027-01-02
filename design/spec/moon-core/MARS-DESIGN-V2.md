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

## Round 3, 2027-01-02: the owner's pick = the striped tent cinema (wins over sections 1-4 and round 2)

* Look: design 4 of `marsB1` (`scripts/profileart/mars-refs/owner-tent.jpg`): striped pink / cream tent, scalloped edge, curtains, open side with screen + cushions + reels, arched wooden door, lantern strings, blossom shrubs, rosy rocks, mesas, peach-lavender sky. The town + countryside round (`marsW2` / `marsB2`) and the mushroom-like theatres of `marsW1` are NOT used.
* My Theatre in the centre (enterable, past films inside), 8 small oshi theatres in a ring, ground = a sphere (`lib/planet/sphereGround.ts`). Lively: lantern strings between tents, popcorn carts, blossom trees, cushions, petals, paths.
* Oshi theatres: 4 models (A tall pavilion, B covered wagon, C awning stall, D tipi), each used twice with the pink cloth hue-tinted per genre.
* Bati = the popcorn CART (`marsV2` top right, `mars-refs/batiCart.jpg`). Body (`marsV3`) without awning, rider or glasses; the awning (`marsV4`) is a separate part so the riding camera can raise or hide it; the four wheels are cut off the mesh and turn. Later: a mount form like `lib/rider/plutoPenguinMount.ts` and a `GLASSES_TUNE` entry.
* Every visible object is a Tripo model or a painted sprite / texture; code only makes ground, placement, instancing, string curves and petals.
* Jobs (`mars-jobs.json` `runs`): wave 1 = `marsG1 Z1 S1 N1 I1 I2`; Bati = `marsV3 V4` (no dependency); wave 2 (needs `marsG1` committed) = `marsG2 I3 Z2-Z5 P1-P4 K1`, optional `P5 P6`; then split the views into `mars-refs/views/` and run `marsT1..T9`, `T12 T13`, optional `T10 T11`.
* Split: `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/mars-marsZ1.webp scripts/profileart/mars-refs/views/theatre grid2 front,side,back,top` (prefix per sheet in each job's note).
* Budget: spent 59.8; images 180.6; Tripo 604.5; retakes about 105: proposed total cap 950.
* Triangle plan: My Theatre 6k, oshi 8 x about 1.8k, trees / carts / posts / mesas decimated and instanced (about 16k in view), rider 12k, ground about 8k.

## PAUSED 2027-01-02: the owner wants new looks (tent desert not picked)

New patterns (`marsA1-A6`) are being drawn. Nothing below is wired: no page, no registry change (`mars` stays `available: false`, scene `none`).
* Independent of the look, reusable: `apps/web/lib/marsplay/` `ride.ts` (ride, walk, watch, door, goes round solid buildings), `around.ts` (88 h films), `wall.ts` (88 past films), `types.ts`, `fakeFeed.ts`, `tier.ts`; `config.ts` holds the sites as data (change positions, sizes, the 4 model names and colours there; the eight words are placeholders). Tests: `marsplay.test.ts`.
* Tools: `scripts/marsplay/models.mjs` (Tripo result to app GLB: turn, simplify, webp, cut wheels, paint out a blemish), `scripts/marsplay/assets.py` (textures, sprite atlas, lab pictures and clips).
* Chosen for now: the popcorn-cart Bati, `public/mars/bati-cart.glb` (wheels are separate nodes `wheelFL/FR/RL/RR`) + `bati-awning.glb`. Mounted 2027-01-02: `lib/rider/marsCartMount.ts` (ride form `popcart`): the animal sits in the popcorn, the wheels roll with the road, `fit(rider)` stretches the awning posts to the ears, `look(camera)` each frame takes the awning away when it would hide the animal or the road. QA page: `scripts/marsplay/cart.sh <dir>`.
* Tent look only: `public/mars/theatre.glb`, `props.webp`, `cloth.webp`, `sand.webp`, `sky.webp`, `poster-*`, `clip-*`, `ground.ts` paths and `growth` pieces in `config.ts`.
* Not written yet: the 3D scene, the lab page, the film player, the interior.

## OWNER PICK 2027-01-02: marsR4 "near-future tent city"

Goal painting: `design/concepts/moon/profile-art/mars-marsR4.webp`. Tent direction kept (My Theatre in the centre, 8 oshi theatres in a ring, sphere ground, popcorn cart Bati), polished with pearl panels, bubble windows, floating screens, a small monorail, globe lamps and a pastel city on the horizon. marsR1-R3, marsA1-A6, marsW2 and marsB2 were not chosen.

## RESUMED 2027-01-02: the pick is marsR4, "near-future tent city" (wins over everything above)

* Goal painting: `design/concepts/moon/profile-art/mars-marsR4.webp`. Lab: `/lab/mars` (`components/marsplay/`, logic `lib/marsplay/`), registry closed. Look in one place: `lib/marsplay/theme.ts`; placement: `layout.ts`, `ground.ts`, `rail.ts`, `around.ts`.
* My Theatre (marsT14), 8 oshi theatres (T2-T5 twice, cloth re-coloured in the shader), two monorail trains (marsT15) on a loop OUTSIDE the ring of theatres, 4 floating screens = films of the last 88 h, painted cut-outs (marsC3, C4, C11), city strip (C5), sky (C6), paving (C7), petal ground (C8), inside (C9, a wide picture to drag), bands (C10).
* Build the pictures again: `python3 scripts/marsplay/assets.py`; models: `M3D_TOOLS=<dir> node scripts/marsplay/models.mjs`; offline page: `scripts/marsplay/build.sh <dir>`, pictures: `shots.mjs`.
* The round-planet shader and the one-piece bend come from `components/uranusBalloon/kit.ts` (second user: move to a shared place when a third one comes).

## State of Mars (2027-01-02, after the owner approved the look)

**Layout (owner's rule for every planet):** My Theatre at the centre; 8 oshi theatres in one even ring, radius 32 (`lib/planet/oshiRing.ts`, a test keeps it), half-step offset so that the start lane runs through the south gap. A loop path round My Theatre, a spoke to each theatre, a ring path, a short way to each front. The monorail runs outside the ring, so it is never in front of a theatre. The start is at z 30.

**Outside (as Jupiter, with the shared layer `lib/planet/plaza`):** hold = ride toward the finger, let go = stop. Tap a theatre: the cart rides along the paths to it, the rider goes to the door, the theatre's own curtain closes and opens: inside. Only a tap leads in, never just riding there. Films younger than 88 h hang as small gold frames over the theatre one is near, otherwise over My Theatre. Tap one: the cart rides in front of it and the shared card opens in the same gold frame; about 3 s play, 3 s later the film is kept by itself; a tap keeps at once, a swipe throws it away. A kept film is gone from the air. The maker stands beside the card: tap = visit their Mars. Pouch, map and home are the shared icons; keys and the focus ring work.

**Inside (Mars's own way):** one painted room to drag sideways (My Theatre = marsC9, the oshi theatres = marsC12 with the cloth in the genre's colour and the genre's prop of marsC13). Films hang as framed posters: the first ones in the painted frames near the door, the rest, up to 88, on the curtain wall further left. Tap a poster: the lights go down, the curtain opens, the film plays on the big screen (at most 1 s, a tap skips it, calm mode = a fade). Tap beside the film = the lights go up. でる top left. The rules come from the shared layer (`lib/planet/plaza/`): an oshi theatre holds the shared 88 (`oshi88`), a second tap on the film keeps it, and it has the one 推す heart; in My Theatre the owner gets the shared tools under the film (earlier, pin, back to the Moon with one undo, later), and films that passed 88 h since the last visit come in and are hung on the wall. My Theatre opens at every growth stage.

**Feel (`lib/planet/feel.ts`):** camera up 13, back 15.2, fov 54; `MARS_K` rel 0.66; cruise 5.2. The dash (x 1.35) is only for a tapped film, a cushion and home, so that a tapped theatre keeps the 4.5-6 s. The ground is rounder now, so the monorail sinks only 55 % of its fall (`FALL` in `rail.ts`) and the city is taller: both stay in the start picture.

**Tests:** `lib/marsplay/marsplay.test.ts`, `e2e/mars-plaza.spec.ts` (film, cushion, room, rocket in the real scene).

**Cost:** iPhone start view 31 draws, about 77k triangles (tier mid); with the rebuilt animals (`?animalv3=1`) 33 draws, about 83k.

**Sample data, not real:** all films, titles, names and posters (`fakeFeed.ts`; 8 stills and 8 clips made from our own paintings), other members and their avatars (the shared lab members); keeping, 推す, order and pins are stored on the device only, the number of own films (growth), the small round visitors on the plaza (scenery, not members). The 8 theatre words are the owner's (approved 2027-01-02).

**Needed before members:**
* A try on a real iPhone and iPad (speed, touch, sound). Not done yet.
* Server: posted films with a theatre word, the 88 h window, blocked / deleted members, keep into ブルーナ, limits. Nothing of this exists for the new Mars; `MarsSource` in `types.ts` is the interface to fill.
* Uploading: length and size limits, a still picture per film, one format that plays everywhere. Reporting a film.
* The home and warp wiring, then the registry entry (`mars`: `available: false`, server closed) and the area switch `marsTheatre` (off). The old Mars stays until then.

**Showtime (Mars's way):** a striped cushion stands left of My Theatre's steps and one in front of every oshi theatre (`seatOf`). Tap it: the cart rides there, the rider sits down in the cushion, the lights go down, that theatre's curtain opens and the fresh films (under 88 h) run one after another on one big gold screen, each for its own length. Tap = keep and next, swipe aside = next, swipe down = stand up. Nothing fresh there: the calm line, nobody sits down. A room has the two followers, as on every planet.

**Rocket:** lands where the lane meets the ring path (`ROCKET_SITE`), the animal walks out and is in its cart. It leaves from the nearest free piece of path (`freeSpot`); the destinations open with the planet icon in the HUD. `rocket.landing` is true in the registry; Mars is still no destination for the other planets.

**Waiting for the shared parts** (`JUPITER-REFERENCE.md` 3.0): Moon furniture, explore.

**Known differences from marsR4:** the theatres stand farther apart than in the painting (owner's wish), the camera is lower, the cart's awning is off while riding, 31-33 draws instead of about 25.

