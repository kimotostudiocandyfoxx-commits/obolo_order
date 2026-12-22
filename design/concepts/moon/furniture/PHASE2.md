# Phase 2 plan: model the 10 furniture items (NOT started; needs the owner's approval of the exact spend)

Goal: 10 GLBs that pass `scripts/moonassets/validate-item.mjs` (<= 3,000 tris, <= 200 KB, 1 mesh, 1 material, 1 texture <= 512 px, no emissive, height 0.15-2.0 A, footprint <= 0.5 A) and can be placed and removed in the plaza with `?place=1`.

## Steps per item (same pipeline as the door rocket)
1. **3-view sheet** (front / side / back, white background, one picture, 1536x1024): a `furniture-turnaround.yml` workflow, cloned from `rocket-door-turnaround.yml`, with the item's cut-out from `sheetA/B` as the single reference. Dispatch only, hard cap, no retry loops. About ¥8.7 per sheet (the door rocket sheet cost ¥8.72). Free check by eye before spending on Tripo.
2. **Tripo multiview** (3 images, `pbr:false`, `textureAlignment:original_image`, `faceLimit` about 6,000-7,000 so cleanup has material to work with): about ¥46.5 per item (the door rocket run: $0.30).
3. **GLB cleanup** (free, local, like `rocket-door-process.mjs`): remove the backdrop/floating bits, re-ground at y = 0 and centre, scale to the target height, decimate to <= 3,000 tris (target figures in `ITEMS.md`), merge to 1 mesh / 1 material, bake or downscale to one 512 texture, strip extensions; then `node scripts/moonassets/validate-item.mjs <glb>` must PASS.
4. **Register** in the placement catalog (`apps/web/lib/moon3d/placementCatalog.ts`: id, Japanese name, category, measured tris / bytes, footprintR, height, scale, anim, `source: 'generated'`, `shape: <glb path>`) and add the GLB loader seam (`kindOf()` -> `loadGlb`) which PLACEMENT.md section 4 already describes. The catalog test rebuilds the numbers from the files.
5. **Test** headless on 390x844, 360x640, 430x932 and tablet: place each item on each spot class (`?place=1`), rotate, change, remove (bin), reload (store round trip), and the existing keep-clear / budget tests; screenshots into a contact sheet. Perf numbers vs. the 20,000-tri and 10-draw budget with all 8 spots filled with the heaviest items (worst case 8 x 3,000 = 24,000 tris would exceed the 20,000 budget, so either the heavy items are about 2,500 or `canPlace` refuses the 8th; to be decided).

## Honest cost
| | per item | x 10 |
|---|---|---|
| 3-view sheet (GPT Image 2.5 high, 1 reference) | about ¥8.7 | about ¥87 |
| Tripo multiview | about ¥46.5 | about ¥465 |
| **First try, everything works** | **about ¥55** | **about ¥550** |
| With retries | each retry of the sheet about ¥8.7, of Tripo about ¥46.5 | **up to about ¥900** (assumes about 6 of 10 items need one extra Tripo run, plus a few sheets; about ¥880) |

Planning rule I would use: cap Phase 2 at ¥600 first, then ask for the retry budget per item that actually failed. Cleanup, validation, catalog and tests cost nothing but time. Tripo's multiview price here is the measured rocket price; items with more detail might cost the same (the price is per task, not per triangle) but I cannot promise it.

Suggested staging to limit risk: **batch 1** = three safe items (cloud cushion, plush star, moon lamp, about ¥165) to prove the whole pipeline end to end including placing / removing in the plaza; then batch 2 = quilt table, moon flower, mailbox, telescope; then batch 3 = the risky ones (shelf, planet, swing). The owner can stop after any batch.

## Riskiest items to model (most to least)
1. **みかづきブランコ (swing)**: thin ropes, a hollow arch and a seat hanging inside it; Tripo tends to fuse ropes into slabs, and the 3,000-tri limit is tight for the arch + seat. Fallback: thicker "belt" hangers, or drop the ropes and make the seat sit on a stand.
2. **みかづきほんだな (shelf)**: hollow interior with small books; Tripo tends to fill the shelves in or melt the books. Fallback: fewer, fatter book blocks painted into the texture and a shallower recess.
3. **ミニわくせい (mini planet)**: a thin ring crossing a sphere plus a thin curved arm; the ring easily fuses or tears. Fallback: ring painted on the planet, or a thicker ring.
4. **ぼうえんきょう (telescope)**: a diagonal body with a glass lens on a tripod; the tilt and the lens are not a problem but the tripod legs may merge. Medium.
5. **ポスト (mailbox)**: the flag is thin; paint it flat on the side instead if it fails. Medium-low.
6. **つきのはな (flower pot)**: leaves are thin sheets (double-sided leaf geometry); keep them thick. Low-medium.
7. Safe: くものクッション, ほしのぬいぐるみ, まるいローテーブル, つきのランプ (blobby, solid, mostly one silhouette).

Other risks that are not cost: the rule of ONE mesh / ONE material means parts cannot move separately (swing seat, planet, flag): idle motion is whole-item only unless the owner approves a small rule change; and the 20,000-triangle added budget limits how many heavy items can be on screen at once.

## What I need from the owner
Approve (a) which items go ahead, after seeing the concept sheets, (b) the exact Phase 2 cap (suggest ¥600 for the first pass, or ¥165 for batch 1 only), (c) whether a second mesh for moving parts is wanted (changes the placement limits).
