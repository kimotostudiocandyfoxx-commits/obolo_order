# Member colour: where it applies, how it is tinted, how it flows (design + prototype notes)

Status: design + prototype (flag `?mc=<id>`, off by default). Nothing is wired to profiles or production screens.
Owner priority (2026-12-22): never tacky; the gentle, soft storybook feel wins over "apply the colour everywhere". A small accent (差し色) is fine and often better.

## 1. Principle

1. The world's base palette (cream, lavender, navy night, soft pink, gold trims) is **fixed**. The member colour is an **accent on 1 or 2 regions per object**, never a saturated fill and never a whole-object repaint.
2. It is always **blended, pastel-clamped**: OKLCH chroma 0.05..0.095 and lightness 0.70..0.86 for lit objects (the 8 colours then sit in one narrow band, so a plaza with several colours stays harmonious).
3. **Identity is "mine / theirs"**: the member colour appears on the things that *belong to a person* (robe, sofa soft goods, rocket trim, My Tree, My Island shell). It does not appear on shared/world/brand things.
4. **Never colour alone**: a name, icon or position always accompanies the colour (colour-blind users; Venus/Saturn are close, see §7).
5. Text contrast is never traded for colour.

## 2. YES / NO table

| Thing | Member colour? | What exactly takes it | Reasoning |
|---|---|---|---|
| Avatar robe (3D body + 2D chibi) | **YES, the main identity** | robe body only; cream trim, tassels, blue gem, boots, trousers, skin, hair stay fixed (2D: ~0.7 strength, §6) | The robe is what friends recognise from far away. Trims staying cream keeps it a "Moon robe", not a team jersey. |
| Sofa | **YES, soft goods only** | blanket, cushions (the lavender regions of the baked texture); the cream crescent body, gold, star charm stay | The crescent is the Moon's furniture. The blanket/cushions are the "I live here" part. ~23% of the texture. |
| Rocket | **YES, accent** | the lavender trim: fins, nose cone, door frame / patch; cream hull, glass, pink patches, gold rivets stay | The rocket texture is ~65% lavender, so strength must stay soft (0.5) or the whole rocket changes colour. The pad (same texture) tints with it; it is the rocket's own base. |
| My Tree foliage / blossom (Jupiter) | **YES** | foliage hue (already built: lib/planet/memberColor.ts) | Own-place object, a single lead part. |
| My Island shell (Mercury) | **YES** | shell interior or ribbon; pearl and outline stay | Same. |
| Own bubble plate outline / profile ring | **YES, tiny** | a 1-2px outline or ring only; fill stays cream/lavender | Cheap "this is me" cue, no garishness. The selected-sticker ring may stay coral (decide, §9). |
| Moon floor, sky, cloud ring | NO | | Shared by everyone, the Moon is not colour-coded; this is the stage. |
| Summon pad shell | NO | | Shared. |
| Planet discs | NO | | They are the palette source and carry their own colours. |
| Bluena (moonstone), Bati | NO | | Brand / mascot recognisability. |
| Furniture catalogue items | NO (maybe an optional tint later) | | Decor chosen by the user, each piece has its own designed palette. |
| Global UI chrome: buttons, brush rings, text | NO | | Consistency + contrast. |
| Friends' chat bubbles | NO | | Their robe/name already says who they are; coloured bubbles would fight readability. |
| Others' robes | Show THEIR colour | | That is the point of the colour. Chroma/lightness band keeps mixes harmonious. |

Not everything should be coloured: the test is "does it say *whose* it is?". If it is shared or brand, it stays fixed.

## 3. Tint method (OKLCH, masked, toon friendly)

Per masked texel: base colour -> OKLab (L, a, b), chroma C = |(a,b)|.

```
target hue   = hue of the member colour (from MEMBER_COLORS hex, via OKLCH)
target C     = clamp(0.8 * C_member, 0.05, 0.095) * clamp(C_texel / C_ref, 0.35, 1.25)   // the painting's own chroma variation is kept
target L     = L_texel + 0.6 * (clamp(L_member, 0.70, 0.86) - L_ref)                     // narrow band; shading kept
result       = mix(base, target, mask * strength)          // mixed in OKLab, gamut-clamped, no glow, no specular
```
`C_ref = 0.075`, `L_ref = 0.76` are the mean of the masked lavender. Strengths (per part):

| Part | soft | stronger | recommended default |
|---|---|---|---|
| sofa soft goods | 0.5 | 0.85 | **0.5** (0.6 if the owner wants it clearer) |
| rocket trim | 0.5 | 0.85 | **0.45** (lavender is 65% of the atlas) |
| robe (2D chibi, dark red base) | 0.5 looks muddy | 0.85 | **0.75** (the base is dark and saturated; needs more strength and a lightness lift) |
| small accents (ring, outline) | | | 0.35 |

Implementation: one shared uniform set (`uMcDir`, `uMcC`, `uMcL`, `uMcK`) + one mask sampler per asset, injected after `#include <map_fragment>` of a `MeshToonMaterial` (components/moon3d/memberTint.ts). Changing the colour = `setMemberColor(id)`, no material rebuild. Per-viewer cost: one extra texture fetch and ~40 ALU ops per masked fragment.

## 4. Masks per asset

* The baked GLB textures (Tripo atlases) are cream + lavender (+ gold, pink patches, blue glass). A second **mask texture** (8-bit grey, same UVs and size, `public/lab/moon/mc/<name>.mask.png`, 26-150 KB) is the cleanest: no change to geometry, vertex data or the GLB, no extra draw.
* Derived by colour segmentation (scripts/moonassets/membercolor-masks.py): lavender = OKLCH hue 285..25 deg (signed distance from 320), chroma > 0.022 (soft ramp), lightness < 0.9; minus saturated pink patches (hue ~352, C > 0.08, L > 0.7). Cream/gold (hue 60..100) and the blue glass (230..280) fall out by hue. Verified visually on sofa, sofa_b and rocket_door.
* **For future generation prompts / cleanup scripts**: ask for "the blanket / trim in ONE flat soft lavender (#C9B4E8), everything else warm cream, gold only for small metal, no lavender in the body" so the segmentation stays separable; keep any second accent colour (pink patches) at least 25 degrees of hue away from lavender; keep tinted parts as their own UV islands where possible (a clean island makes a perfect mask). Cleanup scripts should run `membercolor-masks.py` and fail if coverage is outside 0.1..0.7 or the mask has < 90% area inside lavender-hue islands.
* For 2D art (chibi robe): a mask by hue (red-brown 8..52 deg) x chroma x "below the chin" (y > 0.33-0.40 of the figure) is enough today; the better fix is for future chibi generation to output the robe as its own layer or a flat-colour mask (see §6).

## 5. Data flow and API

* Profile field: `memberColor: MemberColorId` (the 8 ids already in lib/planet/memberColor.ts: sakura, coral, tamago, wakaba, mint, sky, fuji, ruri). The hexes there are now the planet-disc colours.
* `useMemberColor(userId?)` returns `{ id, hex, tint: { hue, C, L }, strength }` (tokens; `tint` from `tintTarget(id)`). It resolves: profile value of that user (me or a friend, from the presence/friend record) -> else default (§8).
* Per-object application API (all take the resolved id; none read global state except the shared uniforms):
  * 3D toon objects (sofa, rocket, 3D robe): `tintMember(material, assetName)` once at build, `setMemberColor(id, strength)` to change. Because friends' robes show *their* colour while the sofa/rocket show *mine*, the shared uniform is for "mine" objects; the 3D robe needs a per-instance uniform (instanced attribute `aMc` = colour index into an 8-entry uniform array) so one draw can hold several colours.
  * 2D art: `tintRobe(imageData, id, strength)` on a canvas, cached per (figure, id) as ImageBitmap (8 colours x figure = cheap), or precomputed on upload.
  * Planet items (tree, shell): existing `treeColorOf` / conch tint in memberColor.ts.
* The prototype flag `?mc=<id>&mcs=soft|strong|0..1` only drives the shared uniform.

## 6. Robe (2D chibi) feasibility

Tested offline on 2 of the 12 chibi figures (e01, e10) with the 8 colours at 0.5 and 0.85 (`robe_sheet.png`). The robe is a dark red-brown (OKLCH hue ~30, chroma 0.10-0.14, L 0.4-0.55); skin, hair, boots, trims and the blue gem have different hue or chroma, so hue x chroma x below-the-chin segmentation isolates it. Results: **feasible without art changes** for the current 12 figures; trims stay cream (they take a slight tint at the cuffs/hem because they sit at chroma ~0.04-0.06, acceptable, can be excluded with a stricter chroma cutoff); skin, hair (including e07's red curls, which are above the cut) are untouched. The robe is darker than the 3D pastel band, so 0.5 looks muddy and 0.75-0.85 looks right; add a lightness lift of about +0.1 for yellow/green/sky tints so they do not turn olive/grey. Art changes that would make it robust: (1) generate the robe in a **flat mid-tone with a separate robe layer/mask** (or ask for a pastel base robe so tinting is a small shift); (2) keep the hair/skin hues away from 8..52 deg red; (3) store a mask webp next to each figure (`<id>-m.webp`) instead of segmenting at runtime. No production wiring was done.

## 7. Harmony and colour-vision check (scripts/moonassets/membercolor-check.py)

CIEDE2000 between the 8 **applied** colours (pastel-clamped; applied hexes: sakura #E295A3, coral #EBB07E, tamago #E8CF87, wakaba #BCCB90, mint #74C5C3, sky #B1D8EC, fuji #CEB8ED, ruri #819EDA):

| Vision | Closest pairs (dE00) |
|---|---|
| normal | tamago-wakaba 12.2, coral-tamago 13.8, mint-sky 15.2, fuji-ruri 17.9 (all fine) |
| protanopia | tamago-wakaba 4.1, coral-wakaba 4.4, coral-tamago 6.9, sakura-mint 8.1 |
| deuteranopia | coral-wakaba 3.9, coral-tamago 4.7, sky-fuji 5.0, tamago-wakaba 6.1 |
| tritanopia | sakura-coral 6.0, coral-tamago 9.5, mint-sky 9.9 |

* Venus (coral) vs Saturn (tamago): 13.8 normal but 4.7-6.9 under red-green deficiency: **confusable for colour-blind users**; fine for everyone else. Same for coral/wakaba. They need the second cue (name label, planet icon above the head).
* **Fuji (Pluto) is almost the original lavender** (dE00 5-6 to the sofa's own lavender): tinting with fuji changes nothing visible. That is acceptable (fuji = "default look"), but it means "unset" should NOT be shown as a different colour from fuji.
* Everything is at least 12 dE from cream, and >= 17 from the navy sky (contrast on the Moon is fine); sakura vs the soft pink UI is 16 (OK, lightly different).

## 8. Default, fallback, migration

* **Unset = untinted** (the world's native lavender, what everyone sees today). A tint is only applied when `memberColor` is a valid id; invalid -> untinted.
* New profiles must choose one of 8 (no "none"), so after sign-up nobody is unset.
* Migration: existing users get `memberColorOf(userId)` (deterministic hash, already in memberColor.ts) written once, so no one's colour changes between sessions; or leave them untinted until they pick (owner decision, §9). Never re-roll.
* A failed mask load = the object simply stays lavender (the mask reads 0).

## 9. Decisions (owner, 2026-12-22: all 7 recommendations accepted)

1. **Strengths**: sofa soft goods **0.5**, rocket **0.45** (code: `ASSET_SCALE` in components/moon3d/memberTint.ts; base strength soft = 0.5, rocket x0.9). Robe strength: **pending the robe pattern choice** (§10).
2. **The rocket pad is NOT tinted.** Only the rocket body (hull node: lavender fins, nose, door patch) takes the colour; the cream hull stays. Implemented by not applying the hook to the `base` node (pad) in rocketModel.ts (the nodes have their own meshes, so no extra mask is needed).
3. **Existing users: untinted until they choose.** No hash assignment (the `memberColorOf` hash stays only as a lab helper).
4. **Robe: runtime segmentation from the current art**, no art regeneration for now; a mask layer later if the segmentation proves fragile.
5. **The selected-sticker ring stays coral** (global UI, not member colour).
6. **"Unset" looks the same as fuji / the native lavender**: unset = untinted.
7. **Second cue for colour-blind users: a small planet icon next to the name tag.** REQUIREMENT for the profile screen and the friend list (and the name tags over avatars): not built now.

Lightness lift rule (decided with the above): member colours whose hue is 70..170 deg (tamago, wakaba) get **+0.12 OKLab lightness, target chroma x1.35 and strength x1.4 (capped at 1)** on the tinted regions (`YELLOW_GREEN_LIFT`, `YELLOW_GREEN_CHROMA`, `YELLOW_GREEN_STRENGTH`): lightness alone (+0.09) was not enough, a 50% mix of yellow into the dark mauve blanket stays taupe; with all three the soft tamago is a warm yellow and wakaba a sage green. Re-rendered and confirmed (member-color/plaza-lift-check.png, before / lift only / final).

## 10. Robe patterns (2D chibi), owner direction 2026-12-22

Owner: a one-colour coat is weak. Direction: the WHOLE COAT gentle and whitish with only a hint of the member colour; the woven TRIM somewhat deeper member colour mixed with white; the PENDANT gem and the CORDS/TASSELS the stronger member colour.

Masks (scripts/moonassets/robevariants/rv.py; check sheet `robe-variants/masks-all-12.png`, checked on all 12 chibi figures): coat (red-brown cloth), trim (cream border bands + the red-and-cream lattice between them: cuffs, hem, front opening, hood edge), gem (blue), tassels (blue), cords (the pale beads between gem and tassels), plus a dark-outline class that follows the region it borders. Segmentation = OKLCH hue/chroma/lightness + connectedness to the coat body + "below the chin" geometry; blue gem vs blue eyes is separated by the coat-top cut, gem vs tassels by connected component and height. Skin, hair, boots, trousers, shirt, eyes untouched on all 12 figures (hijab, turban, red hair, blonde, dark skin checked).

Recipes (OKLab; all keep the cloth's shading; yellow/green lifted):
* **R1 soft accent**: coat = cream mixed 22% toward the member light colour; trim = 45% member + white (light) with deeper 80% lines; gem and tassels = strong member colour.
* **R2 gradient hem**: coat tint 12% at the shoulders to 38% at the hem; trim lines deep member (85%), outer stripes near white; gem and tassels strong.
* **R3 almost white**: coat 10%; trim white with thin deep member lines; gem and tassels a darker strong member shade.
* **R4 strong trim**: coat 20%; trim strong member colour (light-lifted); gem in the member colour, tassels pale cream-gold with a 25% member tint.
* **R5 two-tone (my pick)**: body 13%, hood and cuffs 35%; trim a soft 35% member and a 75% strong line; gem strong, tassels deeper, cords mid.

Sheets (design/spec/moon-core/member-color/robe-variants/): `a-sakura-original-vs-R1-R5.png` (3 characters), `b-R1..R5-8colours.png` (8 colours x 2 characters, on cream and on navy), `c-friends-1..3.png` (3 differently coloured friends together for R1, R2, R4).

Recommendation: **R5** as the default (the most refined: the colour sits where the eye goes, hood, cuffs, trim and the jewel, while the body stays the gentle whitish "Moon robe"), with **R1** as the safer fallback; R4 for a bolder look; R2 reads best at distance. Recommended strengths: coat 0.1-0.2 (hood/cuffs 0.35), trim 0.75, gem/tassels 1.0 (at the pastel-clamped strong colour). Colour-vision: with the strong jewel colours the closest pairs are tamago/wakaba (dE00 16 normal, 7-8 under protan/deutan), sky/fuji (5.7 deutan), coral/wakaba (8.1) and sakura/coral (7.4 tritan): better than the pastel pairs (min 3.9), but the planet-icon cue (decision 7) is still needed. Needs art/engineering: a robe mask layer per figure (the dark hood lining near the neck stays red on some figures), and a lightness-safe palette for yellow on cream (tamago on the cream sofa area has the least contrast; the jewel carries it).

## 11. Inner clothing (trousers, boots) and the full-colour style F (owner, 2026-12-22)

Owner: the robe colours are good, but the dark trousers and boots look too black next to a whitish robe. The robe choice is between **R2 (gradient hem)** and **R3 (almost white)**.

Masks (scripts/moonassets/robevariants/inner.py, check sheet `robe-variants/masks-inner-12.png`, 12 figures): undershirt + trousers (one region, they are one dark cloth), boots, soles (the lowest ~9 px of each boot, kept darker so the feet stay grounded). Hair, braids, beard and skin are excluded by connectedness and position. Known leak: the dark hood lining at the neck stays dark red on some figures when the coat is whitish.

Variants (sv.py; the cloth shading and stitching are kept relative to each region's mean, nothing is flattened, no pure black): **S1** trousers warm grey-cream (L .80), boots light cocoa-tan (.60), soles .42. **S2** trousers 25% member tint (.78), boots cream with a 22% member tint, soles deeper. **S3** trousers pale lavender-grey (fixed for everyone), boots warm caramel (.62), soles .42. **S4** trousers and boots whitish cream with a thin member-colour piping at the trouser cuff and the boot top.

Sheets: `d-sakura-R2-R3-with-S1-S4.png`, `d2-sakura-R2-R3-F1-F3-with-S1-S4.png` (R2, R3 and the full-colour styles F1-F3 with S1-S4), `e-R2|R3-S1|S3-8colours.png`, `f-friends-R2-R3-with-S.png`, `g-phone-size-R2-vs-R3.png`.

Findings: S1 and S3 are the two that work (tan/caramel boots read as boots and ground the figure; the grey-cream or lavender-grey trousers sit quietly under a white coat). S2 loses the feet (pale boots on a pale ground); S4 is clean but the whole figure turns into one cream mass at phone size. **S3 pairs best with R3** (its lavender-grey trousers echo the cool white coat), **S1 with R2** (the warm trousers echo the pink-tinted hem); both are interchangeable and S1 is the safer single default. R2 vs R3: at phone size R3 is calmer and more "white"; R2's hem gradient adds a little more colour and reads better on the cream sofa area (where an almost white coat gets close to the cream); on the navy sky both are fine, R3 is the brightest. Yellow/green stay clean in both because the coat is mostly white (the muddy risk is only in the F style, handled by the lift). My pick: **R2 + S1** if the member colour should still be recognisable at a glance, **R3 + S3** if the owner wants the calmest world.

### Full-colour style F (the second robe style)

Owner: many users, especially boys, will prefer the full-colour coat. F = the whole coat takes the member colour (strength 0.8, target lightness lifted, +0.08 extra lightness for yellow/green), plus the **gem and the tassels/cords are recoloured too**: gem = the member colour about 0.12 lighter-deeper (L - 0.12, chroma x1.25, floor so yellow/green stay clean) with the silver rim untouched; tassels = a light tint (45% member + white) so they stay visible against the coat; cords pale. Trim: **F1** cream trim (current look), lattice lines deep member; **F2** trim noticeably whiter (about 60% white mix) and the hood lining lifted; **F3** trim almost white with a thin member line, the hood lining and collar light. Sheets: `h-F1|F2|F3-8colours.png` (8 colours x e01/e10 on cream and navy), `i-F1-F3-vs-R2-R3-sakura-mint-ruri.png`, `j-friends-mixed-styles.png` (two friends in F, one in R2/R3, with S1).

Recommendation inside F: **F2** (whiter trim lifts the figure off the coat colour and ties it to the whitish style, so F and R2/R3 sit together in one plaza; F1's cream trim is the most "classic", F3's trim nearly disappears at phone size). Cost: F is the more saturated of the two, so mix of F and R figures in the plaza is the place to watch (see j); chroma is clamped, so they coexist.

## 12. Robe style: a profile choice (decided direction, owner 2026-12-22)

After choosing the member colour the user picks between **two robe styles**: **Full colour (F2)** and **Whitish (R2 or R3, still being decided)**.
* Profile field `robeStyle: 'full' | 'whitish'` (default `'whitish'`, the gentler one; unset = untinted original robe like the member colour itself). It sits next to `memberColor` in the profile record, both optional; the pair fully determines the robe (and the S trousers/boots preset, same for everyone).
* UI: a two-option toggle in the profile with two preview thumbnails rendered from the user's own figure and chosen colour (precomputed variants, see §13); changing either updates both at once.
* Consistency: chat figures (FlatFigure), the plaza billboards (2D) and the My pages read the same two fields through one `robeRecolour(figureId, memberColor, robeStyle)` function (cache key = figureId|color|style); the 3D robe, when it follows, uses the same palette tokens so both agree.
* The trousers/boots preset is evaluated with both styles (d2 sheet) and is not user-selectable in v1.

## 13. How hard is free customisation (robe / trousers / boots slots)? Short feasibility

**(a) Art.** Today each figure is one flat raster (head, hair, body together). Slot recolouring on it works with per-figure region masks: now done by segmentation for the 12 figures (coat, trim, gem, tassels, cords, trousers, boots, soles) but fragile: every new figure needs the masks checked by eye (we fixed leaks at hood lining, braid tips, beard, wrists by hand-tuned rules). Robust path: a **layered base** generated once and reused by everyone: shared body art with layers coat / trim / inner / trousers / boots / jewel, plus separate head, hair and skin layers (or one mask PNG per layer). Then recolour is trivial and exact, and customisation of hair/skin/robe becomes independent. Needs one paid generation + cleanup pass (est. 3-5 days incl. checking all 12 looks).
**(b) Runtime.** Recolour = a canvas pass or a 2-texture shader per figure per colour set, once, cached as an ImageBitmap (512x768 RGBA = 1.5 MB raw, ~0.4 MB at half size). Plaza friends are 2D billboards: with 8 visible figures at ~400 KB each that is ~3-4 MB; cache by key and evict; the recolour itself is a few ms per figure (CPU) or free (shader with 3 mask channels packed in one texture). Precompute on profile save and store the result (webp ~60 KB) beside the figure so others never recolour.
**(c) Storage / UI.** Profile fields: `memberColor` (8 ids), `robeStyle` (2), `trousersPreset` and `bootsPreset` (ids into 4-6 curated sets), optional `slots: {slot: paletteId}` later. Use **curated presets per slot**, not free pickers (a picker gives garish results; presets keep the soft look and let us test every combination once).
**(d) Risks.** Unharmonious combinations (limit by presets + lightness bands); accessibility (colour must not be the only identity cue: name tag + planet icon); no moderation issue for colours; data size negligible (ids); 2D chat figures vs the 3D plaza figures must use the same palette tokens or friends look different in two places (the 3D body uses baked textures, needs the same mask approach on its texture, see the sofa/rocket tint).
**(e) Recommended v1.** Member colour on the robe in two styles (F2 / R2-R3) + accents (gem, tassels, trim) + ONE trousers/boots preset (S1 or S3, fixed per style) chosen from 4 curated sets only if the owner wants it; runtime recolour of the existing 12 figures with the current masks, cached, precomputed at profile save. Effort: ~3-4 days (recolour function + cache + profile fields + two-thumbnail picker + chat/plaza wiring), plus 1 day to hand-check masks per new figure. Full free customisation (layered base, several slots, presets per slot, 3D parity): ~2-3 weeks including art generation.

## 14. DECIDED (owner, 2026-12-22): R3 and F2, original trousers and boots

* **Two robe styles per member colour: `whitish` = R3 and `full` = F2** (full-colour coat, trim about 60% whiter, hood lining lighter). `robeStyle: 'whitish' | 'full'`, default `whitish`. R2, R1, R4, R5, F1, F3 are history.
* **Trousers, boots and the undershirt stay FIXED in their original dark look.** The S1-S4 variants are dropped: their masks and recipes are removed from the code (sv.py, inner.py, sheets2.py deleted; the sheets d, d2, e, f, g and masks-inner-12.png stay in `robe-variants/` as history only). Nothing in the production masks covers trousers, boots or soles.
* **Profile**: after choosing the member colour, a two-option toggle with two preview thumbnails (rendered from the user's own figure and colour). The 2D art route stays **segmentation-based for now**; the **layered base** (shared body art with coat / trim / inner / trousers / boots / head / hair / skin layers) is a later option (§13).
* **Production-ready but DORMANT** (this commit): `apps/web/lib/memberColor/robeRecolour.ts` (pure recipes + pixel pass + palette + cache keys, tested), `robeRecolourLoad.ts` (DOM loader, canvas/object-URL cache, lazy), `previewFlag.ts` (`?mc=<id>&robe=whitish|full`, `&mcfriends=1` for demo colours on the friends), `useRecoloured.ts`; hooked into `FlatFigure` (prop `mc`, default null = no change, nothing imported) and `MoonChatView` (own figure in the duo; friends only with `mcfriends=1`). Masks: `public/lab/chibi2d/mc/<id>.m.webp` (12 figures) and `public/lab/motion-stickers/defaults/mc/e01-{talk,happy-talk,surprised-talk}.{sheet,still}.m.webp` (the lab's own figure), made by `scripts/moonassets/robevariants/export_masks.py`: lossless webp, 4-bit levels, left half RGB = coat / trim / gem, right half R = tassels + cords. The hood-lining leak is fixed by a dark-red hue-band mask (checked on e10, e03, d05).
* Recolour cost: one OKLab pass over the masked pixels only (typed arrays), on idle, once per art + colour + style, cached (LRU 24); a flat figure ~10 ms, a sticker sheet ~100-200 ms once.
