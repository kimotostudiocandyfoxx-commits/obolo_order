# Saturn visual quality plan (My Saturn: from "placeholder" to production level)

Status 2026-12-30. **Docs only: no code, ¥0, no paid generation, no workflow dispatch, no release.** Branch `claude/solar-system-home-planets-ew766y`.
Paths: `W/` = `apps/web/`. Sources read on origin: `W/components/saturn/{world,paint,interiorWorld}.ts`, `W/lib/saturnplay/config.ts`, `W/lib/saturn/{props,propMaterial}.ts`, `W/lib/saturn/saturnAssets.test.ts`, `W/public/saturn/*`, `scripts/profileart/saturn-jobs.json`, `saturn.mjs`, `design/concepts/moon/profile-art/spent-saturn.json`, `SATURN-DESIGN.md`, evidence images in `design/spec/moon-core/saturn-assets/`. `SATURN-EXPLORE-DESIGN.md` and the showtime-sofa work are **not on origin yet** (checked), so explore and sofa items rely on the owner's wishes and are marked "depends".
Limits of this plan: ratings come from code and the evidence stills (software GL), not from a real phone. Real-device speed is unknown (see section 0, g).

Unit costs used (from the ledger `spent-saturn.json`): image (Runware GPT image) mean **¥9.0** (23 images, range ¥7.5-10.9; planning figure ¥8.6-9.0); Tripo model **¥46.5** each (4 made: T1, T1e, T2, T3); a 3-view/turnaround source image ≈ ¥9.0 per model. Ledger so far **¥392.94** of cap ¥500 (`saturn-jobs.json` `totalCapYen`; SATURN-DESIGN D14 still says ¥400). Rate 155 JPY/USD.

---

## 0. Do first (dependencies): what must be settled BEFORE paying for models/textures

Rule: **never pay for a model or a texture whose final size, position, growth role or camera distance can still change.** Each paid item below is made at final scale, with the right texel density, and with its variant count known. Order of 0.x is the order to do them. All of 0 costs ¥0.

### 0a. Layout / scale freeze

Numbers live in `W/lib/saturnplay/config.ts` (`MY_PLATE`, `OSHI_PLATES`, `BRIDGES`/`bridgeSpec`, `CAM`) and `world.ts` (`HOUSE_S`, `COTTAGE_S`). Status as I read them:

| Item | Current value | Status |
|---|---|---|
| Rider/trike length `TRIKE_LEN` | 1.7 u; trike GLB (scooter body, wheel wells) owner-approved | **FINAL** |
| House prop size | 3.6 u tall at unit 1, `HOUSE_S` 3.7 (≈13 u tall incl. horn) | **FINAL-ish** (owner called the look good; the door/ramp bottom has a visible broken plank in the GLB, see inventory) |
| Cottage prop | 1.9 tall x `COTTAGE_S` 1.55 | **MOVING**: depends on decision 0c |
| My Record `R` 15.4, label 7.1, lane mid 10.8, laneW 2.2, 3 lanes | shrunk by the owner on 12-29 ("much smaller") | **FINAL unless owner objects** (lap ~10 s, yaw cap tuned) |
| Favourite record `R` 8, ring distance 38, lane mid 5.1, laneW 1.45 | set 12-29 | **FINAL unless owner objects** |
| Bridge (arch profile: deck top 2.9, ramp 23 deg, fan 3.4 to 6.2 wide, plinth 1.6 high, ramp foot z 22.6) | **changed in rounds 4-5 on 12-29/30** (plinth 3.7 to 1.6, ramp start moved to the rim, `bridgeSpec` for all 9) | **MOVING (last churn)**: freeze for 2 weeks after the sofa lands |
| Tonearm pivot (7.6, 21.2) right of the ramp | moved with the ramp | **CONFLICT**: the owner chose the showtime sofa at the **right of the bridge entrance** (12-30), which is exactly where the tonearm stands. Decide: sofa goes beyond the tonearm (x ≥ ~11, z ≈ 22-25) or the tonearm moves. See Q1 |
| Moon furniture slot (-5, 17.5), left of the road | set 12-29 | FINAL |
| Camera: sky fov 38 / dist 42 / pitch 33; chase fov 62 / height 3.0 / behind 6.4 | tuned on software GL only | **MOVING until a phone test** (affects every texel-density and LOD number) |
| Mesa/cypress scatter radii (mesa foot kept clear of records, 12-30) | moved today | MOVING (procedural, no cost to change) |
| Interior (`interiorLayout.ts`: `IN`, `TURN`, helix) | owner-approved concept IN1 | FINAL layout; props missing |
| Explore scene (courses, winged Bati, gates) | design doc being written by agent `a031b887f106653b7` | **NOT DEFINED**: do not pay for explore models yet |
| Showtime sofa | being built by agent `a9c2923afb6cad92b` (Moon/Jupiter sofa pattern: `components/showtime/meadowSofa.ts`) | **IN PROGRESS**: do not model a Saturn sofa until it lands (it may reuse the procedural one) |

Action: the coordinator posts one "FROZEN numbers" block (copy of the table above after owner answers) at the top of `SATURN-DESIGN.md`; asset prompts quote those numbers (e.g. "plinth top 1.9 u, bridge door 3.4 u wide"). A test (`saturnAssets.test.ts` extension, section 4) pins the numbers so a later change fails CI loudly instead of silently invalidating paid art.

### 0b. My Record growth stages (decision needed BEFORE house/plinth/prop work)

Owner rule: every planet's "My ~" place has **8 growth stages** at works-count thresholds **1-3-6-11-20-33-55-88** (plus stage 0 = the sprout/empty). The Jupiter reference (`W/components/meadow/myTreeGrowth.ts`, `lib/meadow/treeGrowth.ts` `stageOf`) is **ONE base tree + additive procedural tiers** (fuller crown pieces copied outward, branches, a small props mesh, vertex colours), never 8 models. Saturn has no growth design yet; it decides how many house/plinth/prop assets we model.

Three cheap options (all keep the existing house GLB as the base):

| Option | What | New assets | Cost (base) | Draw/tri impact | Verdict |
|---|---|---|---|---|---|
| **G1 additive tiers on the fixed base (recommended)** | Stage 0: plinth only with a small record "seed" (house hidden or a small shed = scaled house?). Stage 1-8 add, cumulatively: plinth rings (cream drum + brass band tiers, procedural, same code as `bridgeParts`), brass posts count (reuse the 22 rim posts: 6 to 22), pennant strings, flower beds/shrubs ring (procedural + atlas), lanterns, a second small horn, a banner, record-stack props. Horn/house stay as the real GLB | 1 painted atlas (¥9) + **1 prop-kit Tripo model** (lanterns + bunting + pot kit, ¥55.5) + optional 2nd kit later | **≈ ¥64.5** (kit model optional: ¥9 only if the kit is procedural) | +1 draw (props mesh), ≤ +3k tris at stage 8 | **Recommended**: matches Jupiter, cheap, scales, nothing redone later |
| G2 three house models (small / medium = today / grand) + additive trims | 2 new Tripo houses; swap at thresholds 1-3 / 6-20 / 33-88 | 2 models + 2 three-views | ≈ ¥111 + ¥18 = **¥129** | same draws, different tris | Fallback if the owner wants a visibly different building at big stages; swaps feel jumpy |
| G3 eight separate houses | 7 new models | 7 models + 7 views | ≈ **¥390** + 2.4 MB of GLB, 8 loads | heavy | **Reject** (cost, download size, no continuity) |

Needs: owner picks G1 (Q2) and the 8 stage looks are described once (a one-page table: stage to what appears). Cottages (favourite records) do **not** grow (they are other people's places keyed by genre), only My Record does. Visited plazas (other users) show their real stage, same as Jupiter (`stageOf` is already the single source of truth; reuse it for `planet='saturn'`).

### 0c. The 8 favourite cottages: distinct models vs one model + genre variation

Today: ONE Tripo GLB (`fav-cottage.glb`, 3.1k tris, 297 KB, 1 material) instanced x8 (`world.ts` `cottageInst`), differences = the plate pastel (vertex colour) and a floating word flag. They all look identical, which the owner will notice once everything else improves.

| Option | Cost | Notes |
|---|---|---|
| **V1 one model + genre kit (recommended)**: same cottage; per-genre **roof colour/tint via an instanced colour attribute** (`setColorAt` works with the existing material), plus a small genre **prop/sign** from one painted 4x2 atlas (the 8 genre marks, see 0d) as a billboard-free flat quad or tiny procedural prop (a bowl, paw sign, cloud, leaf, heart, gamepad, speech bubble, bars) | ≈ ¥9 (atlas, shared with 0d) + ¥0 code | +1 draw (props merged), +~300 tris |
| V2 four distinct cottages (2 genres each share a model) + colour | 3 more models + views ≈ ¥167 | Tier C |
| V3 eight distinct cottages | 7 models + views ≈ ¥390 | Tier C, only if the owner wants "8 different houses" |

Decide V1 now so no cottage Tripo model is paid twice.

### 0d. Genre marks and Saturn UI marks: fix ONCE

`markAtlas()` (`interiorWorld.ts`) paints the 8 genre discs procedurally (food bowl, paw, cloud, leaf, heart, gamepad, speech bubble, voice bars). They are used on interior pedestals, and conceptually on cottages/flags/chips. Decide the final icon set now (owner OK of the 8 drawings; they must stay identical in UI chips, the word flags, the cottage props, the pedestals and the explore signs), then **paint once** at 512x256 (1 image, then a crisp 4x2 atlas at 1024x512) and use that atlas everywhere. Likewise: orb avatar icon framing, plaque style, chip style (cream paper, lilac ink, no emoji). Cost ¥9-18.

### 0e. Explore-mode assets depend on the explore design

Winged Bati (wings on the existing trike body), the Mario-Kart-like record courses seen from the sky, start gates, signboards, flags/posts, the course ribbon texture: **do not start any paid job until `SATURN-EXPLORE-DESIGN.md` states** (1) camera height and speed over the courses, (2) how many courses are visible at once (each is a record ribbon: instanced mesh + painted label), (3) start gate size relative to a ribbon width, (4) the explore scene's own draw/tri budget. Until then: only the zero-cost kit sketch in section 2 (procedural ribbon, gate, posts).

### 0f. Free quick wins, pipeline and test readiness, CI

- Do the section-5 quick wins first: they change texel density, LOD choices and the look of everything we would otherwise pay to texture.
- Pipeline exists: `scripts/profileart/saturn.mjs` (job runner, guards: `approved:true`, explicit job ids, cap enforced before each paid call, ledger), `saturn-split.mjs` (split a 3-view sheet), `saturn-unpack.mjs` (GLB from the ledger json), `saturn-process.mjs` (decimate/texture to the budget), `saturn-recolor.mjs` (recolour variants, ¥0), `saturn-qa.mjs`, `saturn-harness/` (QA stills at iPhone sizes, `shots.mjs`). **Gap**: the job set has no "texture" or "seamless tile" job kind and no "image edit" kind for the sky stitch; add them (jobs of kind `image` already accept `refs`, so edit-style jobs are possible; seamless tiling is a post step in `saturn-process.mjs`, ¥0).
- `W/lib/saturn/saturnAssets.test.ts` only pins trike (6000), house (8000), cottage (4000) tris, 1 mesh / 1 material / 1 JPEG, and anchors. Extend (section 4) with texture-size, file-size and new prop budgets **before** adding assets.
- CI: the web `screens` typecheck currently fails in Saturn files (being fixed by another agent). Do not add new asset tests or paid models on a red CI; confirm green first.

### 0g. Real-device performance is unknown (safe approach)

Measured only with software GL: sky view ~25 draws / 58k tris, race ~26 draws / 52k (limits 45 / 80k) (SATURN-DESIGN PERF). The owner can test **only the released production build** (`/saturn?saturn=1` works there). So we cannot iterate on a phone; we must ship safely-conservative defaults and let the app measure itself.

Proposal (all ¥0, before Tier B):
1. **Conservative target**: design for ≤ **36 draws and ≤ 60k tris** in the main scene (about 75 % of the 45 / 80k cap = 25 % headroom for a mid-range phone, extra rider/Bluena/follower, orbs). Interior ≤ 30 draws / 40k (today ~25 / <40k). Explore gets its own number in its design doc; start from ≤ 40 draws / 70k.
2. **In-app FPS/GL self-check**: during the first 3 s of race mode, take the median of `requestAnimationFrame` deltas; report once with the existing GL telemetry (`W/lib/gl/report.ts`: `reportGlOk('saturn')` is the denominator; add a sibling event/reason such as `reportGl('gl_perf','mid','saturn')` if the telemetry allows a new reason, else encode the tier in the screen string, e.g. `saturn-q-mid`). Thresholds: median ≥ 50 fps = `high`, 30-50 = `mid`, < 30 = `low`.
3. **Quality tier switch** persisted in `localStorage` and overridable by `?q=low|mid|high` and a hidden setting. `high`: DPR cap 2, all LODs, 86 posts, full pennants, near-mesas 12. `mid`: DPR cap 1.5, near-mesas 8, far mesas proxy only, half posts, no per-pixel detail overlay. `low`: DPR 1, procedural mesas (today's), sand detail overlay off, fewer cypress, sky 2048 wide. Auto-downgrade if the median over any 5 s window drops below 24 fps (one step, never upgrade in-session). The owner then reports "which tier did it pick" from telemetry, we adjust budgets, and only then spend on Tier B.
4. Keep **GLB/texture memory** low for iOS Safari: total new GPU texture memory ≤ **40 MB** at `high` (sky 4096x1024 with mips = 22 MB is the biggest; use 3072x768 for `mid`, 2048 for `low`).

### 0h. Other things found that should come first

- **Tonearm vs sofa collision** (see 0a).
- **Glow rule**: some current pieces violate the style (no glow): the interior wall lamps are baked radial glows (`interiorWorld.ts` `lamp`), the lane bands are additive-looking cream rings (`world.ts` `laneBands`, MeshBasic, opacity 0.2; soft but reads as glow). Decide: keep as "soft cream strip" (owner liked the lane glow in play?) or replace by painted strips (Q in 6 not needed: recommend painted, no emissive).
- **Sky horizon vs 3D mesas**: the sky painting already contains painted mesas at the horizon; the 3D mesas are in front. Repaint the sky horizon band cleaner (flat dusty lilac haze) so 3D mesas read, otherwise two mesa languages fight.
- **Old SaturnReal/other planets**: `W/components/saturn/SaturnHome.tsx` etc. are the old screen; touch nothing there.
- **Bundle/download**: `public/saturn` is 1.1 MB today (GLBs 0.9 MB + sky 0.3 MB). Allow +3 MB total for the whole production pass (lazy-load interior and explore assets only when entering).

### 0i. Recommended order of work (summary)

1. CI green + typecheck fixed (other agent). 2. Perf probe + quality tiers + extended asset tests (0g, section 5 items 1-3). 3. Owner answers: growth G1, cottage V1, genre mark set, sofa/tonearm position, freeze of numbers (section 6). 4. Section-5 quick wins (¥0). 5. Real-device report from the owner's production test. 6. **Phase 1 Tier A** (textures, ≈ ¥115, cap ¥550). 7. Sofa agent + explore design land. 8. Phases 2-6 (Tier B, ≈ ¥540). 9. Tier C only on demand.

---

## 1. Inventory and quality rating (1 = placeholder, 5 = production)

| # | Element | Current implementation | Rating | Honest notes |
|---|---|---|---|---|
| 1 | Sky / backdrop | `createSky` shader (`world.ts`): `saturn-sky.webp` **1024x1536 portrait** (308 KB) mapped by azimuth/elevation, u = 0.5 + az/0.95 with `RepeatWrapping`; below the horizon a flat peach blend; tint uniform for evening | **2** | The picture is lovely (rings, moons, clouds, lilac to peach) but **stretched**: it covers only ≈ 54 deg of azimuth, so it **repeats every 54 deg and its left/right edges do not match**, a hard vertical seam sweeps across the screen when the camera turns (the camera yaws continuously in race mode). Resolution: in sky view the screen shows ≈ 18 deg of azimuth = 1/3 of the texture width (≈ 340 px) across ≈ 1170 device px = **~3.4x upscale** (soft/blurry); in race (fov 62) ≈ 31 deg = 1.7x. Baked horizon mesas conflict with the 3D mesas. No paper grain at screen resolution |
| 2 | Ground / sand | `dunes()`: 440x440 plane, 48x48 grid (9.2 u cells), flat near records, vertex colours (cream to butter to lilac far), `sandTexture` 256 px canvas (random brush strokes) tiled **90x** (one tile = 4.9 u ≈ 3 riders), aniso 4, `bend` (Jupiter planet curve) | **2** | Visible repetition, no macro variation except vertex colour, coarse silhouette. Pastel palette is right. No wind ripples, no contact darkening around records/props. Cheap fix potential is high |
| 3 | Record plates (My Record 1536 px; 8 favourites share a 384 px tile) | `recordTexture` (canvas: 1 px rings with jitter, lane tint, cream lane lines dashed, track gap ring, conic sheen, cream label with 2 rings, cream rim); plate side flat `#4a3a62`; fav records: one merged mesh, same tile, pastel vertex colour | **3** (My) / **2** (fav) | The groove look works. Problems: fav records 384 px over R 8 = 24 px/u, soft/pixelated from the chase camera; all 8 have the **same label** (no per-genre art); the 3 lanes are barely distinguishable from the groove noise from the low camera; the record edge is a flat cylinder with no bevel/rim highlight; no vinyl sheen response to the camera |
| 4 | Lane markings | Painted into the record texture (cream lines, dashed inner two) + 3 MeshBasic ring bands (`laneBands`) that fade in for the active lane | **3** | Readable, but "lane glow" is an emissive-looking strip (style rule: no glow). Replace by painted cream chevrons/dashes with a gentle scroll |
| 5 | Posts / pennants | 22 + 64 brass post instances (1 instanced draw, cylinder + ball, ~100 tris each) and flat double-sided triangle pennants (1 mesh) | **2** | "Pennants read as flat triangles from the low camera" (SATURN-DESIGN known gap). Posts are plain primitives |
| 6 | Mesas / rocks / cypress | `scatter()`: 46 mesas = one instanced 7-sided tapered cylinder with **per-vertex random radius** (`rockGeo`), 2 terracotta colours, 14-54 u tall, 14-39 u wide; 60 cypress = 3 stacked cones + trunk, flat green | **1-2** | **Thin spikes problem**: `rockGeo` perturbs each vertex with an independent random factor; the cylinder's cap and side vertices are separate (non-welded), so the top cap tears from the sides and slivers/spikes appear, and the top is a flat cone-topped disc. Flat Lambert with 2 colours, no strata, no texture, no AO. Cypress are toy cones. Both read as clip-art against the painted sky |
| 7 | My Record house + plinth + trim | house = Tripo GLB `my-record-house.glb` (8k tris cap, 344 KB, 1 JPEG texture, 3.4k tris measured about 1 mesh): honey cabinet, round arched door/windows, turntable top, scalloped flower horn; plinth = procedural cream drum (+ brass torus band, dark contact disc, brass trim ring); the procedural `gramophoneHouse` is the fallback | **4** (house) / **3** (plinth) | The GLB looks good in the evidence stills (soft painted wood, brass horn). Flaws seen in `house-front-q34`: the **entrance ramp/porch geometry is broken** (torn plank edge at the foot, thin brass posts with gaps), shrubs are spiky low-poly clumps, a few texture smears. The plinth is flat-coloured (no stone/paint detail, no AO under the house) |
| 8 | Bridge (deck, rails, piers, ramp, sand apron) | `bridgeParts`: fan planked deck as alternating two-colour quads (steps 0.8-0.9 u), thick honey underside, rail boxes + brass post boxes every 2nd step, 2 piers, ramp (fades in race), sand apron quads; 3 draws for all 9; vertex colours only | **3** | Owner: "bridge feet are good". Still reads as flat-coloured geometry: no plank grain, no seams/nails, rails are plain boxes, no shadow/AO under the deck, ramp transparency pops. Shapes are settled (0a) so a texture atlas pass is safe |
| 9 | Tonearm + needle | procedural: pivot post, curved tube arm, headshell, needle (1 draw, Phong brass) | **3** | Decent silhouette, plain primitives; fine as a prop, gets brass texture/AO |
| 10 | 8 favourite cottages | one Tripo GLB (3.1k tris, 297 KB) **instanced x8, identical**, near-LOD by sorted instance `count` (≤ 22-30 u); plate under each is procedural pastel; word-flag sprite above | **3** | Model quality similar to the house. Identical x8 (see 0c). Flag is a UI-looking sprite |
| 11 | Interior room | `interiorWorld.ts`, canvas-painted: wall 2048x1024 repeating (32 planks, 3 round windows with a painted sky, 3 wall lamps with **baked radial glow**, 3 flat painted plants on a shelf), helix lane strip texture 256x512 (grooves + speckles), floor 768 with rings and brass hub, procedural door texture; brass axle, rails, scalloped brass-horn ceiling; ~25 draws, < 40k tris | **2-3** | The composition works (owner-approved IN1) but everything is a flat canvas painting: plants/lamps/windows are wall decals (no depth, no parallax), no gramophone prop, no real lamps. Wood planks are procedural and repeat |
| 12 | Interior orbs / pedestals / genre marks / plaques | pearl orb shells (instanced, pearl highlight texture), brass pedestals, `markAtlas` genre discs (procedural), DOM/HTML plaques | **3** | Orbs read well. Genre marks are hand-drawn primitives (acceptable but inconsistent with the painted look); pedestals plain cylinders |
| 13 | Showtime sofa (new) | being built (agent `a9c2923afb6cad92b`) | n/a | Must follow the Moon/Jupiter sofa model; see phases |
| 14 | Bati trike + rider | `trike-body.glb` (Tripo, 6000 tris cap, 243 KB) + procedural record-disc wheels, flower horn, pearl lamp; animal rider via `createRider` | **4** | Owner-approved scooter body; evidence stills (`scooter/*`) good. Horn/lamp/wheels procedural: wheel record labels could get a painted decal |
| 15 | Bati wings (explore) | planned (owner: wings grow from the Bati trike when leaving My Saturn) | n/a | New asset (Tier B) after the explore design |
| 16 | Moon furniture slot | `mountPlanetFurniture` (Moon assets, scaled 1.7/2.9) left of the road | **4** | Reuses finished Moon assets; nothing to do except contact shadow |
| 17 | Bluena follower | Moon object `createBluenaFollower` floating behind the rider | **4** | Finished asset |
| 18 | UI chips / labels / voice presentation | DOM chips (はしる / いえ / おりる / ゆったり), floating avatar + text, word flag sprites (`wordTexture`: cream pill, genre-colour stroke) | **3** | Consistent cream/lilac but not matching one icon/mark set (0d); the word flags are the weakest (look like UI stickers) |
| 19 | Orb shells + avatar icons (race) | instanced pearl shells + head-icon atlas 4x4 (device-baked avatar heads), brass stands, blob shadows; orb shader bends with the planet | **4** | Good. A painted rim/sheen atlas would lift it to 5 |
| 20 | Explore elements (planned) | none yet: winged Bati, sky with many record courses drawn as bending Mario-Kart-like ribbons (not round plates), start gates/signboards | n/a | See phase 6, blocked by the explore design |
| 21 | Lighting / fog / atmosphere | 1 hemisphere + 1 directional (no shadows), linear fog 110-280 (sky) / 45-230 (chase), `scene.background` peach, mood `evening` by tints | **3** | Flat Lambert look. No AO, no contact shadows, no atmospheric perspective except fog |
| 22 | Other recurring parts | dune shrubs/flowers at house base (inside GLB), locator pin (procedural cone+ball), blob shadows | **3** | fine |

Overall: shapes good, **surfaces and background are the weak part** (sky resolution/seam, ground repetition, mesas/cypress, textureless bridge/plinth, flat records, flat interior decals).

---

## 2. Upgrade path per element (ranked by value)

Style anchor for every prompt (all paths): soft hand-painted pastel gouache/watercolour, cream paper grain, honey wood, brass (no mirror shine), pearl glass, lilac dusty-plum vinyl; **no glow, no bloom, no black outlines (warm brown pencil only), no true black (darkest = deep plum #3b2c4d / cocoa)**, no text/letters in textures, matte. Use the existing refs (`saturn-refs/refA.jpg`, `refC.jpg`, `sat-world.jpg`, the accepted `saturnM`, `saturnJ`, `saturnK`) as style refs so the family stays the same. Model route: concept image -> 3-view turnaround sheet (front/side/back, white background; same recipe as saturnJ/saturnH4) -> `saturn-split.mjs` -> Tripo (`pbr:false`, `textureAlignment:'original_image'`, `faceLimit` per budget) -> `saturn-unpack.mjs` -> `saturn-process.mjs` (decimate, 512-1024 JPEG, 1 mesh / 1 material) -> `propMaterial`.

Cost tags: (a) = ¥0 engineering, (b) = one painted/edited image ≈ ¥9, (c) = 3-view + Tripo ≈ ¥55.5 per model.

| Element | (a) ¥0 first | (b) image / edit | (c) 3-view + Tripo | Budgets / notes |
|---|---|---|---|---|
| Sky | Fix repeat seam (mirror-wrap or a wider mapping, u span 0.95 to ≥ 2.0 rad), add a screen-space paper-grain overlay (tiled 256 px noise in the sky shader, crisp at device res), soften the baked-mesa horizon with a shader haze band, gentle slow cloud drift offset in u | New **panoramic sky strip** ≈ 3072-4096 x 1024, **seamless wrap**, rings + moons + clouds on the camera-facing side, a clean horizon haze. Make as 3 outpainted panels (edit with the accepted `saturnM` as style ref) stitched in `saturn-process.mjs`, plus 1 seam-fix edit = 4 images | none | 1 draw, 2 tris. Memory: 4096x1024 webp ≈ 400-600 KB, GPU 22 MB at high, 3072x768 at mid, 2048 at low. Keep `saturnM` portrait as the zenith/ring layer |
| Ground / sand | Two-scale tiling: blend a macro tile (0.07x repeat) with the detail tile in the existing `bend` material via `onBeforeCompile`; raise aniso to 8; denser grid only near the camera (clipmap-like: 2 rings, e.g. 48 near + 24 far, same draw count by merging); baked vertex-colour AO near records and bridge feet; wind-ripple normal-less shading by adding sinusoid to vertex colour | 2 tileable textures: sand macro (1024, soft dune shading + lilac patches) and detail (512, brush streaks); optionally a "dusk" tint stays procedural | none | 1 draw; tris ≤ 6k; textures 2 x ≤ 2 MB GPU; tile seamless check in `saturn-process.mjs` |
| Record plates | Per-genre label art by drawing the genre mark (0d) in the canvas label for each fav record (8 draws-free: write 8 labels into one atlas); bevel via 2 extra rings in the side geometry (0.15 u) + brass-ish rim colour; raise fav texture 384 to 768 (still one atlas: 8 records in a 4x2 atlas 2048x1024, UV per disc) | My Record top albedo 2048 painted (grooves with hand wobble, lane chevrons, a cream label with a small mark) = 1 image; fav records vinyl+label atlas = 1 image | none | My Record 1 draw, ≤ 4 MB GPU; favs 1 merged draw |
| Lane markings | Replace MeshBasic glow rings by painted cream strips with soft edges and subtle moving chevrons (UV offset, no emissive); keep fade-in for the active lane | included in the My Record texture image | none | -3 draws (laneBands) if merged into the plate texture + one tint overlay |
| Posts / pennants | Swap flat triangles for double-curved bunting (2 segments, slight sag) with a painted atlas of 5 pastel patterns; posts get a 6-segment lathe with a brass ball and vertex AO | bunting + post atlas (shared with bridge atlas) | none | Instanced posts ≤ 90 x 60 tris; pennants ≤ 2k tris |
| Mesas / rocks | **Fix the spikes** (weld cap/side with a position-hash radius, 10-12 radial segments, 4 rings, slightly tapered shoulder with a flat plateau cap, ledges via ring radius steps); vertical strata via vertex-colour bands + AO; per-instance colour variation; far mesas use a 120-tri proxy | Rock strata atlas (terracotta/peach/lilac layers, 1024) used with **triplanar-free** cylindrical UVs | 1 mesa butte model + 1 wide mesa variant (scale/rotation/colour variants of the same two meshes) | Near: ≤ 12 instances x ≤ 1.2k tris = 14k; far: ≤ 34 x ≤ 150 = 5k; **do not use 46 full models** |
| Cypress / shrubs | Build with 5-6 stacked flattened lobes (vertex AO, 2 greens + a warm tip), 40-60 instances, far ones as 2 crossed quads | cypress/bush billboard + colour atlas | 1 cypress/bush Tripo model, ≤ 500 tris, instanced with 3 scale/colour variants | ≤ 6k tris total |
| House + plinth + trim | Plinth: texture the drum (cream stone/plaster with a brass band) from the shared atlas; baked contact AO disc under the house; the house GLB keeps today's | **Re-make the house** if (and only if) the repair is wanted: fix the ramp/porch + posts in a new 3-view (saturnJ edited), then Tripo; do NOT remake for style | 1 house v2: ¥55.5 (tris ≤ 8k, 1 JPEG ≤ 1024) | 2 draws (body + horn), unchanged |
| Bridge | Add a plank/seam/nail atlas texture with UVs along the deck; rails get a rounded section (6 sides) and brass caps; soft darkening under the deck via vertex colour; ramp fade uses dither alpha (no sorting pop) | Honey-wood plank + brass + cream-stone atlas (1 image, 1024, shared with plinth/posts) | none | 3 draws total (unchanged) |
| Tonearm | Brass vertex-colour AO and a small painted brass texture from the atlas; slow gentle bob while a voice plays | atlas | none (procedural is fine) | 1 draw |
| 8 cottages | V1 from 0c: instance colour per genre, genre marks quad above the door (1 merged quad draw), contact AO ring | genre-mark atlas (0d) | Tier C: V2/V3 distinct cottages | near LOD stays: ≤ 5 drawn x 3.1k |
| Interior room | Add real depth: lamps as small brass lathe meshes with a flat pale shade (no baked glow), windows as inset quads with a painted sky + a brass rim mesh, plants as 3 crossed-quad billboards; plank wall UV scale + 2 variants; subtle vertex AO on the helix rails | Wall strip (planks + trim) 2048x1024 painted, floor/lane vinyl 1024 and a **prop/lamp/plant atlas** = 3 images | **Gramophone prop** (missing, referenced by the concept) 1 Tripo, ≤ 3k tris, sits in the room centre/near the door | Interior budget ≤ 30 draws / 40k tris; the gramophone is +1 draw +3k |
| Showtime sofa | follow the Moon/Jupiter sofa (`meadowSofa.ts`) once the sofa agent lands; Saturn colour variant in honey/plum | texture variant only | only if the Moon sofa cannot be reused | +1-2 draws; keep on the near-LOD list (visible only when the bridge entrance is in view) |
| Bati trike | painted decal on the wheel labels, brass tint tuning | decal (0 or 1 image) | none | exists |
| Wings (explore) | procedural fallback: 2 swept membrane quads with a brass spar, flap animation by rotating 2 bones (no Tripo) | 1 wing 3-view if the owner wants feathery wings | 1 wings model (mirrored in code, ≤ 1.5k tris) | attaches to `trike-body.anchors.json` anchors; +1 draw |
| Course kit (explore) | procedural **record ribbon** (a bending strip mesh with a groove texture; each course = 1 instanced strip with a per-course colour), start gate from 2 posts + arch (primitives), signboard = a painted quad | ribbon groove + sign atlas (1-2 images) | 1 start-gate model (≤ 1.5k tris), instanced | explore budget set in its design doc; target ≤ 40 draws / 70k |
| Orb shells | add a painted rim/sheen atlas, subtle fresnel by vertex normal (no glow) | optional 1 image | none | unchanged draws |
| Marks / UI | one genre mark atlas (0d), chips unchanged | 1 image | none | shared |
| Lighting / atmosphere | **Baked vertex-colour AO** on mesas/bridge/plinth/props, one soft blob contact shadow per prop (instanced, cheaper than shadow maps), hemisphere colour tuned warmer low/cooler high, gentle distance haze lerp in the fog colour to the sky horizon colour (so far mesas melt into the painted sky) | none | none | 0-1 extra draw |

Material consistency rules: Lambert/Phong only, vertex colours + at most one atlas per object family, no emissive, `colorSpace` sRGB, anisotropy 4-8, `generateMipmaps` on, webp or JPEG for GLB textures (existing tests require 1 JPEG per GLB).

Triangle / draw budget table (main scene, target 36 draws / 60k tris; cap 45 / 80k):

| Group | Draws | Tris |
|---|---|---|
| sky 1, dunes 1 (≤ 6k), My Record 2 + favs 1, lane overlay 1 | 6 | ~12k |
| mesas near + far 2, cypress 1-2 | 4 | ~25k |
| house 2 + plinth/bridge 3 + tonearm 1 | 6 | ~14k |
| cottages (≤ 5 near) 1, cottage props 1, posts 1, pennants 1, flags 8 (→ merge to 1-2 with an atlas) | 6 | ~19k |
| rider + trike + Bluena + orbs ~8 | 8 | ~15k (measured part) |
| spare for sofa/furniture/wings | 3 | 5k |

The sum above is deliberately ~10 % above 60k: the actual cut comes from LOD (cottages, far mesas) and instancing. Per-group caps go into the test (section 4).

---

## 3. Cost table

Definitions: **low** = no retries; **expected** = +15 % retries; **high** = +30 % retries (the owner's "~30 %"). Image ¥9.0, Tripo ¥46.5 + 3-view ¥9.0 = ¥55.5 per model. Spent so far ¥392.94. "Cap needed" = spent + that tier (+ earlier tiers where cumulative). Current cap ¥500.

### Tier A "bring-up" (highest value per yen; covers most pixels)

| Item | Images | Models |
|---|---|---|
| Sky panoramic strip (3 panels + 1 seam fix) | 4 | 0 |
| Sand macro + detail tiles | 2 | 0 |
| My Record top albedo + fav vinyl/label atlas | 2 | 0 |
| Mesa strata atlas + cypress/bush atlas | 2 | 0 |
| Wood/brass/stone atlas (bridge, plinth, posts, tonearm) | 1 | 0 |
| **Total** | **11** | **0** |

| | Low | Expected | High |
|---|---|---|---|
| Tier A | **¥99** | **¥114** | **¥129** |
| Cap needed (spent + A) | ¥492 | ¥507 | ¥522 |
| Recommended new cap | **¥550** | | |

(Everything else in Tier A is ¥0 engineering: section 5.) At low it fits the current ¥500 cap; with retries it does not, so raise to ¥550.

### Tier B "production level" (in addition to A)

| Item | Images | Models |
|---|---|---|
| Mesa butte model (+ wide variant by scale/colour) with 3-view | 1 | 1 |
| Cypress/bush model with 3-view | 1 | 1 |
| House v2 (repair ramp/porch/posts) with 3-view | 1 | 1 |
| Interior gramophone prop with 3-view | 1 | 1 |
| Growth prop kit (lanterns, bunting, pots) with 3-view (0b, G1) | 1 | 1 |
| Wings with 3-view (after explore design) | 1 | 1 |
| Start-gate with 3-view (after explore design) | 1 | 1 |
| Interior wall + floor/lane + prop/plant/lamp atlas | 3 | 0 |
| Genre-mark atlas (0d) | 1 | 0 |
| Orb rim/sheen atlas | 1 | 0 |
| Cottage genre props atlas (V1) | 1 | 0 |
| Explore ribbon + sign atlas | 2 | 0 |
| Growth tier atlas | 1 | 0 |
| **Total** | **16** (7 are 3-views) | **7** |

| | Low | Expected | High |
|---|---|---|---|
| Tier B | **¥470** | **¥540** | **¥610** |
| Cumulative cap needed (spent + A + B) | ¥961 | ¥1,047 | ¥1,132 |
| Recommended cap after B | **¥1,150** | | |

**B-lean** (cheaper alternative, ≈ ¥275 low): skip house v2 (-¥64.5: only if the owner accepts today's porch, or fix it in a quick 2-D edit), the growth kit model (-¥64.5: do the kit procedurally from the atlas), the gate (-¥64.5: primitives) and the explore atlases until the design exists; keeps mesa, cypress, gramophone, wings.

### Tier C "extra polish / variants" (in addition to A + B)

| Item | Count | Cost (low) |
|---|---|---|
| Distinct cottages (V3: 7 new models + 3-views) | 7 | ¥388.5 |
| Extra rock/mesa models (2) | 2 | ¥111 |
| Interior prop models (lamp, plant, shelf) | 3 | ¥166.5 |
| Extra growth prop models (2) | 2 | ¥111 |
| Sofa model (only if the Moon sofa is not reusable) | 1 | ¥55.5 |
| Evening/sky/ground/record variants | 5 images | ¥45 |
| **Total** | | **¥878** |

| | Low | Expected | High |
|---|---|---|---|
| Tier C | **¥878** | **¥1,009** | **¥1,141** |
| Cumulative cap needed (spent + A + B + C) | ¥1,839 | ¥2,056 | ¥2,273 |
| Recommended cap after C | **¥2,300** | | |

Answer to the owner's question ("how much to reach production quality for background, rocks, floor and all the small parts?"): **Tier A + B ≈ ¥650 new money expected (¥570 low, ¥740 high), i.e. a total Saturn art ledger of about ¥1,050 (¥960-¥1,130)**; the first useful step, Tier A, is only about ¥115. Tier C is optional polish.

Biggest cost drivers and cheaper alternatives:
- **Tripo model count** (¥55.5 each with its 3-view). Cut by: scale/rotate/colour variants of one mesa and one cypress (instanced) instead of many models; procedural geometry for simple shapes (ribbon, gate from primitives, wings fallback, bunting, posts, lamps); one prop-kit model split by anchors; `saturn-recolor.mjs` for colour variants (¥0).
- **Retries** (≈ 15-30 %). Cut by: always dry-run first, write the prompt with frozen numbers (0a), generate 1 image first and look before the 3-view, reuse accepted style refs, and use image-**edit** (same ref + a short change) instead of regenerating.
- **Texture images**: use shared atlases (one wood/brass/stone atlas for bridge + plinth + posts + tonearm + trike decals; one genre-mark atlas for UI + cottages + pedestals + signs) so one ¥9 image serves many parts.
- **Seam-fixing**: do seamless tiling and stitching in `saturn-process.mjs` (¥0), not by paying for regeneration.
- Not recommended to buy: 8 distinct growth houses (¥390), photographic textures, PBR maps (the pipeline is `pbr:false`).

---

## 4. Phased plan

Per-phase common rules: **every paid run needs explicit owner approval** (the coordinator flips `approved:true` in `scripts/profileart/saturn-jobs.json` in a commit for that run only, then back to false); **dry run first** (`dry=1`, estimates only); **per-run cap** (`perRunCapYen`, e.g. ≤ ¥60 for images, one Tripo job per run as in the existing note); `ANIMALS=<explicit id list>` required; the ledger `spent-saturn.json` enforces `totalCapYen` before every paid call; raise `totalCapYen` in the same approval commit (to ¥550, then ¥1,150). Evidence = iPhone portrait first (390x844 x3, then 360x780 and 430x932, iPad 820x1180 last) via `scripts/profileart/saturn-harness/shots.mjs` and `/lab/saturn` (`?manual=1&mood=evening`, `?q=low|mid|high` once the tier switch exists), before/after pairs saved under `design/spec/moon-core/saturn-assets/vq-<phase>/`.

### Phase 0 (¥0): readiness, see section 0
Deliverables: CI green, perf probe + quality tier, extended asset tests, frozen-number block, owner answers.
Tests: extend `saturnAssets.test.ts` (new `it.each` for every future GLB: tris cap, 1 mesh/1 material/1 JPEG, file size ≤ 450 KB, JPEG ≤ 1024 px; every webp texture ≤ budget table; total `public/saturn` ≤ 4 MB; `config.ts` frozen numbers snapshot; scene stats test reading `window.__saturn.stats()` in the lab e2e: draws ≤ 36, tris ≤ 60k in sky and race).
Risks: telemetry event name/permission; probe false positives on low-power mode (use median, one downgrade step only).

### Phase 1: sky + ground + record textures (Tier A part 1; ≈ ¥70 for 8 images; they cover most pixels)
Jobs to prepare (ids in `saturn-jobs.json`, kind `image`, size within 1536): `saturnVQsky1..3` (3 outpainted panels, refs: `saturnM`, `refA`; prompt outline: "wide panoramic painted sky for a pastel desert planet, lilac to peach, huge soft Saturn ring arc, two small moons, soft clouds, clean low haze band at the bottom, no mesas, no text, left and right edges continue seamlessly" + the style anchor), `saturnVQsky4` (edge-match fix edit), `saturnVQsand1` (macro tile), `saturnVQsand2` (detail tile), `saturnVQrec1` (My Record top albedo at 2048, refs `refC`, `saturnD`), `saturnVQrec2` (fav vinyl + label atlas).
Code (¥0, engineering agent): sky strip loader + seam-free mapping, grain overlay, two-scale ground material, record texture swap with canvas fallback if the file is missing (like the house GLB fallback), lane overlay cleanup.
Approvals: Tier A part 1 cap ¥550, run cap ¥70, dry run first.
Tests: texture size/budget test; seamless tile test (`saturn-process.mjs` compares left/right edge difference ≤ threshold); lab shots at 3 camera headings to show no seam.
Risks: GPT image seam quality (mitigate: outpaint chain and 1 fix edit; fallback = mirror-wrap), texture memory (tier switch), sky painting style drift (keep `saturnM` as ref).

### Phase 2: rocks, mesas, cypress (Tier A part 2 + Tier B rocks)
Jobs: `saturnVQrock1` (strata atlas, image), `saturnVQbush1` (cypress/bush atlas); Tier B: `saturnVQmesa3v` + Tripo `saturnT4` (butte, faceLimit ~1200, 3-view with a plain terracotta butte, 4-6 strata bands, rounded shoulder, flat top, no thin spires), `saturnVQcyp3v` + Tripo `saturnT5` (cypress, faceLimit ~500).
Approvals: images first (¥18), then the 2 models only after the quick-win mesas (section 5) are judged by the owner; one Tripo job per run.
Tests: `saturnAssets.test.ts` mesa ≤ 1.3k tris, cypress ≤ 600 tris, near/far instance counts, total scatter tris ≤ 25k.
Risks: Tripo returns thin spires/holes on rocks (reject and re-prompt "thick tapered cylinder butte"); instanced LOD popping (fade by distance with fog).

### Phase 3: house, plinth, bridge, tonearm, posts (Tier A atlas + Tier B house v2, growth kit)
Jobs: `saturnVQwood1` (wood/brass/stone atlas), optional `saturnVQhouse3v` (repair of saturnJ: only the porch ramp, posts, shrubs) + Tripo `saturnT6` (faceLimit 6-8k), `saturnVQkit3v` + Tripo `saturnT7` (growth prop kit).
Code: atlas UVs on `bridgeParts`, plinth tiers per growth stage (G1), contact AO, bunting. Sofa slot decided (Q1).
Tests: house ≤ 8000 tris unchanged, kit ≤ 3k; plinth/bridge test (config frozen numbers) still passes; growth stage 0-8 render test through `?mytreestage`-style param (`?mystage=0..8`).
Risks: re-doing the house breaks anchors (keep anchors json and door on +z; `saturnAssets.test.ts` guards it); growth design drift.

### Phase 4: cottages (Tier B V1)
Jobs: genre mark atlas (shared, 0d) `saturnVQmarks1`, cottage props atlas `saturnVQcot1`. No Tripo unless the owner picks V2/V3 (Tier C).
Code: instance colours per genre, merged genre props, flags into a merged atlas quad.
Tests: instance count ≤ 8, props merged draw ≤ 2, atlas UV test (8 marks present, no overlaps).
Risks: genre marks must match the interior pedestals (0d): freeze first.

### Phase 5: interior props (Tier B)
Jobs: `saturnVQin1` (wall strip), `saturnVQin2` (floor + lane), `saturnVQin3` (lamp/plant/prop atlas), `saturnVQgramo3v` + Tripo `saturnT8` (gramophone, ≤ 3k tris), refs `saturnIN1..3`, `refC`, `refI`.
Code: lamps/plants as real small meshes, windows inset; remove baked glow.
Tests: interior stats (≤ 30 draws, ≤ 40k tris at 26 orbs and at 3 orbs), `interiorLayout.test.ts` unchanged.
Risks: wall canvas to image swap changes repeat count (use the same 2*PI*wallR width).

### Phase 6: explore kit (Tier B explore; after `SATURN-EXPLORE-DESIGN.md`)
Jobs: wings 3-view + Tripo `saturnT9` (or procedural first), gate 3-view + Tripo `saturnT10`, ribbon + sign atlas images. Everything is sized from the design doc's numbers.
Code: ribbon mesh instancing for the many courses, LOD by distance, own budget test.
Tests: explore scene stats (own limits), anchors for the wings on `trike-body.anchors.json`.
Risks: the design may drop the gate; do not pre-pay.

### Phase 7 (optional): Tier C by owner request, one item per approval.

Order summary: 0 to 1 to (quick wins in parallel) to 2 to 3 to 4 to 5 to 6, with phases 2-6 each gated by the owner seeing the previous phase on a real phone and the tier-switch report.

---

## 5. Quick wins (¥0), checklist for the engineering agent

Do these before any paid art; each is small and testable in the lab (`/lab/saturn`, iPhone portrait stills).

1. [ ] **Mesa spikes**: `W/components/saturn/world.ts` `rockGeo()` and `scatter()`: weld by a position-hash radius (`k = f(angle, y)`, not per-vertex random) so caps and sides move together; 10-12 radial segments, 4 rings; flat plateau; keep height/width ratio ≤ 1.2 (`h = 14 + s*22`, `w = 14 + s*14` makes up to 1.4 at the largest); vertex-colour strata + AO; far proxy (120 tris) beyond ~110 u. Add a unit test that no mesa triangle is degenerate (area epsilon).
2. [ ] **Sky seam and sharpness**: `createSky` (`world.ts`) `u = 0.5 + az/0.95`: widen to ≥ 2.0 rad span or mirror-wrap (`MirroredRepeatWrapping` in `SaturnPlay.tsx` line 47 `skyTex.wrapS`) so no hard seam; add a screen-space paper-grain overlay in the fragment shader; soften the horizon band with a haze lerp to the fog colour.
3. [ ] **Ground tiling and anisotropy**: `W/components/saturn/paint.ts` `sandTexture()` (`repeat: 90`, `aniso: 4`): add a second macro layer (repeat ~6) multiplied in the dunes material (`onBeforeCompile` next to `bend`), anisotropy 8, rotate the second layer 30 deg to hide repetition; `dunes()` grid 48 to a 2-ring density (denser near the look-at), keep the flat corridor along bridges.
4. [ ] **Vertex-colour AO baked**: `col()` calls in `world.ts` (`bridgeParts`, `gramophoneHouse` fallback, `micCottage`): darken vertices near the ground/under the deck by 6-10 %; rock bases darker; cypress base lobes.
5. [ ] **Contact shadows**: one instanced soft-blob pass (the existing `blobTexture`, `paint.ts`) under the house, cottages, tonearm, posts' bases, the sofa slot; 1 draw, no shadow maps.
6. [ ] **Fog/atmosphere**: `CAM.fog` in `config.ts` and `createWorld` fog colour: lerp the fog colour per elevation to match the sky's horizon colour so far mesas fade into the painting; verify the evening mood tint still matches.
7. [ ] **Material tuning**: `propMaterial.ts` (house/cottage): matte Lambert tone-map check, slight warm hemisphere lift; `hemi` ground colour `0xe9c9a6` vs sand colours to avoid grey undersides.
8. [ ] **Lane overlay**: `world.ts` `laneBands`: replace the MeshBasic cream rings by the painted strips; keep the lane-active fade by a single overlay uniform.
9. [ ] **Records**: `recordTexture(OSHI_PLATES[0], 384,...)` to a 2048x1024 atlas of 8 labels with genre marks; plate side bevel ring (`CylinderGeometry` extra segment + lighter rim colour).
10. [ ] **Pennants and posts**: `pennantGeo`: 2-segment sagging bunting instead of 1 flat triangle; double the post lathe segments from 8 to 10 only on My Record.
11. [ ] **Interior**: `interiorWorld.ts` `lamp()` remove the baked radial glow and replace by a small lathe lamp mesh; wall `plant()` to 3 crossed quads; `markAtlas()` ready to swap for the painted atlas.
12. [ ] **Instrumentation first**: `window.__saturn.stats()` already exists: add per-group counts (sky/ground/records/scatter/props) to the lab overlay to track the budget table.
13. [ ] **Perf probe + tier switch** (0g) in `SaturnPlay.tsx` + `W/lib/gl/report.ts`.
14. [ ] **Tests**: extend `saturnAssets.test.ts` (budgets, file sizes, anchors) and add `saturnWorld.test.ts` (scatter tris, instance counts, no overlap with records/bridges).

---

## 6. Open questions for the owner (≤ 5)

1. **Sofa vs tonearm**: the showtime sofa goes to the right of the bridge entrance, where the tonearm stands now. Recommended: keep the tonearm and put the sofa just beyond it on the sand (about 4 u further right, facing the house), with a small rug disc. OK?
2. **Growth of My Record's house**: recommended **G1** (the same house, with the plinth, posts, bunting, flower beds, lanterns and a second horn added by stage, like Jupiter's My Tree; ¥64.5 for one atlas + one prop kit). Alternatives: 3 houses (¥129) or 8 houses (¥390, not recommended). Which?
3. **Favourite cottages**: recommended **one cottage + a different roof colour and genre sign for each** (≈ ¥9), instead of 8 different cottage models (≈ ¥390). OK to start with the cheap version?
4. **Budget approval order**: recommended: approve **Tier A only (¥115 expected, cap ¥550)** now, look at it on your phone, then decide about Tier B (≈ ¥540 expected, cap ¥1,150). Also OK to hold Tier B explore items (wings, gate) until the explore design is finished?
5. **Frozen numbers and phone test**: OK to freeze the record sizes, plinth and bridge for the paid art (so nothing is redone), and will you test the released production build (`/saturn?saturn=1`) on your phone after the quality-tier/FPS check ships, so we can raise the budgets with real data?

(Style rule check: the plan keeps no glow, no black outlines, no true black; the interior's baked lamp glow and the lane bands are listed above as the two items to remove.)

## Status note 2026-12-30 (sofa / tonearm resolved, built by the Showtime lane)
The sofa-vs-tonearm conflict (0a) is resolved by the owner's record-player idea: the tonearm is KEPT (pivot post at (7.6, 24.2) on the sand, ramp foot now z 25.6), the sofa stands beside the pivot at (10.8, 21.6) facing the needle, the arm is raised until the member sits, then it lowers onto the outer lane ring (r 13) and the plate turns slowly while the home-feed orbs play at the needle. Both are procedural (`seatPiece.ts`, the arm in `world.ts`, `showRing.ts`, `lib/saturnplay/showplayer.ts`); details in SATURN-DESIGN.md section (g). For art: the sofa and the arm stay procedural (no paid model); texture variants only (honey wood / cream cushion / brass from the wood1 atlas). Frozen numbers that must not change: pivot, needle ring radius 13, the ramp foot (the seat route and camera depend on them).

## Tier B run plan (prepared 2026-12-30; owner approved Tier B, total cap ¥1,150; NOTHING is paid until the coordinator flips `approved` per run)
Ledger now ¥517.86 (`design/concepts/moon/profile-art/spent-saturn.json`); remaining ¥632.14. Jobs are in `scripts/profileart/saturn-jobs.json` (`tier:'B'`, `phase`, in run order). `estYen`: images **11.0** (the old 8.6 made chained runs skip: real cost so far 7.4-10.95, mean 9.0), Tripo **46.5** (4 of 4 exact). The run cap is the workflow env `MAX_YEN`: use the numbers below (>= ¥12 per image, ¥50 per Tripo). All 8 Tripo jobs need the 3-view split first: `node scripts/profileart/saturn-split.mjs design/concepts/moon/profile-art/saturn-<sheetId>.webp scripts/profileart/saturn-refs/views/<prefix> row3 front,side,back`, then commit the 3 jpg (the Tripo job reads them). One Tripo job per run.

| Run | ANIMALS | MAX_YEN | est ¥ | Needs before it | Integration work after it |
|---|---|---|---|---|---|
| P2a images | saturnVQmesa3v,saturnVQcyp3v | 28 | 22 | none | judge the 3-views on the owner's phone; split into views/mesa, views/cypress |
| P2b | saturnT4 | 50 | 46.5 | split of saturnVQmesa3v (prefix `mesa`) | unpack GLB (a3d-unpack), cleanup <= 1.3k tris / 1 material / 1 JPEG, instance it in `scatter()` (3 scales / tints) replacing the cylinder mesas; saturnAssets GLB tests |
| P2c | saturnT5 | 50 | 46.5 | split of saturnVQcyp3v (prefix `cypress`) | replace the sprite cypress by the instanced model for the NEAR ring only (<= 600 tris), keep sprites far |
| P3a images | saturnVQgrow1,saturnVQhouse3v,saturnVQkit3v | 40 | 33 | none | growth atlas wired into plinth tiers / beds / bunting (G1 stages 0-8 via `?mystage`), split house2 + kit |
| P3b | saturnT6 | 50 | 46.5 | split of saturnVQhouse3v (prefix `house2`) | swap `my-record-house.glb` (keep anchors json, door +z), horn animation anchor, tests |
| P3c | saturnT7 | 50 | 46.5 | split of saturnVQkit3v (prefix `kit`) | split by anchors into lantern / pole / pots instances per growth stage |
| P4 images | saturnVQmarks1,saturnVQcot1 | 28 | 22 | none | genre marks on cottage signs, interior pedestals, UI chips (one atlas); cottage roof tint from `cot1`; freeze the mark set |
| P5a images | saturnVQin1,saturnVQin2,saturnVQin3,saturnVQgramo3v,saturnVQorb1 | 64 | 55 | none | interior wall / floor / lane / props swap into `interiorWorld.ts` (same repeat count), lamps + plants as real meshes, orb sheen; split gramo |
| P5b | saturnT8 | 50 | 46.5 | split of saturnVQgramo3v (prefix `gramo`) | gramophone prop in the room (<= 3k tris), interior stats test |
| P6a images | saturnVQwing3v,saturnVQgate3v,saturnVQhall3v,saturnVQribbon1,saturnVQsign1 | 64 | 55 | saturnVQhouse3v made and committed (reference of the hall) | split wing / gate / hall; ribbon + signs into `courseWorld.ts` |
| P6b | saturnT9 | 50 | 46.5 | split of saturnVQwing3v (prefix `wing`) | mirror in code, attach to the trike anchors in `explore/wingsMesh.ts` (replaces the procedural wings) |
| P6c | saturnT10 | 50 | 46.5 | split of saturnVQgate3v (prefix `gate`) | start gate in `courseWorld.ts` (instanced per course), tonearm bracket |
| P6d | saturnT11 | 50 | 46.5 | split of saturnVQhall3v (prefix `hall`) | course hall at the infield centre (pole of inaccessibility), growth stages from the kit + atlas, sign disc tinted per genre |
| **Total** | 17 images + 8 models | | **559** (expected real ~ ¥525) | | ledger would reach ~¥1,043-1,077 of 1,150; ~¥70-105 stays for retries |

Value order inside the table: P2 (most pixels) > P3 (the hero house) > P4 (cheap, all 8 cottages) > P5 (interior) > P6 (explore, after the design is final). Re-roll rule: look at the images of a run before paying for its Tripo job; a failed 3-view costs ¥11, a failed model ¥46.5, so never chain a Tripo job behind an unseen sheet.

## Candy-pastel realignment (owner picked saturnVQmesaS2 bottom-left, striped candy-sand hill)

Whole planet = one soft candy-pastel world: plump rounded forms, wide soft pastel stripes (cream, apricot, lilac, mint, blush), no spires, no black outline. Every pending Tier B prompt now carries the same "candy" clause and the S2 sheet as its last reference (`design/concepts/moon/profile-art/saturn-saturnVQmesaS2.webp`, must be committed before the run).

Superseded (do NOT run / do not use): `saturnVQmesa3v`, `saturnVQcyp3v`, `saturnVQmesaS1` as a source for modelling (kept as references only). Ledger already holds their cost (~¥556 incl. S1/S2).

Run order (est ¥; room left ≈ ¥594 of 1150):
| Run | ANIMALS | MAX_YEN | est |
|---|---|---|---|
| P2a' images | saturnVQmesa3vC, saturnVQcyp3vC (+ optional saturnVQmesa3vD gumdrop sibling) | 40 | 22 (33 with D) |
| P2b' | saturnT4 (split of mesa3vC, prefix `mesaC`) | 50 | 46.5 |
| P2c' | saturnT5 (split of cyp3vC, prefix `cypressC`) | 50 | 46.5 |
| P3a..P6d | unchanged ids and MAX_YEN (see Tier B run plan above), prompts now candy-aligned | | |

Engine stand-in (cost 0): `rockGeo()` in `components/saturn/world.ts` is now a smooth lathe with pastel bands baked in vertex colours (`SOFT_MESA`, `SOFT_MESA_PROFILE`, `softMesaTris()`), same footprint rules (`scatterPlan`). The GLB (saturnT4) replaces it when it exists.

### Genre hall from saturnVQmesa3vD (owner 2026-12-30: "very cute", use it as the sky-course genre hall)

Run list change: `saturnVQhall3v` is superseded (optional, do not run). P6a' images = `saturnVQwing3v,saturnVQgate3v,saturnVQribbon1,saturnVQsign1` (MAX_YEN 52, est 44; no longer needs house3v made first). `saturnT11` now uses `views/mesaD-*.jpg` (split done and committed), faceLimit 2500, MAX_YEN 50, est 46.5, no ordering dependency.

Path: split + one Tripo body is right (a tall rounded gumdrop with a baked arched door and round window has a clean solid silhouette; the small details live in the texture, so 2.5k tris is plenty). The door faces +z (the hall frame in `hallWorld.ts`); orient the GLB so the sheet's FRONT view is +z.

Growth against explore's additive kit (`HALL_PIECES` = cottage, door, balcony-horn, annex-left, annex-right, turntable-roof, lamp-posts, spire; stage k = first k pieces, thresholds 1-3-6-11-20-33-55-88):
- stage 0 foundation: cream round pad + 3 small striped boulder domes + grass tufts (procedural, replaces the honey plinth colours).
- 1 `cottage`: the Tripo body (door and window are baked, so they show from stage 1; the explore `door` piece becomes the stone arch frame + 2 steps + knob/doormat added at stage 2). The body also scales 0.72 -> 1.0 over stages 1-8 (size tells, no counts shown).
- 3 `balcony-horn`: a small scalloped flower-horn bloom beside the grass crown. 4/5 `annex-left/right`: two striped half-dome boulders with their own round windows, built with the engine's soft-mesa lathe + vertex colours (no extra paid art). 6 `turntable-roof`: a small striped disc on the crown. 7 `lamp-posts`: two pastel lantern posts. 8 `spire`: a ribbon pennant finial.
- Engine work after the GLB lands: swap the cottage piece in `hallWorld.ts` for the GLB (fallback = the procedural gumdrop lathe now), recolour the other pieces candy, keep 2 draws and < 4k triangles, keep the existing hall tests.

### No-face rule for the Saturn house (owner 2026-12-31)
The current cottage and mix1/mix2 read as a FACE (two round windows at one height flanking a centred door under a dome = eyes, mouth, hat). Rule for every house design, the hall growth pieces and the cottage 3D: never a mirrored pair of windows beside a centred door; windows at different heights or a single window, door off-centre or under a porch roof, nothing eye / nose / mouth-like. Hall pieces (annex-left/right, balcony, lamp-posts) must be placed asymmetrically too (different heights / sizes). Sheets saturnVQmix3 and saturnVQmix4 explore face-free layouts; the 3-view, saturnT6 (cottage) and saturnT11 (hall) follow the pick.

## The 8 favourite cottages = 8 face-free candy houses (owner 2026-12-31)

Assignment (sheet cell -> genre record; every one asymmetric, no face layout; all candy-stripe gumdrop + honey-wood arched door + ribbed horn dome). Code: `lib/saturnplay/cottageSet.ts` (`COTTAGE_OF_GENRE`, test `cottageSet.test.ts`).
| Variant | Sheet cell | Genre (record) | Why |
|---|---|---|---|
| A | mix3 TL: door off-centre right, one high round window | retire (リタイア) | calm, simplest |
| B | mix3 TR: shingle porch roof, two tall arched windows at different heights | pet (ペット) | cosy porch |
| C | mix3 BL: tilted dome, diagonal square windows | vent (ぐち) | askew, grumbly |
| D | mix3 BR: low door, one big round window, bunting posts | voiceplay (声あそび) | festive, stage-like |
| E | mix4 TL: tall slim, stacked windows of different sizes | murmur (ひとりごと) | lone tall tower |
| F | mix4 TR: two annex domes at different heights | fan (推し活) | many rooms, friends |
| G | mix4 BL: spiral stair + balcony | game (ゲーム) | playful climb |
| H | mix4 BR: wide porch roof on posts + chimney horn | food (たべもの) | cafe / kitchen chimney |

Jobs (all `phase 7`, approved, not run): images `saturnVQcot3vA..H` (3-view each, est ¥11, ref = its mix sheet + mesa3vD), Tripo `saturnTCA..H` (faceLimit 2500, est ¥46.5, each `needsSplit` with the command in its note, prefix `cotA..cotH`). `saturnVQcot1` (roof shingles) is superseded.

Run lists (images MAX_YEN = 13 per image; Tripo 50 each):
- P7a images: saturnVQcot3vA,saturnVQcot3vE,saturnVQcot3vF,saturnVQcot3vH (MAX_YEN 52, est 44), then split A,E,F,H (prefix cotA..), then P7b..e: saturnTCA, saturnTCE, saturnTCF, saturnTCH (50 each, est 46.5).
- P7f images (full plan only): saturnVQcot3vB,saturnVQcot3vC,saturnVQcot3vD,saturnVQcot3vG (MAX_YEN 52, est 44), split, then saturnTCB, saturnTCC, saturnTCD, saturnTCG (50 each).

Money (est, ledger ¥715.99 after mix1-4, cap 1150, room ¥434). Other pending Tier B (without cot1) = ¥422 est (T6, T7, T8, T9, T10, T11, grow1, house3v, kit3v, marks1, in1-3, gramo3v, orb1, wing3v, gate3v, ribbon1, sign1).
| Plan | Cottage cost | Total if everything else also runs | Cap needed |
|---|---|---|---|
| 4 Tripo bases (A, E, F, H) + procedural variants for B (A + porch roof), C, D, G (base retint / mirror / width + procedural roof, bunting posts, stair) | 4 x 57.5 = ¥230 | 716 + 422 + 230 = ¥1,368 | about ¥1,400 |
| 6 models (add G spiral stair and C tilted dome) | ¥345 | ¥1,483 | about ¥1,500 |
| all 8 models | 8 x 57.5 = ¥460 (about ¥449 at real image cost) | ¥1,598 | about ¥1,650 |
Inside the CURRENT cap (room ¥434): the 4-base cottage plan (230) + T11 hall (46.5) + T6 My Record house path is NOT affordable together with all of the rest; suggested priority: cottages 4-base, T11 hall, then T6/T9/T10 as room allows. Nothing is raised by me.

Engine (done, zero art): `COTTAGE_AVAILABLE` (empty) lists the variants whose `fav-cottage-<v>.glb` + `.anchors.json` are shipped in `public/saturn`; `world.ts` `useGlb` builds one instanced mesh per loaded variant and one for everything else (shared `fav-cottage` fallback, then the procedural cottage); culling works per group; sign plates unchanged. Each variant GLB must be cleaned to the same footprint / door on +z as `fav-cottage` (COTTAGE_S scale) so nothing else moves.
