# MONBAN: proportion proposals + turnaround (concept, for 3D modelling)

Source: `reference-current.webp` (crop of `../hq/monban.webp`). Generated with the dispatch-only lab workflow `profileart-lab.yml`, tasks `monban` and `monban-turn` (`scripts/profileart/make.mjs`), model `openai:gpt-image@2.5-sunburst` (high, 1024x1536) with the reference image. Raw outputs also live in `design/concepts/moon/profile-art/monban-*.webp`.

Overview: `sheet-monban.webp`

| file | what | cost |
|---|---|---|
| monban-P1.webp | P1 current proportion, ~2 heads, cocoon-like | ¥7.51 |
| monban-P2.webp | P2 ~2.6 heads: a little neck/shoulder, longer sleeves, flared longer skirt, smaller hood | ¥7.52 |
| monban-P3.webp | P3 ~3.2 heads: graceful, small plum boots under the hem | ¥7.52 |
| monban-P4.webp | P4 = P2 + lantern in one hand + short cape with round gold clasp (asymmetric accessories) | ¥7.57 |
| monban-P2-side.webp | turnaround: side view of P2 | ¥8.65 |
| monban-P2-back.webp | turnaround: back view of P2 | ¥8.65 |

Total spent: **¥47.4** (cap ¥75; dry-run estimate was ¥57.6; no re-roll needed). Real per-image cost was ¥7.5 (front) / ¥8.65 (turn), lower than the ¥9.6 estimate. Workflow runs: dry 51516151982, front 51516502477, turn 51516860701.

## Shared prompt (identity block, all views)
"A cute gentle hooded gatekeeper character in a soft lavender and cream robe, designed as a concept sheet for later 3D modelling. IDENTITY (keep exactly as in the reference): deep hood with dark plum interior showing NO face, only ONE friendly golden eye emblem with a tiny pearl pupil; cream hood border with thin gold leaf trim; small dark plum paws peeking out of wide bell sleeves with cream cuffs and gold laurel trim; small ringed-planet pendant at the chest hanging from two tiny gold knobs at the collar; vertical lavender banner panel with small gold stars down the front of the cream robe; small gold tassels at the hem." + proportion text + "FULL BODY, centred, perfectly symmetrical straight-on orthographic-style view ... plain flat warm cream background, no floor, no cast shadow, NO glow, no text." + "Soft storybook gouache and watercolour look, thin warm brown outlines, pastel, matte, gentle paper grain."
Per-variant proportion/accessory text and the side/back view text are in `scripts/profileart/make.mjs` (`MB_P`, `VIEWS`). Turnaround prompts add "SAME character as the reference (the P2 front), EXACTLY the same scale, height, proportions, pose, colours and trim".

## Recommendation: P2 (~2.6 heads)
- Keeps the charm and the "friendly gatekeeper" read of P1, but the extra neck/shoulder line, longer sleeves and flared skirt give a clear **hood / shoulders / sleeves / skirt** silhouette. That is easier to rig and skin than the cocoon P1, where hood, shoulders and sleeves merge into one lump.
- The smaller hood reads as a separate shape that can overhang the shoulders without clipping through them.
- P3 is the most elegant but drifts from the original cute character, and its thin torso/boots add rigging cost with little gain for a gatekeeper that mostly stands still. P4 is P2 plus props; the lantern and cape are better as optional swap-in accessories (separate meshes) than baked into the base model.
- P2 side/back turnarounds are consistent in height and scale and read well: the hood is a deep cowl in profile, the back has a closed hood and a star panel down the centre back.

## What a Tripo / Blender-style modelling needs (separate parts)
1. **Hood**: open cowl shell with thickness; dark plum inner surface as a separate material; cream border trim as its own strip; the golden eye emblem is a flat decal/small gold mesh floating a hair in front of the dark interior (no face geometry). Back of the hood is closed.
2. **Head volume** inside the hood: just a dark plum blob so the interior is never empty from side angles.
3. **Robe body**: cream front with lavender side skirt panels; flared skirt with a few fold loops (low-poly, keep the hem a simple ring) and a hem trim band.
4. **Sleeves**: wide bell sleeves as separate tubes, cream cuff + gold laurel trim (texture, not geometry); the dark plum paws are separate small meshes in the sleeve openings. Needs shoulder + elbow bend for light idle animation.
5. **Front banner panel**: thin vertical lavender strip with gold stars (texture) from collar to hem, matching strip on the back.
6. **Pendant**: planet sphere + ring + two gold collar knobs, separate rigid meshes (can swing slightly).
7. **Tassels**: 2 gold bead-and-diamond tassels at the hem/sleeve fronts, separate, optional physics.
8. **Textures**: soft gouache look as painted base colour with a thin brown outline (inverted-hull outline or toon shader); no glow.

Practical workflow: model part by part (Blender, or Tripo per part / Tripo for the base body then manual clean-up), using `monban-P2.webp`, `-side` and `-back` as the three reference planes at the same scale. Caveat: these are AI-generated; the side view has slightly less sleeve volume than a physical model would, so treat the front as the source of truth for widths and the side for depth.

## 3D model (Tripo multiview, built from P2 front + THICKER side + back)
- Thicker side: `monban-P2-side-thick.webp` (profileart task `monban-thick`, 2 attempts ¥10.70 + ¥10.76; the first was nearly identical, #2 kept). Depth is about the same as the front width at the widest (hem/sleeves); the body reads a clear step thicker than the old side (old 71% of the front width, now about 100%; slightly over the 75-85% target, the cocoon read is what the owner asked for).
- Tripo: `design/concepts/moon/bati-original-wings/job/` (front/side/back normalised to the same height, background flood-filled to white) through the existing `bati-tripo-mv.yml` (the script reads `job/job.json`; the Bati results stay untouched). One paid call ¥46.5 (the first request timed out at the 120 s client limit, the task was recovered by polling its taskUUID, no second charge). Raw: `design/concepts/moon/bati-original-wings/tripo-mv/monban-mv-raw.glb` (9.8k tris, 2048 jpeg).
- Tier: `scripts/monban/derive-monban.mjs` -> `apps/web/public/temple/monban.glb` (228 KB): feet on y=0, facing +z, 1.3 units tall, 9.8k tris, 1024 webp, meshopt, plus a 4k-tri welded hull ("outline" node) used for the brown outline shell. Runtime: `components/temple/monban.ts` (lazy load, primitive stays as fallback; `?monban=prim` forces the primitive).
- Evidence: `3d/sheet-concept-vs-3d.webp` (concept above, 3D below; the side is mirrored), `3d/hall-before-after.webp` (primitive | model), `3d/hall-walkthrough-390x844.webm`, `3d/numbers.json`, `3d/raw-tripo-4views.webp`.

### Round 2: rebuilt from the S3 side (owner: P2-thick side was too thick, the back bulged)
- Input: the S3 turnaround sheet (`side2/monban-P2-side2-S3.webp`): its OWN front, side and back (same drawing, consistent colours/scale; side depth 66% of the front width), cut out, background flood-filled to white, same height (`design/concepts/moon/bati-original-wings/job/`, name `monban2`). One Tripo call ¥46.5 (workflow `bati-tripo-mv.yml`, dry-run first, no timeout this time). Raw: `tripo-mv/monban2-mv-raw.glb` (9.8k tris, 2048 jpeg).
- Tier: same derive script (BACK_C=0, outline hull 4k tris, 1024 webp) plus a TEXFIX step: the Tripo texture had dusty-rose smears on one side (stretched outline strokes), the rose hue band is pulled to lavender (slight bluish patches remain on the hood side; `TEXFIX=0` turns it off). `apps/web/public/temple/monban.glb` is now this model (236 KB, 1.3 tall, 0.77 wide x 0.52 deep).
- Earlier models stay reachable: `?monban=p2old` (thick-side build) and `?monban=v25` (that model with the back depth compressed 25% by `BACK_C=0.25`, a free mesh deform kept as a fallback; v15/v35 were compared and dropped).
- Evidence: `3d/sheet-old3d-vs-new3d-s3.webp` (rows: concept S3, old 3D, new 3D; cols front, side (mirrored), back, 3/4 from the other side; the 4th concept tile is the front again), `3d/hall-walkthrough-s3-390x844.webm`, `3d/numbers-s3.json` (32 draws / 67.3k tris vs primitive 35 / 57.2k), `3d/raw-tripo-s3-4views.webp`.

### Round 3: polish (owner: "finish it to a good level")
Fixed (free, local):
1. Swap flash: the glb bytes are fetched at module evaluation (`preloadMonban`, long before the world exists, cached per URL); the primitive is hidden while loading, the model fades in over 0.5 s; the primitive shows only if the glb fails or has not arrived after 9 s.
2. Texture (`derive-monban.mjs` TEXFIX): purple/pink/blue band pulled to the concept lavender (hue 268, pastel saturation), dusty-rose smears, blue stripes and pink blotches gone; peach/tan fill patches and pale-green fringes turned cream.
3. The faint dark line under the eye was the outline hull poking through the concave hood opening: hull triangles inside the opening are dropped (`HULL_CLIP`). Outline thickness 0.012 -> 0.009.
4. Hero scale: with the real Moon-body hero 1.3 reads natural (`3d/hero-scale-1.3-vs-1.5.webp`; 1.5 looks bulky). `?monbanh=` sets the height for look-development.
Not done: separate tassel/paw meshes and a pendant sway (needs a re-modelled part split, not a cheap patch); a faint pale-green seam fringe on the far side at the hem remains. Evidence: `3d/sheet-old3d-vs-new3d-final.webp`, `3d/hall-walkthrough-final-390x844.webm`, `3d/numbers-final.json` (32 draws / 74.3k tris with the real hero vs primitive 35 / 64.7k).

### Round 4: FL1 floating MONBAN (owner chose FL1: shorter bell hem, no feet, hovering)
- Three views: profileart task `monban-fl3` = ONE turnaround sheet (front, side, back; refs FL1 front + FL1 side + P2 back; no shadow/floor asked for), 2 attempts ¥9.46 + ¥9.49 (A2 with stricter "same height" wording kept: `float/monban-float-FL1-sheet.webp`). Cut out, flood-filled to white, one common scale, tops aligned (job `monban3`).
- Tripo: one call ¥46.5 (`tripo-mv/monban3-mv-raw.glb`, 9.6k tris). Tier: `derive-monban.mjs` with `H=1.1` (TEXFIX + HULL_CLIP scaled to H) -> `apps/web/public/temple/monban.glb` (257 KB). Step total ¥65.45.
- Hover (monban.ts): the model origin stays on the floor; the root is lifted 0.32 (about 0.44 body widths), bobs +-2.7% of its height at 0.4 Hz, faint sway/roll, still turns to the hero; own flat radial-gradient floor disc (1 extra draw) that shrinks/fades a little as he rises (the hall's shared blob is skipped for him); the tap circle follows the lifted body (`pickY`). Hem flutter via shader not done.
- `?monban=s3` = the standing S3 model (also `p2old`, `v25`); default = floating FL1.
- Evidence: `3d/sheet-s3-vs-float-fl1.webp` (concept FL1 / S3 3D / FL1 3D; front, side (mirrored), back, 3/4), `3d/hall-hero-float.webp`, `3d/hall-walkthrough-float-390x844.webm`, `3d/numbers-float.json`, `3d/raw-tripo-fl1-4views.webp`.
