# Sky planets: look study, mismatch, and how to enrich them (`?sky=1`)

Owner 2026-12-21: the big sky planet must look richer and match the app's own deformed planets in 惑星ジャンプ. The Moon view must show the MOON, not the Earth.

## 1. What "planet jump" is in the repo (three sources, all small and deformed)

| Source | Files | Look |
|---|---|---|
| Painted globes (the planet picker, `/lab/planet-picker`, spec `design/spec/planet-picker.md`) | `apps/web/public/planet-picker/<id>.webp` (768 px, GPT Image 2.5 `openai:gpt-image@2.5-sunburst`, high, transparent bg, light from the upper left), colours/inks in `lib/planetPicker/config.ts` (`PICKER_INK`) | rich painterly, brush-stroke texture, each planet a motif |
| Watercolour discs (the warp carousel icons) | `public/ui/planets/wc/<id>-{64,128,256}.webp`, `components/planet/warp/discPaint.ts`, `lib/planet/planets.ts` `paint` (bands / spot / ring / wipe) and `planetColor` | flat soft watercolour, brown outline, a work-type glyph |
| The plaza's jump picker (`components/moon3d/PlanetJump.tsx`, `lib/moon3d/planets.ts`) | uses the watercolour discs; `lib/bluena/planetView.ts` `PLANET_SLOTS[].color` is the dome strip colour | |

The 8 dome slots (PLANET_SLOTS) are: moon, jupiter, mercury (released), venus, mars, saturn, uranus, neptune (locked). **There is no Earth slot.** Earth only existed as the placeholder surface of the Moon view; that was the label/sphere mismatch.

## 2. Per planet: image colour, silhouette, what the code painted, mismatch

Colours below were read from the images (median-cut of the disc centre) and from the code.

**Moon** (`moon`, strip colour `#e3d9f0` lavender; planetColor none)
- Planet jump: painted globe silver-white and ice-blue (`#e6e6ea #f6f6f4 #c4cfe5 #90abd9`) with big soft craters and a crystal spire on the rim; the watercolour disc is pearl grey (`#d6dbe2 .. #eff0ef`), a few pale round craters.
- Before: an Earth (blue ocean, green land, cloud shell). Mismatch: wrong planet, wrong colours, label said MOON.
- Now: a painterly Moon in pearl grey, cream and lavender (maria blue-lavender `#8f93ae`), craters tinted toward lavender, lavender rim light.

**Jupiter** (`jupiter`, `#e9bd8a`, planetColor wakaba `#A9D18E`)
- Painted globe: cream/orange stripes (`#f8d88f #e6b766 #e49840 #9c5c26`), forest-green belts with waterfalls, a big gold swirl. Disc: green stripes (wakaba, `#9ab87a .. #e2efc2`) and a brush glyph; `paint.bands` are cream/peach `JUPITER_BANDS`, spot `#d58b6a`.
- Before: cream/tan/brown bands and a red spot; no green at all. Mismatch: the app's Jupiter is the green-and-gold forest planet.
- Now: cream, peach, gold and orange stripes with soft green belts and a gold-orange swirl spot.

**Mercury** (`mercury`, `#b6c0d8`, planetColor mint `#8FD3C0`)
- Painted globe: a deep night sea (`#0c2758 #14407f #33669f`), white foam, small castle islands, green-violet aurora at the pole. Disc: mint + sand (`#a4dcc7 #e0dcb8`), music glyph; `paint.bands` pale blue and pink.
- Before: a grey cratered rock. Mismatch: totally different (the app's Mercury is a SEA planet, "song island").
- Now: navy to cobalt waves, foam crests, small sand-rimmed islands, mint/violet aurora, blue rim light.

**Venus / Mars / Saturn / Uranus / Neptune** (locked; Pluto is outside the 8 slots)
- Painted globes: Venus gold-peach clouds with gold swirls and a dome; Mars deep red with a thin gold ring; Saturn pastel stripes and a rainbow record-groove ring; Uranus pale blue and mint with a pink ring and balloons; Neptune teal sea with jellyfish and bubbles. Discs: coral/rose-pink `#f7d2b0`, `#eea883` etc. (`paint.bands` in `lib/planet/planets.ts`).
- Now in the sky: still a dark silhouette (locked). When they open, add a `SKY_PAL` entry per planet and a painter kind (data only; the shader is shared). Rings (Saturn, Uranus, Mars, Venus) need a ring mesh: not done.

## 3. Root cause of the squashed planet

`glassDome.setProgress` does `group.scale.set(0.9 + 0.1p, 0.04 + 0.96p, 0.9 + 0.1p)` on the dome group while the dome rises. The sky meshes are children of that group and their vertex shader multiplied `modelMatrix * position`, so the parent's NON-UNIFORM scale squashed the sphere into a flat oval (y scale 0.04 at the start). Fix: `VS_SKY` ignores every parent transform; the planet's position and ONE uniform scale come from the uniforms `uPos` / `uScl`. The entrance is the pure `skyEntrance` (fade, rise 0.22 R, scale 0.92 -> 1) in `lib/bluena/skyLook.ts` with tests (a disc stays within 7 % of round at every entrance step on 390x844, 360x800, 430x932, iPad both ways, and for the neighbours).

## 4. Options to enrich

1. **Baked painterly surface maps (image model).** Runware `openai:gpt-image@2.5-sunburst`, quality high (what `scripts/moonassets/epic-cosmos.mjs`, `epic-planets.yml` and the picker used), references = the planet-picker globe plus the disc. Runware sizes: 1024x1024, 1536x1024, 1024x1536 (no 2:1), so an equirectangular map is made at 1536x1024 and resampled to 2048x1024. Cost per image in the repo's records: **about ¥9.77 at 1536x1024** (epic-planets log: 4 pictures = ¥39.1 total, i.e. ¥9.8 each, not ¥39 each) and ¥8.9 at 1024x1024 (picker, 9 pictures about ¥80). Rate used: ¥155/$.
   - Released 3 (Moon, Jupiter, Mercury): 3 maps = **¥29.3**; with one retry each = 6 images = **¥58.6**.
   - Unreleased 5 later: 5 maps = ¥48.8 (¥97.7 with retries).
   - Risks: image models do not make seamless equirectangular maps (seam at the date line, pinched or smeared poles, no true sphere distortion); the result is a flat painting wrapped around, so latitude features lie.
2. **Better procedural painting** (free): planet-jump palettes, brush overlay, rim light. Done now (below). Limit: it reads as "good noise", not as hand-drawn motifs (waterfalls, castles, jellyfish).
3. **Mix (recommended).** Keep the procedural base (seamless, no poles problems) and add ONE baked painterly map per released planet used only as a detail/colour layer blended at mid-latitudes (the poles and the seam fade back to procedural). **Spend cap ¥60** (3 first tries ¥29.3 + up to 3 retries). Not spent: no paid call was made, `RUNWARE_API_KEY` was not touched.

## 5. Implemented now (unpaid, behind `?sky=1`)

- `lib/bluena/skyLook.ts` `SKY_PAL`: the planet-jump palettes; `skyTex.ts` paints Moon / Jupiter / Mercury from them.
- Painterly brush overlay: a 128 px tileable stroke texture (`brushData`) read in the planet shader: stroke brightness, a small colour drag along the stroke flow, a second finer grain pass, and a mild saturation lift. 1 extra texture, no extra draws.
- The Moon view shows the Moon; no cloud shell (one draw and ~3.7k tris less).

## 6. Update 2026-12-21 (later): watercolour-disc colours, four looks, no glow

The planet-jump navy/orange palette is no longer the target. The sky planets use the watercolour discs' colours: Moon pale blue-grey and white with soft lighter craters, Jupiter fresh green with lighter horizontal bands, Mercury teal/mint over cream and sand swirls. The halo and the atmosphere rim are removed (crisp anti-aliased edge). Looks (`?skystyle=`, default 1): 1 watercolour, 2 Van Gogh, 3 visible brush (gouache), 4 chalk pastel on toned paper. One shared surface texture per planet; the look is a shader branch (no extra textures or draws).

## 7. Update 2026-12-21 (evening): S1 is the default, brown outline, S1a-e, generated-image test

- **Default** for `?sky=1` is now style 1 (watercolour). 2, 3, 4 remain (`?skystyle=2|3|4`).
- **Brown brush outline** (all styles; shader, no extra mesh or draw): an uneven band along the silhouette, thickness varies round the disc, a few thin gaps and short double-stroke marks, dry-brush variation, crisp, no glow. Thickness is a fraction of the radius, so it scales with the screen. It cannot overshoot OUTSIDE the silhouette (the sphere mesh ends there).
- **S1 variants** (`?skystyle=1a..1e` or `?s1=a..e`; table `SKY_VARIANTS` in `lib/bluena/skyLook.ts`): a airy pastel (washed, low saturation, very soft bands, thin outline); b deep pigment (saturated, high contrast, strong wet edge, heavy outline); c cold-press paper (strong paper grain); d wet-in-wet bloom (very soft bands, pooled blooms, wet edge); e stipple and splatter (fine pigment dots and a few brown-grey splashes, thicker outline).
- **Generated-image test** (`?skysrc=img` shows the generated disc as the planet face; `?skysrc=imgbase` uses it as the base colour under the procedural S1 shading and outline; files `public/lab/skydisc/<moon|jupiter|mercury>.webp`, radius of the painted disc in the picture `&imgr=0.4`): the loader, shader paths and flags are in place and tested with the wc discs as stand-ins. The paid generation (`.github/workflows/sky-disc.yml`, `scripts/moonassets/epic-sky-disc.mjs`, model `openai:gpt-image@2.5-sunburst`, 3 pictures, cap 30 yen, no retry) was NOT run: the automatic permission check refused the paid dispatch, so nothing was spent. Dry-run estimate: 3 x about 8.9 to 9.8 yen = 26.7 to 29.4 yen.

## 8. Update 2026-12-21 (night): the BOTTOM layout is the default seated look

"The top one" meant the top row of the style sheet (S1 watercolour), not the screen position: the planet stays at the bottom. `?sky=1` is no longer needed: the sky is the default seated look; `?sky=0` / `?domeplanets=0` bring the old strip view back, `?skypos=top` the top planet (comparison only). Bottom layout numbers (`SKY_BOT`, `skyLayout(W, H, pos)`, `skyBotTop`): phones top edge at 66 % of the height, radius = min(82 % of the half-width, 42 % of the half-height); tablets portrait the same formula (height-limited); wide screens top edge at 76 %, radius = min(42 % of the half-height, 30 % of the half-width), neighbours 1.45 diameters apart. Neighbours are drawn 6 % smaller; on phones the next planet peeks in about 40 px. Rows raised 3 degrees (phones; `?rowdrop=N` to tune), other rows' labels hidden (`soloLabel`). Title just above the planet. Tests: `lib/bluena/skyLook.test.ts` (round discs in every entrance frame, both layouts, five screen sizes), `skySlide.test.ts`.

## 9. Cleanup (after R142): only the adopted look remains

Removed (owner: keep what is adopted): looks 2, 3, 4 (`?skystyle=2|3|4`), the S1 variants a to e (`?skystyle=1a..1e`, `?s1=`, `SKY_VARIANTS`), and the generated-image modes (`?skysrc=img|imgbase`, `&imgr=`, `skyDiscUrl`). The shader is now the S1 watercolour with its constants inlined (grain 0.07, wash 0.07, saturation 0.92, pool 0.09, wet edge 0.2, outline weight 1) and the brown outline. The surfaces are baked files (`public/lab/moon/sky/*.webp`, made by `scripts/moonassets/bake-sky-textures.mjs`); the code painter `components/moon3d/skyTex.ts` is loaded lazily only if a baked file fails. See FLAGS.md.

Also removed after R142: `?ground=1` (Moon ground), `?skypos=top` (top layout, `SKY_TOP`, the `pos` argument of `skyLayout` / `skyZoneHit`), `?sky=0` and `?domeplanets=0` (the old planet strip view: `PlanetStrip.tsx` deleted, `skyFlags` deleted). The seated space always shows the bottom sky planet.

## 2026-12-22: the discs were redrawn (owner picks, design/spec/planet-discs.md)
The watercolour discs in `public/ui/planets/wc` are now the clean transparent redraws without orbit line or tiny moon. The sky painter follows them: `SKY_PAL.jupiter` = sage stripes + cocoa `#c88d55` stripes + a wide cream `#fdefc7` band (G-J2); `SKY_PAL.mercury` = sea teal `#92dbd2 #5fcfca #3db7b7` with cream / sand `#f8eac6 #f6dfb3 #ecc98f`; `SKY_PAL.moon` stays pale blue-grey with cream craters (M-A placeholder). Textures re-baked with `scripts/moonassets/bake-sky-textures.mjs`. The older colour values quoted above (green `#9ab87a ..`, mint `#a4dcc7`) are history.
