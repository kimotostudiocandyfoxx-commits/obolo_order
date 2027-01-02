# My Saturn: polish backlog (art-direction audit, 2027-01-01)

Goal (owner): bring the whole Saturn world closer to OUR soft candy-pastel storybook look (concept paintings saturnA..., VQ*, the mix sheets) and keep lifting it. Audit from fresh iPhone 390x844 dsf3 stills (home sky view, race, showtime, interior, cottages, hills / trees). Hard budgets: <= 45 draws, <= 80k triangles in race mode, texture memory per tier, CI green.

Format: **change X to Y because Z** | value (H/M/L) | cost | paid art?. Status: `todo` / `done (batch n)`.

## A. Ground, sky, light (biggest visible area)
1. **Sand: orange-saturated dunes -> pale cream-peach with a lilac haze in the distance**, because the concept sand is butter-cream and the orange fights the pastel UI chips | H | ¥0 | no | **done (batch 1)** (mix to cream 0.6).
2. **Far sand / horizon: add a soft lilac-to-cream gradient band and faint cloud-puff silhouettes at the horizon** so the world edge reads as a painted backdrop, not a fog cut | H | ¥0 (shader) | no | todo.
3. **Light grading: warm sun + lilac shadow tint (hemi ground slightly violet), lower contrast**, because the current light is flat-warm and the Tripo props wash out or go grey | M | ¥0 | no | todo (props already have `candyBoost`).
4. **Sky painting is good; add 2-3 slow drifting cloud puffs (sprites) on a layer above the mesas** for life | M | ¥0 | optional cloud atlas image ~¥11 | todo.
5. **Soft contact shadows for hills / trees / cottages** (we have blobs for the house + cottages only) | M | ¥0 | no | todo.

## B. The big record, plinth, house
6. **Plinth + bridge deck are flat colour next to the richly painted house GLB -> use the wood / cream-stone texture atlases (UVs on the merged bridge + plinth geometry)**, because the contrast between a painted house and flat slabs is the main "unfinished" tell | H | ¥0 engine (UV generation) | wood-atlas exists | **done (batch 2)** wood atlas on every up-facing deck / ramp / plinth-top face (planar UV, mirror-tiled).
7. **Bridge underside reads dark ochre in the race view (normal faces down, only the hemisphere ground colour lights it)** -> lighter underside colour + a little emissive, or a painted underside | M | ¥0 | no | partly (colour lightened; still dark) todo.
8. **Record grooves: the purple vinyl is good; add a faint pastel rainbow sheen ring and a soft rim highlight** | M | ¥0 (texture paint) | no | todo.
9. **House (My Record): gramophone GLB is strong; candy stripe / growth pieces (saturnVQgrow1, kit3v) still to come** | H | paid | saturnVQgrow1, kit3v, T7 queued | todo.

## C. Cottages, plates, signs
10. **Eight candy cottages** (done: a-h GLBs, face-free). **Next: one shared pastel plinth ring per genre colour and a little grass/flower skirt** so each sits in a tiny garden | M | ¥0 | no | todo.
11. **Sign plates: wood posts + label atlas** (done). **Next: make the plate a soft rounded pillow shape with a scalloped edge** | M | ¥0 | no | todo.
12. **Cottage colours still pale in the lab (fog-free, light-washed)**: `candyBoost` k 0.8 / sat 1.7 (done); consider per-genre tint from the genre colour | M | ¥0 | no | todo.

## D. Scatter and details
13. **Hills: 238-tri candy GLB (done).** Add 2 more silhouettes (tall gumdrop mesaD, wide low) so the skyline varies | H | paid | saturnT4b / mesaD Tripo (~¥46.5 each) | todo.
14. **Trees: gumdrop tree re-roll (done, near only).** Add 2 bush / flower-clump GLBs near the bridges, replacing flat sprites near the camera | M | paid | Tripo ~¥46.5 | todo.
15. **Sprinkle details: lollipop posts (have 1), cloud puffs, sugar-cube rocks, tiny flower patches scattered on the sand** as instanced low-poly props | H | ¥0 first (procedural), paid later | todo.
16. **Petals / dust: gentle drifting pastel petals round the camera (1 draw)** | M | ¥0 | no | **done (batch 1)**.
17. **Rim posts + pennants: brass posts are plain cylinders; use a candy-stripe pole with a round cap** | M | ¥0 | no | todo.

## E. Race, interior, showtime
18. **Race: track is a flat purple ribbon; add painted edge kerbs (pastel dashes), soft vignette, and lane glow only on the current lane** | H | ¥0 | no | todo.
19. **Race: the huge bridge slab overhead (brown) is the loudest thing on screen** -> lighter + translucent underside, see item 7 | H | ¥0 | no | todo.
20. **Showtime: near trees used to stand in the first-person view of the sofa** -> trees and bushes now keep 22 / 12 u away from the seat | H | ¥0 | no | **done (batch 1)**.
21. **Interior (house): candy-stripe walls + wood floor textures, painted props (saturnVQin1-3, orb1)** | H | paid | in1-3, orb1 queued | todo.

## F. UI chips, sound, motion
22. **UI chips (ゆったり, はしる, いえ, すわる): consistent rounded-pill style already; add a tiny 1 px cream outline glow and a soft press squish** | L | ¥0 | no | todo.
23. **Sound cues: soft needle-drop tick, petal chime on orb pick, low wind bed** | M | ¥0 (existing sfx lib) | optional | todo.
24. **Camera: add a gentle idle sway in the sky view and slower ease on mode changes** | L | ¥0 | no | todo.

## Paid-art shortlist (for the coordinator, in value order)
1. saturnVQgrow1 + saturnVQkit3v + T7 (house growth pieces).  2. saturnVQin1-3 + orb1 (interior).  3. Tripo: hill silhouette 2 (tall gumdrop from mesa3vD), bush / flower clump.  4. cloud-puff atlas image.  5. sign plate pillow (image + optional Tripo).

---
## Batch log (done / learned)
**Batch 1 (2027-01-01):** sand moved to cream-peach (mix 0.6), bridge underside colour lightened, trees / bushes kept away from the sofa, drifting petals (1 draw). Learned: sand + deck now sit close in value, so the bridge deck needs its wood texture (item 6) next; the dark race slab is lighting, not colour (item 7). Stills: /tmp/claude-0/satm12/{before,after}.

**Batch 2 (2027-01-02):** painted honey-wood planks on the bridge decks, ramps and plinth tops (aWood per vertex; rails, posts and sides keep their colours). Learned: one shader patch on two shared materials gives all 9 bridges the wood at zero extra draws; the underside texture shows in the race view, so item 7 is now a tone problem only. New art in hand, integration queue (no 3D needed): in1 (interior wall painting), in2 (vinyl tube + plank textures), in3 (lamp / plant / porthole / rug / shelf / gramophone props), marks1 (8 genre medallions for the sign plates), orb1 (6 soft orb shells), sign1 (6 sign shapes), grow1 (plinth growth swatches), ribbon1 (race ribbon + finish checker + start knob). Tripo queue: T6 house, T7 kit, T8 gramo, T9 wing, T10 gate, T11 hall (views split and pushed).

**Batch 3 (2027-01-02):** house v2 (T6) is the My Record house (candyBoost tone), bridge sides / undersides / rails get a warm emissive lift, 8 genre medallions (marks1: bowl, paw, cloud, leaf, heart, pad, bubble, bars) crown the sign plates (`marks-atlas.webp`, 63 KB, instanced, 1 draw). Learned: the deck wood was too orange at first; a 25 % lift to cream and 0.6 strength reads right. Still open: the race-view slab overhead is still brown (not verified what face it is), medallions not yet seen in a still (the lab camera override cannot frame the signs), ribbon1 / in1-3 / orb1 / grow1 / kit / gramo wiring, candy rim posts, horizon band. Stills: /tmp/claude-0/satm15.

**Batch 4 (2027-01-02):** (a) the brown slab overhead in the race view was debugged with a mesh-name visibility toggle (`__saturnScene`): it is the My Record bridge + ramp seen from BELOW (a deck TOP face viewed from below got the wood + dark back-face lighting). Fixed: wood only on front faces, a warm emissive on everything else -> the slab is now butter-pastel. (b) candy rim posts (cream / blush / lilac bands, brass collar, pearl cap; ~150 tris, 86 instances). (c) My Record's GARDEN grows with the member's own works: house-kit GLB (1.2k tris) x 1..8 round the plinth by stage (`lib/saturnplay/houseGrowth.ts`, thresholds 1-3-6-11-20-33-55-88, `?stage=n` in the lab). (d) the interior room is painted: saturnVQin1 wall (portholes, lamps, plants; mirrored 6 x round) and saturnVQin2 planks (floor). (e) medallions verified in a still (the mint bars medallion above its sign). Learned: a horizon haze band added a hard edge and was removed; the lab camera overrides only frame well when look-at is the focus point. Still open: ribbon1 race ribbon, orb1 shells, gramophone prop placement, in3 props, sign1 shapes, grow1 swatches.

**Batch 5 (2027-01-02):** the painted road ribbon (saturnVQribbon1: cream kerbs with brass rivets, vinyl road, two dashed lane lines) is wrapped round My Record's lane ring (240 radial slices, 3 mirrored repeats, `ribbon-strip.webp` 57 KB); the dashes land on the lane boundaries. Learned: the outer kerb smears at the grazing race angle, acceptable. Decided NOT done, with exact reasons: **orb1** (the 6 pearls are opaque lit spheres: as a glass shell they hide the icon; a cropped cell is a near-flat colour (2 KB) so it adds nothing; needs a new transparent-glass image job, see below), **sign1** (frames have blank fills; the label text lives in the labels atlas, so both would have to be re-baked into one sprite atlas: a separate small task), **grow1** (the plinth is merged into the bridge geometry, it needs its own mesh before its swatches can skin it), **in3** (lamp / plant / porthole / rug / shelf / gramophone are already painted into the in1 wall; as 3D props they need Tripo, low value), **saturn-gramo** (no natural slot: the listening seat / tonearm are procedural showtime pieces owned by the record-player state machine). Proposed jobs if wanted: `saturnVQorb2` (6 translucent glass bubbles on pure white, est 12) and a glass-shell integration.

**Batch 6 (2027-01-02):** sign plates are now the 6 painted hanging frames of saturnVQsign1 (`sign-frames.webp`, alpha atlas, genre -> frame by colour) with the genre medallion in the blank fill; every plinth drum wears the pastel ceramic tiles of saturnVQgrow1 and My Record's plinth top has the flower-bed ring where the garden pieces stand (`plinth-skins`, 1 merged draw, `grow-atlas.webp`); ~420 flat pastel sand sprinkles (1 draw, 840 tris, barely visible from the sky view: next time make them clumps); hemisphere ground tinted a little pink. Learned: a 1.2k-tri prop instanced 8 times is 9.7k tris, the race budget (80k hard) needs the near-tree count at 6 and a measured stage-8 check (78.7k now); the first sprinkles used capsules (38k tris!) and were caught by the e2e budget test. Job added: saturnVQorb2 (glass-bubble shells, MAX_YEN 14). Not done (no natural slot): showtime gramophone, sound cues, UI chip restyle (DOM owner).

**Batch 7 (2027-01-02):** saturnVQorb2 glass bubbles are the voice-orb shells: white keyed to alpha (soft alpha from darkness, the small pure-white highlights kept), `orb-bubbles.webp` 164 KB, a billboard 1.08x the orb drawn after the icon (1 extra draw, 16 instances max), cell by genre colour, the Phong shell dropped to 0.16 opacity; the face icon stays readable. The road ribbon's radial seams (railway-tie look in the race view) are gone: 360 slices with 3.6 px overlap. Sand sprinkles are now 7-piece pastel clumps. Learned: keying a bubble on white is `alpha = clamp((255 - min(r,g,b)) / 255 * 2.6)` plus a separate pure-white blob pass for highlights; slice painting needs overlap >= 3 px or seams show at grazing angles. Not done: UI chip restyle and cue sounds (outside the Saturn world / lab files), sky and groove passes.

**Round 8 (2027-01-02, owner: push Saturn quality much higher):** aerial haze (fog 150-720, creamier colour so far hills melt into the sky), soft contact shadows under all 46 hills and 60 trees (same single draw), 14 drifting cloud puffs (1 draw), petals and clouds use a real soft WHITE puff texture (the first cloud version used the black shadow blob and read as dark smudges: caught in the first still), sprinkle clumps. Found by the 404 list: the lab rider vanished because the animals now load from `public/animal3d-next` (my sparse checkout lacked it), not a Saturn bug; added it to the harness. Measured (low tier in the lab, stage 5): ~63k tris, 39 draws; the owner's hint (~25 draws / 54k) is not reachable without merging the bridge / plinth / sign / garden draws (idea: one atlas-merged static mesh per frame, later). Media: /tmp/claude-0/saturn-media-next/{r1,r2,r3,ipad,ipad3}.

**Round 9 (2027-01-02):** richer sky gradient (gold horizon / lilac overhead mixed 20 % over the painting), idle sway on the near GLB trees and the garden lanterns (instance matrices only, a hair of lean on its own phase), sturdier chips (46 px tall, softer cream gradient, inset highlight, blur). Paid jobs prepared: `saturnVQmesa3vE` (tall candy hill 3-view, no door) + `saturnVQcloud1` (cloud-puff atlas on white), then Tripo `saturnT12` after the split (prefix `mesaE`). Draw audit (stage 5, low tier): 40 draws / 74.6k tris; the animal + trike + Bluena are ~14 of them, the scene ~26; the remaining mergeable groups are the 8 flag sprites (need one word atlas), sign posts / frames / medallions (3 textures), pennants + posts; each is a separate small refactor, not done. Lit-window tint: not possible by material only (the windows are baked into the Tripo textures, no mask); needs a texture pass.

**Round 10 (2027-01-02):** the 8 genre word flags are one instanced billboard mesh on a 2 x 4 word atlas (8 draws -> 1; pennants were already merged). Sway amplitude raised (trees ~4 deg, lanterns ~6 deg): a 2-frame diff of the plinth region (1.6 s apart) clearly lights up the lanterns (`/tmp/claude-0/saturn-media-next/r5/sway-diff.jpg`). Learned the hard way: a GLSL `#include` must sit on its own line (my first flag shader failed to compile and the flags silently vanished; e2e did not catch it, the still did; worth an e2e assertion that the flag mesh renders). Draw audit after this: 41 draws / 75.9k tris at stage 6 low tier; what is left to merge is the sign frames + medallions + posts (3 textures) and the per-plate bridges (deliberately separate for culling). Transition / cue-sound hooks and lit-window tint: still not done (no mask; no safe hook).

**Round 11 (2027-01-02):** the painted cloud puffs (saturnVQcloud1, background flood-keyed to alpha, `cloud-puffs.webp` 34 KB) replace the procedural dots: 14 drifting billboards, 1 draw. saturnVQmesa3vE split into `views/mesaE-*.jpg` (tall candy hill, no door); `saturnT12` is ready to dispatch (MAX_YEN 50).

**Round 12 (2027-01-02):** saturnT12 tall candy hill integrated (`candy-hill-tall.glb`, 972 tris, every 10th hill = 5 tall ones; explore's cliff code now hides `mesas*`), sign frames + genre medallions merged into ONE alpha-cut atlas draw (`sign-atlas.webp`, posts stay a second draw), Saturn cue sounds (`lib/saturnplay/cue.ts`: WebAudio bells / whoosh / soft landing thump, silent under `?manual`, hooked to take-off and landing in the explore addon), more sprinkle clumps near the start. Budget: race stage 8 = 79.4k tris, 39 draws (e2e budget test green); the showtime view at stage 6 measures 86.9k (not asserted by any test: the seated view adds the ring and hides the rider; to be trimmed if a low-end device complains). Weakest spots left in the final stills: (1) the pale wall-like bridge underside overhead in the race view, (2) the bare sand between the bridge foot and the hills in the sky view, (3) the far hills are low-contrast in the haze.

## Round r8 (owner: blank sky / empty sand)
- Sky camera now fov 46 / pitch 19 / dist 40 so the horizon and painted clouds show; fog 170-520; sky bend 0.0030; strip v map 0.52+1.2*el with haze only below el 0.16.
- Bridge ramp narrower (4.8 / 3.4) and shorter (+8.5); wood planks also on back faces; stylus tube 14x40 + emissive lift.
- Foreground: no hills or near-tree GLB within ~40 u of the start (the faceted rock in the start corner).
- Showtime budget: tall hills, near trees and garden kit hidden while seated: 89k -> 74k tris.
- Open: blank beige viaduct underside in the race view; candy hills/cottages still mostly hidden behind the plate in the start view; takeoff veil unverified.

## Round r9
- Planked soffit + sides on the bridges from saturnR9plank1 (public/saturn/plank-candy.webp, second sampler in the deck shader).
- Trike handlebar thicker (the thin sticks with balls in race stills were the handlebar ends, not arms); rounded stylus head; seat frame is a rounded pillow; stepping stones (34, 1 draw) and side meadow bushes/trees at the start.
- Takeoff/landing checked with frame sequences (explore=1): ramp drive, wings, arch, wing fold all show; veil stays 0 in sampled frames.
- Waiting: saturnR9hills1 + saturnR9skyfix1 (failed 4:1, jobs now 1536x512, need re-dispatch) for the painted hill ring and the sky lower band.

## Round r10
- Painted hill ring (saturnR9hills1 -> public/saturn/hill-ring.webp, alpha keyed): one cylinder strip following the camera, base follows camera height; hides the faceted 3D mesas when loaded. Sky strip lower 55% blended with saturnR9skyfix1 (no more curtain streaks).
- Start framing dist 39 / pitch 18 / ahead 12; 44 stepping stones; small bushes flanking the path. Painted ground-patch decals tried and dropped (square edges).
- Still open: oshi cottages are not in the start frame (plates occupy the sides); lower third of the start view is sand with stones only; a painted ground texture or near-field sprites would help.

## Round r11-r12 (goal painting saturnG1)
- Start view built toward saturnG1: camera fov 58 / dist 40 / pitch 19 / ahead 12 (portrait sees the sides), record-groove path (ribbon, cream verge, dashes, pastel discs) winding from the ramp foot, ground flattened along it, cut-out cards from saturnN1 (public/saturn/cards.webp: bushes, flowers, gumdrop trees, lanterns, pebbles) on one y-billboard instanced draw, two scenery cottages, hill ring with foot blended into the fog.
- Open: path is flat purple (no groove texture, saturnN2 tile not used yet), ground is still plain sand (G1 has striped dunes and green verges), oshi cottages are only scenery.

## Round r13
- components/saturn/startMeadow.ts: S-curve road (canvas-painted groove texture, swapped for public/saturn/road-strip.webp when saturnP1 lands), record-label discs lying on it, ~150 mirrored cut-out cards in layers from cards.webp; saturnN3 (dunes/fences/note lanterns on stumps) plugs in as a second sheet via cardMesh().
- Camera fov 54 / dist 33 (house ~25% larger), peach cloud puffs lower behind the house, the member furniture hidden in the race view.
- Waiting on saturnN3 + saturnP1 dispatch.

## Round r14
- saturnP1 road strip (public/saturn/road-strip.webp) and saturnN3 sheet (cards3.webp: striped dunes, fences, note lanterns on stumps, blossom bush/tree, flower patch, lavender, mushrooms) wired into startMeadow.ts; green meadow blotches under the cards; planked viaduct has stronger contrast; the start cards are hidden from the showtime camera.
- Open: no arches under the viaduct; cottage doors only roughly toward the camera; right side a little sparser than left; tipcheck not available in this checkout.

## Round r15
- Road taper so it ends centred and wide at the bottom (both verges visible on the phone); meadow blotches removed (cream sand + striped dunes with flowers at their feet); place words draw over the cards (depthTest off); ramp fades fully and is hidden in the race (no pale block); card colour grade; scenery cottages scaled 1.3, doors to +z.
- Open: viaduct wall in the race view is still a plain plank slab (no arches); rigid-bend helper not needed (cards bend by their foot point).

## Round r17
- Every oshi record now has its own garden ring of cut-out cards (trees, striped dunes, note lanterns, blossoms, flowers) so arriving at all 8 looks like the start view; cards within 7-13 u of the camera melt away (no giant cards on the lens); the start cards now stay in the showtime view too.
- Inside the house is clearly weaker than Neptune/Venus inside.webp: job saturnRM1 (painted room panorama) prepared.
