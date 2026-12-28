# Animal hair / wigs in 3D ("kazari" slot) - free vs paid comparison

Owner decision: step away from human hair, make CUTE HAIR FOR THE 8 ANIMALS (3D animals, `apps/web/public/animal3d`). Related: `ANIMAL-HAIR-EXPERIMENT.md` (2D rough test), `PROFILE-3D.md` (animals). Human assets untouched.
Sheets: `design/spec/moon-core/animal-hair-3d/` (iPhone portrait 390x844 first). Code: `apps/web/lib/animal3d-hair/*` (not wired into the app), harness `scripts/profileart/ah-harness`, `ah-shots.mjs`, `ah-sheets.mjs`, pipeline `scripts/profileart/ah/*`, assets `apps/web/public/animal3d-hair/*`.

## Verdict (cuteness)
- **Painted-sheet hair on the 3D animals (P1 hull / P3 hybrid): GOOD.** Cat bob, fluffy bob, twin tails, ponytail, odango, wavy, side tail all read as cute kemonomimi characters; felt/yarn strands, ears in front of the hair, sunglasses and omega mouth never covered. Clearly better than the human 3D hair at the same size (`vs-human3d.jpg`), and it matches the animal family (soft warm outline, felt grain, pastel colours).
- **Free procedural shells: BAD as shipped quality (PROMISING only for odango / ahoge tuft).** Round forms are right, but they read as helmets / hats: no strand structure, hard visor rims, flat colour (`free-procedural-cat.jpg`). Not worth mass-producing.
- **Tripo head-with-hair (P2): not usable as an accessory** (see below). Quality of the raw model is the highest, but it is a re-sculpted whole character, and hair extraction failed.
- **Recommendation: method P1 (3-view painted hair sheet on the animal's own bald render -> visual hull -> atlas projection), built once per style on the CAT, then RETARGETED to every animal by head-ellipsoid normalisation.** Optional P3 (procedural shell + painted atlas) where a hull is torn.

## What was built
1. `lib/animal3d-hair/`: `fit.ts` per-animal head fit (ellipsoid c/r, eye line, brow, ear roots; cat, rabbit, dog, hamster measured with a debug ellipsoid overlay), `geom.ts` + `styles.ts` + `material.ts` (free procedural felt shells: 8 styles bowl/fluffy/twin/pony/odango/wavy/sweep/tuft, one draw each), `palette.ts` (10 soft hair colours: cocoa, chestnut, honey, milk, ink, sakura, coral, lilac, sky, mint; shadow = darker warmer hue, never black), `hullHair.ts` (P1 hull + P3 hybrid + retarget `from`).
2. Bald animal 3-view sheets rendered from the 3D models (orthographic, same layout constants as the human sheet): `design/concepts/moon/profile-art/h3d-{cat,rabbit}sheet.webp`.
3. Hair sheets (gpt-image-2.5 edit of the bald sheet, hair in flat chestnut so it can be keyed and recoloured): cat x bob, fluffy, twin, pony, wavy, sweep, bun; rabbit x bob, twin, pony (`h3d-ah-<animal>-<style>.webp`, jobs in `scripts/profileart/h3d-jobs.json`, generator `ah/ah_jobs_gen.mjs`).
4. Pipeline `ah/ah_pipeline.sh <animal> <style>`: `ah_masks.py` (hue key + bald-sheet subtraction, glasses lenses removed) -> `ah_hull.py` (visual hull, head subtracted, front clip against ghost slabs) -> meshopt simplify 2200 tris -> `ah_atlas.py` (1024 atlas, R = luminance, G = mask) -> `apps/web/public/animal3d-hair/<animal>-<style>.{json,png}`. Runtime: atlas projected front/back/side on the hull, alpha cut by the painted mask, recoloured by the 3-stop palette, felt grain, thin warm outline, contact shadow.
5. Retarget: a hull made on animal A is worn by animal B by mapping `c_B + (p - c_A) * r_B / r_A` (projection coordinates keep the sheet registration). Works on rabbit, dog (after fixing the dog ellipsoid: head is taller than first measured), hamster; cat is the best master (rabbit hulls on the dog tear around the glasses).

## Free vs paid, same style (cat bob) - `methods-cat-bob.jpg`
| method | what | yen / style | look | problems |
|---|---|---|---|---|
| free procedural shell | felt shell on the head ellipsoid | 0 | helmet / hat, flat | no strands, hard rims |
| **P1 painted hull** | sheet -> visual hull -> atlas | **8.6 (one sheet)** | cute, strands, side locks, closed back | small slivers / holes in 3/4 (white fur shows), faint horizontal band on twin / pony / wavy, tails of twin / pony carved loosely |
| P3 hybrid | procedural shell + painted atlas | 8.6 (shares the sheet) | cleanest silhouette, no holes in bob | shell shape must match the painting (fails for tails; loses the face-framing locks) |
| P2 Tripo | 3-view sheet -> Tripo v3.1 -> extract hair by colour | 46.5 + sheet 8.6 | raw model beautiful (`p2-tripo-raw.jpg`) | hair is fused with the re-sculpted body; colour extraction gives torn fragments (`p2-extract-fail.jpg`); would need geometric subtraction + registration; 5x the price |

## Yen
h3d ledger before: 148.30. Raised `totalCapYen` to 298.30 (h3d.mjs ceiling 150 -> 400, owner approved hair cap ~400). Spent in this experiment: 10 hair sheets x ~8.6 = 86.2, Tripo 46.5 = **132.7 new**; ledger **280.97 of 298.30** (17.33 left). All runs: dry run first, explicit ids, approved flag, run caps. (Bald sheets and everything else were free: local renders.)

## Data model sketch (accessory slot "kazari")
- Avatar spec gets `kazari?: { item: HairItemId; colour: HairColourId }` (null = none); items are catalogue entries, hair colour is independent of the fur (member colour) colour.
- `HairItemId = "<style>"` (bob, fluffy, twin, pony, bun, wavy, sweep, ...); asset = `animal3d-hair/<master>-<style>.{bin,png}` + per-animal fit entry `{ c, r, lift? }` (`fit.ts`); `master` = cat. Per-animal override hull only when the retarget tears (e.g. rabbit-bob).
- Recolour: uniform triple (shade / base / light) from the palette; 10 colours + more cost nothing (shader).
- Ears: always in front (the hair is a shell below the ear roots; ear cones pass through). Sunglasses / mouth: bangs end above the brow (`fit.brow`); dog needs the corrected head fit.
- 2D: list thumbnails / profile avatars are 2D today: the 2D rough route (`ANIMAL-HAIR-EXPERIMENT.md`) is lower quality than these 3D renders; simplest is to render the 3D animal+hair to a 2D sprite (turn renders already exist in the pipeline) for list thumbnails; until then hair is 3D-only.
## Round 2 (owner: option A approved; HUMAN avatar scrapped) - quality fix, 13 styles, 8 animals, lab
Evidence: `design/spec/moon-core/animal-hair-3d/r2-*` (iPhone portrait first). Code: `apps/web/lib/animal3d-hair/{hullHair,kazari,fit,palette}.ts`, lab `/lab/animalhair` (`apps/web/components/animal3d/AnimalHairLab.tsx`, uses `loadAnimal3d` + `createKazari`), pipeline `scripts/profileart/ah/*` (`ah_masks.py`, `ah_hull.py`, `ah_atlas.py`, `ah_pipeline.sh`, gates `ah_gates.py` (asset) + `ah_qa.py` (render)), render tools `scripts/profileart/ah_passes.mjs`, `ah_phone.mjs`, `ah_turn.mjs`.

### Root causes of the stray bits (owner: fur / hair slivers between hair and face)
| # | symptom | root cause | fix (all free) |
|---|---|---|---|
| 1 | white slivers / holes in the 3/4 views, loose bits at the hairline | the shader cut the alpha with a BLEND of the front and side mask (`a.z*front + a.x*side`): at oblique normals one mask says "no hair" and the blend drops below the cut -> holes in geometry that exists | `m = max(front, side)` (the hull is already the intersection of the masks, the cut only trims the rim) |
| 2 | thin sticks / strand fragments floating at the cheek | the bald sheet's glasses arm / whiskers / fringe survive the colour key in the masks (thin, but connected to the hair); the voxel carve keeps them | mask opening (disk r=3 px), 3D opening (2 iterations) + closing, components < 4 % of the biggest dropped, simplified-mesh pieces < 3 % dropped, surface-nets smoothing sigma 1.3 |
| 3 | faint horizontal band / flat steps on twin, pony, wavy; blocky afro | (a) the side tile had a rectangular "head silhouette" block OR-ed into its mask and the hull a square slab (`abs(x)<0.95R` box) -> hard straight edges at head-bottom height; (b) the visual hull of a round shape is a boxy tri-cylinder | (a) side block off (`AH_SIDEHEAD=1` restores it), slab limited to a 12 % skin round the head ellipsoid; (b) per-row ellipse roundness prior `AH_ROUND=1` (afro only) |
| 4 | loose / ragged / clipped tails | carve grid was +-0.34 around x = 0 (cat head is at x = -0.05: wide tails clipped); tails ragged from the same sticks as 2 | grid centred on the head (+-0.40), the cleanup of 2 |
| 5 | lost pink ties, hole at the tail root | the brown key drops the pink ball, `fill_holes` cannot close an opening to the outside | tie key (pink, bright, compact, touching hair, not pink on the bald sheet) is added to the hair mask; 3D tie spheres from back x side views (`ties` in the json), shader paints them with the palette `tie` colour inside the sphere, atlas B = tie mask |
| 6 | tunnels / waist at the ears | the painted hair is cut round the ears (ear = not hair) -> vertical tunnels through the hull | masks are closed over the ear roots (`AH_EARS`), the ears come out in front by geometry; per-wearer runtime ear hole exists (`uEarScale`, default 0 = off: a hole bigger than the ear showed fur) |
| 7 | small unconnected hair fragments | hull components below the threshold, ahoge needs a lower threshold | `AH_KEEP`, `AH_PIECE` (ahoge: 0.001 / 0) |

### Gates added
- `ah_gates.py <asset.json> <atlas.png> [maskdir]` (hard): <= 2200 tris, 1024x1024 RGB atlas, json < 150 KB, mesh pieces (<= 4, none < 3 % of the biggest), attach (every piece reaches the head), ears `crownQ` 1.04..1.30, atlas coverage in all three tiles, no mask component < 400 px. All 16 baked assets pass.
- `ah_qa.py <dir>` (render gates on 5 views: front, 3/4 L, 3/4 R, side, back; passes rendered by `ah_passes.mjs`: hair-only, animal-only, flat-green visibility pass, normal): **sliver** = fur patch in a channel narrower than 8 px between hair and hair / hair and background (ear-root zones and whiskers ignored), > 110 px per view fails; **frag** = loose visible hair bits of 20..150 px (pieces cut by the frame ignored); **hole** = enclosed pin holes 8..300 px; **covers** = hair over the sunglasses lenses (> 2 % of the dark lens pixels). The mouth is covered never (bangs end above the brow). Overlay images mark slivers red, fragments blue, holes yellow.
- The gates are strict on purpose (1 px ~ 0.9 mm in the close-up); they are a regression meter, not a ship / no-ship switch: the visual sheets decide.

### Spend (h3d ledger, cap raised 298.30 -> 360.00 by the owner approval; script ceiling 400)
Dry runs (free) then paid runs through the dispatch-only workflow, `max_yen` = estimate, `approved: true`, explicit ids: batch 1 `ah-cat-short, afro, braids, hime` = **¥34.49** (4 x ~8.62); batch 2 `ah-cat-ahoge, sidebraid` = **¥17.25**. Ledger **¥332.71 of ¥360** (¥27.29 left = 3 re-rolls). No sheet had to be re-rolled for the old 10 styles (all fixed in the pipeline).

### Styles (13) and per-animal fit
Cat master: bob, fluffy, short (boyish), ahoge, twin, pony, sweep (side tail), bun (odango), braids (twin braids), sidebraid, wavy, hime (long bangs, straight), afro (puff). Retarget `c_B + (p - c_A) * r_B / r_A`; (round 3: the rabbit-own hulls were deleted, see Round 3).
Head fit table (`fit.ts`, measured on the glb slices + the ellipsoid overlay): cat, rabbit, dog, hamster (unchanged) and new **sheep** c(0, .82, .01) r(.17, .165, .17) (the ellipsoid covers the wool dome; wig sits on the wool, horns come through), **wolf** c(0, .79, .03) r(.17, .16, .15), **deer** c(0, .775, .02) r(.175, .13, .16) (small antler nubs poke through the hair), **koala** c(0, .795, .02) r(.235, .14, .16) (big ears stay outside). Per-(animal, style) tuning hook: `KAZARI_TUNE[animal][style] = { grow, lift }` (none needed so far). Allowed styles: all 13 for cat / rabbit / dog / hamster; wolf without bun, sheep without twin / bun / afro, deer without bun / afro; koala without twin / pony / sweep / bun / afro (tails and buns collide with the big ears).

### Results (render gates, 5 views per cell: front, 3/4 L, 3/4 R, side, back; passing views / 5)
| animal | bob | fluffy | short | ahoge | twin | pony | sweep | bun | braids | sidebraid | wavy | hime | afro |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cat | 5/5 | 4/5 | 5/5 | 5/5 | 3/5 | 4/5 | 3/5 | 1/5 | 2/5 | 4/5 | 2/5 | 3/5 | 3/5 |
| deer | 4/5 | 3/5 | 5/5 | 4/5 | 4/5 | 3/5 | 3/5 | 2/5 | 3/5 | 2/5 | 1/5 | 3/5 | 4/5 |
| dog | 3/5 | 2/5 | 4/5 | 2/5 | 2/5 | 3/5 | 2/5 | 2/5 | 2/5 | 3/5 | 1/5 | 3/5 | 3/5 |
| hamster | 3/5 | 2/5 | 4/5 | 5/5 | 2/5 | 2/5 | 3/5 | 2/5 | 2/5 | 3/5 | 1/5 | 3/5 | 2/5 |
| koala | 4/5 | 4/5 | 5/5 | 3/5 | 4/5 | 2/5 | 4/5 | 2/5 | 4/5 | 3/5 | 1/5 | 3/5 | 2/5 |
| rabbit | 4/5 | 5/5 | 5/5 | 5/5 | 4/5 | 4/5 | 3/5 | 3/5 | 4/5 | 3/5 | 2/5 | 3/5 | 3/5 |
| sheep | 4/5 | 2/5 | 5/5 | 3/5 | 0/5 | 3/5 | 3/5 | 1/5 | 2/5 | 4/5 | 3/5 | 4/5 | 1/5 |
| wolf | 4/5 | 4/5 | 2/5 | 3/5 | 4/5 | 2/5 | 3/5 | 0/5 | 2/5 | 3/5 | 2/5 | 3/5 | 3/5 |

Before / after on the 7 old cat styles (35 views, same gates, old harness + old assets vs new): failing views **29 -> 13**, sliver px **4999 -> 1649**, views with loose bits **16 -> 8**, views with pin holes **21 -> 8**; hair over the sunglasses 0. Sheets: `r2-before-after-cat-3q.jpg` (top = before, bottom = after, iPhone portrait 390x844 @2x), `r2-before-after-cat-side.jpg`, `r2-phone-<animal>.jpg` (all 13 styles x front + 3/4, 8 animals), `r2-closeups-<animal>.jpg` (5 views, overlays: red sliver, blue fragment, yellow hole), `r2-turn-cat-bob-hime-sidebraid.mp4`, `r2-qa-table.{md,json}`. Read them with `git show origin/claude/solar-system-home-planets-ew766y:design/spec/moon-core/animal-hair-3d/<file>`.

### Remaining weaknesses (honest)
- Not clean yet: 3/4 views still show small white slivers next to the cheek locks and at the crown near the ears in bun / braids / wavy / pony (table: bun 1-3/5, wavy 1-3/5). The faint horizontal band on twin / pony tails in the SIDE view is reduced but not gone (it is partly painted into the sheets: the sheen band is projected). 
- Koala: usable only as flat caps (bob / fluffy / short / ahoge / hime / braids); the huge ears are partly covered. Dog / hamster pass the gates least (ears at the sides + low head).
- Pony / sweep ties stay hair coloured (the pink ball is not detected on those sheets); afro is rounded but still helmet-like; ahoge is a thick stub.
- Retarget is by ellipsoid only: no per-(animal, style) tuning has been needed in the QA images, but wolf bun (0/5) and sheep twin (0/5) fail the gates and are therefore not offered (`KAZARI_ALLOWED`).

### Budgets (report)
Per hair: 1 draw, 2200 tris, one 1024 atlas (60 KB json, ~170 KB png). Whole avatar animal + hair: 2 draws, ~13k tris (animal 7.7k..10.6k + 2.2k), textures 7 (animal 6 + hair 1) - within the animal3d budgets.

### Data model (no core change now)
`kazari?: { item: KazariStyleId; colour: HairColourId } | null` on the avatar spec (items are catalogue ids = style ids; hair colour independent from the member colour; 16 palette colours: cocoa chestnut honey milk ink sakura coral lilac sky mint peach wine silver lemon teal plum). Hats etc. later use the same slot with other item ids. 2D thumbnails: render the 3D animal + kazari once to a transparent sprite (turn renders exist in `ah_phone.mjs` / `ah_turn.mjs`), cache by `animal|colour|look|item|hairColour|yaw`; until then hair is 3D-only.

### Mass production notes
1 cat sheet ~ ¥8.6; each style needs: sheet (¥8.6) -> `ah_pipeline.sh cat <style>` (3 s) -> `ah_gates.py` -> `ah_qa.py` on the 8 animals (render only, free). Style specific switches: round puffs `AH_ROUND=1`, thin parts (ahoge) `AH_OPEN=1 AH_OPEN3=1 AH_KEEP=0.001 AH_PIECE=0`. Colours cost nothing. Expect ~15 % re-rolls. Known weak spots: pink ties of pony / sweep are not detected (stay hair coloured), afro hull is a rounded but still "helmet" like shape, braids ends hang in front of the robe (clipped by the front ghost slab for animals with a shorter neck), ahoge is a thick stub at 2200 tris.

## Budgets
Per hair: 1 draw call, <= 2200 tris (hull simplify target; 1.2k verts), one 1024x1024 opaque RGB atlas (~170 KB PNG, can be 512 / KTX2), json ~60 KB (quantise to a binary ~15 KB). Animal itself: ~11k tris, 1 draw. Total head+hair 2 draws. Shader: one extra ShaderMaterial, no extra lights.
## Mass production plan
- Per style: **1 cat sheet = ~¥8.6**, retarget to all 8 animals (check each: sheep wool/horns and koala big ears need their own fit and a look; deer antlers conflict with crown hair). Expect ~20% re-rolls: ~¥10.5 per style. 12 styles ~ ¥130; 20 styles ~ ¥210.
- Per-animal verification costs only render time; add a per-animal override hull (another sheet, ¥8.6) only for tearing cases.
- Pipeline fixes still worth doing first: ghost-slab / hairline band, 3/4 slivers (inflate hull 3%, close alpha), tie colour accent (twin tails' pink ties are lost by the brown key), male / short styles for the animal set, 8-animal fit table (sheep, wolf, deer, koala missing).
## Weaknesses / decisions needed
1. Approve P1+retarget as THE method (and stop free procedural shells; keep odango / tuft as optional free extras)?
2. Which styles first (12 proposed: bowl, fluffy, twin, pony, bun, wavy, sweep + short/boyish, afro puff, braids, bangs-long, ahoge)? Male-leaning short styles need sheets (~¥8.6 each).
3. Sheep / koala / deer: separate fit + possibly hair under horns / big ears (later).
4. 2D thumbnails: accept 3D-only first or render sprites.
5. Remaining ledger ¥17: left unspent (one reroll).

## Round 3 (owner: spend the rest of the ledger on real fixes, koala list, delete rabbit hulls, sane gate thresholds, one more free polish pass) - evidence `r3-*`
All numbers: 8 animals x 13 styles x 5 views (yaw 0, 40, -40, 90, 180; close-up 520x520 passes), same `ah_qa.py` gates as round 2. "Before" = the round 2 assets re-measured on exactly these views (the round 2 table above used other yaws, so the numbers differ a little); "after" = the assets shipped now. Read evidence with `git show origin/claude/solar-system-home-planets-ew766y:design/spec/moon-core/animal-hair-3d/<file>` (iPhone portrait 390x844 first).

### What changed (all free unless noted)
| # | change | where | effect |
|---|---|---|---|
| 1 | **atlas alpha dilation** (`AH_DIL=8` tile px): the hull is the shape, the painted mask only trims its (one voxel generous) rim; the alpha cut used to land INSIDE the hull rim and left white fur slivers / pin holes at the hairline and cheek locks. The luminance was already bled outwards (no white fringe / premultiplied-alpha problem) | `ah/ah_atlas.py` | biggest single win: sliver px 17806 -> 5256, pin-hole views 99 -> 24 (bun 704 -> 240 px on the cat, wavy 411 -> 172) |
| 2 | **pony / sweep tie colour**: the ties were detected only when pink + >= 15 px balls (opening r 7) + ring of hair > 45 %. Now opening r 4, ties may sit lower (< 400 rows), and a tie seen only from the back (pale / hidden in the side view) gets its z from the hull surface under it (`hull.tieb`). Pony: two pink ties at the ponytail root; sweep: the low side tie (the sweep tie is small: ~ 16 px) | `ah_masks.py`, `ah_hull.py` | ties now recolour with the palette `tie` colour on pony / sweep (twin as before). Braids ties (chest height) are still not detected |
| 3 | **dog: hair clears the sunglasses**: the retarget put the bangs 2-3 cm too low (21 views over all animals, almost all of them dog, had hair over the lenses, up to 18 % of the lens pixels). `FIT.dog.hairLift = 0.025` (model units) applied in `hullGeometry` when a hull is retargeted | `fit.ts`, `hullHair.ts` | hair-over-lens views 21 -> 1 over all animals; dog 31 -> 58 passing views (of 65, strict) |
| 4 | **koala** reduced allowed list: bob, fluffy, short, hime (the flat-cap styles braids / ahoge / wavy / sidebraid dropped) | `kazari.ts` | owner decision (2) |
| 5 | **rabbit-own hulls deleted** (rabbit-bob / twin / pony, 6 files): the cat retarget is equal or better on the same 15 views (own hulls: 9 pass, 345 sliver px; cat hulls round 2: 10 pass, 185 px; cat hulls now: 11 pass, 281 px) | `public/animal3d-hair`, `KAZARI_OWN_HULLS = []` | one less asset set to maintain. Sources (`h3d-ah-rabbit-*.webp`) stay in `profile-art` |
| 6 | **3 re-rolls (¥25.93)**: `ahoge2` (bold curly ahoge, a thick loop one third of the head height instead of the thin curl that became a stub), `braids2` (fat chunky plaits), `afro2` (lumpy cloud outline, a dozen big bumps). Baked as `cat-ahoge` and `cat-braids` (they replace the old ones: ahoge 33 -> 35 and braids 35 -> 36 passing views of 40 (8 animals x 5 views, loose gate), and look better); **afro2 was NOT adopted** (equal gates, 37 vs 35 of 40, busier, hides the ears more; the helmet look of the old afro is much reduced by the dilation anyway). Sheets stay in `profile-art` | `h3d-ah-cat-{afro2,ahoge2,braids2}.webp` | pipeline: `ah_pipeline.sh cat ahoge2 cat-ahoge` (3rd arg = output id) |
| 7 | rejected / not needed (tested or judged by the renders): polygon offset / depth bias (no z-fighting seen once the rim is closed), per-style under-layer shell (the dilation already closes the cheek gaps), shader edge fade (no visible benefit), hamster head-fit refinement (hamster went 36 -> 50 passing views (of 65, strict) without it), side-view band re-weighting (band is painted into the sheets, left as is) | - | listed so nobody repeats them |
Framing fix of the sheets (`ah_r3sheets.mjs`): one rule for all 8 animals (camera distance 16.1 x head radius x, centred 0.17 below the head centre, fov 22): koala is no longer cropped, cat / rabbit match the others.

### Render-gate thresholds (explicit, justified by renders: `r3-threshold-calibration.jpg`)
1 px of the 520 px close-ups ~ 1 css px of the iPhone 390x844 framing (2 physical px at dsf 2, ~ 0.16 mm on the phone). The calibration sheet shows real patches of 28 / 35 / 100 / 126 / 181 px at 2x: patches under ~ 60 px are specks nobody sees, ~ 100-150 px are thin slits you only find when you look for them, 180 px is a clearly visible white sliver.
| gate | round 2 (strict, `QA_STRICT=1`) | round 3 (default) | note |
|---|---|---|---|
| sliver (fur channel < 9 px between hair / hair or hair / background) | total <= 110 px per view | **total <= 300 px and biggest single patch <= 150 px** | patches under 25 px are never counted |
| loose hair bit (frag) | any piece of 20..150 px fails | **pieces of 45..150 px fail** (a speck under ~ 7x7 css px is not noticeable) | still a HARD fail (disconnected pieces) |
| pin holes | total > 80 px | **total > 120 px** | still a HARD fail (holes) |
| hair over sunglasses / mouth | > 2 % of the dark pixels | unchanged (HARD fail) | |
The table is shown for both (`r3-qa-table-*-strict` = the old numbers, `-loose` = the new gate).

### Gate numbers before / after (passing views of 5; strict = the round 2 thresholds)
Before (round 2 assets), strict:
| animal | bob | fluffy | short | ahoge | twin | pony | sweep | bun | braids | sidebraid | wavy | hime | afro |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cat | 4/5 | 4/5 | 5/5 | 4/5 | 3/5 | 3/5 | 3/5 | 1/5 | 2/5 | 4/5 | 2/5 | 3/5 | 2/5 |
| deer | 5/5 | 4/5 | 5/5 | 5/5 | 4/5 | 4/5 | 2/5 | 2/5 | 4/5 | 2/5 | 1/5 | 3/5 | 4/5 |
| dog | 3/5 | 3/5 | 3/5 | 2/5 | 3/5 | 3/5 | 1/5 | 2/5 | 2/5 | 2/5 | 1/5 | 3/5 | 3/5 |
| hamster | 3/5 | 2/5 | 4/5 | 5/5 | 2/5 | 2/5 | 4/5 | 2/5 | 3/5 | 2/5 | 1/5 | 3/5 | 3/5 |
| koala | 4/5 | 4/5 | 4/5 | 3/5 | 4/5 | 2/5 | 4/5 | 3/5 | 3/5 | 3/5 | 1/5 | 3/5 | 2/5 |
| rabbit | 4/5 | 4/5 | 5/5 | 5/5 | 2/5 | 4/5 | 3/5 | 3/5 | 4/5 | 3/5 | 2/5 | 3/5 | 3/5 |
| sheep | 4/5 | 3/5 | 4/5 | 3/5 | 0/5 | 2/5 | 3/5 | 1/5 | 2/5 | 4/5 | 2/5 | 3/5 | 1/5 |
| wolf | 5/5 | 5/5 | 3/5 | 4/5 | 4/5 | 2/5 | 3/5 | 0/5 | 2/5 | 3/5 | 2/5 | 3/5 | 2/5 |

After (shipped assets), strict (same gate as before):
| animal | bob | fluffy | short | ahoge | twin | pony | sweep | bun | braids | sidebraid | wavy | hime | afro |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| cat | 5/5 | 5/5 | 5/5 | 5/5 | 4/5 | 4/5 | 5/5 | 3/5 | 5/5 | 4/5 | 4/5 | 3/5 | 4/5 |
| deer | 5/5 | 4/5 | 5/5 | 5/5 | 5/5 | 4/5 | 4/5 | 2/5 | 5/5 | 5/5 | 3/5 | 5/5 | 5/5 |
| dog | 5/5 | 5/5 | 5/5 | 3/5 | 5/5 | 5/5 | 5/5 | 3/5 | 5/5 | 3/5 | 4/5 | 5/5 | 5/5 |
| hamster | 4/5 | 2/5 | 4/5 | 4/5 | 3/5 | 4/5 | 5/5 | 4/5 | 4/5 | 5/5 | 4/5 | 3/5 | 4/5 |
| koala | 4/5 | 4/5 | 3/5 | 4/5 | 4/5 | 4/5 | 4/5 | 4/5 | 3/5 | 4/5 | 4/5 | 5/5 | 4/5 |
| rabbit | 5/5 | 4/5 | 5/5 | 5/5 | 3/5 | 3/5 | 5/5 | 5/5 | 5/5 | 5/5 | 5/5 | 4/5 | 5/5 |
| sheep | 4/5 | 4/5 | 4/5 | 3/5 | 3/5 | 4/5 | 4/5 | 5/5 | 4/5 | 4/5 | 4/5 | 3/5 | 4/5 |
| wolf | 5/5 | 5/5 | 4/5 | 5/5 | 5/5 | 4/5 | 3/5 | 3/5 | 4/5 | 4/5 | 5/5 | 5/5 | 5/5 |

After, new (loose) gate: `r3-qa-table-after-loose.md` (cat / deer / dog / hamster / rabbit / wolf 4-5/5 everywhere; the lowest cells: dog bun 3, deer bun 3, wolf bun 3, sheep twin 3).
| total over 8 animals x 13 styles x 5 views = 520 views | before | after |
|---|---|---|
| failing views, strict gate | 213 | **82** |
| failing views, new loose gate | 146 | **39** |
| sliver px (sum, same measure) | 17806 | **5256** |
| views with loose bits (strict >= 20 px / loose >= 45 px) | 118 / 63 | **58 / 25** |
| views with pin holes | 99 | **24** |
| views with hair over the sunglasses | 21 | **1** |
Sheets: `r3-00-iphone-hero.jpg` (8 animals, iPhone portrait 390x844 @ dsf 3, native), `r3-phone-<animal>.jpg` (allowed styles x front / 3-4, dsf 3), `r3-views-<animal>.jpg` (styles x front / 3-4 / side / back), `r3-before-after.jpg` (top = round 2, bottom = now: dog, cat bun, hamster wavy, cat braids, rabbit pony, sheep wavy, cat sweep), `r3-closeups-{cat,dog,hamster,koala}.jpg` (the 4 worst styles, gate overlays: red sliver, blue loose bit, yellow hole), `r3-colours-cat-{pony,sweep}.jpg` + `r3-colours-dog-bob.jpg` (16 colours, tie colours visible), `r3-turn-{cat:twin,bun,braids | dog:bob,pony,sidebraid | hamster:hime,wavy,sweep}.mp4` (turn videos, 3 styles on 3 animals), `r3-threshold-calibration.jpg`, lab UI at 390x844: `r3-lab-1-cat-bob.jpg`, `r3-lab-3-beanie-set.jpg`, `r3-lab-5-dog-beret.jpg`.

### Lab page check
`/lab/animalhair` was only bundled / tsc-checked before. Now: `AnimalHairLab` bundled with esbuild + React, served locally, driven by Playwright (Chromium, SwiftShader software GL) at 390x844 dsf 2: cat bob -> ニット帽 (under) -> セット -> ベレー帽 + かぶせる -> dog -> cap off: all rendered, 0 page errors, 0 console errors, 2 draw calls / 13.2k tris on the final state. (A full `next dev` was not run: this sandbox has no installed `next` and ~ 4 GB of disk.) tsc strict on the lab + kazari passes. New picker row `かぶりもの+かみ` (cap kind, mode, cap colour); the hair texture is now disposed when the hair is swapped.

### Spend (h3d ledger; cap raised 360 -> 420 by the owner, script ceiling 450)
Round 3 re-rolls: `ah-cat-afro2` 8.64 + `ah-cat-ahoge2` 8.65 + `ah-cat-braids2` 8.64 = **¥25.93** (dry run first, explicit ids, `approved: true`, run cap ¥26, estYen 8.6). Ledger after: ¥358.64. (Note: the coordinator's later ask was to keep this to ~¥10; the run had already been dispatched.) Round 4 below: ¥51.88 -> ledger **¥410.52 of ¥420 (¥9.48 left = one more sheet)**.

### Remaining weaknesses (honest)
- Bun is still the weakest style (dog / deer / wolf 3/5 loose); hamster fluffy 2/5 strict; sheep twin 3/5 (not offered); the tiny slivers in the 3/4 views are now rare and small but not zero (5256 px over 520 views).
- Ahoge on dog 3/5 strict (thin loop vs the dog's ears), braids / sidebraid on koala 3/5.
- Afro is still a smooth shape (round prior) rather than a bumpy cloud (afro2 not adopted).
- Braids ties and any non-pink accessory are not detected (hair coloured).
- The retarget is still by ellipsoid + the dog lift; no per-style tuning.

## Round 4: cap + hair SETS (owner idea: hair always comes with a head covering, hair emerges from under its edge) - evidence `r4-*`
Question: does it get closer to "perfect" than hair alone, and is it better to put the cap ON the existing hair (V1) or to paint hair that emerges from under the cap (V2)? Both made at production quality with image generation (the procedural cap was dropped as a comparison on the owner's request; the existing procedural `cap()` shell in `styles.ts` is the plumbing test for ear holes / anchors).
### What was made (¥51.88, 6 sheets on the cat base, `profile-art/h3d-ah-cat-<id>.webp`)
Caps painted flat sky blue (keyed + recoloured like the hair) on the cat's bald sheet: **capbeanie / capcap / capberet** (V1: cap only, bare head) and **setbeanie** (beanie + low ponytail), **setcap** (baseball cap + low twin tails), **setberet** (beret + bob) (V2). Cost 8.61 / 8.63 / 8.61 / 8.68 / 8.69 / 8.66.
Pipeline (`ah_pipeline.sh <animal> <sheet-style> [out id]`, `AH_KEY=blue` keys the hat instead of the hair, `AH_CAPEDGE=1` writes the hat's lower edge (front / side / back, deg) into the json, caps: `AH_VOX=0.005 AH_SIGMA=0.9 AH_OPEN3=1 AH_OPEN=1 AH_FRONTCLIP=3` so the brim / cuff survive): V1 -> `cat-cap<kind>`; V2 -> `cat-set<kind>-cap` + `cat-set<kind>-hair` (two hulls from one sheet; the hair mask = the visible brown only). Runtime `createKazariSet(animal, { item, colour, cap: { kind, mode, colour } })` (`kazari.ts`): mode `over` (cap overlays the hair as is), `under` (the hair shell above the cap edge + 3 deg is cropped away in the shader, `uCrop`, tails farther than 1.5 head radii stay), `set` (V2). All retargeted to the 8 animals like the hair.
### Results (render gates, 5 views x 8 animals = 40 views per row, new loose gate; `r4-set-table.md`)
| combination | hair only | V1 over | V1 under | V2 set |
|---|---|---|---|---|
| beanie + pony | 37/40 | 37/40 | 30/40 | **29/40** |
| cap + twin | 37/40 | 37/40 | 35/40 | **25/40** |
| beret + bob | 38/40 | 38/40 | 37/40 | **37/40** |
The gates measure silhouette defects only; they do NOT see that in V1 the pony / twin hair shell is bigger than the cap and BURIES it (`r4-00-iphone-sets-cat.jpg` cols 2-3 / 6-7: the cap is a few blue strips between hair), so V1 'over' is a pass on paper and a fail visually; V1 'under' keeps more of the cap but cuts the hair hard at the edge; the V1 caps themselves (cap-only sheets) are fine (beanie with pom-pom, cap with brim, beret) but only look right on a bald head or on short hair.
V2 shows the whole cap and hair coming out of it (`r4-iphone-sets-<animal>.jpg`, `r4-views-cat-<kind>.jpg`, turns `r4-turn-cat-beret.mp4`, `r4-turn-cat-beanie.mp4`), no crown bulge, no forehead hairline, ears through the cap on all 8 animals; the cost is more hull artefacts: beanie set 1/5 on the deer, cap set 2/5 on the hamster / rabbit (thin brim edges, lock slivers where the hair meets the cuff, pin holes). The beret set is as clean as hair-only (37/40).
### Verdict and recommendation
- **V2 (cap and hair painted as one set) is the right approach, V1 (cap over existing hair) is not**: a cap on top of the existing hair does not work because every hair shell is made to cover the crown; cropping it under the cap is a patch. V1 is only usable as "cap on short / no hair" (bob, short, hime under a beret).
- Does the set approach get closer to "perfect"? Visually yes for the problems it was meant to solve (no crown bulge, no floating fringe, ears and horns have an obvious exit, more variety: cap kind x hair tail x 16 colours each), but not numerically yet: the beret set equals hair-only, beanie and cap sets lose 8-12 views of 40 to junction slivers and thin brims. Needs one more pass on the junction (dilate the hair mask under the cuff, thicker brim) and the animals with horns / big ears (sheep, deer, koala) were not specially treated.
- Recommended rule: **optional set, not always-set**: keep hair-only (13 styles, 481/520 views clean) as the baseline, offer sets as a premium "kaburimono + kami" item; do not force it. If the owner wants always-set later, each of the 13 hair styles needs its own set sheet.
- Cost: a set = 1 sheet = ¥8.65 (+ ~ 20 % re-rolls = ¥10.4); the cap-only V1 sheet is ¥8.6 per cap kind and reusable with every existing hair (but looks wrong, see above). 15 sets ~ ¥130 (¥156 with re-rolls); 20 sets ~ ¥173 (¥208). Ledger left: ¥9.48 (one sheet).
### Lab and data model
`/lab/animalhair` has the picker row `かぶりもの+かみ` (なし / ニット帽 / キャップ / ベレー帽; かぶせる / かみを帽子の下へ / セット; cap colour). Data model: `kazari?: { item: KazariStyleId | null; colour; cap?: { kind: 'beanie' | 'cap' | 'beret'; mode: 'set'; colour } }` (mode `over` / `under` are lab-only). Per set: 2 draws (cap + hair hull), 2 x 2200 tris, 2 atlases; assets `cat-set<kind>-{cap,hair}.{json,png}` (~ 230 KB each).
