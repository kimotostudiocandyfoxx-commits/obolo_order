# Hall interior: asset plan (shares the gate's ¥1,320 cap; ¥638.10 left when this started)

## 1. Today vs the owner's hall concept (iPhone portrait 390x844; stills: `design/concepts/earth-temple/hq/hall-gen/before-iphone390.webp`)
Numbers now (hall, procedural): 34 draws, ~67k tris total with the gate-front models resident, textures <= 1024.
Biggest differences, in order of how much they cost the picture:
1. **Floor**: grey-purple marble with hard dark crack lines; concept = bright, soft cream/lavender square tiles, no cracks. (cheapest, biggest area on screen)
2. **Rocket dais**: three plain cylinders; concept = wide shallow lavender-faced stairs with gold edges and balustrade blocks.
3. **Columns**: smooth cylinders with a streaky texture; concept = lavender marble with veining, gold bands, a flared capital. Reads as "tube".
4. **Station pedestals**: bare cylinders; concept props sit on small fluted pedestals.
5. **Lamps**: plain spheres + thin ring floating beside columns; the ringed-planet idea is right but it has no bracket / frame.
6. Ceiling/dome: wireframe look, thin gold lines over flat pastel; concept has painted sky and clouds under a heavier rib structure.
7. Banners hang high and barely read at the walking camera; side windows are only a flat texture.
8. Floor border/medallion exists but is faint.
Kept (owner): pale lavender marble floor, no foliage inside, culture-neutral ringed-planet lamps (A), 3 stations, exit 「つきへ もどる」, MONBAN untouched, speed K untouched.

## 2. Method, ¥ estimate, QA per asset (prices as the gate plan: sheet ¥10, Tripo ¥46.5, image ¥9.5)
| id | piece | method | tris budget | ¥ |
|---|---|---|---|---|
| H1 | floor tile | painted seamless tile (1 image), replaces the procedural floor texture; vertex sheen stays | 0 | 9.5 |
| H2 | rocket dais with stairs | **3-view** Tripo (sheet + Tripo), replaces dais cylinders; collision radius unchanged | 4k | 56.5 |
| H3 | station pedestal (x3) | 3-view Tripo, instanced | 1.2k each | 56.5 |
| H4 | ringed-planet wall lamp (x12) | 3-view Tripo, instanced, replaces lamp A parts | 0.9k each | 56.5 |
| H5 | column (x12) | 3-view Tripo (tall, thin: sheet check first), instanced, replaces shafts+caps | 1.8k each | 56.5 |
| later | central floor ornament, ceiling painting, windows, banner repaint | painted cards / images, decided after H1-H5 are seen in scene | | ~60-150 |
Sum H1-H5 = **~235**; the rest of the ¥638.10 is held for re-rolls and the "later" row (quality over cost, never over the cap: `gate.mjs` refuses any job whose estimate would pass `totalCapYen` 1320 given the ledger).
Process (as the gate): `TASK=gate` jobs in `scripts/profileart/gate-jobs.json` (same `spent-gate.json` ledger) -> sheets first (¥10 each, checked by eye) -> split into views (`gate-split`) -> Tripo only for sheets that agree -> `gate-process.mjs` (decimate, palette snap, grain, hull for the brush outline) -> `public/temple/hall/*.glb`.
QA ladder: DRY=1 estimate; sheet check; model turntable; in-scene stills 390x844 (+360, 430, iPad) vs concept; renderer.info (<= 45 draws, <= 80k tris, textures <= 1024); `lib/temple` vitest; `scripts/e2e/hall-lab.mjs` and `temple.mjs` at all sizes; collision/exit unchanged.
Switch: procedural hall stays available at `?hall=proc`; the generated hall becomes the default only after the tests pass.

## 3. Result (executed)
Spent on the hall: ¥428.26 (ledger ¥681.90 -> ¥1,110.16 of ¥1,320; ¥209.84 of the hall's ¥638.10 unspent). Jobs: hfloor, hmedal, hbanner (images); sheets hdais, hped, hlamp, hcol, hheart, hcrystal, hbook, harch; Tripo hdais, hped, hlamp, hheart, hcrystal, hbook, harch (the book Tripo was ¥46.5 for a slab and is NOT used; the column Tripo was never bought: a lathe from the sheet's outline is exact and ¥0).
Changes vs the plan: floor / medallion / banner as painted pictures; column procedural-lathed + painted; arcade arches added (not in the first list); icons added.
Numbers (390x844, software GL): 37 draws (hall alone ~35), ~74k triangles in the scene (hall 50k; was 34 draws / 67k), textures <= 1024.
QA rounds: R1 tris 92k (lamps 2k each, column hulls) -> lamps 700, ped 1.2k, dais 3.5k, column hull dropped (65k); R2 book Tripo was a slab -> procedural book; icon scale / tilt; R3 e2e walk check unreachable (the rules desk blocks z < -1) -> thresholds fixed; R4 arch Tripo came 90 degrees turned (12 m deep) -> `--yaw 90`, y x0.55 to fit under the ceiling; e2e `temple.mjs` 44/44, vitest `lib/temple` 24/24.
Remaining weaknesses: no ivy / planters by owner's rule; side walls between the columns are still the procedural window bay; banners are small at the walking camera; dome is still the gold-rib glass (no painted clouds under it); the arch undersides carry a darker baked brown at some angles; dais stairs are narrower than the concept's; no per-frame GPU measurement (software GL only).

## 4. Polish pass (weak spots of section 3; ¥0 spent, ledger unchanged at ¥1,110.16 of ¥1,320; ¥209.84 of the hall's budget unspent)
All fixes are painted canvases / geometry, no paid jobs (stills and numbers: `design/concepts/earth-temple/hq/hall-polish/`).
- Side walls: one painted wall bay (`hallWallTex`, 512x1024: lavender panelled wainscot, arched window onto sky and clouds in a gold frame, cartouche + star, cornice), uv from world z so each window sits BETWEEN two columns (before: behind a column).
- Banners: 1.1 x 3.2 (was 0.88 x 2.75), turned 40 degrees to the entrance (was edge-on to the walking camera), hung 1.05 from the shaft on a short gold bracket.
- Dome and roof: painted sky and clouds (`domeSkyTex` equidistant top-down map, `roofSkyTex`) replace the translucent facets; dome sphere r x1.02 and roof plane lifted so the gold ribs / grid never z-fight.
- Arch undersides: the baked brown-mauve texels are pulled toward cream-lavender in the fragment shader; the real cause of the tan slab was the architrave's gold strip (0.98 wide, shaded from below), removed in the generated hall.
- Dais widened x1.25 (collision unchanged: the walkable strip is x +-2.75). Plinths two-tone lavender/cream. Wainscot blocks softened.
- Numbers (390x844 software GL): 37 draws, 74.4k tris (hall 50.5k), 23 textures <= 1024. vitest lib/temple 24/24, temple.mjs 44/44, hall-lab all sizes + walk pass.
- Still weak: the dais model has a block at its +x side (Tripo); capital tops show ink flourish lines; floor has no real reflection (software GL only, no device GPU timing); cloud paint is airbrush-soft rather than brushy (an image job for a dome sky would cost ~¥9.5-10).
