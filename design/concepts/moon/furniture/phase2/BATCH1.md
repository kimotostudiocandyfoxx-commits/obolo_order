# Phase 2, batch 1: くものクッション, ほしのぬいぐるみ, つきのランプ

Owner decisions applied: one mesh / one material per item (idle = whole-item sway / bob / spin), the 20,000-triangle added budget stays, heavy items target about 2,500 triangles (these three are 2,000), batch 1 cap ¥165.

## Spend (`ledger.json`, `log.md`)
| step | cushion | star | lamp |
|---|---|---|---|
| 3-view sheet (GPT Image 2.5, **medium** quality, 1536x1024, 1 reference) | ¥2.92 | ¥3.07 | ¥3.00 |
| Tripo multiview (faceLimit 6000) | ¥46.50 | ¥46.50 | ¥46.50 |
Total **¥148.49** of ¥165 (sheets ¥8.99 + Tripo ¥139.50). No retries. Sheets were medium quality (about 1/3 of high) so that three sheets + three Tripo calls (3 x ¥46.5) stay under ¥165; high quality would have been ¥26 for the sheets and ¥165.7 in all.

## Pipeline results
- Sheets: `<item>/sheet.webp`, cut into `front/side/back.webp` (content columns) like the rocket. Tripo raw GLBs: `<item>/raw.glb` (about 5,700 triangles, 2048 texture).
- Cleanup: `scripts/moonassets/furniture-process.mjs` (weld, meshopt simplify with uv, re-ground, centre, scale to height, one 512 JPEG; star and lamp turned 90 degrees because Tripo's front is +x; the lamp's texture had an invented salmon colour on its unseen edge, recoloured to cream with `--peach2cream`).
- `scripts/moonassets/validate-item.mjs`: all three PASS.

| item | tris | bytes | texture | height (A) | bbox reach | footprintR (catalog) | idle |
|---|---|---|---|---|---|---|---|
| cloud-cushion | 2000 | 84,680 | 512x512 (23 KB) | 0.34 | 0.35 | 0.32 | bob |
| star-plush | 2000 | 96,624 | 512x512 (24 KB) | 0.55 | 0.28 | 0.25 | sway |
| moon-lamp | 2000 | 90,416 | 512x512 (29 KB) | 0.75 | 0.37 | 0.28 | spin |

## Plaza integration (minimal edits)
`components/moon3d/placementGlb.ts` (new loader), `placementWorld.ts` (kinds for generated items use a textured toon material; preload at creation, drawn once loaded; previews for them), `lib/moon3d/placementCatalog.ts` (3 entries, placeholders renamed （かり）), tests updated (catalog test validates the real GLB files with validate-item). `moonWorld.ts` and `Moon3DLab.tsx` untouched.

## Tests with `?place=1` (headless Chromium, software GL)
- place, change, rotate (turn), remove, reload persistence: OK on iPhone 390x844 (dsf 3) and iPad landscape 1180x820 (store doc round-trips, the drawn count follows).
- collision: walking into every item's collider is held out (min distance equals the collider radius); a teleport inside is pushed out.
- idle: bob / sway / spin visible (`renders/idle-bob-sway-spin-strips.webp`).
- perf (390x844, steady state; `renders/perf.txt`): flag off draws 24-26 / tris 34.5-39.7k; 0 items same; 4 items (3 kinds) +3 draws / +8,000 tris; 8 items (3 kinds) +3 draws / +16,000 tris (about 50.6-55.9k total of the internal 65k).
- Viewports looked at: 390x844 (first view + 3 wide cameras), 360x640, 430x932, iPad portrait 820x1180, iPad landscape 1180x820, all with 8 items placed next to the sofa, rocket and pad.

## Weak points (honest)
1. **Texture budget**: `PLACE_BUDGET.textureBytes` is 4 MB and one 512 texture counts 1.33 MB, so exactly three textured kinds fit (3 x 1,398,101 = 4,194,304 = the limit). A fourth textured kind makes `canPlace` refuse. Batches 2 and 3 need a decision: raise the budget (e.g. 8 MB), or use 256 textures for simple items.
2. **Lamp**: Tripo made the crescent a thick flat-edged slab (edge views were never drawn), brown seam lines on its edge, and the base is small; seen edge-on while it spins it reads as a plank. Better with a new 3-view sheet that draws the edge round (about ¥50 for sheet + Tripo) or a slower spin / no spin.
3. **Cushion**: three lobes (the concept had more), brown seam lines.
4. **Sizes** are the owner's to tune (`scale` in the catalog); at scale 1 they look small next to the sofa and rocket.
5. The seam lines and a slight pink shift of the lavender are Tripo's texture baking.
6. First-load: three GLBs of 85-97 KB each; items appear a moment after the plaza if the line is slow (they are requested at creation).
