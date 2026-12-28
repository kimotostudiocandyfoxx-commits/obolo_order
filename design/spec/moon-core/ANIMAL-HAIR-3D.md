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
