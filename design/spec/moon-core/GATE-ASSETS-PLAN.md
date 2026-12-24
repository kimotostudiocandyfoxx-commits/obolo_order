# Gate front: showpiece asset plan (plan only, nothing generated, ¥0 spent)

Owner: the gate-front scene is the one place they care most about. Today (`components/temple/gateBuild.ts`) it is all procedural: 19 draws / 41.8k tris, with the concept's cypress trees, vines, urns and a second ring of side buildings listed as placeholders (TEMPLE.md T4). This plan replaces the key pieces with generated, painted 3D models while keeping the scene inside the budget: **<= 45 draw calls, <= 80k triangles, textures <= 1024.** Wherever 3 views (front / side / back, as for MONBAN `monban3` and the head/body labs) give a better model, we use them.

## 1. Prices used (from the repo, not guessed)
| Item | ¥ | Source |
|---|---|---|
| Runware image (GPT-image high, 1024) incl. RemBG cut | ~8.6-12 (use **¥11**) | `make.mjs` `EST = 8.6` mirror / `12` portrait; owner ref ¥10-12; `YEN = 155`/USD |
| Cheap image (FLUX klein) for look tests | 0.2-0.4 | `make.mjs` EST 0.4 |
| Extra views from a front (left + back) | ~9.6-10 for the pair | HEAD3D-3B.md: front ¥3.6 + left/back ¥9.6 |
| Tripo 3.1 from 4 views | **¥46.5** | HEAD3D-3B.md, JOURNEY-MAP.md |
| Tripo from 1 image | ~¥47 (animals) | owner note |
| Image-model repaint of one texture | ~¥3.4 | HEAD3D-3B.md `recolour-lab.mjs` |
Every make.mjs / lab-workflow task has `DRY=1` (estimate only, no API) and `MAX_YEN` (hard cap that stops the loop); the lab workflow is dispatch-only. The plan's first step is a **dry run** that must print the estimates below before any real run.

Per-asset unit costs: **single-image Tripo** = concept ¥11 + Tripo ¥47 = **¥58**. **3-view Tripo** = concept ¥11 + left/back ¥10 + Tripo ¥46.5 = **¥68**. Image-only (painted plane / tile) = **¥11**.

## 2. Asset list and method
| # | Piece | Method | Why | Budget (tris / texture) | ¥ (no re-roll) |
|---|---|---|---|---|---|
| A1 | **Gate arch**: cream arch, ringed-planet emblem + star, pillars | **3-view** Tripo (front/side/back sheet, as MONBAN) | symmetric but has depth: thick pillars, emblem relief, back side seen when walking through | 9k / 1024 | 68 |
| A2 | **Glass-dome temple building** (dome, flanking spires, steps) | **3-view** Tripo, then the dome facets are replaced by our own translucent glass mesh + gold ribs (Tripo cannot make clean glass) | the hero of the view; silhouette and the sides matter | 22k / 1024 | 68 |
| A3 | **Domed side tower / side building ring** (2 variants, instanced both sides) | **3-view** for tower; 1-image for the low house | seen from the path at an angle, both sides must be right | tower 6k, house 3k / 512 | 68 + 58 |
| A4 | **Lavender spire + banner** (swallowtail, star charm) | **3-view** Tripo (banner cloth thin: front + side matter) then cloth is re-made procedurally if Tripo gives a slab | used 4-6 times (instanced) | 3k / 512 | 68 |
| A5 | **Cypress tree** | **single image** Tripo (round symmetry) | no hidden side | 1.2k / 512 (+2 tints) | 58 |
| A6 | **Flowering tree** | single image Tripo; flower cards stay instanced billboards | | 1.5k / 512 | 58 |
| A7 | **Urn with flowers** (pair at the gate, + a few along the path) | single image Tripo | small prop | 1.2k / 256 | 58 |
| A8 | **Climbing vines on the gate/walls** | **hand-built**: painted alpha card strips (1 image) on the A1 pillars | thin geometry is where Tripo fails | 0.3k / 512 | 11 |
| A9 | **Main door** (arched lavender door, painted) | **painted plane** (1 image, outlined arch), no Tripo | flat surface, must read crisply, later animated open | 0.1k / 512 | 11 |
| A10 | **Stone path slabs + low walls** | **procedural** + 1 painted tile image (seamless, 512) | long tiling object; Tripo would not tile | existing / 512 | 11 |
| A11 | Ground wash / flowers / sky touch-ups | procedural + 1 image if the sky needs a repaint | | existing | 11 |
| S0 | **Style master board** (1 image of the whole scene in the target look + 5 variants) | Runware images, chosen with the owner BEFORE any Tripo spend | locks palette, so every piece agrees | n/a | 66 |

Triangle plan (sums with the existing procedural remainder ~8k: ground, path, petals): A1 9 + A2 22 + A3 (2 towers 12 + 6 houses 18 = 30 if instanced, so keep ~12 instanced total) ~ 18 + A4 (6 x 3 = 18) + trees (14 x 1.3 = ~18, instanced billboards already counted) + urns 4 + vines 1 = **~70-75k worst case, ~60k expected**; if over 80k, A3/A4 drop to the 3k / 1.5k tier. Draws: each Tripo model = 1 draw (one texture, vertex-colour wash baked in), + 1 outline hull each for A1, A2 only (big shapes, as now) = ~19 (now) - 3 replaced procedural + 7 models + 2 hulls + glass + door + vines = **~30 draws**, under 45. Textures: 7-8 model textures at 512-1024 plus ground/sky = **~5-6 MB GPU**, all <= 1024; two small props can share one 1024 atlas.

## 3. Prompt approach
* One shared **style prefix** = `STYLE` + `HARD` from `scripts/profileart/make.mjs` (soft watercolour and gouache, flat colour shapes with dry-brush edges, thin warm brown ink outlines, paper grain, cream/indigo/lavender palette, NO glow/bloom/blur/neon, no text/people) plus the hall's palette words (cream stone, lavender, gold ribs, pale sky blue).
* Per asset: the S0 board chosen by the owner is passed as the style reference image; the prompt names the piece, "isolated on plain white, three-quarter front view, even soft light, no cast shadow" (Tripo needs flat light so lighting is not baked in; our scene does the shading).
* **3-view assets**: front generated first (¥11), then left + back generated FROM that front (as head/body labs; the pair ~¥10) so the three agree; sheet checked by eye and by a pixel check (same silhouette height +-3 %, no extra parts) BEFORE Tripo. Reject early: a bad sheet costs ¥10, a bad Tripo costs ¥47.
* **Single-image assets**: front only, 3/4 view; trees/urns are near-symmetric.
* Dome glass: draw the dome as an opaque pale shape in the image (Tripo sees it as solid) and swap the dome facets for the existing translucent mesh at assembly.

## 4. Recolour / paint-style consistency
1. All textures are re-graded offline by one script (`scripts/` tool, CPU, ¥0): palette snap to the hall's palette (nearest of ~16 swatches in a soft blend, not hard), saturation cap, **remove baked shadow/highlights** (flatten luminance toward the mean), add paper grain.
2. Lighting is the scene's: same flat-lambert + vertex-colour wash + haze toward the edge as `gateBuild.ts`; the brown outline hull (big shapes) keeps the ink look.
3. If a model's colours are off, **repaint the texture** once with the image model (~¥3.4) rather than re-rolling Tripo (¥47).
4. Same bend (`BEND`) decoration as the rest of the scene (`decorate`).
5. A "consistency board": all assets on one turntable still next to the S0 board; the owner approves before the scene is assembled.

## 5. QA ladder (stop at the first failure; each rung is cheap before the next)
0. `DRY=1` estimate matches section 6; `MAX_YEN` set per stage.
1. S0 style board approved by the owner (¥66 max).
2. Per asset: 3-view sheet check (silhouette agreement, no stray parts) -> **only then** Tripo.
3. Model check offline: tris within tier, one material, texture <= 1024, watertight enough, scale/pivot at base, no inside-out faces; turntable still (front/side/back/top).
4. Re-grade + repaint; side-by-side with S0.
5. In-scene lab still on iPhone 390x844 at the walking camera (`GATE_CAM`): arrival, mid path, through the gate, at the door; compare with the concept (`compare-gate.png` method).
6. Numbers: `renderer.info` draws / tris / textures vs 45 / 80k / 1024; fps on a mid device (software GL is not meaningful, so also count tris per frame in view).
7. e2e `scripts/e2e/temple.mjs` still green (walk, door exit, hall arrival, back out).
8. Owner review of stills + walk video; accept per asset (the scene keeps the procedural stand-in for any asset not accepted, so nothing blocks).

## 6. Estimate (yen) and cap
Expected iterations: the hero pieces (A1-A4) need re-rolls most often (Tripo geometry / glass / banner cloth); trees/props 1-2 tries; images ~1.4 tries.
| Scenario | Assumption | ¥ |
|---|---|---|
| **Low** | no re-roll anywhere; S0 66 + A1-A4 (4 x 68 + A3 house 58 = 330) + A5-A7 174 + A8-A11 44 + 4 repaints 14 | **~630** |
| **Likely** | hero assets 1.7 tries (+157), other Tripo 1.4 tries (+75), images x1.4 (+66) | **~930** |
| **High** | hero 2.5 tries (+336), others 2 tries (+190), images x2 (+165), view-sheet redos | **~1,320** |
Of this, Tripo is ~70 % (about 8 + 4 = 12 models in the low case, 17 runs likely); images ~25 %.
**Recommended hard cap: ¥1,000 total**, released in three stages with `MAX_YEN` and an owner check between them: Stage 1 S0 board + A1 arch + A2 temple (pilot, cap ¥350, proves the whole pipeline on the two hardest pieces); Stage 2 A3, A4 (cap ¥250 more); Stage 3 trees, urns, vines, door, path (cap ¥400 more). Anything beyond ¥1,000 needs a new owner OK. Money is only spent by a dispatched lab workflow with the dry-run printed first; none has been run for this plan.

## 7. Order of work and outputs
S0 board (owner picks) -> Stage 1 pilot -> assembly in `gateBuild.ts` behind `?gate=gen` (procedural stays default until the owner accepts) -> stages 2-3 -> numbers + stills + walk video -> flip the default. Models land as `public/temple/gate/*.glb` (<= 1024 textures, meshopt/draco not required at these sizes).
