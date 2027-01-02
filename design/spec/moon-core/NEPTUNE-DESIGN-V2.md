# NEPTUNE-DESIGN-V2: 海王星 (games): a dreamy soft-pastel world UNDER THE SEA, My Bubble, eight oshi bubbles, a sea-going Bati

Status: **DESIGN + closed lab skeleton, 2027-01-02. ¥0 spent, nothing connected to production.** Neptune is built behind switches like Venus and Pluto (registry `available: false`, server `closed`, cutover area `neptuneBubble` off and never following the master switch).
Template: `PLUTO-DESIGN-V2.md` and `VENUS-DESIGN-V2.md` (same structure, same 8-stage growth, same 88 h rule, same lab route pattern). Companions: `PLANET-RECIPE-V2.md`, `PLANET-AUDIT-V2.md`, `PAID-ART-PARALLEL.md`.
Replaces for structure the old Neptune notes (client 2026-12-06..08: the maker's game center `NeptuneArcade`, the ショー `NeptuneShow` with the aquarium tunnel and the submarine dive, the "bubble dome" table in `lib/planetTemplate/five.ts`); those stay as the conformance target and the source of the game maker, taste demo (`components/player/GameDemo`) and shared deep-sea art (`public/planets/neptune-show`) until the cutover.
Paths: `W/` = `apps/web/`, `C/` = `apps/core/src/`, `T/` = `packages/core-types/src/`.

## 0. Owner brief (2027-01-02, wins over everything below)
> **Updated (section 26): the floating content is the closed game shell; the game is member-made (section 26). Where this section differs, section 26 wins.**

Neptune is built like Venus / Pluto. **Our world: UNDER THE SEA.** In the MIDDLE of **My Neptune** stands **My Bubble (マイシャボン)**, an enterable soap-bubble house with the member's past works (games) inside. **Around it** float the bubbles of the **oshi (推しのシャボン x8)** and the **games posted in the last 88 hours** by the member themself, friends and oshi (friends and oshi only, no strangers), exactly like the Jupiter / Mercury plaza. **The content is GAMES, many different kinds** (not one type). Ground (= sea floor) is a **small-planet sphere** like every other planet. FIRST to decide: (a) the **My Neptune picture** (world composition) and (b) the **Bati form** (still Bati, shaped for the sea). Style: soft cute pastel storybook (aqua, seafoam, lilac, coral pink, pearl, tiny warm lamp yellow), no glow / bloom, no black outlines, no humans, face-free buildings and bubbles, no text, no emoji. Users are ANIMAL avatars.

## 1. Theme found in the specs (and what it means for Neptune)

| Finding | Source | Consequence |
|---|---|---|
| Kind `game` -> planet neptune, `consumedAt 'later'`, home names today マイシェル / 推しシェル, colour `ruri`, magic ゲーム魔法 | `W/lib/planet/planets.ts`, `T/planets.ts` | names become **マイシャボン / 推しシャボン** when the area opens (string change, open question Q4) |
| Games are small sandboxed HTML games made by the maker (`packages/shared/src/craft.ts`: one srcdoc page, `sandbox="allow-scripts"` only, strict CSP); the digest shows cover + title, then the game plays its **attract demo by itself, silent and untouchable** (`GameDemo.tsx`); tap plays it | `NeptuneShow.tsx`, `neptuneArcade.ts` | the "taste" of a game = cover + title + ~3 s silent demo; keep = second tap; **play** is a separate button that opens the maker's game center |
| Genres of the existing data: `PLANET_GAME_GENRES` = アクション パズル レース リズム シューティング クイズ; styles (tags) = ひとりで みんなで すぐ終わる じっくり レトロ ドット絵 | `packages/shared/src/planetWorks.ts` | the 8 oshi bubbles = 8 **genres** (section 4); retro / pixel / horror / together are **tags** that give a game a small icon, not places |
| Old plan: Neptune "bubble dome" with a retro game hut; 深海の水族館 (aquarium tunnel, cabinets swim like glowing fish) and 潜水艦ダイブ | `five.ts`, `neptuneShow.ts` | kept as Showtime / later explore; the bubble is now the home |
| Mercury (released) is already a **sunlit shallow reef**: sea ground tile, conch My Island, 8 shell islands, **foam wake ON the surface**, **jellyfish** Bati, boat | `PLANETS.mercury`, `components/planet/reef` | Neptune must feel different (section 2) |
| Existing Neptune home art (`design/cast/home-set/neptune-p-*`, `public/ac/*/neptune*`) is the dark bioluminescent look (neon coral, purple glow) | images | **not** our storybook look, not used as style refs (the concept rounds use the Pluto / Venus storybook boards) |

### Oshi model (checked against Pluto / Venus / Jupiter)
Pluto and Venus use **8 genre places** (the words are `oshiWords`), Jupiter's oshi are person-oshi places. **Decision (recommended default): Neptune = 8 GENRE bubbles, like Pluto / Venus / Saturn** (the member's oshi PEOPLE are shown through what they post: their flying games appear in the matching genre bubble's capsule fan and as floating capsules; v1 has no per-person oshi bubble). Reason: the member asked for "many kinds of games", and one uniform rule across the new planets keeps the core simple (`GET /v1/planets/neptune/shelf?genre=`). Person-oshi bubbles are an open question (Q2).

## 2. Look: how Neptune differs from Mercury's reef

| | Mercury (reef) | **Neptune** |
|---|---|---|
| Point of view | ON the water: boat, foam wake, shells on the surface | **IN the water**: you swim low over a sandy sea floor, bubbles rise, sea-snow drifts, the surface is far above |
| Light | bright day, sand-turquoise | **dreamy**: soft turquoise-seafoam above, deeper periwinkle-teal-lilac below (never navy, never black), flat translucent light bands (no glow) |
| Centre | conch house | **soap-bubble house** (pearly, see-through, games and an arcade cabinet inside) |
| Oshi places | shell islands | **small pearly bubbles** on sand clearings, each with a genre hint (race track, jigsaw, notes, star ...) |
| Posts | none on the surface | **pearl capsules** (translucent genre-tinted bubble with a tiny cartridge) drifting slowly |
| Vehicle | jellyfish | a **sea creature Bati** (not a jellyfish; the jelly form is shown on the sheet only for comparison) |
| Motion | skim | **glide** at a low height over the floor with a soft bob; one thumb steers on the floor plane |

Style rules for every image (already in the prompts): storybook gouache, thin plum-brown pencil line, no black, no glow / bloom / neon / bioluminescence, no people, no faces or eyes on buildings or bubbles (windows round or arched, unevenly spaced, never a mirrored pair), no text / numbers / emoji.

## 3. Scene type: OWN scene (like Venus / Pluto)

`components/neptune/*` with pure state in `lib/neptune/*`, mounted at `/neptune` once the area opens, at `/lab/neptune` now. Reasons as Pluto: `MeadowCanvas` is 2,178 lines of per-planet branches; the Neptune play (swim, dock at a bubble, pick a capsule, enter the house) is not a plaza walk. Followers: shared DOM layer (`PlanetFollowers scene 'neptune'`, Bati mode `mount`), Moon furniture the shared mount (`PLANET_SLOTS.neptune` provisional; the Moon piece `furn-neptune` = tiny arcade cabinet), rocket the shared landing.

### 3.1 The ground is a small planet (owner requirement, all planets)
The sea floor and everything on it roll away at the horizon like Jupiter / Saturn / Mercury. **Reuse the shared approach, do not invent one:** `bend()` of `components/meadow/look.ts` patches a material's vertex shader (`y -= uBend * |xz - uFocus|^2`, instancing aware) with the shared uniforms `BEND.uBend` / `BEND.uFocus`; Saturn calls it on every world material (`bendAll`). Neptune: `GLOBE.bend = 0.0035` (`lib/neptune/config.ts`; Mercury / meadow 0.006, Saturn sky 0.0021); the scene sets `BEND.uBend`, each frame `BEND.uFocus` = the camera target, and **restores the previous values on unmount** (the uniforms are module-global). Every Lambert / Basic world material is wrapped with `bend(material, key)` (own program key per material kind); CPU-placed things that are not vertex-shaded meshes (sea-snow and bubble Points, the Bati root, the camera target height) add `bendDrop()` (`lib/neptune/terrain.ts`, tested equal to `bendY`). The sky dome is NOT bent. A unit test pins the formula; the lab reports `bend` in `window.__neptune.state()`. (No `lib/planet/sphereGround.ts` existed on the branch when checked, 2027-01-02; if the Pluto lane adds one, Neptune switches to it: the constants are one line.)

## 4. The world and its scale (proposed frozen numbers, `lib/neptune/config.ts`)

Units = plaza units (the animal is drawn `RIDER_H` 2.2).

| Thing | Proposed | Notes |
|---|---|---|
| Sea floor | sandy plain, soft ripples <= 0.3 high, ONE displaced grid (painted tile later: `neptG1`), kelp and coral mounds instanced | pale cream / aqua sand, lilac-teal shadow in hollows |
| Water / sky | gradient dome (seafoam top, periwinkle-teal below) + fog 40..250 (denser than Pluto: it is water) ; later the painted panel `neptS1` | |
| **My place = the HOLLOW** | round shallow sandy hollow, rim radius **22**, depth **1.6**, flat floor radius **9** | same numbers as Pluto's glade (shared tuning) |
| **My Bubble** | in the exact centre; half-width **3.6**, about **8.5** tall at stage 8, door toward +z at (0, 3.6), dock spot (0, 6.4), tap radius 2.4 | translucent pearly shell (opacity ~0.3, no glow), solid door / stair / shelves / arcade cabinet inside |
| **Plaza of floating games** | friends' / oshi's AND my own games posted < 88 h drift on two rings round the bubble: inner radius **12** (6, height 3.6), outer **17** (8, height 4.8), slow orbit + small bob (`lib/neptune/around.ts`; 14 at tier high / 10 mid / 6 low); mine are 1.3x bigger (later: a small ribbon) | each game = a **pearl capsule** tinted by its genre (the icon per game kind; tags retro / horror / together get a tiny mark later), newest on the inner ring; tap = taste card |
| **Oshi bubbles x8** | hollow rim **9**, floor **4**; a small bubble + coral bench at (0, 3.8); ring of 8 at radius **58**, 45 deg steps, first straight north (-z) | not enterable in v1 |
| Bati (swim) | cruise **5.5 u/s**, turn cap **1.5 rad/s**, brake ~0.6 s, glide height **2.4** + bob 0.18 | tune in the lab, freeze after the owner's iPad pass |
| Dock | rim crossing (hysteresis 1.2) -> the Bati drifts by itself to the dock spot (`approach`, 3.2 u/s, no loading); `およぐ` returns (cooldown 2.2 s so the rim does not re-catch) | |
| Moon furniture | `PLANET_SLOTS.neptune` left of the steps (provisional) | shared mount |

**Eight oshi bubbles = eight game genres (fixed order, `NEPTUNE_GENRES`, equal to `PLANETS.neptune.oshiWords` by test):** アクション (coral `#f2a08f`), パズル (lilac `#a99be0`), レース (aqua `#7fd0d8`), リズム (mint `#9fdcc0`), シューティング (periwinkle `#8fa8e8`), クイズ (gold-cream `#f3d58a`), **ものがたり** (story / adventure, peach `#f0b99a`), **のんびり** (slow simulation, seafoam `#86cdb8`). The first six are `PLANET_GAME_GENRES` of the game maker today; story and simulation are the proposed two more (the maker's genre set would need them, Q1). Retro, horror, pixel-art, together are **tags** (`gameTags` moods) shown as a tiny icon on the capsule / card. Each bubble carries its genre hint inside (race track, jigsaw pieces, notes + shell drum, star bubbles + bubble cannon, bell + lamp, a little boat / lantern story scene, a cafe / fish pen), never a letter.

## 5. My Bubble: the entrance building, the inside (past works), growth
> **Updated (section 26): MY bubble: the door works at every growth stage; the inside shows closed shells (section 26). Where this section differs, section 26 wins.**

**Enterable** (owner rule for every planet): swim to the door (usable from stage 2), the Bati docks, a soft ripple transition, the inside. **Inside:** a round room inside the bubble whose wall is a curved shelf of game cartridges, **8 columns x 11 rows = 88 = the My-plaza cap**, newest lowest near the door (same `archive` slots as Pluto, reuse `lib/pluto/archive.ts` logic as `lib/neptune/archive.ts` when built); a small retro arcade cabinet (plays the last game), a bean-bag, a round porthole to the sea; tap a cartridge = taste card, **play** opens the game center; exit `でる`. The 88 h split comes from the server (`flying` vs `inside`), never computed by the web: my own games < 88 h FLY round the bubble with the friends' ones, games >= 88 h are inside. **Lab status: the inside is NOT built** (door docking shows a "not built" toast); concept sheets `neptI1`, `neptI2`.

**Growth (additive, thresholds 1-3-6-11-20-33-55-88, `GROWTH_PIECES`, drawn by the lab, stills 06-*):** 0 seed bubble on a sand mound; 1 small bubble; 2 door + two steps (enterable); 3 round windows with warm lamps; 4 bigger bubble on a shell base (new silhouette) ; 5 balcony / outside stair; 6 (annex) a second small bubble beside it; 7 lamp posts + ribbons; 8 crown: star lantern + flag. Art: stages 0 / 4 / 8 as Tripo models of the picked bubble, the rest procedural add-ons (sheet `neptX1`). Oshi bubbles do not grow.

## 5b. CHOSEN buildings (owner 2027-01-02, from the sheets neptB2 and neptB1)
**My Bubble = the STACKED BUBBLE TOWER** (neptB2 top-middle): three joined bubble rooms of different sizes, a round wooden door with steps and a lamp at the foot of the biggest room, a spiral stone stair with a brass rail up the right side to the middle room, shelves of cartridges and a little arcade cabinet in every room, a brass finial. **It grows bubble by bubble (additive, thresholds 1-3-6-11-20-33-55-88):** 0 seed bubble on a sand mound; 1 the lower room (a bubble on a shell base); 2 door + two steps (enterable); 3 round windows with warm lamps; 4 the MIDDLE room joins (new silhouette); 5 the spiral stair up to it; 6 the TOP room joins = the whole tower (from here the Tripo model `neptT1` replaces the procedural kit, `GLB_FROM.bubble = 6`); 7 lamp posts + ribbons + pearls; 8 brass finial + flag crown. Room centres / radii are frozen in `ROOMS` (`lib/neptune/config.ts`); the lab draws every stage (stills `14-*`, `15-*`).
**The 8 oshi buildings = 8 genres (fit by meaning), one Tripo model each** (not instanced: 8 different meshes, each about 3k triangles, far ones get the simplified LOD later):

| Genre (oshi word) | Building | Sheet | Job ids (4-view / Tripo) |
|---|---|---|---|
| アクション action | jellyfish house | neptB1 bottom-left | neptZ2a / neptT2a |
| パズル puzzle | scallop shell bubble | neptB1 top-middle | neptZ2b / neptT2b |
| レース race | pearl clam | neptB2 top-left | neptZ2c / neptT2c |
| リズム rhythm | carousel music bubble | neptB2 bottom-middle | neptZ2d / neptT2d |
| シューティング shooting | submarine bubble | neptB1 bottom-right | neptZ2e / neptT2e |
| クイズ quiz | lighthouse bubble | neptB2 top-right | neptZ2f / neptT2f |
| ものがたり story | kelp tree-house | neptB2 bottom-left | neptZ2g / neptT2g |
| のんびり sim | snow-globe aquarium | neptB2 bottom-right | neptZ2h / neptT2h |
Left out: the plain soap bubble, the glass gazebo, the coral cottage. Face-free rule: the prompts break mirrored window pairs (the carousel / submarine portholes are different sizes). **Transparency:** Tripo cannot model see-through glass, so every 4-view sheet is drawn WITHOUT the bubble glass (solid base, door, stairs, rails, lamps, furnishings as open round floor plates); the pearly skins are translucent spheres added in code (`ROOMS` for the tower, one sphere per oshi bubble in `buildOshi`, to be tuned per building on the GLB stills). Loader: `components/neptune/glb.ts` (`loadNeptuneGlb`, `OSHI_BUILDING`, unlit painted material with the shared globe bend, `?glb=0` forces the stand-ins, `?glbyaw=kind:rad` for QA); it resolves null when `public/neptune/<kind>.glb` is missing, so the procedural stand-ins stay. Files expected: `public/neptune/bubble.glb`, `oshi-a.glb` .. `oshi-h.glb`, `whale.glb`.

## 5c. The Tripo models are IN (2027-01-02): `public/neptune/{bubble,oshi-a..h,whale}.glb`
Unpacked from `spent-neptune-model-neptT*.json` (`scripts/profileart/a3d-unpack.mjs` pattern): each ONE textured mesh, about 3k triangles (tower 3.4k, whale 3.9k), 0.5-1.3 MB. **Measured on the turntable** (`scripts/neptuneplay/glbview.tsx`): every model faces +x, so yaw -90 degrees puts the door / the face on +z (`GLB_SPEC`). Heights / spans: tower 10.7 high, each oshi building 6 wide. **Draw plan:** the 8 oshi models share ONE 2048x1024 atlas (4x2 cells of 512 px, drawn as each model loads) and are merged into a NEAR mesh (full detail, within 45 u of the camera focus) and a FAR mesh (each simplified to about 900 triangles): 2 draws for all 8, rebuilt only when the near set changes. The tower is one draw from stage 6 (below it the procedural bubble-by-bubble kit). Pearly skins: translucent spheres per room (tower) and `SKINS` per building (scallop, clam, carousel, lighthouse, kelp, snow-globe; the jellyfish bell and the submarine hull are solid already), first guesses to tune. Whale: yaw and seat work; glasses measured from the front (ex 0.176, ey 0.5, er 0.09) and covering the eyes on the stills (`?view=front&zoom=0.6`). QA switches: `?glb=0` (stand-ins), `?glbyaw=kind:rad`, `?zoom=`, `?view=front`.

## 6. The Bati for the sea: CHOSEN = the round WHALE Bati (owner 2027-01-02, neptV1 top-left)
**Built:** mount form `whale` in `lib/rider` (`neptuneWhaleMount.ts`, `RideForm`, `MOUNT_TUNE.whale`, `GLASSES_TUNE.whale`, registry `ride: 'whale'`; the Pluto penguin mount is the pattern): the Tripo body `public/neptune/whale.glb` (`neptZ3` body-alone 4-view -> `neptT3`) when it exists, a procedural whale stand-in with a waving tail until then (seat sunk into the back, `seatZ -0.05`, glasses mounted by the engine; the lens size `er 0.12 x scale 1.1` is a first guess to be checked at high zoom on the GLB stills). The scene is `components/neptune/whale.ts` (`loadWhaleBati`: whale + rider + glasses, lean into turns). The text below is the decision history (the sheets).

Must stay recognisably Bati: **rose-pink glossy jelly body, curled tuft, big dark round eyes with highlights, rosy cheeks, tiny cat mouth, the round gold-rimmed sunglasses**, the animal seated on its back (3/4 front + side riding views), **one face only** (lesson of Venus `venusH1`: the sheets say "no second face").
Candidate sheets (fox rider, refs `batiOriginal`, `batiJupiter`, `batiGlassesJupiterFront/Q34`, `batiSaturnTrike`, the fox): **V1 whale / sea turtle / manta ray / seahorse** (my recommended shortlist), **V2 jellyfish / octopus / pufferfish-bubblefish / nautilus-shell submarine**, **V3 four whale-family variants** (baby whale, beluga, dolphin-like, narwhal), **V4 fish school carrying a bubble seat / shell submarine / axolotl / bubble-headed goldfish**.
**Recommendation before seeing the art:** the round chubby **whale Bati** (V1 / V3): it is the simplest jelly blob (one merged body, no tentacle rig), the seat is a broad back, it reads "sea" at once, it is not Mercury's jellyfish, and the side fins + tail are procedural flaps. Runner-up: sea turtle (shell-dome saddle). Avoid the jellyfish (Mercury has it), the octopus (eight tentacles need a rig), the fish school (five bodies).
Code: the lab draws a procedural **stand-in Bati** (`components/neptune/bati.ts`: pink jelly blob, belly, fins, tail flukes, tuft, eyes, cheeks, mouth, round glasses; 2 draws, about 2.3k triangles) with the user's animal standing on it. After the pick: a mount form in `lib/rider` (`RideForm` + `MOUNT_TUNE` + `GLASSES_TUNE`, registry `ride` from `null` to the form, Pluto's penguin mount is the pattern: Tripo body alone from a body 4-view `neptZ3` -> `neptT3`, seat node, hand anchors, clip check for all 8 animals), a seated swim pose (legs forward / together, lean into turns <= 8 deg), and tail / fin flaps as rig-free procedural motion. Rider needs: none from the rig lane except the seated pose (exists for vehicles).

## 7. Camera, tap, reduced motion
The plaza follow camera rules (FOV 38, no shake, no FOV push, bank <= 3 deg, about 1.4 s ease), all touch targets in the lower 60 %, controls in thumb reach. Lab camera: 11 up / 22 behind the Bati, 14 % closer at a dock (a cut under reduced motion). Reduced motion (`?calm=1` / OS setting): bubbles and sea-snow keep moving slower without sideways wobble, no bob, no breathing, the camera does not ease.

## 8. Content: games, taste, keep, play
> **Updated (section 26): content = member-made games as closed floating shells; keep is automatic (3 s), あそぶ waits for close, a swipe throws it away; no taste card (section 26). Where this section differs, section 26 wins.**
* **Work shape:** kind `game`; `title` (one line), `genre` (one of the 8 ids, reuse `works.genre`, 0023), `tags` (the maker's `gameTags` moods), a cover (own picture, or the genre cover template + title drawn in code as today, `neptuneArcade.ts` `GAME_COVER_GENRES`), the game bundle = the maker's sandboxed page (`craft.ts`), `players` solo / together.
* **Taste** (tap a capsule, at a bubble's fan or a floating one): cover + title + author + genre for ~3 s; the real taste runs the silent attract demo (`GameDemo`) in the card; **keep = tap the same capsule again** (Saturn / Venus / Pluto rule; doing nothing keeps nothing); **あそぶ** is its own button (opens the game center over the screen, back returns to the sea).
* **Where played:** the game center (`NeptuneArcade`), the inside arcade cabinet, Bluena's shelf (kept games). **Making games:** unchanged (ゲーム魔法 in the Moon furniture flow, post flies from the Moon furniture); the maker is a separate lane.
* **Many kinds:** the fake feed and the tests cover all 8 genres plus tags (retro, pixel, together, horror).

## 8b. The SEASHELL GAME CONSOLE (owner idea 2027-01-02): how a game is played
> **Updated (section 26): the console is not one shared overlay: each floating shell is one game and opens in place (section 26). Where this section differs, section 26 wins.**

A game is played inside a **clamshell game console shaped like a seashell**: the **upper shell is the screen**, the **lower shell is the keyboard / control area** (shell ridges carrying pearl buttons, a starfish or coral D-pad, sea-glass keys). It is the one look for "playing a game" on Neptune (capsule -> taste -> console).
* **Flow:** tap a capsule = taste card (cover + title + ~3 s silent demo) -> the card's **あそぶ** button -> the console **opens** (0.8 s: the lid swings over the hinge and lies flat behind the base; a cut under reduced motion) and the game starts in the upper shell. **とじる** (or Esc) **closes** it the same way and returns to the sea exactly where you docked; **ブルーナ** keeps the game (same keep as the second tap, explicit button here). The console never opens by itself.
* **Where it is:** it is **shown as an overlay** over the sea (the world keeps drifting behind, tinted). In the sea fiction the console is **held / carried by the Bati rider** (tied to the Bati by a ribbon, floating at reading height in front of the animal) or set on the sand at a bubble's bench; the first version is the overlay only, the carried / set-down console is art for sheet `neptK5` and a later P4 item. It is **one shared console model** (Tripo `neptT4` from the picked shell, tint per member colour later).
* **Screen and aspect:** the game runs in the upper shell's screen rectangle (the game maker's frame today is a `sandbox="allow-scripts"` iframe / canvas sized to its box: `craft.ts` `gameDocument` reads `window.innerWidth / innerHeight` and resizes, so ANY aspect works). The screen is about **square** (2.5 x 2.5 of a 3.2 x 3.4 shell) in portrait; the rest of the height is the keys. **Phone portrait (390x844): screen above, keys below** (the shell is seen from straight above, orthographic, fitted to the screen). **iPad / landscape (width > 1.15 x height): the shell turns a quarter, screen left, keys right.** The overlay rectangles (game canvas, touch areas) are laid over the 3D shell by **projecting the screen corners and key centres** (`components/neptune/ShellConsole.tsx`), so no per-device layout tables. Touch targets are at least 46 px and stay in the lower 60 % in portrait.
* **Keys -> game input:** the harness already reads `G.input {left,right,up,down,action,x,y,pressed,tapped}` from **keyboard** (`ArrowLeft|KeyA`, `ArrowRight|KeyD`, `ArrowUp|KeyW`, `ArrowDown|KeyS`, `Space|Enter`) and from **pointer on the canvas** (x, y, pressed, tapped). Mapping: starfish D-pad = arrows; pearl **A** = action (Space / Enter / Z); pearl **B** = action as well until the maker has a second button (X); sea-glass keys = action; a **touch on the screen** = the pointer (games that use x / y / tap keep working). Hardware keyboard (iPad) works at once.
* **Proposal for the maker lane (the iframe has `allow-scripts` only, so it cannot see the host's keys or the host's touch keys):** the host posts `{ obolo:'input', left, right, up, down, action, tapped }` into the frame on every change (`lib/neptune/shellInput.ts` `messageOf`, tested) and the harness adds one listener that sets its own `I.*` from it (checking `e.source === window.parent`). The host also forwards pointer events on the screen area as the frame's own pointer events (the canvas is in the frame, so taps on the screen need no message). Later: `{ obolo:'input', b }` and `{ obolo:'pause' }`. Harness change is additive, no effect on existing games.
* **CHOSEN look (owner 2027-01-02): K2 top-right, the lavender-and-pearl ruffled clam** (wavy pearly lip, big pearl on the upper shell, pale aqua screen, lavender plus D-pad, a diamond of four small pastel buttons, two big pearls; brass hinge barrels). The lab stand-in is in that palette. **4-view job `neptK4` (hold, then `neptT4` hold until approved).** The Tripo model is ONE mesh of the OPEN clam, so it is split in code into lid and base (`lib/neptune/shellSplit.ts`, triangles by centroid against a hinge plane, `SHELL_SPLIT` measured on the GLB stills) and the lid swings about the hinge (`lidAngle`, rest pose = open 110 degrees); screen corners and key centres of the GLB are measured once and set as constants so the DOM game canvas and touch areas keep being projected over it. Until the GLB lands the procedural clam (`shell.ts`) does the same job.
* **Lab status (earlier version, palette now lavender):** built as a ¥0 stand-in. `ShellConsole.tsx` + `shell.ts`: two ridged lathe half-shells (scallop ripples), hinge, pearl A / B, starfish D-pad, four sea-glass keys, a flat screen panel; 3 draws, open / close animation, a **placeholder canvas game** in the upper shell (a little whale collects rising pearls with the arrows / D-pad), touch keys in the lower shell (transparent hit areas projected over the 3D pearls), keyboard, reduced-motion cut; `window.__neptuneShell` for QA; `window.__neptune.openShell()` opens it after a taste. **Not built:** the real iframe (needs the game bundle from the core), closing onto the Bati, the carried / set-down console, sound, the seashell art (concept sheets `neptK1` closed x6, `neptK2` open x6, `neptK3` phone mock, `neptK5` where it sits, gated `neptK4` 4-view then Tripo `neptT4`).

## 9. Friends, oshi, the 88 h rule, followers, showtime, rocket
> **Updated (section 26): 6 shells round MY bubble, 3 round each oshi building, an oshi building has a smaller room with one 推す heart (section 26). Where this section differs, section 26 wins.**
* **Who appears:** the member's **own** games flying (< 88 h) and **friends' / oshi's** games flying, via the shared `GET /v1/me/around?planet=neptune` + the shared flying-work query (audit P1-5). **No strangers** (uniform rule). They appear as floating capsules round My Bubble (14 / 10 / 6 by tier), as capsules in the genre bubble's fan (<= 8, newest first), and (later, optional) as small Bati crowd gliding round the hollow (baked / instanced animal on a Bati, <= 8; not a new friend kit).
* **Followers:** Bluena floats over the shoulder, Bati is the vehicle (`mount` mode). **Showtime:** the existing deep-sea aquarium tunnel is the natural background (`'deep'`), plus a bubble-pod seat; ~8 s per game, demo playing, hands-free. **Rocket:** `destination 'never'` until landing + slot are done; landing = splashdown in front of the door (`neptL1` is the mood image; blocked on the Jupiter-only `LANDING_AT` like Venus / Pluto). **Explore (later):** submarine dive (exists as the old ショー), gate off.

## 10. Server, flag, migrations (design only; nothing in `apps/core` or `packages/` changed)

| Need | Design | Where | Migration |
|---|---|---|---|
| planet gate | `NEPTUNE_ENABLED` (default false), `FLAGGED_PLANETS` += `neptune`, `openPlanetsOf`; every Neptune route answers `PLANET_NOT_OPEN` while off; registry `server 'closed' -> 'flagged'` | `C/config.ts`, `C/planets/open.ts`, `T/planets.ts` | none |
| kind `game` rules | `kindRules.game`: bundle = one sandboxed HTML page (`maxBytes` decided with the maker, text / html only, served in the `sandbox="allow-scripts"` frame with the strict CSP, never same-origin), optional cover image, `maxPlaySeconds` of the demo; the core validates, never executes | `T/planets.ts`, `C/works/create.ts` (`MAIN_MEDIA.game`) | none |
| genre | reuse `works.genre` (0023): ids `action puzzle race rhythm shooting quiz story sim`, words = `PLANETS.neptune.oshiWords`; new `T/neptuneGenres.ts`, a test keeps web / planet config / core equal; `PATCH /v1/works/:id/genre` via the shared `genreIdsOf(kind)` (Venus, Pluto) | `T`, `C/works/create.ts` | none |
| tags | `works.tags` (exists) carries the moods (retro, pixel, horror, together) | existing | none |
| title / one line | `workTextOf(kind)` shared with Venus / Pluto | `T`, `C/works/mapping.ts` | none |
| place shelf feed | `GET /v1/planets/neptune/shelf?genre=<id>&limit=8`: that genre among friends + oshi with a game flying (< 88 h), newest first, on the shared flying query; item `{ workId, genre, tags, title, author { userId, displayName, avatarSpec }, postedAt, cover? }` | `C/neptune/feed.ts` | none |
| around | shared `/v1/me/around` with `mine` flag on my own flying games | existing | none |
| keep | `POST /v1/bluena/collect` (kind `game`); explicit second tap | existing | none |
| play count / moderation | optional `work_plays` counter and a report / hold flow for games (they run code) | `C/reports` | **0028_neptune_games.sql only if a counter or a moderation column is wanted**; otherwise Neptune needs no migration |

**Release list:** the next free number is **0028** (0025 is the last on the branch; Venus proposes 0026, Pluto 0027; 0022 is still contested for avatar proposals). Tests to write with it: kindRules + genre equality, routes closed, the 87:59 / 88:00 boundary through the shared query, bundle size limit, shelf feed friends / oshi only. Web: swap `fakeSource` for a `coreSource` (same `NeptuneSource`, `lib/neptune/types.ts`).

## 11. Legal and safety points (before any opening; the Venus L-V list and Pluto section 11 are the model)
1. **Games are code from members:** only in the sandboxed frame (`allow-scripts` only, strict CSP, no network, no storage of the host), size / time limits, a report + hold path, a kill switch per work; terms say the member owns or may use everything in the game.
2. **Copyright / trademark:** no uploaded third-party game assets, music or characters; "retro" tags must not reuse real titles or logos; covers are procedural or the member's own drawing; no real console logos in the art (the prompts forbid logos and text).
3. **Minors and sensitive content:** horror / violent shooting tags need a word filter + report hold; sensitive genres visible to friends only if a strangers lane is ever added (age tiers deferred, owner D11).
4. **Personal data:** games may collect nothing (no network from the frame); names in titles follow the report flow; purge on account deletion (`purgeUser`).
5. **Motion safety:** demos and capsules obey reduced motion; no flashing (a game's attract demo is cut if it flashes more than 3 times a second: checklist item for the maker).
6. **No generated-art claims** in UI strings; procedural covers and the member's own art.

## 12. Performance budgets (target <= 36 draws / <= 60k triangles; ceiling 45 / 80k; planned ~25 draws / ~54k)

| Part | Draws | Tris |
|---|---|---|
| sea floor (displaced grid, 9 hollows) | 1 | 25k at step 3 (tier 3 / 3.6 / 4.6) |
| sky dome | 1 | 0.7k |
| kelp, coral (2 instanced) | 2 | 2-4k |
| My Bubble (inner + shell) + growth add-ons | 2-3 | 3-8k |
| 8 oshi bubbles (ONE merged inner + ONE merged shell; later one GLB base instanced x4 hosts, tint) | 2-3 | 6k (GLB bases ~3k each, LOD 1k beyond 40 u) |
| Moon furniture at the bubble | 1 | 0.7k |
| Bati + animal | 3 | 2.3k (stand-in) / ~4k (GLB) + 12k animal |
| floating game capsules (2 instanced) | 2 | 1-2k |
| bubbles + sea-snow (2 Points) | 2 | 0 |
| FX | 1-2 | 1k |

**Measured in the lab (software GL, iPhone 390x844 dsf 3, stage 8, tier mid, whale Bati + rider (the rider is most of the draws), tower of 3 rooms): 31 draws, 60.3k triangles (whale + rider 18.0k).** Earlier (before the whale mount): tier low no rider 14 draws / 33.6k; high no rider 74.8k with the old 2.4 grid step, raised to 3. The GLBs (9 buildings x ~3k) will add about 27k and remove the stand-ins; the draw count stays near 35 (ceiling 45): if it passes, merge the 8 oshi models into one geometry with a shared atlas. Real-device frame time NOT measured. Quality tier = shared `lib/perf/qualityTier.ts`, Neptune knobs `lib/neptune/tier.ts` (bubbles / sea-snow / kelp / coral / capsules / ground step).

## 13. Procedural (¥0) vs image (¥) vs Tripo (¥)
| Piece | Class |
|---|---|
| hollows, sea floor, kelp, coral, bubbles, sea-snow, Bati stand-in, growth add-ons, capsules, fan / card, shelf logic | procedural / code, ¥0 (built in the lab) |
| concept images (section 15) | image, about ¥8.6 each |
| ground tile, path tile, water panel | image (3 jobs), then the free tiling script (`saturn-tile.mjs`) |
| My Bubble hero, ONE oshi bubble base (x8 with tint), the sea Bati body | Tripo about ¥46.5 each, only after the owner picks and the 4-views are split + committed |
Estimate (cap now **¥800**): concept images 13 (done, about ¥135) + shell K1-K5 about ¥35 + 4-views 10 (Z1, Z2a-h, Z3) about ¥90 + Tripo 11 (T1, T2a-h, T3 whale, T4 shell) = about ¥512 => about ¥770 all in; re-rolls come out of the remainder or the owner raises the cap.

## 14. Phases
| Phase | Content | Effort | Needs |
|---|---|---|---|
| **P0** | this design; image rounds R1-R4; the owner picks (a) world composition, (b) Bati form, My Bubble look, oshi bubble look | S + owner (~¥112 for R1-R3) | owner picks |
| **P1** | registry + area (**done**); `NEPTUNE_ENABLED`, `kindRules.game`, genre ids, shelf feed (core tests); migration number decided (0028 or none) | M | audit P1-5 |
| **P2** | world shell in the lab (**built as stand-ins, with the globe**); replace stand-ins by the chosen designs; the Bati mount in `lib/rider` | L | rig lane: seated swim pose |
| **P3** | bubble places: fan, taste with `GameDemo`, second-tap keep, play button, real source behind the flag; the 3D interior | L | P1 server |
| **P4** | growth 8 stages in the chosen look, Moon furniture slot, followers on screen, rocket splashdown, showtime, rooms | L | audit P1-3, P1-4, P1-6, P2-2 |
| **P5** | Tripo models after the pick, frame, conformance run, iPad check, release prep (still closed) | M + owner | owner iPad |

## 15. Paid art: the prepared concept rounds (NOTHING spent; `approved: true` in the jobs file means "the coordinator may dispatch", cap ¥600, per run ¥150)
File `scripts/profileart/neptune-jobs.json`, script `scripts/profileart/neptune.mjs` (copy of Pluto's; task `neptune` is known to `make.mjs`, `par-plan.mjs` and `profileart-par.yml`, which also sparse-checks-out `design/concepts/neptune`), ledger `design/concepts/moon/profile-art/spent-neptune.json`, refs `scripts/profileart/neptune-refs/`. Dry run: `TASK=neptune DRY=1 ANIMALS=<ids> node scripts/profileart/make.mjs <out>` (done: 25 ids, est ¥252.9 with gated). Output: `design/concepts/moon/profile-art/neptune-<id>.webp`. Images est ¥8.6 (**MAX_YEN >= 12 per image**). Dispatch: `gh workflow run profileart-par.yml --ref claude/solar-system-home-planets-ew766y -f task=neptune -f ids=<list> -f max_yen=<n> -f dry=0`.

| Run | Ids | max_yen | What |
|---|---|---|---|
| **R1 world** | neptW1 neptW2 neptW3 neptW4 neptW5 | 60 | W1 landscape A seabed plaza; W2 landscape B open water on kelp tethers; W3 phone portrait A; W4 phone portrait B (low angle); W5 four composition thumbnails (plaza ring / coral atoll / spiral column / sea-glass globe) |
| **R2 Bati** | neptV1 neptV2 neptV3 neptV4 | 48 | four sheets x 4 sea Batis (section 6) |
| **R3 bubbles** | neptB1 neptB2 neptO1 neptO2 | 48 | B1 My Bubble x6 (soap bubble house, shell bubble, glass dome, jellyfish-bell house, coral cottage in a bubble, submarine bubble); B2 six more ideas; O1 eight genre bubbles; O2 one oshi base in four shapes + a fan of capsules at a bench |
| R4 ground / sky / posts | neptG1 neptG2 neptS1 neptP1 | 48 | sea-floor tile, path tile, water panel, eight floating game-post objects |
| R5 later | neptI1 neptI2 neptX1 neptL1 | 48 | interiors x2, growth strip 0-8, rocket splashdown |
| **RK seashell console** | neptK1 neptK2 neptK3 neptK5 | 52 | K1 six CLOSED shells (scallop, conch-clam, pearl oyster, cowrie, nautilus, cockle); K2 the same OPEN (screen + ridge keyboard); K3 phone-portrait play mock; K5 where it sits (on the sand / with the Bati) |
| gated (`hold`) | neptZ1 (bubble 4-view), neptZ2 (oshi base 4-view), neptZ3 (Bati body 4-view), neptK4 (shell 4-view), then Tripo neptT1 / T2 / T3 / T4 (one per dispatch) | 12 / 50 | edit the prompt to the picked design; split `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/neptune-<id>.webp scripts/profileart/neptune-refs/views/<bubble|oshi|bati> grid2 front,side,back,top`, commit the views, then Tripo |
Recommended first dispatch: R1 + R2 + R3 at once (13 images, about ¥112).

## 16. Registry, areas, status (built, closed)
`W/lib/planet/registry.ts` `neptune`: `available false`, `scene 'neptune'` (`SceneType` gained it), `server 'closed'`, `coreProvider false`, `entry { route '/neptune', area 'neptuneBubble' }`, `sky null`, `rocket never`, `furnitureSlot 'provisional'` (`PLANET_SLOTS.neptune`), `followers dom/neptune` (`FollowerScene`, `SCENE_BATI` gained `neptune`), `ride null` (form not picked), `glReport true`. `newWorldAreas.neptuneBubble` (default off, never follows the master; flip condition written) + its row in the test table; registry test: neptune is never a rocket destination. `PLANETS.neptune.oshiWords` added (8 genre words; test equality with `NEPTUNE_GENRES`). Conformance: the hard `reg.*` items pass; soft WARN `plat.landing / departure / furniture / cutover` until built.

## 17. Build status (2027-01-02): a closed ¥0 lab skeleton with stand-ins
| Piece | State | Where |
|---|---|---|
| pure logic: frozen numbers, terrain + sites, swim state machine (swim -> approach -> dock / door -> leave + cooldown), sea-snow / rising bubbles, floating-capsule placement (own + friends), fake feed (8 genres + tags), tier | done, **13 unit tests** | `W/lib/neptune/*` |
| scene: sandy floor with 9 hollows ON A GLOBE (shared bend), water gradient dome + fog, kelp / coral, rising bubbles, sea-snow, **My Bubble** (translucent, door, shelves, arcade cabinet, grows 0..8 by `?stage=`), **8 oshi bubbles** (one merged mesh + shells), floating capsules (2 instanced), Bati stand-in with the animal on it, capsule fan + taste card + second-tap keep at a bubble | done (procedural, closed) | `W/components/neptune/*` |
| lab route | done | `/lab/neptune` (`?animal= &color= &look= &manual=1 &stage=0..8 &start=swim|dock|door &calm=1 &tier=low|mid|high &norider=1 &own=N &empty=1`) |
| QA harness | done | `scripts/neptuneplay/{build.sh,entry.tsx,shots.mjs}`, `window.__neptune` (step, state, stats, go, tp, enter, leave, stage, tapGame, door) |
| stills | iPhone 390x844 dsf 3 (swim, approach, door, dock + taste + kept, growth 0 / 2 / 5), 360x780 calm low, iPad 820x1180 | `/tmp/claude-0/neptune-media1/` |
**Not done (next):** the real looks (image rounds); the chosen Bati form + its mount; the 3D interior; the Bati face seen from the front (stand-in shows its back from the follow camera); capsule icons per tag; the demo in the taste card; the core (flag, kind rules, genres, shelf feed); followers seen on screen; Moon furniture mount; rocket splashdown; Showtime; painted ground / sky tiles; real-device frame time.

## 18. Defaults decided (stand unless the owner says otherwise)
1. Content = games of many kinds; the 8 oshi bubbles = 8 genres (section 4), tags are icons, not places.
2. Own works fly < 88 h round My Bubble too (marked bigger / ribbon); friends + oshi only, no strangers.
3. Keep = tap the same capsule again; play = its own button; nothing is kept by doing nothing.
4. Centre = soap-bubble house My Bubble (variant picked from `neptB1` / `neptB2`); composition picked from `neptW1..W5`.
5. Vehicle = sea-creature Bati, default recommendation the round whale Bati; never a jellyfish (Mercury).
6. Oshi bubbles are not enterable in v1 (bench + capsule fan).
7. Neptune stays closed until the legal list (section 11) is reviewed; adults first.

## Open questions (recommended answers in brackets)
Q1 Are story (ものがたり) and slow simulation (のんびり) the right 7th / 8th genres, or should one be レトロ? [keep as written; retro stays a tag; the maker gets the two extra genre ids]. Q2 Person-oshi bubbles instead of / next to genre bubbles? [genre bubbles for v1, consistent with Pluto / Venus]. Q3 Bati form? [whale, decide after R2]. Q4 Rename home strings to マイシャボン / 推しシャボン now? [yes at opening, same commit as the area flip]. Q5 Game bundle size / demo length limits? [decide with the maker lane; proposal 256 KB page, 3 s demo]. Q6 Is a strangers lane ever wanted for games? [no].

## 19. Painted world pass (2027-01-02, media6/7)
- **Ground / paths / water / posts (all painted, ¥0 code or sheet cut-outs):** `ground.webp` calmed tile; the **paths are a code-made tile** (`pathTexture()` in `world.ts`): pale sand with faint ripples, edged by pebbles/shells in pearl, pink, lilac, seafoam, soft transparent outer edge (the painted `path.webp` looked like brown dirt and is unused); `water.webp` = sheet S2 on a 1500-high cylinder wall, mirrored repeat 2.4 (reef band lands at the far ground edge); `posts.webp` = the 8 game objects **cut out** (background keyed by blue dominance, holes filled, bottom strip cleared), shader window radius .56→.46.
- **Dressing:** D2 atlas `dress.webp` (5x2 cut-outs) as ~400 crossed alpha cards (mid tier; 200 low, 620 high), ONE draw, graded to pastel in the shader (desaturate, red→coral pink, green→seafoam, lift). Dense along paths and the start lane, round the tower, round AND behind each oshi building (dock view), big cards framing the lower corners of the start view.
- **Props from Tripo:** `coral.glb` (neptT5, mounds, ~1200 tris simplified, cards/28 instances) and `lamp.glb` (neptT6, ~1800 tris, cards/50 instances, half of them in a row down the start lane), each ONE instanced draw.
- **Tower** 12.8 high (was 10.7), `BUBBLE` halfW 4.7, door z 4.3, doorStand z 7.2; START z 31; whale mount length 1.15, sink .03 so the whole rider shows.
- **Inside of My Bubble:** the painting `inside.webp` (neptI1) as a drag-scroll panorama with tap areas: door = exit, arcade cabinet = shell console on the newest work, shelf = strip of past works (painted game-object chips, newest first). The past works are also shown ON the painted shelf as covers in an 8x4 grid (`PSHELF` in `NeptuneInterior.tsx`, percent of the picture; newest lowest-left, filling upwards). **Pending job `neptI1b`**: the repaint without the fox and with EMPTY regular cells; once it lands, copy it to `public/neptune/inside.webp` and tune `PSHELF` (x, y, w, h) to the grid. The 3D stand-in room stays behind `?inside3d=1`.

## 20. Density pass (media10)
- **Reef ring:** `public/neptune/reef.webp` (the S2 reef band with a soft top) on an open cylinder r 100, h 46 round the focus (`reefRing()`), foot follows the globe drop; the horizon is a reef, not a blue wall.
- **Lane:** free only within 4.4 u of the centre line; both sides filled in layers (small near the tower, big soft corals at the camera) plus 12 big foreground corals in the lower corners. Dress atlas cells fade at their borders. Cards 300 / 620 / 900 (low / mid / high).
- **Oshi:** ring radius 26 (was 30), model span 9.2, LOD_NEAR 32; coral mounds 5 and lamps 4 on mid. Mid-tier start view 74k triangles (limit 75k).

## 21. STATE OF NEPTUNE (2027-01-02) — honest list
**Closed area, lab only** (`/lab/neptune`, registry entry closed). Nothing here is reachable by members.

**What works (all in the lab, on a fake data source):**
- The scene: painted sea with the reef ring, sphere-bent sand floor, pebble-edged lane and paths, layered reef planting, My Bubble tower (Tripo), 8 oshi buildings (Tripo), coral mounds and lamps (Tripo), whale Bati ride with the player's animal on it, 88 h floating game capsules (covers by game id), dock at an oshi building with a fan of 8 covers, door into My Bubble.
- Inside My Bubble: the painted room (neptI1b) with a shelf of 32 cells (30 usable) holding past works as cartridges, the arcade cabinet, door; cabinet / cartridge opens the shell console; list strip of past works.
- The shell console (Tripo clam, lid opens, touch keys over the painted pearls, painted sea behind).
- Quality tiers; the mid tier start view is about 72k triangles.

**Sample data (nothing real):** `lib/neptune/fakeFeed.ts` makes the games: 3 made-up titles per genre (24 in total), fake authors (6 names), tags; `own=N` gives N fake past works; every dock shows 8 fake games of its genre. There is no server call, no posting, no 88 h clock from real data, no friends / oshi graph, no Keep (`keep` only writes to a local array), no reports / moderation.

**How many real playable mini games exist: ZERO at the time of writing this section (see section 22: four real games now, one per genre for action / puzzle / race / rhythm).** Every cover, in every place, opens the SAME placeholder drawn in `ShellConsole.tsx`: a pink jelly whale that collects rising pearls (arrows / touch pad, score counter). It is one 40-line canvas demo, not a game that belongs to any cover; the titles and genres are labels only. The owner's belief that the shell console plays the games is not true yet: the console is the screen, the keys and the input contract (`left right up down action`); the games behind it do not exist.

**Needed before members can use it:**
1. The game side: the game maker's sandbox (each posted game as a sandboxed iframe / worker fed by the console input `{obolo:'input',...}` postMessage), a game format and limits, and at least a few real games (or the maker) so covers lead somewhere.
2. Server: post a game, list own past works (up to 88 on the shelf), a flying-work query for the last 88 h (own + friends / oshi, no strangers; the same query as the other planets), Keep, report / hold rules.
3. Real covers: a cover picture per game (now 8 painted game-object cut-outs chosen by id).
4. Release wiring: registry open flag, rocket destination, followers, furniture slot, growth stages (8 stages 1-3-6-11-20-33-55-88) for My Bubble, sound, texts in the app's language pack.
5. Performance and device pass: iPhone / iPad real devices (lab numbers are from a software renderer), the tris budget 75k, memory.
6. Open visual items: dock views are good but the far left / right can still be sparse on some sites; the oshi buildings are simplified at distance (jellyfish house keeps 2400 triangles).

## 22. Real games behind the console (2027-01-02, round 1: four of eight)
> **Updated (section 26): the 8 built-in games are lab sample posts and template candidates, not the planet's fixed games (section 26). Where this section differs, section 26 wins.**
- **Where:** `apps/web/lib/neptune/games/`. One common interface `MiniGame` (`init(seed) / update(dt, ctl) / draw(ctx) / score() / done() / extra() / sounds()`, `types.ts`) in a LOGICAL screen of 240 x 120 units (the console's screen is a small wide rounded rectangle, about 190 x 95 css px on an iPhone in portrait); `runner.ts` owns what every game shares: the start card, the clock (each round at most 90 to 120 s; the race and the rhythm song take about a minute), the end card (score, best, retry), key-edge detection, the scaling, the sound queue, and one local best score per genre (`localStorage` in try / catch, nothing else is stored; no network). The console calls `update` only while it is open, so closing it pauses a game.
- **Input:** the D-pad, the four small buttons and the two pearls all arrive as left / right / up / down / a / b; direct touch on the screen arrives as a pointer in logical units (tap, drag, swipe).
- **Sounds:** only the app's own effects (`playSfx`: pop, bubble, jump, chime, thump, tick, chip, snap, poyo, whoosh). Nothing new.
- **The four:** action あわジャンプ (bubble jump: steer left / right or drag; pearl, pink-popping and spring bubbles; every gap within one hop by test); puzzle しんじゅならべ (8 x 5 pearl match-3: cursor + A, or tap / swipe; chains; dead boards reshuffle); race かめさんレース (turtle lane race: up / down or tap a lane, A or tap your own lane for a dash; rocks, pearls, three rubber-banded rivals; about a minute); rhythm あわのリズム (shells on three rows to the ring; 100 beats at 100 BPM; perfect / good / miss; the beat is thump + tick from the app's own sounds).
- **Mapping until member-made games exist:** every cover, whatever its fake title, plays the real game of its genre (`REAL_GAMES` in `games/index.ts`). The four other genres (shooting, quiz, story, cosy) still fall back to the old pearl placeholder and are the next build; `realGameCount()` is 4.
- **Tests:** rules per game (`*.test.ts`, 47 tests) plus autopilots (`bots.ts`) that play a whole round of each game to show it can be played and that a round is neither impossible nor endless; the same autopilots drive the lab's QA pictures and video (`?auto=1`).
- **Known limit:** on a phone in portrait the screen is small. Text is 9 to 16 logical units (about 7 to 12 px). A "play big" mode (the screen enlarged over the keys while playing) would be the cure; not built.

## 23. Sandbox for member-made games: options (design only, NO code; a security design must come first)
Member-made games are code written by one member and run on another member's device. Nothing of it may be built until one of these is chosen and reviewed.
1. **Sandboxed iframe, no network (the existing game maker's way):** `sandbox="allow-scripts"` only (no same-origin), a `srcdoc` document, a strict CSP (`default-src 'none'; script-src 'unsafe-inline'; img-src data:`), input sent in by `postMessage` (`messageOf` in `shellInput.ts`), the game draws to its own canvas; the host enforces a frame-time watchdog (kill after a long stall), a size limit, and no access to cookies, storage or the parent. Fast to ship, and already the lab's assumed shape; weakness: a hostile game can still burn CPU and can draw anything in its frame, so review and reporting are needed.
2. **Interpreted data games:** members never write code; they fill a fixed template (for example a quiz, a rhythm chart, a story tree, a tank layout) that the app's own runners (like the ones above) play. Safest and always in the app's style; weakness: only the shapes we build.
3. **Worker + OffscreenCanvas or a tiny VM:** the game runs in a dedicated worker with no DOM, or in a small JS interpreter with a capped instruction budget, and can only call a small drawing / input API. Strongest isolation and predictable cost; weakness: more to build and test, and the game maker's existing games would have to be ported.
Recommendation: ship option 2 first (safe, on-brand, and it makes real games exist), keep option 1 behind a review queue for the game maker's existing works, and study option 3 only if option 1's review load becomes too high. Each option needs: a size / time budget, a report-and-hide path, no network, no storage beyond a local best, and a kill switch.

## 24. Layout rule applied (owner rule for all planets)
The oshi ring is now `oshiRingAt` (lib/planet/oshiRing.ts): 8 places, 45 degrees, ONE radius 38 (2.97 x the 12.8 high tower), half-step offset, the south a gap; `isEvenOshiRing(OSHI_SITES)` is in the test. Oshi building span back to 7.8. Start z 42 (just outside the ring, in the gap); the reef backdrop ring is r 135 / h 62 round the focus. The start view is filled by reef and planting, not by buildings. `?view=top` (QA) shows all eight from above (`media13/top.jpg`).

## 25. Games round 2 (2027-01-02): play big, the other four, art plumbing
- **Play big:** while a game is open the clam camera zooms (about 1.75 x on an iPhone in portrait, measured once at normal size from the screen + key rectangles: the screen about 330 css px wide, the keys below, every hit area at least 44 px); out again on close. In-game text is 9 or more logical units (12 px or more at that zoom); the score and time sit inside the rounded screen corners.
- **The other four (all with rules tests and autopilot tests):** shooting あわうち (gentle bubble shooting; friends bounce bubbles, nothing is lost), quiz うみのクイズ (10 of 16 checked sea facts, 3 or 2 short answers, 8 s each, nothing is lost on a wrong answer), story ものがたり (a tale with three kind endings, about 4 to 6 choices, a page can be answered after 0.7 s; a round is about 40 to 70 s, shorter than the others), cosy のんびり (feed and decorate a little tank; at most 6 decorations, 6 food pieces with a refill).
- **All eight genres now map to a real game** (`REAL_GAMES`, `realGameCount() = 8`). The member's own animal (`avatarThumb`, bust framing) is the hero in action (rider), race (on the player's turtle), shooting (the shooter) and story.
- **Art plumbing (`games/art.ts`, `games/fx.ts`):** every draw call asks for a painted sprite by name and falls back to its own simple shape; atlases `public/neptune/games/a.*` (neptQ1: bub-pearl, bub-pink, bub-spring, pop, turtle0-3, rock, pearl, star, flag, shell-pink / lilac / aqua, ring) and `b.*` (neptQ2: jelly0-3, fish0-3, deco-coral / kelp / house / chest, food, book, badge, lantern) are cut by `scripts/profileart/neptune-sprites.mjs`. The puzzle pearls are five different SHAPES (pearl, diamond, triangle, rounded square, star) as well as colours. Juice: squash / stretch, bursts, stars, soft score numbers.
- **Still open:** the painted sprites (jobs neptQ1, neptQ2, neptQ3 wait to be run), the backdrop neptQ3 is not wired yet, the swim of all eight games as one video, 30 fps on a real phone.

## 26. Correction of the shell concept (supersedes sections 0, 5, 8, 8b, 9, 22 where they differ)

- **The floating content is the game shell.** A closed lavender ruffled clam (Tripo console GLB, lid shut 95° about the hinge, inside-facing triangles removed, ~1500 tris, instanced, tinted by genre; own works warm pearl and larger) drifts round MY bubble (works < 88 h) and round an oshi building when docked. One shell = one member-made game. No shared console overlay, no capsules with cartridges, no card row or fan.
- **Flow:** tap a shell (screen-projection pick, 54 px) -> it comes to the front, opens on its hinge, the screen shows title, maker and a silent demo -> あそぶ starts the game in the same shell with its keys -> とじる shuts it and it drifts back.
- **Member-made games** run through the game maker: `gameDocument` in a sandboxed iframe (`allow-scripts` only, strict CSP), `demoDocument` for the demo. Keys reach the iframe through a small input bridge appended inside the srcdoc (`lib/neptune/gameBridge.ts`, postMessage -> KeyboardEvent). No change in packages/shared or apps/api. If the harness ever needs an additive listener there, it is proposed to the owner first.
- **The 8 built-in games** (lib/neptune/games) are lab sample posts and template candidates only, never the planet's fixed games.
- **Door:** MY bubble's door works at every growth stage (`hasDoor` is always true). Tap MY bubble to ride to the door, tap it again (docked) to go in. Tapping water while docked leaves. No ゆったり, バブルへ, およぐ or はいる buttons.
- **Inside:** own painted room with closed shells on the shelf (8 columns, swipe to page, up to 88), でる top left; oshi buildings have a smaller room of the same kind with one 推す heart (88 from `lib/oshi/gallery.ts` `bestAndRotating` in the real source; `oshiPast` in the lab feed). No list button.
- `lib/neptune/work.ts` is a pure data module (`ShellWork`, tints) that any room engine can reuse.

- **Update 2027-01-02 (round 3):** about 6 shells drift round MY bubble (rings r 10.5 / 15.5, never in front of the door), 3 round each oshi building (r 9.5). They are 4.6 u wide, always turned to the viewer and tilted 0.85 rad so the lid is seen from above (the best side: hinge up, pearl down); the front view looked like an egg. Shelf thumbnails are rendered from the same best side, upright.
- **Keep is automatic (owner, as on Jupiter):** tap opens the shell, 3 s later the game is kept in ブルーナ by itself; あそぶ makes the count wait and the game is kept when the shell closes; a horizontal swipe before あそぶ throws it away. No ブルーナ button. Done with the shared `usePlazaCard` (lib/planet/plaza): NeptunePlay calls `card.open(game)` when the shell opens, `card.hold('content', true)` on あそぶ (`ShellConsole` `onPlay`), `card.leave()` on close, `card.swipe` on a swipe; `PlazaHud` gives pouch, ちず and おうち.
- **Oshi room** uses neptR1 (`public/neptune/inside-oshi.webp`, shelf 7 x 3, `OSHI_GRID`), softly tinted by genre. A prop per genre at the right wall is not built (needs a picture).

## 27. STATE (handover) — 2027-01-02, closed lab `/lab/neptune`

**What it is.** Neptune = games. Members make games; the games posted within 88 h FLOAT as closed lavender clams (the game shells) round MY bubble (about 6) and round each oshi building (3); older ones stand inside the buildings. One shell = one member-made game. Tap a shell: it comes near, opens on its hinge, the screen shows title, maker and a silent demo; あそぶ plays it in the same shell with its keys; とじる shuts it. Closed area, no server, fake feed (`lib/neptune/fakeFeed.ts`).

**Code map** (all in `apps/web`): `lib/neptune/` (config, swim/ride, around = where shells hang, games/ = 8 built-in sample games + Runner/Fx/Art/bots, gameBridge = key bridge into the game maker's sandboxed iframe, work.ts = pure data of one shell, fakeFeed) and `components/neptune/` (NeptunePlay = scene and all taps, world.ts = the sea, ShellConsole = the opened shell, NeptuneInterior = the painted inside rooms, NeptuneShow = Showtime, closedShell* = the 3D clam and its thumbnails, NeptuneLab = page with visit/arrival). QA harness: `scripts/neptuneplay/` (build.sh, shots.mjs, closedview.tsx).

**Shared layer in use** (lib/planet/plaza, components/planet/plaza): `usePlazaPlanet`, `usePlazaCard` (automatic keep: 3 s after the shell opens, or when it closes after あそぶ; swipe before あそぶ throws it away), `PlazaHud` (pouch, ちず, おうち glide), `Heart` (`usePushed('neptune')`), `usePlazaVisit` + `PlazaVisitLayer` + maker button on the shell, `useSeats`/`useShow`/`PlazaShow` (sit by tapping the rider at an oshi bench or at My Bubble's door), `createPlazaRocket` (landing, `?rocketarrive=1`; registry `rocket.landing: true`), `PlanetFollowers`.

**Rules that hold.** MY place in the middle, exactly 8 oshi places in one even ring (`oshiRingAt`), no card row, no shared list, MY door works at every growth stage, shelf of up to 88 by swiping along it (7 x 3 cells in the oshi room `OSHI_GRID`, 8 x 4 in MY room `PSHELF`), one 推す heart per oshi room, a way out (でる) always visible. Each oshi building has a small painted round door with steps on its My-Bubble side (world.ts `oshiDoors`); a docked camera looks from that door side.

**Art in the build:** Tripo buildings/whale/clam (`public/neptune/*.glb`), painted inside rooms (`inside.webp`, `inside-oshi.webp` = neptR1), game sprites/backdrop (`games/{a,b}.webp/json`, `bg.webp`). Jobs prepared in `scripts/profileart/neptune-jobs.json`; the genre-prop sheet is `neptQ4` (one prop per genre for the oshi room's right wall, not yet in code). `neptP1` is an older concept sheet (games in clams/bubbles, bottle, jellyfish): good material for the small painted charm over the shells.

**Open / not built:** genre props in the oshi room (waits for neptQ4), the charm redraw, explore mode (step 5 of the shared plan), real server source (the real `NeptuneSource` must read the 88 of an oshi place with `lib/oshi/gallery.ts` `bestAndRotating`, no strangers), member-made game harness listener in packages/shared (proposal only, owner first), the closed shell's `neptune` registry entry stays unavailable. The lab's fake feed is the only data.

**How to check:** `tsc`, `vitest run lib/neptune lib/planet/registry`, build the lab with `scripts/neptuneplay/build.sh`, shoot with `shots.mjs` (390 x 844 first). Triangles at mid tier about 73k (budget 75k); re-measure after any world change (`stats` in the lab API).
