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

## 9. Open decisions for the owner

1. Rocket and sofa strength (soft 0.5 vs stronger 0.85): see the contact sheets; my pick is soft (rocket 0.45, sofa 0.5).
2. Does the rocket pad (same atlas) take the colour, or only the hull? (Pad tinted today; a separate mask is easy.)
3. Existing users: auto-assign by hash, or untinted until they choose?
4. Robe: accept the 2D runtime segmentation for now, or regenerate the chibi/3D robe with a flat tint-friendly base and a mask layer (cleaner, costs generation)?
5. The selected-sticker ring: keep coral (global UI), or use member colour?
6. Fuji = default look is acceptable?
7. A second cue for Venus/Saturn/Jupiter-green confusion for colour-blind users (name tag / planet icon next to the avatar)?
