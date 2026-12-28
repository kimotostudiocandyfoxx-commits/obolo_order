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
Cat master: bob, fluffy, short (boyish), ahoge, twin, pony, sweep (side tail), bun (odango), braids (twin braids), sidebraid, wavy, hime (long bangs, straight), afro (puff). Retarget `c_B + (p - c_A) * r_B / r_A`; rabbit keeps its own hulls for bob / twin / pony (`KAZARI_OWN_HULLS`) but the cat retarget is as good - the own hulls are a candidate for deletion.
Head fit table (`fit.ts`, measured on the glb slices + the ellipsoid overlay): cat, rabbit, dog, hamster (unchanged) and new **sheep** c(0, .82, .01) r(.17, .165, .17) (the ellipsoid covers the wool dome; wig sits on the wool, horns come through), **wolf** c(0, .79, .03) r(.17, .16, .15), **deer** c(0, .775, .02) r(.175, .13, .16) (small antler nubs poke through the hair), **koala** c(0, .795, .02) r(.235, .14, .16) (big ears stay outside). Per-(animal, style) tuning hook: `KAZARI_TUNE[animal][style] = { grow, lift }` (none needed so far). Allowed styles: all 13 for cat / rabbit / dog / hamster / wolf; sheep and deer without afro / bun; koala without twin / pony / sweep / bun / afro (tails and buns collide with the big ears).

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
- Retarget is by ellipsoid only: no per-(animal, style) tuning has been needed in the QA images, but wolf bun (0/5) and sheep twin (0/5) fail the gates and should not be offered until looked at (kept allowed in the lab to be tried on an iPad).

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
