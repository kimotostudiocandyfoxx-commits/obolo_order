# Human profile in 3D: spike (one Tripo base, shader-recoloured, procedural parts)

Status: SPIKE, measured, owner-approved new money (cap ¥150, own ledger `design/concepts/moon/profile-art/spent-h3d.json`; spent **¥54.15**). Builds on PROFILE-HUMAN-PARTS.md (2D parts maker, section A4 / C "3D"), PROFILE-3D.md (animal3d: Tripo -> process -> masks -> ShaderMaterial recolour), PROFILE-DEFAULT.md (recolour). Nothing here changes the animals, the 2D parts maker, the profile flow or the core types.

Question: can the human parts avatar be rendered in 3D with the SAME spec as 2D (skin 12, hair style + colour 14, beard, covering, 8 animal ears, ONE head (round 5: no contour choice), look soft / normal / bold, robe = member colour) by reusing the animal3d pipeline?

## 0. Verdict: PARTIAL (details in section 8)
* **GO** for the body: the ONE human base (Tripo from a 3-view sheet) came out right on the first attempt, 11,000 triangles, 1 mesh / 1 material, 1024 albedo, 463 KB; skin (12 tones), robe / trim / boot (8 member colours), the one head, looks (3) and the 8 animal ears work in 3D and agree with the 2D parts maker (skin dE 1.7, robe / trim / boot 0.6-1.5 in UV space). 4 draw calls, 13-15k triangles, about 16 MB of textures.
* **PARTIAL** for hair / beard / covering: they are procedural **stylised shells** (5 hair styles of 20, 2 beards of 8, hijab + turban of 8 coverings, each <= 1.5k triangles). They read at phone size and are clearly in the family, but they are much simpler than the painted 2D parts (cap-like hair, flat curtain hair, plate-like hijab drape, no strands). Styles that are about structure (braids, locs, cornrows, twists, space buns, puffs) are NOT covered and would need real modelling work.
* Remaining paid cost for a full version: **¥0 required** (the base is reused); optional ¥47-56 if the owner wants a second base (another body). Engineering estimate in section 8.

## 1. Pipeline and cost (ledger `spent-h3d.json`, cap ¥150, all dispatch-only `profileart-lab.yml`, TASK `h3d`, `approved: true`, explicit job ids, dry run first)
| step | what | yen |
|---|---|---|
| sheet | `h3d-humansheet`: GPT image 2.5 high, 1536x1024, reference = the frozen human base (`design/concepts/moon/human-parts/base.webp`, bald, no ears, sunglasses, omega mouth, yellow robe): front / side / back of the same person | 7.65 |
| model | `h3d-humantripo`: Tripo `tripo:v3.1@0`, 3 images (the base art + side + back cut from the sheet by `h3d-split.mjs`), face limit 16000 | 46.50 |
| total | one attempt, no re-roll needed | **54.15** (cap 150) |
Dry runs (¥0) before each paid run showed the estimate (¥9.5 / ¥47) fitting both caps. No run was cancelled, no permission was refused. Run 1: sheet ¥7.65 (estimate 9.5). Run 2: Tripo ¥46.50.
* `scripts/profileart/h3d.mjs` = `a3d.mjs` with its own ledger, hard cap min(150, jobs.totalCapYen), `approved` flag and a REQUIRED explicit id list for a paid run; hooked into `make.mjs` as TASK `h3d`; jobs in `h3d-jobs.json` (`h3d-jobs-gen.mjs`).
* The sheet (`profile-human-3d/human-turnaround-sheet.webp`) is a clean three-view: same height, same ground line, no ears / nose, sunglasses arm in the side view. Tripo built a matching mesh: the head is a plain round ball with the glasses and the blush painted, the robe has hood, trim and tassels; no stray limbs, no double features (the animals needed re-rolls for tails; the human needed none).
* Free steps: `a3d-process.mjs` (weld, 11,000 triangles, yaw -90 so the figure faces +z, height 1.0, feet y = 0, 1024 albedo; reused unchanged), `h3d-masks.mjs` (UV region masks, adapted from `a3d-masks.mjs`: same front-projection calibration + kNN labelling, without the animal-specific clean-ups), `h3d-headmap.mjs` (radial surface map of the head), `h3d-ears.py` (ear bake), `h3d-shots.mjs` etc. (QA).

## 2. The base model (`apps/web/public/human3d/human.glb`)
`a3d-qa.mjs`: 1 mesh, 1 material, **11,000 triangles**, 7,522 vertices, texture 1024x1024, 0.46 MB, size 0.49 x 1.0 x 0.34, feet exactly on y = 0, height 1.0, positive signed volume (outward winding), 0 degenerate triangles, **0 % open edges by position** (watertight), 110 UV islands, texel density p5 / p50 / p95 = 491 / 647 / 779 (0.36 % of triangles stretched), same numbers class as the animals (dog: 475 / 626 / 763). Proportions: chibi, head about 0.30 of the height, round bald head (x +-0.158, z -0.167..0.170, y 0.70..1.0), glasses frame in front of it.
Region masks (`h3d-masks.mjs`, 3 opaque RGB 512 PNGs, iOS-safe like the animals): maskA = robe, trim (cream / gold lattice and hood lining), boot cuff; maskB = skin (face, neck, hands), skin line (outline texels touching skin), blush; maskC = omega mouth ink. Labelled with the 2D region map of the frozen base (`base.region.png`: ids 1 / 12 robe, 11 lining, 3 boot cuff, 9 / 13 skin, 10 line, 7 blush, 8 mouth) through the front projection (calibration cx 508, by 1449, sx 1270.5, sy 1294; 78,110 training texels), then a kNN over colour / position labels the back, sides and hood. Region means measured on the 3D albedo (`human.stats.json`): robe L .823 C .126 h 86, trim .948 / .044 / 89, boot .835 / .128 / 87, skin .897 / .060 / 65, blush .886 / .060 / 45. Debug picture: `profile-human-3d/human-mask-labels.jpg`.

## 3. Recolour: one ShaderMaterial, 4 textures, 1 draw (`apps/web/lib/human3d/humanMaterial.ts`)
* robe / trim / boot: the animals' gradient map (`regionTarget`, the GLSL twin of `recolourAnimal.ts`) around each region's own mean, outline protection window, tints = `basePalette(colour)` of the 8 member colours (the same palette as the animals and the 2D parts maker).
* skin, skin line, blush, mouth ink: a GLSL port of the 2D skin mapper (`scripts/profile/hparts-skin.mjs` `makeSkinMapper().apply`, `SK_TUNE`): 12 skin tones (the 2D `SKIN` table), per-tone ink colour, mouth ink colour, blush hue / chroma, neck / hand shading (model y < 0.714), looks switch the blush (soft: stronger and redder on dark tones; normal / bold: base blush off).
* All maths on raw sRGB bytes (NoColorSpace textures), like the animals. `setSkin(tone, look)` / `setRobe(tints)` only change uniforms (no rebuild).
Parity (dE x 100, OKLab; `h3d-parity.mjs`, `h3d-uvparity.mjs`; software GL; 2D = `hparts-compose.mjs` unwarped base, no hair / ears / glasses):
| region | method | result |
|---|---|---|
| skin | front orthographic render vs 2D, 2D region map eroded 5 px, 12 tones | mean **1.72**, max 2.28 |
| blush | same | mean 1.53, max 1.90 |
| robe / trim / boot | UV space (shader dump x mask weights vs 2D region mean, 9 colours) | **1.52 / 0.83 / 0.57** (vs the target tint: 1.95 / 2.42 / 0.79; the 2D itself is 0.48 / 2.34 / 0.43 from its target) |
| robe / trim / boot | front render at the 2D region positions (geometry differs: arms, hood, lattice) | 5.1-5.6 / 2.5-3.3 / 2.3-3.1: not a recolour error (the Tripo robe is a different drawing under the same label), listed for completeness |
A dE of 2 (x100) is about what the eye separates; the animals were 0.7-2.7. Skin is the number that matters for people and it is 1.7. Sheets: `human-skins.jpg`, `human-colours.jpg`.

## 4. Parts in 3D
Common: one merged geometry with per-vertex sRGB colour = **1 draw** for hair + beard + covering, a cheap painted-outline darkening at grazing angles, built on the REAL head surface: `headmap.json` (72 x 37 first-hit distances of rays from the head centre, `h3d-headmap.mjs`), so shells follow cheeks / chin / forehead of the Tripo head; the contour warp is applied to the surface point. Recipes (ids = 2D catalog ids, `catalog.json` untouched): `design/concepts/moon/human-parts/3d/human3d.json`; code `apps/web/lib/human3d/parts.ts`.
| part | 3D recipe | triangles |
|---|---|---|
| hair-short | cap, hairline front 34 deg / side 8 deg / nape -16 deg, scale 1.07 | 1,008 |
| hair-bob / hair-long | cap + curtain behind the head (to y .735 / .585) | 1,400 |
| hair-curls (afro) | cap scale 1.36 with two-frequency bumps | 1,440 |
| hair-bun | cap + ball | 1,288 |
| beard-full | band jaw to ears, window for the mouth (grid lines 4 x 3 deg) | 1,400 |
| beard-goatee | patch under the mouth | 168 |
| hijab | wrap with a smooth oval face opening + shoulder drape (hides the hair, like the 2D rule) | 1,280 |
| turban | rolled cap, diagonal wrap bands, knot (hides hair) | 1,344 |
| ears (8 animals) | **inflated painted sprites**, see below | 516-1,244 (4 parts for sheep) |
Hair colours = the 14 2D colours (hex), beard "same" / own, cloth = the 12 cloth colours or the robe tint. Ears sit on the hair / cover shell by the crown factor q (hair 1.07, afro 1.4, hijab 1.1, turban 1.13), the 2D rule `earPlacement`.
**Ears**: the 8 animals' ears are the same 20 painted 2D parts (`human-parts/ears/*.webp` + `.lab.png`), baked by `h3d-ears.py` into one 1024x512 atlas + one coverage / inner-region mask (opaque RGB, colours bled into the transparent area) + a coarse grid mesh per part (about 10 cells on the long side) with a puff thickness. At run time (`ears.ts`) a part is placed with the 2D rule (root uv on the head ellipse, rootPx, `ear-fit.json` puffy bald fit), draped on the head (hidden inside the head outline, curving back outside it) and inflated (front and back sheet meeting at the painted silhouette; the shader discards coverage < 0.5, so the outline is the painted one). The inner region is recoloured with the member colour (region `ear`, same gradient map as the animals). Result: front view = the 2D ears, identical identity; no new art, no Tripo cost. PROFILE-HUMAN-PARTS.md A4 had planned "tiny procedural shells, silhouettes only": the sprite route is better looking and cheaper.
**Contour** (`loadHuman.ts` `warp`): vertex scale of the head (smooth weight 0 below y .69, 1 above .74, y about the chin 0.70) with x / y / z = round 1.17 / 1.015 / 1.08, wide 1.25 / 1.0 / 1.12, slim 1.08 / 1.03 / 1.05 (from the 2D puffy bakes' head radii 236 / 252 / 218 px against 202 of the unwarped base). The sunglasses keep their size (weight around the lens centres and the bridge, like the 2D maker re-drawing the glasses unwarped), so the lenses stay round. Hair / covering / ears / decals follow because they use the warped surface.
**Looks** (`looks.ts`): ONE decal patch (16 x 8 grid, 256 triangles) laid on the real head surface with a canvas texture painted in art space from the SAME sprites (`public/profile-default/looks/*.png`), the same placement rule as `looksOverlay.placementsFor` / `compositePlacements` and the same tints as `hparts-looks.mjs` (auto cheek tint: natural pink on light tones, skin-derived rose on dark; brow colour from the hair; swirl tint from the robe's boot tint). Lens centres and cheek centres are measured on the frozen base and mirrored about the face axis (the symmetric-anchor idea of `a3d-looks` / `a3d-lenses`), so left and right are exact mirror images by construction; the patch follows the contour. soft = lashes (+ blush material change), normal = round swirl cheeks, bold = wolf swirl + brows.

## 5. Budgets (measured with `renderer.info`, software GL, `h3d-shots.mjs perf`)
| budget | target | measured |
|---|---|---|
| base triangles | <= 11k | 11,000 |
| part triangles | <= 1.5k each | 168 - 1,440; ears <= 1,244 for the 4-part sheep set; look patch 256 |
| draw calls | <= 5 | **4** (base, hair+beard+cover, ears, look decal) |
| textures | <= 1024 | albedo 1024x1024, masks 3 x 512x512, ears atlas + mask 1024x512, look canvas 512x256 (7 textures) |
| GPU memory | <= 20 MB | about **16 MB** with mips (5.6 albedo + 4.2 masks + 2.8 + 2.8 ears + 0.7 look) |
| typical spec (short hair, cat ears, normal look) | | 12,884 triangles |
| worst spec (afro + full beard + koala ears + bold look) | | 14,676 triangles |
| assets (`public/human3d`) | | 1.4 MB (glb 463 KB, ears atlas 554 KB, masks 144 KB, jsons 110 KB) |
Software GL (swiftshader) frame times are not meaningful; **no real-GPU / real iPhone measurement was possible**. The recolour shader is the animals' shader plus the skin mapper (more ALU per texel on the face and hands); it runs the gamut search only for texels with a region weight. Compared with an animal (1 draw, 11k triangles, 4 textures) a full human is 4 draws, +2-4k triangles, +3 textures.

## 6. QA (iPhone portrait 390x844 dsf 3 first, then 360x780 and 430x932; sheets in `profile-human-3d/`)
Several check -> fix -> re-check rounds (listing the findings that changed the code):
1. First composite: the contour warp wrote floats into quantised (normalised int) positions -> garbled mesh. Fixed (float position attribute).
2. Contour warp stretched the sunglasses into ovals -> weight that keeps the lenses (round again in `human-contours.jpg`).
3. Shells floated / hid inside the head because they used an ellipsoid -> radial surface map of the real head.
4. Beard: hidden at first, then a blocky mouth hole -> regular 4 x 3 degree grid with the mouth window on grid lines.
5. Hair strands invisible on black hair -> small additive shading term; curtain hair had a skin gap under the cap -> curtain starts above the cap rim.
6. Hijab face opening was stair-stepped -> vertices projected onto the opening edge; drape shrunk from a plate to the shoulder width.
7. Ears: fit uses the 2D bald fit table + the crown factor q; 4 sheets (ears 8 x front + 60 deg) and the turn sheet / video checked for floating ears: none floating; side views show the ear as a thin plate (see weaknesses).
8. Triangle budgets: hijab 4k+ -> 1.3k, hairs 2.2-2.3k -> 1.0-1.4k, look patch 1,024 -> 256, ear meshes halved (10 cells).
Checked at 360x780 / 430x932 (`human-phone.jpg`), the real lab page through the Next-free harness (`human-lab-page.jpg`: pickers, query), 12 tones, 8 ears, 6 hair states, beards / covers, 3 contours x 3 looks, 8 robe colours, side by side with the 2D maker (`human-vs-2d.jpg`) and with the animal 3D (`human-vs-animal.jpg`: the human in dog / cat / rabbit / wolf ears next to the real animal: same family, same robe, same ears), 36-frame turn video (`human-turn.mp4`).
Unit test `apps/web/lib/human3d/assets.test.ts` (files, PNG colour type 2, stats, ear part counts, ids against the 2D catalog) was written but could not be run in the sparse worktree (no node_modules); `tsc` was not run against the whole app (the harness bundles the real modules with esbuild, no type errors in the shared types check except missing `@types/three` in the scratch config).

## 7. Weaknesses (honest)
* **Hair / beard / covering are the weak part.** Cap-like hair with a ribbed-beanie look (the strands run radially), a hand-cut jagged hairline, curtain hair as a flat panel from behind, the afro as a flat-topped bumpy cap, the hijab drape plate-like, no hair texture or strand highlights; next to the 2D art (`human-vs-2d.jpg`) this is visibly simpler. Only 5 hairs, 2 beards, 2 coverings of 20 / 8 / 8.
* Structural styles (braids, twists, locs, cornrows, puffs, space buns, plaits) have no 3D equivalent yet; the cheapest honest fallback is a nearby simple style (a "puffs" -> bun, "twists" -> curls), which would not match the 2D look.
* Ears are flat inflated sprites: the front view is exact, but side views show a thin plate with a little thickness and no real back; 2D situation fits (per hair / cover) are approximated by one crown factor (some ears sink into the afro / turban in side views). Dog ears sit high.
* Contours are a scale of the head (7 % steps like the 2D numbers); no cheek / jaw shaping; the skin around the lenses stretches while the glasses do not.
* The mouth ink is baked in the Tripo texture: faint on the darkest tones (the 2D palette is the same); dark-skin ink / blush transitions are good but the outline of the hands is thin.
* One body only (the 2D maker also has one). Tripo's re-baked robe trim is softer than the painted trim.
* Not tested on a real device GPU: the look decal uses a canvas texture with alpha (premultiplication on iOS Safari has to be checked once; the masks and the ear atlas are opaque RGB on purpose).
* The hair shells use the radial map of the unwarped head: a very different head (a future body variant) needs a new `headmap.json`.

## 8. Decision gate
**PARTIAL.**
* GO (build it): base + skin + robe + ears + contour + looks. These match the 2D maker numerically, fit the budgets (4 draws, 13-15k triangles, about 16 MB), cost ¥54 once and nothing per user.
* PARTIAL: hair / beard / covering as simplified procedural shells for a subset (the owner decides the subset; recommended first release set: short, bob, long, afro, bun + full beard, goatee + hijab, turban, beanie, cap = what is done + 2 easy ones). Everything else stays 2D-only (the 2D avatar remains the product; 3D is shown where the 3D figure is needed, e.g. the plaza / hero).
* NO-GO as "all 20 / 8 / 8 parts with the 2D painting quality in 3D": that needs per-style artists' work or a much richer procedural system.
Remaining estimate for the PARTIAL version in the app (not done here): paid **¥0** (reuse the base), optional ¥47-56 for a second base or one re-roll; engineering about 4-6 weeks for one person: ~10 more hair / beard / cover shells and their QA (1-2 days each), per-situation ear fit (2 days), the picker + member-figure integration (Phase D, 3-5 days), real-device GPU QA (2 days). If the owner wants 3D hair at 2D quality, the only paid route found is Tripo per style (¥47 each, fused to the head, not separable, no recolour: not recommended).

## 9. Reproduce
* Paid (ids explicit, dry first): `profileart-lab.yml` dispatch with `task=h3d animals=humansheet` / `humantripo`, `max_yen`, `dry=1|0` (`gh api repos/<owner>/<repo>/actions/workflows/profileart-lab.yml/dispatches`, inputs `task`, `max_yen`, `animals`, `dry`); ledger `spent-h3d.json`.
* Free: `h3d-split.mjs human <sheet>` -> Tripo ids -> `a3d-process.mjs raw.glb out.glb --yaw -90` -> `h3d-masks.mjs out.glb <dir>` -> `h3d-headmap.mjs` -> `h3d-ears.py apps/web/public/human3d`; publish into `apps/web/public/human3d/`.
* Lab: `/lab/human3d?skin=3&hair=short&hc=2&beard=full&cover=hijab&ears=dog&look=normal&color=sakura` (also `bc`, `cc`, `turn=0`, `view=<deg>`, `bg=<hex>`); real component `apps/web/components/human3d/Human3dLab.tsx`, loader `apps/web/lib/human3d/loadHuman.ts`.
* QA: `scripts/profileart/h3d-harness/run.sh` (esbuild bundles, serves from a static server), `h3d-shots.mjs <out> phone,turn,skins,ears,hair,covers,contours,looks,colours,animal,cmp,perf,video`, `h3d-cmp2d.mjs <dir> par|vis`, `h3d-shots.mjs ... ortho,uvdump`, `h3d-parity.mjs`, `h3d-uvparity.mjs`.

## Round 5 (2026-12-28): one head
The 3D human has ONE head scale now: `CONTOUR_SCALE = { raw, mochi: [1.17, 1.015, 1.08] }` (= the former `round`, the proportions the owner likes; `headOf` / `warp` read any of `mochi` / `round` / `wide` / `slim` / absent as `mochi`, `raw` = the unwarped model for tooling). The `wide` (1.25 / 1.0 / 1.12) and `slim` (1.08 / 1.03 / 1.05) scales and the contour buttons of `/lab/human3d` are gone; `?contour=` still parses (mochi default, `raw` allowed). The 2D mochi bake was matched to THIS head, not the other way round: head radii 234 / 209 px (3D round 236 / 212), lens 0.226 x head width, head width 0.354 x figure height (PROFILE-HUMAN-PARTS.md ROUND 5, measured table; sheet `human-parts/sheets/r5-compare.webp`). Test: `lib/human3d/assets.test.ts` (retired ids and an absent contour give the same head).

## Round 6 (2026-12-28): cuteness vs the animals, typical hair first (free, ledger untouched: ¥54.15 of the ¥150 cap, ¥95.85 left unspent)
Owner decision: keep the human type and polish it until it is in the animals' family. Rules followed in every sheet: 3D renders only (lab loader `lib/human3d`, animals `lib/animal3d`), iPhone portrait 390x844 dsf 3 first; no old oversized-head / oversized-glasses versions (the 3D proportions of `human-phone.jpg` are unchanged: head, lenses, body); the MOST COMMON people first (natural black / dark brown / brown / light brown hair, short / pixie / wavy / bob / long / ponytail, ordinary skin tones 0-7, a few ordinary beards), rare cases (bald, fantasy colours, afro, bun, hijab, turban) on a later sheet; human next to dog / cat / rabbit at the same size.
Sheets (all in `profile-human-3d/`, `git show origin/<branch>:<path>`; reproduce with `scripts/profileart/h3q-shots.mjs`): **`h6-phone-390x844.jpg`** (native 390x844 dsf 3, 4 people), `h6-common-front.jpg` / `-3q.jpg` / `-back.jpg` / `-heads.jpg` (8 ordinary people, 390x844 dsf 3 tiles), `h6-common-sizes.jpg` (390 / 360 / 430 / 820 layouts), `h6-common-turn.mp4` (96 frames, 8 people x 12 yaws), `h6-hair-colours.jpg` (6 styles x 4 natural colours), `h6-vs-animal.jpg` / `-heads.jpg` (human with dog / cat / rabbit ears next to the real animal, same size), `h6-cute-before-after.jpg` (previous build | this build, same specs), then the rare cases: `h6-rare-front.jpg` / `-3q.jpg` / `-back.jpg` / `-heads.jpg`.

### 1. Diagnosis (side by side renders, `base1.png`-style grids; numbers from `metrics` runs on 390x520 dsf 2 head close-ups, same camera, skin tone 1 / 3 bald, no hair, no ears)
| aspect | animals (dog / cat / rabbit) | human before | why it matters |
|---|---|---|---|
| surface micro texture (mean high-pass energy of the face, 8-bit lum, painted edges excluded) | 1.67 / 1.14 / 0.65 | **0.59** (tone 1), 0.58 (tone 3) | fur / felt grain: the human skin was a flat airbrushed ball, lowest of all four |
| shading | painted fur shading + soft pale muzzle / cheek puffs, silhouette fuzz | `uShade = 0`: unlit albedo, no rim, no ambient dark under the chin | animals read as plush, the human as a plastic egg |
| face colour | cream muzzle (lum 222 cat / rabbit), warm fur (dog 172, saturation 0.46) | skin lum 220 / 200, saturation 0.20 / 0.27: same family, no two-tone face | forehead vs muzzle tone difference is missing |
| head silhouette | wide at the cheek (puffy, snout area), tapering chin | widest at the glasses line, slim jaw: half-width ratio y 0.72 / y 0.88 = 0.76, y 0.74 / 0.88 = 0.91 | the "egg" read; the mochi scale only scaled the head, no cheeks |
| ears | part of the head fur | sprites on a cap, a visible shelf where the cap meets the skin (cap edge coincident with the skin -> z-fighting, ragged hairline) | "wig on a ball" |
| hair | n/a | cap with radial ribs, jagged hand-cut hairline, flat curtain, flat vertex colour, no sheen | the biggest single reason the human looked cheap |
| mouth / glasses / body | omega mouth, round lenses, mitten paws | identical drawing (same Tripo family) | NOT a cause: same size / placement; the 3D proportions the owner likes stay |
| lighting parity | both unlit albedo | same | not a cause, but the animals carry the shading in their texture and the human did not |
### 2. Fixes (free, all in code, no new asset, no UV change)
* **Skin shader** (`humanMaterial.ts`, "cute pass"): peach-fuzz / felt micro texture (3 octaves of object-space noise, fwidth fade so it does not shimmer), rosy wrapped shading (shadow tint 0.91 / 0.80 / 0.84, darker under the chin), soft warm fuzz rim, a pink cheek-puff gradient (object-space blob) under the cheek swirls, a lighter cream lower face and a slightly deeper forehead (two-tone face). The robe gets the felt + a lighter rim. Skin-tone parity is kept (skin 12 tones mapper untouched, the cute pass multiplies afterwards: mean lum +2).
* **Cheek morph** (`parts.ts` `cheekDelta`, shared by the base warp and the part shells): fuller cheeks (out 0.017, forward 0.010, gaussian at y 0.762, lens areas excluded so the glasses keep their round shape; UV stable, positions only). Measured width (half-width, model units): y 0.74: 0.160 -> 0.164, y 0.76: 0.168 -> **0.177** (+5.8 %), y 0.72: 0.135 -> 0.141; the widest row is now the cheek line (0.177 vs 0.180 at the lens line) instead of 0.168 vs 0.178. A chin-lift term exists (`chinLift`) but is 0: lifting the chin made a visible jowl crease at the neck, so a shorter chin was rejected.
* **Typical hair rebuilt** (`hair3d.ts`): `short`, `pixie` (side fringe), `wavy` (medium, side part, jaw length), `bob`, `long` (front locks + back curtain), `ponytail` (tapered tube + tie), all as thick puffy shells (crown 1.11-1.14 x the head), a smooth analytic hairline (no ribs), thickness 1.035 at the hairline (no z-fight), root-dark -> light gradient in vertex colour, in the shell shader: strand streaks (noise stretched along y), a broad sheen band (visible on black hair), warm fuzz rim, soft wrapped light, only a faint grazing darkening (no hard ink). Curtains start inside the cap and grow out (no ridge), the nape is covered for short styles. Natural colours 0-3 (black, dark brown, brown, light brown) are what the sheets show first.
* **Beards** (`parts.ts`): `full` (short beard, one connected U-shaped jaw band with a smooth top edge, no stair steps), new `stubble` (skin-mixed shadow), new `moustache`, `goatee` unchanged. The builder now gets the skin colour (stubble).
* Old styles (afro `curls`, `bun`, `hijab`, `turban`, other beards) are unchanged except the shared shell shader and the cap edge fix (1.03 at the rim): rare cases stay for a later round.
* Ears: unchanged code; the crown factors follow the new hair (`HAIR3D_Q` 1.11-1.14); no ear floats in the 8-person sets (front / 3-4 / back).
### 3. Numbers after
| measure | before | after | animals |
|---|---|---|---|
| face micro texture (tone 1 / tone 3) | 0.59 / 0.58 | **0.98 / 0.76** | 1.67 / 1.14 / 0.65 |
| face saturation / lum (tone 3) | 0.27 / 200.5 | 0.27 / 204.7 | 0.46 / 0.15 / 0.18, 172 / 222 / 222 |
| half-width at the cheek line y 0.76 | 0.168 | 0.177 | |
| triangles (typical: short hair, cat ears, normal look; measured `renderer.info`) | 12,884 | **12,900** (bob + dog ears 13,496; long + full beard + koala ears + bold look 14,268; was 14,676 for the old worst case) | |
| parts <= 1,600 tris each (`scripts/profileart/h3q-budget.mjs`, runs in node) | hair 1.0-1.4k | short 1,024, pixie 1,152, wavy 1,536, bob 1,600, long 1,600, ponytail 1,536, curls 1,440, bun 1,288; beards 168 / 192 / 672 / 784; hijab 1,280, turban 1,344 | |
| draw calls (measured) | 4 | **4** (base, hair + beard + cover, ears, look); 7 textures, all <= 1024 | |
| textures | 7 (all <= 1024) | 7 | |
| typecheck | | `tsc --noEmit` strict over `loadHuman.ts` + `hair3d.ts` clean (scratch tsconfig); unit test extended (`assets.test.ts`: every hair / beard within 1,600, cheek morph bounds), not run (no node_modules in the sparse worktree) | |
### 4. Honest assessment
Hair and skin now read as one soft family with the animals at phone size (`h6-phone-390x844.jpg`, `h6-vs-animal.jpg`): the human no longer looks like a bald plastic egg with a black cap. It is still LESS fluffy than the animals: the face is a smooth round head with felt grain, not fur (texture energy 0.76-0.98 vs dog 1.67 / cat 1.14, equal to the rabbit); there is no muzzle; the head is much larger than the animals' heads (the proportion the owner chose). Hair is a shell: strands are a shader effect, silhouettes are clean but plain (bob / long curtains are flat panels with a straight front edge seen from the side; the side view of a ponytail from the back is a bar). Dark skin tones lose chroma in the felt pass (the 2D tone table is the same). Not measured on a real GPU (software GL only); the cute pass adds 3 noise octaves + fwidth per skin / robe texel, a few ALU more than before.
**Base re-roll (sheet ¥7.65 + Tripo ¥46.5 = ¥54.15, total would be ¥108.3 <= ¥150): not needed yet and not run.** The free fixes closed most of the measured gap (texture 0.58 -> 0.76-0.98 against 0.65-1.67, cheek width, hair); the remaining gap is the base mesh's smooth head without a muzzle / fur edge, which only a re-roll with a "mochi cheeks, felt fur-like skin, animal-family" sheet prompt can change, and it could also lose the head / glasses proportions the owner likes. Recommended order: owner looks at the phone sheet first; if the face still feels less cute than the animals, spend the ¥54.15 on one re-roll (dispatch-only, approved flag, explicit ids, dry run first) and compare against this build.
### 5. Remaining weaknesses
Curtain hairs (bob / wavy / long) are hard-edged panels from the side; `pixie` is close to `short` with a lowered fringe; the shells use the radial map of the unwarped head; stubble and moustache are simple; `wavy` has no real waves; ears sit on the shell by one crown factor; rare styles (braids, locs, twists, cornrows, puffs, space buns, covers) are as before or missing; hands are the base's paws (mitten-like already). Every other number in sections 1-8 is from the spike and is unchanged. Tools: `h3q-shots.mjs` (sheets, video), `h3q-budget.mjs` (budgets), `h3d-harness/entry.ts` `profile()` (head cross sections); lab `/lab/human3d?hair=ponytail&hc=1&beard=stubble&skin=3` (the pickers list the new ids).
