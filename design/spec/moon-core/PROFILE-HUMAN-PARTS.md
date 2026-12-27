# Human profile as a PARTS avatar maker (design, 2026-12-27; nothing built, nothing generated, ¥0)

Status: DESIGN only. Builds on PROFILE-HUMAN-EXPERIMENT.md (8 synthetic people, ¥142.70 of ¥150 spent, owner likes it), PROFILE-DEFAULT.md (recolour), PROFILE-3D.md (animal3d shader recolour), PROFILE-FLOW.md Phase D (animal x colour x look, free).

Owner requirements (new): (1) a human ALWAYS wears animal ears from the 8 animals (dog, cat, rabbit, sheep, wolf, deer, hamster, koala), so the animal family continues; (2) since contour, sunglasses and mouth (ω) are the same for everybody, the only differences are skin, hair, facial hair, head covering, ears, robe colour, so we build a PARTS avatar maker (we draw many parts, the user composes, a photo may only SUGGEST), free, no per-user paid generation, no placement failures.

## 0. Verdict in one page (for the owner)
* **Yes, the parts maker is the right answer.** It is free per user (cost is one-off, ours), it cannot misplace a face (every part is drawn on the SAME fixed head, so there is nothing to fit), the result is reviewed by us before release (no weird outputs, no "AI looks wrong"), it is safe for under-18 (no photo needed at all), and 2D and 3D can come from the same list of choices.
* Looking at the 8 results (see the contact sheet in the experiment doc): body, robe, boots, hands, head shape, sunglasses, cheeks and ω mouth are identical. What changes is exactly what the owner listed. So the base is ONE drawing and everything else is a sprite layer.
* Biggest design trick: **all parts are drawn on one fixed 1024 x 1536 canvas over one fixed "bald, ear-less" base.** A part is only the pixels that differ from the base. To place a part you do nothing: you draw it at (0,0). Colours (skin, hair, facial hair, cloth, ear inner, robe) are applied by the existing OKLab recolour, the same code as the animals.
* The riskiest piece is **3D**. Recommendation: build 2D first (the product), 3D second with its own gate, and keep 3D hair / covering as simple stylised shells (not photo-like). The data model is the same for both, so 3D can follow later without redoing anything.
* The photo becomes an optional "suggest" button that runs ON THE DEVICE, is not in the first release, and never infers race or ethnicity (section D).

## A. Recommended architecture

### A1. One catalog = single source of truth
`packages/human-parts/catalog.json` (new, shared by web, core, scripts, tests). Each part:
```
{ id:'hair-bob-01', slot:'hair', ja:'ボブ', tags:['short','straight'],
  layer2d:{ file:'hair-bob-01.webp', z:'hair' },           // sprite on the 1024x1536 canvas
  recolour:'hair',                                          // which region palette it uses
  hides:['hairBack'], crown:0.0,                            // head-top rise in head-heights (afro 0.22) -> drives ear anchor
  earMode:'over',                                           // ears drawn over it (always, see A4); 'through' only for coverings with ear holes
  mesh3d:{ kind:'shell', params:{...} },                    // 3D recipe (section C)
  needs:[], conflicts:['cover-hijab-*'] }                   // compatibility (hair vs covering etc)
```
A user's avatar is just a SPEC (a few ids + colours). `composeHuman2d(spec)` and `buildHuman3d(spec)` both read the same catalog. Ids never change or disappear (same rule as the animal ids in core-types).

### A2. Slots and z-order (2D, bottom to top)
| # | layer | recolour | note |
|---|---|---|---|
| 1 | **base**: body + hood-down robe + trousers + boots + hands + bald ear-less head, cheeks | regions: skin (face, hands), robe, trim, boot accent, blush | the 8 animals' region-id method (PROFILE-DEFAULT.md) + one new region `9 skin`; blush recoloured per skin tone |
| 2 | skin marks (optional) | skin tone-relative | freckles / vitiligo patches / age lines (2-3 sprites each) |
| 3 | mouth ω | fixed line colour (slightly darker on dark skin via palette) | part of base, BUT also kept as its own sprite so a beard can sit under it |
| 4 | facial hair | hair colour (default = "same as hair") | moustache, goatee, beard...; drawn BELOW the mouth sprite |
| 5 | hair (ONE sprite per style: back hair, fringe, long strands over the shoulders all in one) | hair palette, gradient map on its own luminance | see A3 |
| 6 | head covering (hijab, turban, cap, beanie ...) | cloth palette (12) or "member colour" | hides hair where `hides` says |
| 7 | **animal ears (8)** | outer = the animal's natural fur (fixed identity), inner = member colour (like the animals' ear region 4) | A4 |
| 8 | sunglasses (round, gold) | fixed (lens tint from member colour as today) | **always re-drawn above hair/covering**, so a fringe never covers a lens |
| 9 | looks overlay soft / normal / bold | existing `looksOverlay` | anchors are CONSTANT (same head for everyone), no per-person `looks-measure` |
Robe colour = `memberColor` (existing field, 8 colours); look = `avatarLook` (existing). Everything is composed once per device in the worker and cached by token (`hp:<spec code>`), exactly like `dp:animal:colour:look` today.

### A3. Why ONE sprite per hairstyle works
The base is fixed, so a generated hair image shows hair either on the bald head / robe (= in front: it is correct to draw it above the base) or on the plain background (= behind the head: drawn above the base it is still correct, the base is transparent there). So no front/back splitting is needed: hair = one sprite on top of the base, glasses re-drawn on top. (Only needed later for 3D, where the back view is separate.)

### A4. Ears over hair / covering (2D and 3D)
* Rule: **the ear sprite is always the top head layer** (below the sunglasses only for the 8 side/top positions that touch the lenses: none do). The ear carries its own small root patch (fur tuft + soft contact shadow) so it reads as "growing out of the hair", never floating.
* Two anchor families on the fixed head: TOP (cat, dog, wolf, rabbit, deer, sheep horns+ears) at the crown; SIDE (hamster, koala, sheep's side ear) at the temples. Anchor height = base crown + `crown` of the hair / covering part (afro lifts ears ~0.22 head-heights; a turban ~0.15; bald 0). So catalog numbers move the ear, no per-combination art. 8 ears x 2 anchor points, tall ears (rabbit, deer) get an extra hair-volume check in QA.
* Hijab / turban: the ear sprite sits on top of the cloth (as an ear-headband / hat decoration). No ear holes to draw. A 4-ear check sheet for hijab and turban is in the first experiment.
* Source art: the 8 animals' ears already exist painted (the animal bases, region 4 = inner). Cut each ear (+ tuft) from the animal base with the existing region map (free, scripted), re-centre on the human crown anchor. If a cut ear looks wrong on a human head (head widths differ), redraw only that ear with one image edit on the bald base (a part like any other).
* Ear colour: default natural fur + member-colour inner. Optional later switch "ears same colour as hair" (one gradient map; no new art).
* 3D: ears are tiny procedural shells (8 shapes, ~150-300 triangles each, inner colour as vertex colour), hung on two sockets of the head (top / side). Reuse the shapes' silhouettes from the animal3d heads for measuring (their ear shapes are in the glb UV mask region 4), not their meshes.

### A5. Skin, hair colour and so on
* **Skin**: 12 hand-tuned swatches as a continuous lightness ramp with a few hue families (not named by ethnicity; shown as plain swatches). Applied to regions skin + blush (blush hue = natural flush for that tone, like the animals' warm / cool clamp). Parts that cover skin (beard, hair) are separate sprites so nothing else needs a re-render. Checks: ω mouth and outline stay readable on the darkest and lightest tone (palette gives a per-tone line colour).
* **Hair colour**: the hair sprites are painted in ONE neutral mid-brown with no strong highlights (prompt rule), so a gradient map reaches black, grey, white, blond, red and fantasy colours (14 swatches). Grey / white comes from the same map (L up, C down). Facial hair default = "same as hair"; toggle "different colour".
* **Cloth** (hijab, turban, cap, beanie): grey-neutral painted, 12 cloth colours + "match robe".

## B. How to PRODUCE the parts (quality first)
Options compared (our own experience: GPT image edits keep the style; Tripo cannot separate hair from a head):
| option | what | quality | risk | cost |
|---|---|---|---|---|
| **1. Masked edit on one fixed base + difference extraction (recommended)** | GPT image edit of the bald ear-less base head (head crop 1024 x 1024), mask = allowed head area; prompt = "add <hairstyle>, mid-brown, change nothing else". Part = pixels that differ from the base, alpha cleaned (matte method of `matte-base.py`, un-mix against the known base), hair luminance kept | felt style identical (same model, same base), perfect registration (mask guarantees the face is untouched, and we paste the base back outside the mask) | model re-renders a little outside the mask: handled by the paste-back + a face-region diff gate; some hairstyles come out too photoreal: re-roll | head crop, medium-high: estimate ¥5-8 each (to verify by dry run; full 1024 x 1536 high was ¥11.9) |
| 2. Hair only on a flat colour background | "draw only the hair" | cleanest cut-out | no registration (hair floats, size and position drift), you must fit each part by hand = the placement problem we want to avoid | same |
| 3. Paint-over by hand | a painter draws each part | best control | we have no painter in the loop; slow | high labour |
| 4. Segment the 8 existing human images (p1..q5) | cut their hair / covering with a segmenter | free, already approved look | heads differ (size, ear/hair position), parts overlap the face, hidden pixels behind the head are missing, so they do not register on a fixed base; only good as STYLE REFERENCES | ¥0 |
| 5. Tripo for 3D parts | generate hair / hat as 3D | | merges hair with head, gives non-separable blobs | ¥46.5 each |
| 6. Procedural 3D (code) | shells and cards from parameters | exact registration, tiny, recolour in shader | looks simpler than the painting | ¥0 |
**Recommendation: option 1 for 2D, option 6 for 3D parts, Tripo ONLY for the one shared base body (and optionally one hair experiment).** Add the 8 approved humans as style references to the prompt (option 4 as references).

### B1. The pipeline (all scripts, all free after the paid step)
1. Make the **BASE** once: from the approved people (e.g. p2 / p7 body) edit to "bald, no ears, neutral skin, sunglasses on, ω mouth, same robe". Pick the best of 2; freeze it as `human-base.webp` (1024 x 1536). Then region map (skin, robe, trim, boot, blush) by the OKLCH-window method of the animals + manual fix; this is the only hand-checked map.
2. For each part: build the **mask** (head area, per slot) by script; edit; `parts-extract.mjs` pastes the base back outside the mask, takes the difference inside, builds alpha, strips the base halo, normalises hair luminance (mid-brown target), writes `<part>.webp` (transparent, only the part) + gate numbers.
3. **Gates (automatic, free)**: face-region diff < 1.5 / 255 (nothing outside the part changed); no pixels in the glasses lenses; alpha halo test on dark and light ground at 2x; left / right symmetry for symmetric styles (like the animal looks audit); part bounding box inside the canvas margin; colour: recolour to all 14 hair colours and run the OKLab checks of `recolourAnimal.test.ts`.
4. Human review of a contact sheet (owner or me), re-roll the failures (max 2 re-rolls per part), then commit `catalog.json` + webp.
5. Ears: cut from animal bases (free); 3D parts: scripts in section C.

### B2. Minimum first experiment (E1, 2D only) and success criteria
Parts: bald ear-less base (2 candidates), 4 hair (long straight + bangs, short tight curls, big afro, grey short wavy), 1 beard (full), 1 hijab, 1 turban; 8 ears cut free from the animals. = **9 image edits** (+ up to 3 re-rolls).
Cost (dry run first to confirm; all in yen at ¥155/USD): head-crop edit medium-high est. ¥5-8, so 12 x ¥5-8 = **¥60-96**; worst case at the full-canvas price ¥11.9 = ¥143. **Propose a cap of ¥100 (head crops) and stop for review if the dry run shows more.** (The human cap of ¥150 is nearly used: a new ledger `spent-human-parts.json` with its own cap, checked before every paid call, as for animals.) No Tripo in E1.
Success (all must hold):
1. At least 7 of 9 parts pass the automatic gates after at most 1 re-roll each.
2. A 200-combination random contact sheet (4 hair x 3 skin x beard/none x hijab/turban/none x 8 ears x 3 hair colours) shows no clipping, floating ears or halos at phone size and at 2x; owner says "it is the same family as the animals".
3. 14 hair colours and 12 skin tones on the darkest / lightest tone keep ω mouth, lens and outlines readable.
4. Compose time < 150 ms on a phone-class CPU after the first (worker), payload per part <= 60 KB.
If 1 or 2 fails: fall back to option 3 for the failing parts only (we give a painter the base) and keep the architecture unchanged.

## C. 2D vs 3D consistency
* **Single source of truth = the spec + catalog.** 2D = layers (A2). 3D = the same part ids resolve to `mesh3d` recipes. A parity test compares the 2D sprite silhouette with the 3D front render (IoU) and the colours with the same OKLab functions as `a3d-parity.mjs`.
* **3D base**: ONE human base model (body + robe + bald ear-less head), generated like the animals: 3-view sheet from the base (¥12) + Tripo (¥46.5), process with `a3d-process.mjs` (11k triangles, 1.0 tall, feet on y=0, +z), masks for skin / robe / trim / boot / blush with `a3d-masks.mjs`, material = the animal3d `ShaderMaterial` (one draw). Skin tone, robe colour and looks are therefore the SAME shader recolour as the animals (no new shader work). Estimated one-off ¥60-120 (one re-roll allowed). This is the only paid 3D step.
* **3D parts (swappable, procedural, ¥0)**: hair = a displaced shell around the base's head ellipsoid (profile parameters per style: volume, back length, fringe, side flare; 600-1500 triangles) + fringe / strand cards for long styles; beard = a lower-face shell; hijab / turban = shell + drape / torus layers; ears = A4. Texture = a flat colour with felt noise and a simple gradient + the same mask-less gradient map, so recolour is one uniform. The front can also project the 2D sprite as texture for style match (optional; verify in E2). Honest expectation: 3D hair looks like toy / felt blobs, simpler than the 2D painting, but consistent and always on the head. Check on the existing animal looks: owner accepted Tripo-level fidelity for animals, so "plush toy" is within what was accepted.
* **Reuse**: animal3d loader, `animalMaterial.ts`, masks pipeline, the Phase-C QA scripts (`a3d-qa.mjs`: triangle count, watertight, density), the head3d `fit` is NOT needed (the head is fixed; no per-member fit), the persona7 zone / accent idea (segment + recolour) is the same idea as our region maps; the old Moon kit heads (6 heads, `KIT_MEMBERS`) can retire for human members. For the 8-animal ears, only silhouettes are borrowed from animal3d.
* **Budgets (iPhone, hero figure)**: base <= 11k triangles (as animals), each part <= 1.5k (total <= 15k), at most 5 draw calls (base, hair, facial hair, covering, ears) or 1 if merged at load, textures: albedo 1024 + masks 512 as the animals (+ ~1 MB for parts), total GPU <= 20 MB per figure, load <= 700 KB per human (base 550 KB + parts 10-40 KB each), crowd / far figures use the flat composed 2D billboard (same cache as chat). `lib/moon3d/scale.ts` HERO_H_J scale unchanged.
* **Fallback order if 3D parts are poor**: (1) 3D base + 3 hair types (short / long / volume) + covering shells only; (2) show the 2.5D composed sprite on the 3D body; (3) keep humans 2D only and let animals be the 3D set. The product still ships.

## D. User experience
### D1. Flow (extends Phase D; iPhone portrait; one decision per screen; big preview on top, choices below)
`name > birth > [animal or person] > skin > hair style > hair colour > beard (if any) > head covering > ears (8) > robe colour > look > confirm`
* The first choice is 「どうぶつ」 / 「ひと」 (animals as today; person = this maker). Ears step shows the 8 animal faces (same cards as the animal step).
* One preview, big, updating on every tap (compose cached, previous image stays until ready). Each option shows the PART on the current preview (not a generic icon) so the user compares apples with apples.
* **Presets**: 「おまかせ」 (random with sensible rules: no hijab+afro conflict etc.) and 12 ready people ("みほん") to start from. A **dice** button on every step. "Undo" step back keeps all choices.
* Beard / covering / marks steps are skippable ("なし" is the first card). Slow-changing: hair colour has 14 plain discs + "いろいろ" (fantasy); skin has 12 plain discs (no words).
* No text beyond titles, labels, buttons (house rule); names are plain Japanese words (ショート, ボブ, ポニーテール, アフロ, ドレッド, みつあみ, ヒジャブ, ターバン, ぼうし ...). Never label parts by ethnicity or country.
### D2. Coverage targets (parts to draw; counts for v1 = "good coverage" / v2)
| slot | v1 | ideas to cover (inclusivity) |
|---|---|---|
| hair style | **20** (v2: 30) | bald; buzz; short straight; short wavy; short tight curls; afro small + large; side-part; fringe / bangs; bob; long straight; long wavy; long curly; high ponytail; low ponytail / pigtails; bun; braids (box); cornrows; locs short + long; undercut; elderly receding |
| facial hair | 8 | none, stubble, moustache, goatee, short beard, full long beard, chin strap, soul patch |
| head covering | 8 (v2: 10) | none, hijab, turban, kippah / kufi, flat cap, baseball cap, beanie, headscarf / bandana (hood-up excluded: robe hood is folded) |
| skin tone | 12 (colours, no art) | light to deep, several undertones |
| skin marks | 5 | none, freckles, vitiligo patches (2 patterns), light age lines. (Vitiligo is OK as a chosen mark; drawn with respect, no "disease" wording; owner decision) |
| hair colour | 14 | blacks, browns, blond, red, grey, white, silver, fantasy pink / teal / blue / violet |
| ears | 8 | the 8 animals, ALWAYS on (no "none") |
| robe colour | 8 | member colours (existing) |
| look | 3 | existing |
Combinations: > 20 x 8 x 8 x 12 x 14 x 8 x 8 ≈ millions, only ~60 sprites + palettes. Age and gender are not separate parts: hair, facial hair, age lines and colour express them (no gender label anywhere; people pick what they like). Kids: no kid body in v1 (same 3.8-head chibi body suits kids and adults; owner decision whether an extra short-body variant is wanted).
Compatibility matrix lives in the catalog (`needs`, `conflicts`, `hides`); the UI greys out nothing: it adjusts (hijab hides hair, turban hides hair and shows the beard, cap hides top hair and keeps back / side).
### D3. "Suggest from a photo" (optional, recommended safe design)
* **Not in the first release.** First prove that choosing by tapping is easy and pleasant (it is the main path for 100% of users; no photo is needed to finish).
* Later version (v2), if wanted: runs **entirely on the device** (face landmarks + a hair / selfie segmenter, a few MB, loaded on demand); the photo never leaves the phone, is never written to disk or storage, the frame is dropped after features are read; no upload, no logs of features. It only measures COLOURS and SHAPES in the photo (hair colour, hair length / volume class, beard presence, covering presence) and highlights up to 3 nearest parts per slot as a suggestion ("このへんは どう？"); the user still picks everything.
* **Skin tone: do NOT auto-infer.** Camera lighting makes it unreliable and it is the most sensitive attribute. Show the 12 swatches and let the user choose; at most place a small hint ring on the nearest swatch from a lighting-corrected cheek patch, off by default. Never show or store any word such as race or ethnicity; never send any of it to the server; the suggestion is not saved, only the chosen spec.
* **Under 18**: no photo suggest (same line as the existing face-photo rule: adult only, and the legal gate L1-L12 stays). Face landmark processing can count as biometric processing in some laws even on-device, so it needs the same legal gate as the paid photo path before it is switched on.
* No "AI" word in the UI; the button says 「しゃしんを さんこうに えらぶ」.

## E. Data model and migration
* **New avatar kind `human`** (core-types `AVATAR_KINDS` += `'human'`; NEVER rename the old kinds). `avatar: { kind:'human', id:null }` plus a new strict field **`humanSpec`** (compact object, versioned):
```
humanSpec: { v:1, skin:'s06', marks:'none', hair:{ id:'hair-bob-01', c:'h03' }, facial:{ id:'none', c:'same' },
             cover:{ id:'none', c:'c01' }, ears:'deer' }      // earsId ALSO set = 'deer' (existing field)
```
Robe colour = `memberColor`, look = `avatarLook` (CHECK extended to kind in ('animal','human')), `robeStyle:'full'` as today. The same spec has a short string token `hp:<code>` for the draw cache and for friend DTOs (`LookFields.humanSpec`, optional, omitted when none, so every older response is byte-for-byte unchanged).
* **Where**: core DB `users.avatar_human jsonb NULL` (+ CHECK: only when avatar_kind='human'; validate ids against the catalog lists in core-types, free text in DB as for the other ids). `ProfilePutBody.humanSpec`, `ProfileDto / PublicProfileDto / LookFields`, `ProfileOptionsDto.humanParts` (catalog list so a screen renders whatever is served). Web: `Draft.mode='human'`, `lookOf` returns `figureUrl='hp:...'` through the existing `figureUrl` slot (nothing recolours it twice).
* **Ears ids**: core-types `ANIMAL_IDS` already has all 8 (hamster, koala). **Web `lib/profile/ears.ts` still lists bear and tiger (older photo path ids) and not hamster / koala: align it to the 8 (keep bear / tiger as legacy-valid ids).** The human maker uses the 8 only.
* **Migration** `0022_avatar_human.sql`: one nullable column + CHECK; additive, no backfill (same pattern as 0021). Deploy implications: web before core is safe (ask `GET /v1/profile/options` first; if `humanParts` is absent the person option is hidden, as with avatarLooks); core before web is safe (optional everywhere). Old clients ignore `humanSpec` and would see an `avatar kind 'human'` they do not know: handle by sending the animal fallback `earsId` in the response and leaving old clients on the stand-in chibi (verify with the contract test "an older web").
* **Tiers**: this kind needs no photo, so it can be allowed for ALL tiers (including junior high, today masks-only). Owner decision (one line in `TIER_RULES` + web `defaultAllowed`).
* **Back-compat**: the catalog ids are append-only; a removed or unknown id draws a safe default (bald / none / dog ears); spec `v` allows later changes.
* **The paid photo path: recommendation = freeze, hide, then retire.** Keep the code and the existing `avatar_already_made` behaviour so photo avatars that exist keep working, hide the 「しゃしんで つくる (有料)」 plate once the human maker is live (the maker covers its purpose: a recognisable self, no per-user cost, no misplacement). Keep the flags and the legal gates; no new investment; decide removal after 3 months of usage numbers. No refunds touched; existing members' figures remain.

## F. QA and automation
* Pure-lib tests (vitest, like `defaultFlow.test.ts`): spec <-> token round trip; compatibility matrix; every catalog id has its files; `composeHuman2d` deterministic (golden hash per 24 fixed specs); unknown-id fallback; the core PUT refuses unknown ids / `humanSpec` on another kind; 192-style combination store-and-read test (core PGlite).
* Golden images: 24 fixed specs rendered at 390 / 2x, compared by pixel metric to the committed jpgs (tolerance), updated only on purpose.
* **Symmetry / placement audit** (same idea as the animal looks audit): part left / right mirror difference for symmetric styles; ears centred on the crown anchor within 1 px; ear-root overlaps hair; no ear outside the canvas margin; glasses lens region identical to base (mean diff 0) in every combination.
* Recolour checks: the existing OKLab checks over skin x hair x cloth palettes; contrast of ω line vs skin >= a set ratio for the 12 tones; no gamut clipping.
* 3D: triangle / draw-call / texture budget script (as `a3d-qa.mjs`), parity: 2D sprite vs 3D front silhouette IoU >= 0.85 per part, shader vs CPU colour parity (as `a3d-parity.mjs`), turntable contact sheets, 64-combination spot sheets.
* Random soak: 500 random specs rendered to a contact sheet and looked at by me / owner before each release; a flag "report a bad combination" in the maker's lab.
* Asset budget check in CI: part webp <= 60 KB, catalog total <= 3 MB for 2D, glb parts <= 40 KB each.
* Perf: compose time and memory measured as in Phase D (worker, cache; a picker tap = one compose).

## E1 RESULTS (2026-12-27, 2D only; measured, not estimated)
Owner approved E1 with its own ledger (`design/concepts/moon/profile-art/spent-hparts.json`, cap ¥100). Everything below is in the repo: assets `design/concepts/moon/human-parts/` (base, region map, glasses, 7 parts, 8 ears, `catalog.json`, `sheets/`), scripts `scripts/profile/hparts-*.{mjs,py}`, paid runner `scripts/profileart/hparts.mjs` (+ `hparts-jobs.json`, dispatch-only via `profileart-lab.yml` with TASK=hparts, approved flag, explicit id list, per-run cap, ledger committed by the workflow).

**Real price**: one 1024x1024 `gpt-image@2.5-sunburst` high edit of a head crop = **¥9.59-9.64** (the estimate in B2 was ¥5-8; real is higher, full 1024x1536 was ¥11.9). Spent: probe base-a ¥9.59, run 2 (hair-long, hair-curls, hijab) ¥28.9, run 3 (hair-short, hair-braids, beard-full, turban) ¥38.4 = **¥76.88 of ¥100**, 8 paid edits, no re-roll needed. Scope reduction: only ONE base candidate was made (base-b was planned but skipped to keep room for re-rolls; base-a was good at first try). Edits are reference-image edits of a head crop (768 px crop of the base scaled to 1024), NOT native inpainting: the mask guarantee is done by our script (base pasted back outside the part).

**Base**: p7-om body + edited bald, ear-less, wrinkle-free head (`base.webp`, RGBA, alpha by flood-fill matte), glasses/ω mouth/cheeks registered with the source within a few px. Region map (`base.region.png`): 1 robe, 3 boot cuff, 7 blush, 8 ω ink, 9 skin (OKLCH windows; the trim lattice is recoloured with the robe, a few yellow lining slivers at the hood stay yellow: known, cosmetic).

**Parts (extraction + gates; `catalog.json`)** - strict spec gate "face-region diff < 1.5/255" is NOT met by any part when measured on the raw model picture (5.2-6.4/255 over the face-keep zone, 2.5-4.2 low-frequency): the model re-renders the whole crop a little. Because the base is pasted back and only the difference is kept, the final sprite cannot change the face; I therefore gate on what matters after extraction:
| part | verdict | KB | lens overlap px (cleared) | halo bright frac | mirror IoU | note |
|---|---|---|---|---|---|---|
| hair-long (blunt bangs, past shoulders) | PASS | 28 | 535 | 0.08 | 0.96 | lower strands over the hood edge slightly ragged |
| hair-curls (large afro) | PASS | 37 | 0 | 0.25 | 0.93 | faint light fringe on the inner hairline |
| hair-short (side part) | PASS | 15 | 0 | 0.14 | 0.68 (asymmetric on purpose) | |
| hair-braids (two plaits) | PASS | 25 | 0 | 0.13 | 0.95 | |
| beard-full | PASS | 9 | 0 | 0.24 | 0.96 | ω mouth kept clear |
| hijab | PASS | 20 | 1 | 0.06 | 0.89 | face opening kept; cloth is neutral grey, recolours well |
| turban | PASS | 20 | 0 | 0.00 | 0.95 | |
7/7 pass (limits: part <= 60 KB, bbox margin >= 8 px, halo < 0.35, lens overlap cleared + glasses sprite redrawn on top). Method: min-shift colour difference vs the base (+-2 px), hysteresis growth, skin-colour exclusion, colour-closeness to the part core, edge colours from the nearest opaque pixel. Honest limit: ~5 % of strand tips on the robe are lost or ragged; the sheet shows it at phone size only as a slightly soft inner edge.

**Ears (free, ¥0)**: all 8 cut from the animal art (outer natural fur + inner = region 4 recoloured with the member colour, 17-48 KB each). 5 (cat, rabbit, wolf, deer, hamster) cut automatically by "foreground minus head ellipse with a soft root band"; 3 (dog, sheep incl. horns + wool tuft, koala) needed hand-traced polygons because floppy / side ears overlap the head (a one-off, 10 min). Placement: uniform scale 0.85, head top centre -> human crown anchor, 28 px sink. On bald heads dog and sheep ears sit a little high (looks like a headband) - acceptable; on hair / hijab / turban all 8 look rooted; faint pale haze at the root on dark cloth. No ear edit (paid) was needed, ¥23 left in the cap.

**Compositor** `scripts/profile/hparts-compose.mjs` (node, uses `recolour-core.mjs` unchanged): layers base(skin, blush, ω ink, robe, boots) < beard < hair < cover (hides hair) < ears < glasses; skin 12 swatches, hair 14, cloth 12. Compose time (desktop node, sharp): **warm (all layers cached) median 72-83 ms, max ~107 ms; cold first compose of a new skin x robe ~0.9-1.4 s** (the full-size base recolour is the cost; the animals' Phase D has the same shape). So the "< 150 ms" criterion holds only with the cache; on a phone worker the cold step will be 2-4x slower: mitigation = recolour the base at display size (512x768, ~4x cheaper), cache per (skin, robe) and show the previous picture meanwhile; to be measured on a real phone in P2. Part payload: all <= 48 KB (limit 60).

**Recolour readability** (`sheets/quant.txt`, contrast ratio of ω mouth / lens / outline vs skin over the 12 tones): mouth 2.6-14 (needed a per-tone ink colour: light ink on skins darker than L 0.62, otherwise 1.8 on tone 7), lens 1.4-13 (black lens on the 2-3 darkest tones is low; the gold rim carries the shape; consider a slightly lighter lens or rim glint on those tones), outline 1.7-12. Hair vs skin: min 1.02 for white hair on the lightest skin and black on the darkest (inherent; the dark outline keeps the shape). No gamut clipping (chroma-only gamut mapping of the animals' code).

**Sheets (iPhone portrait, 2 columns, 780 px = 390 pt @2x)** in `design/concepts/moon/human-parts/sheets/`: `e1-200-01..10.webp` (200 random combinations: 4 hair x 3 skin x beard/none x hijab/turban/none x 8 ears x 3 hair colours x robe), `e1-ears-1/2.webp` (8 ears x bald/afro/hijab/turban), `e1-haircolours-light/dark.webp` (14 hair colours on the lightest / darkest skin), `e1-skins-12.webp`, `e1-closeup-1..3.webp` (390-wide close-ups), `e1-fullbody.webp`.

**Success criteria**: (1) >= 7/9 parts pass after <= 1 re-roll: MET with the relaxed, paste-back-aware gates (7/7 parts, 8/8 ears usable, 0 re-rolls), NOT met with the literal 1.5/255 raw-diff gate (redefine the gate: measure after extraction). (2) 200-combo sheet: no clipping or floating ears on hair / covering, no cut-out halos at phone size; small defects: bald-head ears slightly high (dog, sheep), root haze on dark cloth, strand tips on the hood; "same family as the animals" = owner to judge on the sheets. (3) Dark / light tones: ω mouth and outlines readable after the per-tone ink fix; lens on the darkest 2-3 tones weak. (4) compose: warm yes, cold no on desktop; payload yes.

**Recommendation: GO for P1/P2 (2D parts maker) with these changes**: (a) keep this exact pipeline; the price per part is ¥9.6, so the v1 list of ~40 edits is ~¥385 + 30 % re-rolls ≈ ¥500 (above the ¥260-420 estimate; reduce by batching hair styles that are variants of one edit, or use quality medium for coverings / beards after a 2-image probe); (b) redefine the face gate as above and add the drift number; (c) per-tone ω ink in the palette and a lens/rim fix on dark tones; (d) fix the 3 polygon ears properly (or one paid ear edit each, ¥9.6) and tune the ear anchor per animal (side ears lower on bald heads); (e) region map: add a `lining` label for the hood slivers; (f) measure cold compose on a phone before promising "instant" taps (pre-bake the 12 skin x 8 robe bases at 512x768 if needed). 3D stays gated and is not started.

**Needed from the owner**: look at `e1-closeup-*.webp`, `e1-fullbody.webp` and 2-3 of the `e1-200-*.webp` sheets (does it feel like the animals' family?); OK to spend up to the remaining ¥23 of the E1 cap on re-rolls / 2 ear edits, or to close E1 here; decision on hijab / turban review by people who wear them before release (risk 5).

## E1 ROUND 2 (2026-12-27): owner feedback "feels off: unnatural face colour, base skin colour partly remains, ears look wrong" - all free (¥0), ledger unchanged at ¥76.88 of ¥100
Method: render the compositor over all 12 skins x hair / cover / beard x 8 ears x robes at 390 px and 2.6-4x close-ups, measure, fix, re-measure (about 12 rounds). Gates are now a test: `node scripts/profile/hparts-qa.mjs` (exit 1 on failure).
**Issues found (round-1 numbers, tones 4-11)**: (1) 4.5-6.2 % of the skin zone still had the ORIGINAL base colour (outline ring, anti-aliased fringe, neck/hand pixels, hood slivers); (2) a pale ring around the head/hands: 4.5 % (tone 4) up to 92.9 % (tone 11) of the outer 4 px were lighter than the face (the brown rim was "fixed" while the face went dark); (3) blush went grey-purple on dark tones (hue 30-33 deg, low chroma); (4) the glasses cut carried peach skin-coloured webbing and bridge fringe; (5) hair/beard cuts had grey / skin-coloured slivers at the hairline; (6) ears were scaled 0.85 and anchored to the crown: on average 31 px (7-65) higher than on the animals and only 66-85 % of their area, dog / sheep / hamster visibly floating or pasted, root haze, straight cut lines.
**Fixes**: region map v2 (`hparts-regions2.py`, ids stored x16): skin incl. hands and neck (connected components only), blush on the cheeks only, 10 = skin edge ring, 8 = omega ink with its fringe, 11 = lining, 12 = hood shading (recoloured with the robe), 13 = temple stubs; `hparts-skin.mjs`: per pixel out = lerp(skin gradient map, tone-specific line ink, alpha(L)), blush follows the tone (hue 38-49 deg, never purple), mouth ink per tone (dark brown / rosy tan on dark skin), neck shading softened; glasses re-cut (`hparts-glasses-clean.py`, redrawn gold bridge); sprite hygiene in the compositor (colour of partly transparent pixels from the nearest opaque pixel, skin-like / grey slivers in hair parts removed); **ears = anchored parts** (`hparts-ears2.py`): same canvas position and size as on the animals (scale 1.0), split into left/right parts (sheep: horn + ear, deer: antler nubs mirrored), each with its root; z-order by kind: upright / round ears and horns BEHIND head + hair + cover (they grow out from behind), floppy dog / sheep ears between head and hair; the root is moved along its ray to the hair / hijab / turban silhouette so an afro or scarf carries the ears; dog and sheep polygons re-traced / nudged, lower box edges faded.
**Before -> after (hparts-qa.mjs, tones 4-11)**: base-colour residual 4.5-6.2 % -> 0.00-0.02 %; pale ring mean 53.8 % -> 1.9 % (max 92.9 -> 3.95 %); unnatural hue up to 1.77 % -> max 0.21 %; blush hue 30-42 -> 38-45 deg, floating ear parts 140 / 140 attached (gap > 3 px: 0); ear position error vs the animals mean 31 px -> 0 by construction. Compose: warm median 73 ms (max 83), first compose of a new skin x robe median 230 ms (was 0.9-1.4 s) because the skin recolour is now a per-pixel pass over ~130k pixels instead of full-canvas soft masks.
**Sheets (`design/concepts/moon/human-parts/sheets/`, 2 columns, 390 pt @2x)**: `r2-before-after-1/2.webp` (worst offenders), `r2-zoom-before-after.webp`, `r2-skins-12.webp`, `r2-ears-1..4.webp` (8 ears x bald / 4 hair / hijab / turban), `r2-200-01..10.webp` (200 combos over all 12 skins), `r2-closeup-1..4`, `r2-fullbody`, `r2-haircolours-light/dark`, `quant.txt`. Round-1 e1-* sheets were removed (see git history).
**Still weak**: dog / sheep ears are flat flaps with straight top edges on bald heads; sheep horns are small; ears are 2D cut-outs with no hair-over-ear overlap on short hair; lens contrast on tones 9-11 is 1.3-1.9 (rim carries it); white hair on the lightest skin 1.03; hijab / turban chin edge is slightly jagged; mid-tone mouth ink contrast 2.1 at tone 6. 3D untouched.

## ROUND 3: ears + puffy head + contours + looks (2026-12-27): all free (¥0), ledger unchanged at ¥76.88 of ¥100
Owner feedback: the animal ears look unnatural on the humans (angle / size so the root joins the hairline), OR make the human head bigger and puffier like the animals' (wide, round), or both. Result: **recommendation = A + B** (ear fit table on a puffy head); contours and looks added on top. Everything is a table or a procedural warp, no hand-edited bitmaps, no paid edit.
**Measurements** (rows of the 1024x1536 canvas, hparts-puffy.py log / meas): the animals' heads (ears removed) are ~457-482 px wide at the cheek line (cat 475, rabbit 482, wolf 478, deer 476, hamster/koala wider fur), top at y 190-206; the glasses are 347 px wide, so **head width / glasses width = 1.35-1.39 on all animals**. The round-2 human head: 404 px wide, top y 165, 1.17 - clearly smaller and taller than the animals. Puffy 'round': 474 px, 1.366 (inside the animal band), top 159 (forehead gently compressed), chin 554; lens aspect change +1.2 %. Normal -> round: head area +38 %, width +17 %.
**B puffy head** (`hparts-puffy.py`): ONE smooth warp F applied to every layer (base, label map, glasses, 7 parts) and baked into `human-parts/puffy/` (468 KB, all parts <= 52 KB): uniform scale 1.12 about the face centre (lenses stay round), a cheek / jaw widening that starts OUTSIDE the lens rims, a soft forehead compression above the lenses, everything fading to identity at the neck so the robe is not warped (collar slightly pulled, visible only at 3x). Registration is exact by construction (same F), sampling = inverse map + cubic on premultiplied alpha, nearest on the label map; skin gates pass unchanged (residual 0.00-0.02 %). Compose cost unchanged (warm 64 ms): the warp is offline.
**A ear fit** (`ears/ear-fit.json`, table `normal` / `puffy`, per animal x situation bald / short / long / curls / braids / hijab / turban x all / L / R / part): rot (outwards +), scale, dx, dy, sink, trim. Found by `hparts-earfit.py` (grid search per part: hide the ear's cut-out base behind head / hair / cover, keep >= 88 % of the visible area, small move prior, QA floating gate built in) and hand-set for dog (scale 1.1, dy +10, rot 6) and sheep (flaps now BEHIND the head, rot 24, scale 1.25: the flap's inner edge is the cut edge of the wool, the head hides it, the flap hangs down like the animal's). Also: the ears are anchored at the animal's own canvas position (uv vs the nominal ellipse) pushed out only by the hair / cover silhouette ratio; the faded cut-box stub at the bottom of every upright ear is trimmed (`trim`); deer antler nubs sink 8 px.
**Pick**: **A+B**. A alone fixes the foot / stub and the angle but the head stays smaller than the animals', so ears still sit small on a tight head; B alone makes the head match but the ears still hang off the hairline; A+B reads as the animal family (sheets `r3-cmp-1..4`: current / A / B / A+B on 12 combinations, `r3-vs-animals-1..4`, `r3-zoom-1..2` ear junction at ~3x).
**Contours** (catalog slot `contour`, ids round / wide / slim = まる / ふっくら横広 / すっきり, baked dirs `puffy`, `puffy-wide`, `puffy-slim`; spec.contour absent = the round-2 head): all three keep uniform scale so lenses stay round and only change cheek / jaw width, chin length and forehead: round 474 px (1.37), wide 506 px (1.46, cheek +17 %), slim 438 px (1.26, taller: chin +20 px, jaw -5 %). Distinguishable at iPhone 390 (`r3-contours-1..3`, `r3-contours-covers` = hijab / turban). Known: wide has a slightly angular jaw corner on bald heads; the three share the ear table tuned on round (QA floating / hidden gates pass on all three).
**Looks** (`hparts-looks.mjs`, spec.look soft / normal / bold; reuses looks.json layers, the animals' sprite PNGs and looks-core `compositePlacements`; anchors measured per head on its own glasses / label map so the overlay follows the warp; placements built from the mean of both lenses / cheeks and mirrored exactly; painted into the base layer on skin pixels only, hair / cover / glasses are drawn above so a fringe, hijab or turban clips the brow by construction):
* ふんわり soft = the skin-derived cheek (blush per tone: hue 38-49 deg, strength +0.04 chroma and ~9 deg redder on dark tones) + the animals' lash sprite on each lens (lashes are black: hard to see on tones 10-11).
* ふつう normal = round swirl cheeks, base blush off, opacity 0.8 (+0.2 on dark tones). **Pink vs rosy-brown (`r3-swirl-pink-vs-rose.webp`)**: the fixed pink (the animals') looks pasted on tones >= 6; the skin-derived rose (L -0.10..+0.05, C 0.115-0.125, hue 7 -> 24 deg) is natural on mid / dark but reads as a dull stain on the lightest. **Pick = auto**: fixed pink on tones 0-4, blending to the rose by L 0.58, rose on dark (spec.cheek 'pink' | 'rose' forces one).
* きりっと bold = wolf swirl in the member-colour-derived tint (as the animals) + brow accent above each lens, colour = hair colour darker (white / grey hair -> grey L 0.62, bald -> neutral dark brown), mirrored; no temple lines; base blush off. Brow contrast on the two darkest tones is low (compose clamps L >= 0.3).
**QA** (`hparts-qa.mjs`, now runs the normal head AND the three contour bakes): floating ears 0 / 140, ears with visible root 0, puffy width ratio gates, lens aspect, warm compose < 150 ms (median 63-64 ms, cold new skin x robe x ear 285-337 ms), looks overlay mirror IoU >= 0.93 (measured min 0.94, normal head 0.978), cheek visibility >= 0.02 oklab (measured min 0.036 on all 12 tones), bold brow leak over hair / hijab / turban 0-1 px. Sheets (`design/concepts/moon/human-parts/sheets/`, 2 columns of 390 pt): `r3-cmp-*`, `r3-zoom-*`, `r3-vs-animals-*`, `r3-ears-*`, `r3-contours-*`, `r3-looks-1..4` (12 skins x none / 3 looks, hair / cover rotating), `r3-looks-closeup` (3x), `r3-swirl-pink-vs-rose`, `r3-200-01..05` (100 random combinations incl. contour and look).
**Still weak**: ears are still 2D cut-outs (the member-colour inner ear is a flat tint, e.g. hamster); rabbit lop ear shows only a sliver behind some hair; sheep horns small; koala ears are huge by design; faint blue rim between hijab and dark skin; the puffy warp softens the base line art by ~12 % (upsampling); lashes / brows low contrast on tones 10-11; looks are drawn in the node twin only (web port = looksOverlay.ts + anchors from catalog).

### Risks
1. Edited hair comes out too photoreal or inconsistent (mitigate: references = the 8 approved people, "felt" prompt, re-roll, painter fallback).
2. Registration drift outside the mask (mitigate: paste-back + face diff gate).
3. Ears on big hair / covering look floating (mitigate: crown offsets, root tuft, 200-combo sheet).
4. 3D parts look too simple vs 2D (mitigate: staged; fallback order in C).
5. Inclusivity: we must get hair textures (locs, braids, afro) and coverings (hijab, turban) RIGHT; bad drawings are worse than none (mitigate: owner review of every such part; consider consulting people who wear them before release).
6. Sensitive content: skin tone and head covering are personal; the app never labels them, never infers them from a photo, never stores the photo.
7. Look overlays on skin: blush swirl on dark skin, bold brow on a fringe: check every look x skin x hair in the sheet.
8. Combinatorial testing cost: mitigated by the matrix + soak.

## Phased plan (yen are estimates; every paid step is dispatch-only with a ledger cap and an owner OK)
| phase | content | yen |
|---|---|---|
| P0 | owner decisions below; align `ears.ts`; catalog skeleton + spec types + tests (no art) | 0 |
| **E1 (first experiment)** | bald base + 4 hair + beard + hijab + turban, free ear cutting, extraction + gates + recolour + 200-combo sheet (section B2) | **¥60-100 (cap ¥100; ¥143 worst at full-canvas price)** |
| P1 | all v1 parts: 20 hair, 8 beard, 8 covering, marks 5 = ~40 edits (+30% re-rolls) at ¥5-8 | ¥260-420 |
| P2 | the maker screens (flow, presets, dice), spec in core + migration 0022, 2D drawn everywhere (chat, lists, profile, friends) | 0 |
| E2 (3D gate) | one 3D base: sheet + Tripo (+1 re-roll) = ¥60-120; procedural hair shells for 3 hair + 2 covering + 8 ears, parity + budgets | ¥60-120 |
| P3 | all 3D parts, plaza wiring (animal3d loader + human), retire kit heads for humans | 0 |
| P4 (optional) | on-device photo suggest, legal gate | 0 (engineering only) |
Recommended order: P0 -> E1 -> (owner review) -> P2 in parallel with P1 -> E2 -> P3 -> P4. Total new paid spend for the whole feature ≈ ¥400-650, one-off, and **¥0 per user forever**.

## Decisions needed from the owner
1. OK for E1 with a new cap of ¥100 (own ledger), head-crop edits; OK to dry-run first and report the real per-image price.
2. Skin tones: 12 plain swatches without names (recommended), or fewer / more.
3. Skin marks incl. vitiligo patches and age lines: yes / no (recommended yes, respectfully drawn, chosen by the user).
4. Ears colour: natural fur + member-colour inner (recommended) or ears follow hair colour as default.
5. Allow the person maker for all tiers including junior high (no photo, so safe): yes / no.
6. Paid photo path: freeze + hide when the maker ships (recommended), retire later.
7. Photo suggest: later, adults only, on-device, hair / shape only (recommended) or never.
8. 3D: gate after E1 and accept "plush-toy simple" 3D hair (recommended), or keep humans 2D-only if 3D does not meet the bar.
9. Part list v1 (section D2): confirm or edit; do we consult people who wear hijab / turban / locs for a review.
10. Kids body variant: not in v1 (recommended) or add.

## P1 RESULTS (2026-12-27): production of the v1 parts
**Owner approval**: GO for P1 with +¥500 of new money (cap of `spent-hparts.json` raised 100 -> **576.88** in `scripts/profileart/hparts-jobs.json`, committed as the approval). **Spent in P1: ¥122.11; ledger ¥198.99 of ¥576.88** (¥377.89 unused).
**Probe (2 x medium)**: beard-stubble and cover-beanie at `quality: medium` cost **¥3.49 each vs ¥9.6 at high (-64 %)** with no visible loss (felt style, hair strands and knit texture identical; all gates pass), so **all P1 edits were run at medium**. The runner now checks the cap with the worst real price of the same quality.
| run id | content | ¥ |
|---|---|---|
| 52075010190 | probe: beard-stubble (needed re-roll), cover-beanie | 6.98 |
| 52075414247 | beard-stubble (re-roll), bob, ponytail, bun, twintails, wavy, twists, boxbraids, locs | 31.41 |
| 52075982347 | cornrows, undercut, buzz, fade, elder, pixie, puffs, spacebuns | 27.85 |
| 52076521092 | re-rolls elder / undercut / puffs + goatee, moustache, handlebar, long, chinstrap, mutton | 31.41 |
| 52076941618 | beret, bandana, skullcap, headband, cap | 17.44 |
| 52077487512 | re-rolls bandana (head had shifted: drift 40/255) + skullcap (too small) | 7.02 |
**Part counts**: hairstyles **20** (long, curls/afro, short, braids + bob, ponytail, bun, twintails, wavy, twists, boxbraids, locs, cornrows, undercut, buzz, fade, elder/thin, pixie, afro puffs, space buns), beards **8** (full + short beard `beard-stubble`, goatee, moustache, handlebar, long, chin strap, mutton chops), coverings **8** (hijab, turban + beanie, beret, bandana, skullcap (hair stays visible), headband (hair stays visible), cap), skin marks **5** (freckles, moles, age lines, vitiligo, birthmark). Marks are **procedural** (`hparts-marks.py`, free, tinted per skin in OKLab, clipped to skin pixels) instead of model edits: no risk of re-rendering the face. 8 ears: no paid edit; ear fit table now covers every animal x 28 situations (bald + 20 hair + 8 covers) on the puffy head.
**Pipeline additions**: `hparts-ingest.py` (extract + catalog; covers: skin-shadow strip), `hparts-marks.py`, `hparts-catalog-meta.py` (labels ja/en, `recolour`, `earSit`, `hidesHair`, `compat` rules), `hparts-earfit.py` / `hparts-earfit-targets.mjs` generalised to the catalog, `hparts-earfix.mjs` (floating-ear pass), compositor: `hidesHair`, hair+cover layering, `spec.marks`, puffy bake keeps every part <= 55 KB. P1 parts live in the contour bakes (`puffy`, `puffy-wide`, `puffy-slim`) and in the unwarped dir (source only).
**Gates (hparts-qa.mjs, all 3 contours + normal head): QA OK.** Floating ears 0 / 580 per contour, ears with visible root 0, all 41 parts <= 60 KB (max 55), warm compose median 65-67 ms (max 72), cold 310-336 ms, looks gates unchanged, marks visible (min 320 px moles, 7368 vitiligo) with 0 leak off skin.
Extraction gates (raw model picture): all P1 parts pass the E1 limits except two marginal halo values, accepted after viewing at 3x: hair-puffs 0.388 and hair-undercut 0.341 (limit 0.35; puffs failed twice). Re-rolls used: stubble, elder, undercut, puffs, bandana, skullcap (1 each, within the "max one re-roll").
**Sheets (iPhone portrait, 2 columns of 390 pt)** `design/concepts/moon/human-parts/sheets/`: `p1-hair-1/2`, `p1-beards`, `p1-covers`, `p1-marks-1/2`, `p1-150-01..08` (150 random combos: 12 skins x 3 contours x 3 looks x 8 ears), `p1-closeup-hair/covers/beards`.
**Remaining weaknesses**: ears are still 2D cut-outs (sheep / koala large, sheep flaps dark); cornrows are thin and pale on light skin; hair-undercut shows only the quiff (the shaved sides read as bare skin); elder needs white / grey colour to read as elderly; `beard-stubble` is a dense short beard, not a light shadow; vitiligo is barely visible on the 2 lightest tones and the birthmark on the 2 darkest; moustache on dark skin with a dark colour has low contrast; hats hide hair completely (no hair-under-hat); skullcap and headband are drawn above the hair so they flatten the crown; marks are generic positions, not user-placeable; 3D untouched.
**Needed from the owner**: review of hijab, turban, locs, twists, box braids, cornrows, afro puffs and skullcap by people who wear / know them (cultural accuracy); look at `p1-closeup-*` and 2-3 of `p1-150-*`; decide whether the short beard should be a lighter shadow (¥3.5 re-roll) and whether to spend more of the remaining budget (more styles, ear edits).


## BUILT in the app (2026-12-27): see PROFILE-FLOW.md "Human maker"
The parts maker is integrated as the avatar kind `human` (flow, data model, migration 0022, tiers, assets, tests, deploy implications are all in PROFILE-FLOW.md "Human maker"). Section E above is what was built, with these refinements: the stored spec uses the catalog's part ids as they are (`hair-bob`, `beard-full`, `cover-beanie`, `hijab`, `mark-moles` ...) and numeric palette indexes (`skin 0..11`, hair colour `0..13`, cloth `0..11`) instead of `s06` / `h03` strings; `contour` is in the spec; the migration also widens the kind / id / ears / look CHECKs (not only one column); `lib/profile/ears.ts` is aligned to the 8 animals (bear and tiger stay valid legacy ids); the web catalog is DERIVED (`apps/web/public/profile-human/catalog.json`, `scripts/profile/hparts-web-assets.mjs`), not a shared `packages/human-parts` file; the paid photo entry is hidden (`PAID_PHOTO_ENTRY_VISIBLE = false`); photo-suggest is not built; the 3D side is untouched.

## 3D spike (2026-12-27): PROFILE-HUMAN-3D.md
Section A4 / C "3D" was tried for real (owner-approved ¥150 cap, spent ¥54.15): ONE Tripo human base (from a 3-view sheet, no re-roll), the animal3d shader recolour (skin 12 tones agree with the 2D maker at dE 1.7), the 8 animal ears as inflated painted sprites (the 2D ear parts, no new art), contour round / wide / slim, looks soft / normal / bold as one decal, hair / beard / covering as procedural shells. Verdict **PARTIAL**: body, skin, robe, ears, contour and looks GO (4 draws, 13-15k triangles, about 16 MB); hair / beard / covering only as simplified shells (5 of 20 hairs, 2 of 8 beards, hijab + turban), the structural styles stay 2D. Recipes keyed by the catalog ids: `design/concepts/moon/human-parts/3d/human3d.json`; lab `/lab/human3d`; assets `apps/web/public/human3d/`; sheets `design/spec/moon-core/profile-human-3d/`; ledger `design/concepts/moon/profile-art/spent-h3d.json`. Changes to the ear plan (A4): sprites instead of procedural ear shells.
