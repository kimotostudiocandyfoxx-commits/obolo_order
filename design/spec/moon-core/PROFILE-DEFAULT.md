# Default profile: 8 animals x 8 member colours (64 combos), made by recolouring

Owner decision (2026-12): the FREE default profile = choose 1 of 8 animals, then 1 of 8 member colours (64 combos; later + 3 "looks"). The photo-to-3D profile becomes a paid option. The fox is the story's special character and is NOT one of the 8.
We do NOT generate 64 images. We keep ONE painted base image per animal and recolour it by rules, so the colour lands exactly on the robe, trim, boot accents, ear insides, face marks, blush and tail marks, and everything else (fur, pearl clasp, gold sunglasses, white boots, trousers, outlines) never changes.

## Architecture

```
base art (1024x1536 webp, robe in its own source colour)      design/concepts/animal-robe/final-set12|9/*.webp
  + region map (same size, 1 id per pixel)                     design/spec/moon-core/profile-default/regions/<animal>.region.png
  + region stats (source mean L,C,h per region)                apps/web/lib/profile/regionStats.json   (scripts/profile/region-stats.mjs)
  + palette (8 colours x 8 tint regions, OKLCH) + overrides    apps/web/lib/profile/palettes.json / palette-overrides.json
  -> recolour (OKLab gradient map, soft masks)                 scripts/profile/recolour-core.mjs  == apps/web/lib/profile/recolourAnimal.ts
```
Region ids: 0 fixed, 1 robe, 2 trim (lattice band), 3 boot (cuff band, laces, sole line), 4 ear (insides), 5 forehead mark, 6 cheek marks, 7 blush, 8 tail marks. The map is an indexed PNG; id = round((R - 20) / 26) (palette entry colours are also human-viewable ID colours).
Animal x colour ids: `dog-sakura` ... `koala-ruri` (palettes.ts: PROFILE_COMBO_IDS, parseComboId). Source colours of the art: dog wakaba, cat fuji, rabbit sakura, sheep coral, wolf ruri, deer mint, hamster tamago, koala sky (a recolour always works from the region's own source mean, so the source colour does not matter).

### The recolour (per region, per pixel, OKLab)
- lightness: L' = tint.L + (L - regionMean.L) (shading kept; soft roll-off above so highlights never clip); chroma: C' = tint.C x (C / regionMean.C), capped 1.8x (cream stays cream, lattice lines pick up the colour); hue = tint.h + 0.3 x (pixel hue offset, clamped) (a little texture life). Out-of-gamut: chroma only is reduced (L, h fixed).
- soft masks: the region id map is blurred with a 5x5 binomial kernel per region, so there is no hard edge and no halo; dark outline pixels (L far below the region mean) fade out of the effect, so line art stays the painter's brown.
- fixed pixels are bit-exact. Deterministic, double precision, no randomness.
- Run: `M3D_TOOLS=<dir with sharp> node scripts/profile/recolour.mjs dog sakura out.png` (or `<animal> --all-colours <dir>`). 8 colours of one animal take ~5 s.

### Browser plan
`recolourAnimal.ts` is the same algorithm on typed arrays: draw the base webp to a canvas, getImageData, `recolourAnimal(animal, colour, rgba, w, h, labels)`, putImageData; ~50-100 ms for 1024x1536 on a phone, so do it ONCE when the profile is set/loaded and cache the bitmap (chat bubbles, plaza, lists use the cached bitmap; never per frame). The region map ships as a small PNG next to the webp (decode: R channel -> id). A live colour-picker preview can use the same maths as a fragment shader (region map = R8 texture, 8 tints as uniforms). `recolourAnimal.test.ts` compares the TS output with `recolour-core.mjs` pixel for pixel (and the merged palettes of all 64 combos); the script is the reference. Shipping sizes (resized webp + region PNG under public/) are NOT done in this phase.

### Palettes (scripts/profile/gen-palettes.mjs -> palettes.json)
Derived from the member colour M = OKLCH(hex): robe = M (sky chroma lifted to >= 0.07); trim L = M.L+0.10 (0.84..0.93), C 0.75M (0.05..0.10); boot accent L-0.03, C 1.0M; ear inside L+0.08, C 0.75M; forehead / cheek marks L-0.02, C 0.7M; blush L+0.08, C 0.55M for warm member hues (h < 75 or >= 335) but for cool ones (green, teal, blue, violet, and yellow tamago) the hue is clamped to a natural skin window: h 38 peach for h 75-215, h 12 rose for 215-335, C 0.068, L 0.87 (blue / green / violet cheeks looked gaunt, owner feedback 2026-12); tail marks L-0.02, C 0.75M. All soft pastel, harmonious with the pale pearl clasp, the gold glasses and white boots, which are fixed. Cat tabby stripes (forehead / cheek / tail) on wakaba, mint, sky, fuji, ruri use a dusty rose-mauve (C 0.045, h 338) like the painted source instead of the cool hue, and deer cheek discs use a warm skin tone (C 0.05, h 38 / 12) on those colours (palette-overrides.json, 10 combos). Hand tuning per combo lives only in palette-overrides.json (5 combos so far, see QA).

## Region maps: method per animal
Common: OKLCH hue/chroma windows around the animal's source robe colour (hysteresis: strict seed, loose growth of 2-8 px for soft edges), trim = closing of the cream/gold trim lines (k=17 px) confined to the robe zone (animals with pale translucent lattice cells: wolf, deer, koala, cat use "all light non-warm pixels inside the closed band" plus a background flood-fill exclusion), robe = tinted pixels minus trim minus ornaments, boots = tinted pixels below the hem, small anchor ellipses/boxes for the pearl clasp, paws, chest fur, the shirt gap, face spots. Everything is `scripts/profile/regionmap/*.py` (numpy + Pillow only; `python3 -m scripts.profile.regionmap.build [animal]`, ~3 min total, the background flood fill is slow).
- dog: hue 88-150 windows; ear = pink hue 0-40 C>0.12 in the head box; blush = pink discs by ellipse + a-channel threshold grown 7 px. No marks/tail accent.
- rabbit: robe hue 0-30 (same hue as the pearl: clasp excluded by ellipse), light-pink lattice cells (ltint), ears hue 0-35, blush ellipses.
- sheep: robe hue 40-66 high chroma (wool/horns share the hue, so a tight chroma gate + keep-large-components), boots y>1290, ear/blush by chroma, forehead swirl.
- wolf: robe hue 235-280, lattice is grey-lavender translucent so trim = band closure with paw/chest/shirt exclusion ellipses; the moon (forehead) = white pixels in a box, cheek swirls = grey pixels in two ellipses, ear = brown inner tufts. Wolf fur is blue by design and is fixed.
- deer: robe hue 160-205; pale sage-mint face marks hue 100-140 (forehead spots, side spots, cheek discs, ear insides); trim as wolf.
- hamster (H1, golden hamster, `final-set12/g15-hamster-H1.webp`; owner adopted it in place of the mouse as the 8th animal, 2026-12): yellow robe hue 82-112 (same windows as the old mouse); ear insides = bright (L 0.87-0.975) pale pink/yellow pixels inside two ellipses, closed and hole-filled; blush = golden discs (hue 55-95, C>0.045) inside ellipses; golden fur, cream muzzle, tail tuft, white boots, pearl and glasses fixed; the paw/hand area is cleared of robe-yellow specks. The old mouse art (`g12-mouse2.webp`, `mouse.region.png`) stays in the repo but is no longer one of the 8.
- koala: robe hue 228-262 (pale), trim as wolf, ears = pink patch, blush pink.
- cat (C3): robe hue 268-312; salmon lattice lines are left fixed (like the gold lines elsewhere); ears hue 300-350, forehead / cheek stripes grey-lavender, tail stripes pink-lavender (region 8), pearl + cherry blossom excluded.
Image generation (profileart-lab.yml) was NOT needed: every region was reached with classical segmentation plus anchors, cost ¥0, make.mjs untouched.
Known small imperfections: a few 1-3 px slivers at region borders and small hood-lining patches that keep the source colour (barely visible at profile size); the wolf/koala/cat trim bands include a little wrist fur in places.

## QA (64 combos): `qa/qa-overview-64.jpg` (8x8), `qa/qa-<a>-<b>.jpg` (2 animals x 8, 4x4, phone size), `qa/qa-metrics.md|json` (robe L/C/h, contrast vs background, fur-merge heuristics). Regenerate: `node scripts/profile/qa-sheets.mjs`.
| combo | finding | fix applied (palette-overrides.json) |
|---|---|---|
| wolf-ruri | blue robe on a blue wolf (same hue, similar lightness) reads monochrome | robe lighter and more saturated (L 0.73, C 0.15), trim L 0.90 |
| sheep-coral | peach robe merges with peach wool, tan horns | robe L 0.77, C 0.125, h 52 (a deeper apricot), boot accent matched |
| deer-coral | orange robe next to the orange fur | robe lighter / paler (L 0.84, C 0.10, h 69) |
| hamster-coral | orange robe next to the golden fur (h 55 vs fur 67) | robe L 0.80, C 0.125, h 40 (a salmon pink-coral), boot accent h 40; metric flag stays (hue gap 27 deg, heuristic) but clearly separated on the sheet |
| rabbit-coral | metric flag only (white fur): kept visible against the cream ears | slightly deeper (L 0.79, C 0.125, h 56) |
| koala-sky, hamster-tamago | checked on the sheets: grey / cream fur gives clear separation | none |
| all tamago / sky | robe vs background dE ~0.15 (pastel on cream): readable, trim and boots carry the edge | none |
| all cool colours (wakaba, mint, sky, fuji, ruri) x all animals with blush | blue / green / violet cheeks looked gaunt | blush hue clamped to peach / rose in gen-palettes.mjs (rule, no override); before/after: `qa/qa-face-closeup-before-after.jpg` (`scripts/profile/face-compare.mjs`) |
| cat x cool 5, deer x cool 5 | cool tabby stripes / teal cheek discs looked bruised | overrides: cat stripes dusty rose-mauve, deer cheek discs warm |
| cat-sakura | pink robe + lavender-pink stripes: harmonious, metric flag is a false positive | none |
Metric flags remaining in qa-metrics.md for those combos are heuristic (the fur reference is the mean of the saturated head pixels) and were judged by eye on the sheets.

## Looks (Phase B, done): ふんわり soft / ふつう normal / きりっと bold
Three selectable looks per animal composited ON TOP of the recoloured base (colour choice and look are independent: 8 x 8 x 3 = 192 renders, still ONE base image per animal). Ids `soft | normal | bold` (`LOOK_IDS`, `LOOK_JA` in looksOverlay.ts). Cost: ¥0, every layer is drawn procedurally (no image generation).
- normal (ふつう): the recoloured base as is (no layers).
- soft (ふんわり): 3 brown lashes per lens flicking outward-up, a very faint pink blush layer (opacity 0.11, cat x0.3 so it is barely visible; natural pink, never member-coloured, no glow, no ring) at the measured cheek, and one small accent (flower or ribbon bow; dog, sheep, deer, koala = flower; cat, rabbit, wolf, hamster = ribbon) tinted with the member colour's boot tint, outlined in the painter's brown, placed at the head's upper-left.
- bold (きりっと): a tapered dark-brown brow-like accent above each lens (inner end lower = determined look) and three tapered temple marks outside each lens; no lashes. The base has no brows; the look adds them. Blush untouched.
- Unchanged by every look: gold round sunglasses, no nose, omega mouth, felt-like fur, no emoji. Known limit: the cat base art already has tiny painted lashes, so bold cannot remove them (it stays on the base).
### Layers and anchors
- Sprites: `design/spec/moon-core/profile-default/looks/*.png` (8 small transparent PNGs, 3-35 KB, shared by all animals): lash, blush, flower-fill / flower-ink, ribbon-fill / ribbon-ink, brow, temple. Drawn by `scripts/profile/looks-sprites.mjs` (SVG -> PNG). 80 px per unit; lens frame: left lens = origin, lens radius = 1 unit, canvas 6 x 6 units; the right lens uses the mirrored sprite. `*-fill` sprites are grey shading only (alpha = shape) and get coloured at composite time from a palette tint (OKLCH, same tintColour in script and TS); `*-ink` sprites are fixed colour.
- Anchors per animal (`apps/web/lib/profile/looks.json`, `anchors`): both lens centres + mean radius MEASURED from the base art (dark connected components, `scripts/profile/looks-measure.mjs`), cheek centroid + radius from region 7 of the region map (wolf has no blush region: fallback = lens offset (0.9 r outward, 1.7 r down)), head tilt = angle between the lens centres (rotates all layers), accent position as (dx, dy) in lens-radius units from the lens midpoint + scale (hand tuned on the close-ups), `blushStrength` (cat 0.3). The layer list per look is in the same JSON (`looks`).
- Compositing: pure `compositePlacements` (bilinear sampling of premultiplied sprite pixels, source-over in sRGB bytes) in `scripts/profile/looks-core.mjs` (reference) and `apps/web/lib/profile/looksOverlay.ts` (TS twin, `applyLook(animal, look, recolouredPixels, w, h, sprites, tints)`). `looksOverlay.test.ts` compares the two pixel for pixel for 8 animals x 3 looks (synthetic sprites, real anchors), plus anchor sanity and normal = identity. Browser: recolour once, then applyLook once, cache the bitmap (same plan as the recolour).
- CLI: `M3D_TOOLS=<sharp dir> node scripts/profile/looks.mjs <animal> <colour> <soft|normal|bold> [out.png]`.
- QA sheets (`node scripts/profile/looks-sheets.mjs`): `qa-looks/closeups-<colour>-dog-sheep.jpg` (dog, cat, rabbit, sheep) and `closeups-<colour>-wolf-koala.jpg` (wolf, deer, hamster, koala) for sakura, ruri, wakaba, 3 looks per row; `qa-looks/contact-64x3.jpg` = all 8 animals x 8 colours x 3 looks (three 8x8 blocks).
- Not done (Phase D): the picker UI and storing the look in the profile (animals.ts / core types untouched); shipping the sprites + resized base art under public/.
- Observed in the sheets, pre-existing from the recolour: hamster ear insides turn a flat saturated blue on ruri (and blue-ish on sky); koala ear patches likewise. Worth a palette override for ear on hamster/koala cool colours.

## Later
- 3D: the 2D art is the reference for a 3D default avatar. Per animal build ONE base 3D model (the photo-3D pipeline's body/robe rig) with a robe material whose colour inputs are the same 8 palette tints (robe, trim, boot accent) as shader/material parameters, ears/marks as an albedo mask painted from the region map; so the 64 combos are 8 models x 8 tint sets, no 64 assets. The existing robe3d.ts luminance-preserving recolour is the precedent.
- Paid photo profile: unchanged pipeline, offered as the paid option.
