# Winged container (the winged round frame kit)

Client 2026-12-18 concept: **content shown in a round container with a small pair of soft white wings on both sides**. Jupiter's version is a polished round
wooden frame (cream name plate on its lower edge). It is a TEMPLATE for every planet: the meadow's idle frames and tap card, My Tree's interior, Showtime,
the sky islands, and later every other planet's content.

## Code (apps/web)
- `components/frame/WingedContainer.tsx` — the component (`WingedFrame` is an alias). DOM / SVG / CSS. Props:
  `d` ring diameter px, `src` picture, `title` (name plate, 1 line if <= 8 chars else 2 lines), `theme` (id or object), `shape` (`'round'` default | `'square'`),
  `locked` (tiny padlock badge, icon only), `small` (no plate, no soft shadows: the many idle frames), `speed` / `delay` (wing flap seconds), `bob`.
- `components/frame/frameGeometry.ts` — `FRAME_GEO` (all numbers are fractions of D) and `frameBox(d)` = `{ w: 1.6 D, h: 1.16 D }` (ring centred at x 0.8 D, y 0.5 D;
  plate over the lower edge; wings reach to the sides). Place a frame by its box; the ring's centre is `(0.8 D, 0.5 D)` in it.
- `components/frame/themes.ts` — `THEMES`: one entry per planet (jupiter wood; mercury vinyl, mars film, uranus sign, saturn record, pluto book, neptune shell
  as flat painted placeholders using the same wings). `themeOf(id | object)`.
- `lib/frame/shape.ts` — the shared round / square setting: `useFrameShape()`, `getFrameShape()`, `setFrameShape('round' | 'square')`, key `obolo.frameShape`
  (`?shape=square` overrides on a lab page). The interior, Showtime and the meadow all read this one store.
- Meadow use: `components/meadow/cutin/MeadowFrames.tsx` (idle frames over friends' heads, `MeadowView.frames()`), `MeadowTapCard.tsx` (the card that zooms out of
  the small frame). Lab: `/lab/cutin-gallery?mode=frame[&shape=square]` shows the sizes, the padlock and every planet theme.

## States
| state | size | plate | wings | notes |
|---|---|---|---|---|
| small (idle) | D 20-44 px | none | flap, slower the smaller / further | max 24 near friends, hidden below D 20 px, bob, tap = tap the friend |
| card (tap) | D 40-60 % of the width, wings reach ~88 % D each side | name plate | flap gently | zooms from its small frame, placed by `lib/meadow/cardPlace` (`frame: true`) clear of hero / friends |
| ring (My Tree interior) | per ring | name plate on the focused one | same | read `useFrameShape()` |
| showtime | as large as fits | plate | same | frames fly in one after another |

Wings never encode state. **Private / unpublished** works carry the small padlock (`locked`), nothing else changes (Moon / owner views).
Reduced motion: no flap, no bob.

## Theme format
```ts
{ id, label,
  ring: { kind: 'wood'|'vinyl'|'film'|'sign'|'record'|'book'|'shell', palette: [light, mid, dark, back], edge, width },
  wing: { tint: [inner, outer], edge },
  plate: { bg: [top, bottom], border, ink },
  hole: 0.435,                     // picture hole radius / D
  art: { frame: url|null, wing: url|null } }   // generated cut-out art; null = drawn
```
Adding a planet = adding a `THEMES` entry (and art in `public/frame/<id>/` if it has some). Generated art for Jupiter (GPT Image 2.5 through the Planet mini workflow, `design/style-ac/planetmini/wf1`, about 25 yen for three pictures): the wooden ring and one
wing, cut out and placed in `public/frame/jupiter/{frame,wing}.webp` (the picture hole measures 0.407 D, the theme uses 0.43 D so the picture sits under the ring; the
wing's root is at (0.9, 0.8) of its picture and is the pivot of the mirror and the flap; `wf-wood` is an unused plain wood texture). The square shape draws the ring in SVG.

## Round vs square
Pictures are square files cut round. `shape='square'` shows the same picture in a rounded-square hole inside a rounded-square ring (same plate, wings, lock).
The user's choice is one setting (`obolo.frameShape`); default round.

## Two modes for every planet (client 2026-12-18)
- **COLLECT** (tap a friend in the meadow / sky): the card is only for deciding keep or dismiss. The current card size is right. What it shows must be glanceable in about
  1-3 s: Jupiter = the picture itself; Saturn = a short auto-played voice sample (a few seconds); other planets = a 1-2 s highlight. No long video, no long text.
- **ENJOY** (Showtime sofa, My Tree's interior, the Moon): immersive, as large and as long as the user wants; the same winged container, shown big.
The idle frame's place is switchable for comparison: `?frameoff=ground | mid | gap | trail | high` (default **mid**; `none` turns them off).
- `ground` — the frame floats under the friend like a winged plate (about 0.2 of its size clear below the friend's body, near the ground contact point); bigger frames (up to 52 px).
- `mid` — above the head, centred, a comfortable gap (0.35 of the frame size) between the head top and the ring's lower edge; no overlap.
- `gap` — behind-and-above the head, the head just touching the ring's lower edge.
- `trail` — the `gap` spot, but the frame follows its friend on a soft spring (lagging, wings beating faster while the friend moves; reduced motion = no lag).
- `high` — the first, far-above spot.
Size, flap, LOD and the cap of 24 are unchanged.

### Art, round 2 (wf2, 2026-12)
Ring `public/frame/jupiter/frame.webp` = wf2-frame-b (light honey matte wood, squared three-dimensional moulding, lit/shaded side wall lower right), theme hole radius 0.375 D.
Wing `wing.webp` = wf2-wing-a (plump cream, 3 lobes), root (0.95, 0.81), aspect 382/584. Cost of the 4 candidates about 0.062 USD (wf2 out/costs.jsonl); unused: wf2-frame-a, wf2-wing-b.

### Typefaces and the title plate (client decision 2026-12-18)
- Jupiter: uchiwa words = **Yusei Magic**, frame titles and author names = **Kaisei Decol Bold** (both OFL; licences in `public/fonts/jupiter/`). Bundled as woff2 subsets (kana, Latin, digits, punctuation and the kanji used in the repo; ~210 KB and ~380 KB). Characters outside the subset fall back to the rounded stack (Zen Maru / M PLUS Rounded / system), so a rare kanji never shows as a box.
- The font lives in the planet theme data: `FrameTheme.font = { title: { family, weight, url }, word: { family, url } }` (`components/frame/themes.ts`); other planets set their own, or leave it out for the default rounded stack. Helpers in `components/frame/fonts.ts`: `FRAME_FONT_CSS` (inside `FRAME_CSS`), `titleFamily/titleWeight(theme)` for DOM, `loadWordFont` (uchiwa canvases: meadow `uchiwaSprites.ts`, sky `skyLook.ts`) and `loadTitleFont` (WebGL plates: Showtime `wingedFrame.ts`).
- The title plate: a cream pill with a thin soft-brown outline and a subtle white inner edge, centred under the ring and overlapping its lower rim. It is as wide as the text needs (CSS shape, no 9-slice image): 1 line up to 8 characters, otherwise 2 balanced lines and the pill grows taller (rounded-rect, still pill-like); never clipped or ellipsed. The Showtime WebGL plate draws the same shape on its canvas.
- Fit: Yusei Magic is narrower than the old uchiwa face (K-Pop 273 vs 289 per 100 px, ラーメン 351 vs 400, ねこ飯 269 vs 300), so the one-line rule holds.

### Audit pass (2026-12-18)
- Meadow first-run hint (`components/meadow/MeadowHint.tsx`): no words, a painted hand plays hold-to-fly / tap a frame / tap the card / flick, twice; first time only (`meadow-hints-v1`; `?hint=1` forces, `?hint=off` never); any touch dismisses.
- Keep is final everywhere (the dead sky `UndoChip` was removed; the gallery mocks in `CardMode` keep their old undo only as a comparison).
- Showtime wing flaps are clamped to ~60 deg (past that a wing shows as a thin white blade). The DOM and 3D idle wings only swing in the picture plane, so they never go edge-on.
- iPad scale: `uiScaleOf` / `useUiScale` (`lib/meadow/`): 1 on a phone, up to 1.8; HUD (pouch, map, home, minimap), the tap card (fixed place, size cap 250 x scale) and its name chip follow it.

### Heap / perf fixes (audit 2026-12-18)
Toon ramp disposed per scene (`disposeToonRamp`), debug handles gated (`lib/debugHandle.ts`: window.__meadow/__sky/__showStage/__showtime full only in dev or `?debug=1`; production gets a tiny ready-state handle that the scene wipe uses), HUD/room re-renders only on change, LiftClouds/BrushWipe layers painted in idle time, the Google Fonts stylesheet no longer render-blocking, tighter font subsets (title 103 KB, uchiwa 38 KB; unlisted kanji fall back to the rounded stack), image/font caches do not keep failures, Showtime rig leak, `getFrameShape()` honours ?shape= and the in-page fallback, per-frame allocations hoisted in MeadowCanvas.

### FOR-SALE works (owner 2026-12-19: any planet can sell; flat 8 yen per work)
- **Data:** `price?: number | null` on `Work` (`lib/trip3d/works.ts`), `InteriorWork`, `OshiPost`, `ShowItem` (null / undefined = a normal work, 8 = for sale). Helpers in `lib/work/sale.ts`: `SALE_PRICE = 8`, `isForSale`, `saleVariantOf` (`?sale=a|b|c`, default b), `mockPriceOf` (3 of the 12 mock friend works), and the hook `onPurchase(work)` for the real flow (mock: fires a `work:purchase` window event, resolves true). No payment is wired.
- **Look (`components/frame/SaleLayer.tsx`, prop `sale` on `WingedContainer`, `unwrap` opens it):** shape plus the numeral 8, never colour alone; the picture is mostly wrapped, only a small round teaser window shows it, no word 円, no title plate until unwrapped.
  - **a** the normal round frame, the picture wrapped in cream paper with two round peepholes (upper = teaser crop, lower = a coin with 8).
  - **b (default, recommended)** a figure-8 frame: two stacked honey-wood rings (upper = teaser window, lower = a smaller coin ring with 8), wings as usual. The silhouette alone says "different" at a glance and it is the owner's picture of the idea.
  - **c** the normal round frame, wrapped, with a band across it and a wax seal with 8, one small teaser window above.
- **Unwrap (mock purchase):** the first tap on a for-sale card = `onPurchase` + the wrap opens (a / c: it swells and fades; b: the rings drift apart and fade) while the normal round frame fades in with the full art and the title plate; after that the card is a normal one (tap = keep, swipe = away).
- **Where:** meadow idle frames (3D atlas rows 3-5 = the same 12 works wrapped; no extra draw call, one atlas of 1024x1536), meadow tap card, interior (a visitor sees wrapped tiles in the wall atlas and a wrapped card; the owner sees the full art with a small coin 8 on the tile), oshi gallery (wrapped tiles and card), Showtime (default: the teaser form only; its card unwraps on the first tap like the others).
- **Teaser concept for other kinds (documented, not built):** voice = the first 3 s, song = 10 s, video = 3 s; the wrapped frame stays the same, the teaser plays in the upper window.
- Collect / enjoy rule: the teaser is glanceable (a small crop and a numeral), never a viewer.

### Scene wipe: Van Gogh strokes (owner 2026-12-19)
`components/transition/SceneWipe.tsx` is the one scene-change wipe (`SkyWipe` and `InkWipe` delegate to it, same API; `ready()` polled after the cover, max 2.6 s). 400-900 curved bristle dabs follow a two-vortex flow field, are painted progressively into one 2D canvas (~0.5 s), hold until the next scene is ready, then peel off along the same curves (~0.4 s). Palette from the caller (`palette` / the old `colors`; sky = gold + lilac accent, per-planet later). Flags: `?wipe=vangogh` (default), `?wipe=bands` (old bands), `?wipe=cream` (sky cream layers). Reduced motion = a short cross fade. Lab: `/lab/cutin-gallery?mode=wipe[&wipeslow=8&hold=2500&pal=lilac]`; `?debug=1` exposes `window.__wipeStats`.

### Auto-keep (owner 2026-12-19: tap a friend, the card shows a short beat, then the work is kept unless swiped away)
`?keep=auto` (default) / `?keep=tap` (the old manual keep, for comparison), `keepModeOf` in `MeadowTapCard.tsx`.
- Tap a friend or a butterfly: the frame zooms to the card; after a beat of about 1.0 s (0.65 s with reduced motion) the work flies to the pouch (brush trail, +1). Applies to the plaza, sky and island tap cards (one component).
- A swipe during the beat = skip (thrown off, not kept). A second tap on the card = keep at once. Esc / arrows = skip, Enter / Space = keep (input parity).
- Another friend tapped during the beat: the current work is kept at once and the new card opens. Leaving (the tap anchor ends) is not a swipe, so it is kept too. A finger resting on the card holds the beat.
- A FOR-SALE (8) work is never auto-kept and never bought automatically: the card stays open with the figure-8 frame until the explicit unwrap (tap) or a swipe; after the unwrap it is an ordinary card (auto-keep applies).
- **The mini user** (owner 2026-12-19, R-PLAY-13): the card shows the work's maker as a small head card at its lower left with their name below; tapping it (Tab + Enter) keeps the work (unless swiped first) and flies to their plaza. `design/spec/visit-plaza.md`.
- Rooms (My-○○ / oshi visitor cards) stay manual: a room is an enjoy context, the card is a viewer, so keep = tap there (and Showtime keeps its own tap-to-keep / swipe-to-skip rhythm).

### Words on fans and sails; one typeface per title (owner 2026-12-19)
**Typeface bug fixed.** Kanji outside our old ~1450-kanji subset were drawn from the rounded fallback, so a title like 木星とかぶ畑 mixed two faces. Both OFL faces are now served complete as **unicode-range slices** under one family name (`components/frame/fonts.ts`, generated `fontSlices.generated.ts`, files in `public/fonts/slices/`, licences beside them): one base slice (kana, Latin, symbols, ~78 KB Kaisei / ~33 KB Yusei) and 34 kanji slices of 192 characters (~50 KB / ~31 KB each, the whole JIS X 0208 set), downloaded on demand. `JupiterTitle` = Kaisei Decol Bold, `JupiterWord` = Yusei Magic. Canvas / WebGL text calls `ensureGlyphs` / `loadTitleFont(theme, text)` / `ensureWords(words)` first (`document.fonts.load` for the exact characters) and repaints when it resolves (Showtime plate, room signs, fan atlases, sail atlas). The system rounded stack is the last resort only (a glyph outside JIS, or a failed download). Old files `public/fonts/jupiter/*.woff2` (103 + 38 KB subsets) are gone.
**One painter for the words** (`components/frame/wordPaint.ts`, used by the meadow fans, the sky fans and Mercury's sails). Flags: `?textfx=old|a|b`, `?textfont=yusei|kaisei`. old = cream halo + thin stroke + flat fill; a = warm-brown ink outline, deep fill, cream halo, soft paper shading, light painted drop shadow; b = a + a slightly wobbling outline and sparse dry-brush breaks in the fill. **Default (superseded by R131 below): Kaisei Decol + b**. The sail atlas is rasterized at 2x. Comparison sheet: `/lab/cutin-gallery?mode=textfx` (`public/lab/cutin-gallery/textfx-sheet.png`).

### Plaza friend FX: vanish / appear (owner 2026-12-19)
`?fx=old|rich` (default rich). Shared API `components/meadow/plazaFx.ts` (`createPlazaFx(fx, cam, planetId, { reduced })` -> `playAppear(pos)`, `playVanish(pos)`, plus `appearScale(t)` / `vanishScale(p)` for the figure's own scale); the strokes live in the brush fx's single instanced mesh (`extras.ts`, capped at 200 dabs, one draw, ~400 tris), events start staggered (one per 90 ms, at most 6 waiting), the stroke count shrinks as dabs pile up and calls are dropped above 150 dabs in flight. Vanish (R130, owner: a crisp cut, not a slow shrink): the figure is gone within ~0.15 s (`Friend.pop` runs 0.16 s, `vanishScale` snaps it out) and the moment is a burst of strokes + tiny flat white dabs flying out and up toward the pouch; it jumps the stagger queue. It applies to every collect path (plaza auto-collect, islands: all go through `keepFriend` -> `st.collected` in MeadowCanvas); `?fx=old` keeps the old slow shrink; sky fliers and Showtime riders are not collected, so nothing leaves there; appear: strokes sweep UP from the ground and build the figure, which overshoots and settles (`Friend.born`, 0.6 s). Palettes: Jupiter warm / pastel, Mercury mint / pearl / coral. Reduced motion: no strokes, only the scale fade. Streaming by distance: friends beyond a radius are not drawn; an entering one calls `playAppear` + `appearScale`, a leaving one `playVanish` + `vanishScale`. Lab: `?slowmo=4` slows the plaza for frame strips.

## Fan words and fan edges (R131)
Owner: the fan's ring and the branch/handle had rough, grainy edges, and the words looked crushed (the outline filled the counters of メ カ ペ ン 画 ス ケ ボ ー).
- **Edges** (`components/meadow/uchiwaSprites.ts`): the cut-out was a hard alpha test on a 512 px cell minified ~4x. Now (a) a solid brown rim (#5a3a20, ~2.4 % of the cell, 24 + 12 offset copies of the tinted silhouette) is grown OUTWARD round the whole sprite (fan ring and arm / handle) under the art, so the edge is a thick smooth line; (b) the card material uses `alphaToCoverage` (renderer already has MSAA) so the silhouette is anti-aliased instead of stair-stepped; (c) mip bias -0.35 instead of -0.75 (less shimmer). `?edge=old` brings back the old edge. Same code serves the plaza, the islands and the sky fans.
- **Word paint** (`wordPaint.ts`): new treatments `?textfx=c|d|e|f`, outline strictly UNDER the fill and only a hair wide, letters tracked 0.04 em. **Default: Yusei Magic + `d`** (a thin dark line round the fill = a touch of weight without closing counters). Other faces added as slices (OFL): `?textfont=zenmaru|yujiboku|mochiy|kurenaido` (+ kaisei, yusei).
- **Legibility metric** (`lib/text/counters.ts`, test `counters.test.ts`): `counterOpenness(ref, light, w, h, r)` = share of the glyph holes / gaps (closing of the bare glyph minus the glyph) that is still paper-light in the final render. The sheet `/lab/cutin-gallery?mode=textfx` prints it per word and exposes `window.__textfxScores`. Old default scored 8 % open, thin-line Yusei ~38 %, clean Zen Maru ~71 % (a thin face: stays open but is too faint at far distance, see `public/lab/cutin-gallery/fan-text-plaza-sheet.png`).
- **Doors** (`oshiDoor.ts`, `reefWorld.ts doorKit`): Jupiter's door card is painted at 2x (512 x 640), outlines ~1.5x thicker and smoother (less jitter), a dark recess band round the door (set INTO the trunk), iron hinge straps, wood grain, ring handle, contact shadow; mipmaps + anisotropy 8 + alphaToCoverage. Mercury's shell doors get a dark ink arch behind the cream frame, a shadowed recess, hinge straps and a thicker porthole ring. Size, position, tap target unchanged. Frames: `oshi-door-before-after-*.png`, `mercury-door-after-ipad-close.png`.
- **For-sale titles** (owner OK 12/19): the title plate now shows on wrapped for-sale works too (tap card, Showtime, rooms); on the figure-8 the plate hangs under the lower ring (top 1.08 D) so it no longer covers the 8. `sale-title-shown.png`.
- Legibility numbers (7 fan words, share of counters still open): old default 8 %, Kaisei + d 27 %, Yusei + d (new default) 31 %, Zen Maru clean 71 % but faint at far distance.

## The 8 on the coin is centred by its ink (R131)
Owner: the 8 in the figure-8's lower coin sat a little up / down / right. Cause: every renderer centred the glyph by the font's em box (textBaseline middle plus a hand-tuned nudge, or CSS line-height), which depends on the face's ascent / descent and on the fallback used while the face loads. Now ALL renderers call `fillInkCentred` (`lib/frame/eightMark.ts`): the glyph is rendered 4x at the real device scale on a scratch canvas, its ink box scanned (cached per font + scale), and the origin set so the ink box centre = the coin centre. Sites: the WebGL idle atlas (`idleFrames3d.ts`), the room atlas coins + the room's figure-8 coin (`roomScene.ts`), and the DOM frame (tap card, Showtime, sky cards; `SaleLayer.tsx` now paints the 8 on a canvas centred in the coin). Pixel check: `node scripts/screens/eight.mjs <baseUrl>` (5 faces x 4 sizes x 4 DPRs + the DOM coins at dpr 1 and 2; fails above 1 % of the coin or 1 device pixel); page `/lab/cutin-gallery?mode=eight`. Old centring measured up to 7.3 % off, now <= 1 %. Frames: `eight-centre-before-after.png`, `eight-centre-sale-frames.png`.

## Idle art === card art check (R131)
Owner (Mercury): the jacket on the idle frame differs from the jacket in the card opened on tap. Investigated in the browser (Mercury plaza, 11 friends tapped after walking to each so they stream in): for every tap the idle atlas cell and the card hold the SAME file and the same pixels (mean abs diff 3-8 / 255 over the picture hole). Single source: `lib/meadow/cutinWork.ts workSrcOf` (one cover per cast member, variant 0) feeds the atlas cells AND the card; `cutinWork.test.ts` now asserts it for 200 friends x 9 users on Jupiter and Mercury. Automated check: `node scripts/screens/art.mjs <baseUrl> mercury|jupiter [taps]` (reads the idle atlas through the debug handle `window.__idleArt` set in `idleFrames3d.ts`, compares with the card's picture; fails on any mismatch). Known remaining divergence by design: Showtime (`lib/showtime/jupiterProvider.ts artOf`) and the rooms' mock (`lib/interior/mock.ts`) pick the jacket variant by `floor(n / 12)` (jacket-3 for n >= 12) while the plaza always uses variant 0; they are separate mock feeds with their own ids, so no work shares an id across them, but if the owner sees a kept work change art in a room, that is where to look. Sea islands read the post's own src for idle + card + Showtime (`islandWorks.ts`, tested).

## Sky / island UI in the paper look (R131)
`components/sky/paperUi.tsx`: `PaperPlate` (a = cream paper pill with grain, thin soft-brown outline, flat inner edge; b = swallow-tail ribbon; c = honey-wood plank with a paper label), `PaintIcon` (cloud-down, tree-home, island, home, sky), `PaperCompass`, member colour only as a small dot. Used by the island title pill + gate sign (IslandLab), the 「…に降りる」 button, edge chips, direction banner and compass (SkyLab); the side tokens (おうち / ちず / そらへ) are 56 px. Flags `?ui=old|a|b|c` (default **a**, the paper pill: closest to the cream plates of the frames, quiet, reads on both the lilac sky and the sea). Sheet: `/lab/cutin-gallery?mode=ui` (`public/lab/cutin-gallery/ui-sheet.png`). The island label text still reads 「<word>の島」: the sky worker's <カテゴリ>の<惑星名> change only replaces the string.

## Dense kanji on the fans (R131)
Owner: 激辛 / 味噌 / 二郎系 stay crushed. The thin dark line round the fill (`?textfx=d`) closes the holes of dense kanji once the 512 px cell is minified ~4x (measured: counters open 0.00-0.23 at 30 / 60 px glyph height). `wordPaint.ts pickTreatment` now chooses the look PER WORD by scoring it at the size it is shown (`SHOWN_K` 0.24 x the atlas font size, rendered 3x and minified like the mips; `counterOpenness`): the first of Yusei + thin line -> **Yusei clean** -> Zen Maru Bold clean -> Zen Maru Bold clean + wider tracking that keeps >= 0.5 of the counters open, else the most open one. In practice almost every word lands on Yusei clean (open 0.44-0.90), a few dense ones (味噌 / 塩 / 濃厚 at 30 px) on Zen Maru. `?textfx=` / `?textfont=` pin a look; `?textadapt=off` disables the choice. Test: `node scripts/screens/kanji.mjs <baseUrl> [min=0.4]` (page `/lab/cutin-gallery?mode=kanji`: 14 words x 30 / 60 px; fails below min). Before/after: `fan-kanji-before-after.png` (118 / 64 px), `fan-kanji-island-*.png`. Fan sprites already use mips + anisotropy 8 and a 512 cell; a bigger cell was not taken (the atlas is 4 x 4 cells: 768 px would cost ~37 MB of GPU memory for a gain the per-word weight already delivers). The Mercury sails go through the same painter.

## Friend-tap card craft (R131)  `?cardfx=old|a|b|c` (default **b**)
Owner: the cut-in card (big winged frame + the friend at lower left) still felt cheap.
- **Friend at lower left** (`MeadowCanvas headCard`, `MeadowTapCard`): baked at 2x (512 px target -> 320 px webp, was 256 -> 160), framed knee-up (the whole rider), no bottom fade mask (was the see-through lower half), brown ink outline (four hard-offset drop-shadows, no blur), a flat cream cloud patch + flat ground shadow, hop-in + the existing bob, ~22 % larger. One baked image per user per planet (cached), no new draw, no extra 3D. A per-user painted 2D chibi was NOT used: the repo's painted chibis (`public/planets/sample/chibi-*.webp`, 211 x 300) are the story cast, not the plaza's synthetic users, and the head3d pipeline stores no painted chibi per user; this is the "fallback from the 3D bust at 2x" of the brief. When per-user chibis exist (>= 512 px tall webp), swap the `<img src>` in `MeadowTapCard` (`mini.head`).
- **Big frame** (`FrameDeco.tsx`, used by `WingedContainer` when d >= 160 and not small): A = a consistent brown ink outline round the ring art, a light/shade bevel band + a thin ink line on the inner rims, a few faint grain arcs; B = A + a shodo-style brush ring behind the frame (three tapered strokes of dry-brush bristle lines with gaps, flicked dabs; pre-painted once into a 2D canvas, flat colours, no glow); C = B + a warm paper disc. Sheet `/lab/cutin-gallery?mode=cardfx2` (`cardfx-frame-sheet.png`: Jupiter, Mercury, for-sale). **Recommended B**: C's paper disc is heavy and hides the scene; A alone is nearly invisible in motion. The ring art's real centre / radius is measured per theme (`ARTBOX`: the Jupiter art sits 0.027 d right of the picture hole).
- Not done (needs new art): layered 2-3 row feathers and smaller wings; subtle flap on appear.
- Frames: `cardfx-card-jup-p.png`, `cardfx-card-mer-p.png` (left old, right new), `cardfx-card-mer-i-new.png`.

## ROOT CAUSE of "the idle picture differs from the opened card" (R132 owner bug, iPad Jupiter)
`idleFrames3d.ts`: the atlas canvas is drawn from the TOP (cells 0-3 = row 0) and uploaded flipY, so GL's v = 0 is the canvas BOTTOM, but the vertex shader used `floor(aCell / 4)` as the row counted from the bottom. Every friend therefore showed ANOTHER cell: normal friends read the for-sale teaser rows (the figure-8 / 8 coin appeared far too often) and for-sale friends showed the plain pictures; cell 1 (ebi) showed the for-sale teaser of cell 9 (shari) etc. The sprite atlas of the fans (`uchiwaSprites.ts`) already used `ROWS - 1 - floor(aCell / 4)`. Fix: the same flip in the idle shader (`atlasRowGL` / `atlasRowTop`, unit test `lib/meadow/idleAtlas.test.ts`). Before the fix the real render crops of friends 5 / 6 showed a for-sale figure-8 and another work; after it the crops show the rice terraces / the lobster that their cards open (frames checked by eye). The earlier lab checks compared the atlas CANVAS, not the render, which is why they passed.
Check: `node scripts/screens/art.mjs <url> jupiter|mercury [taps]` now (a) reads the friend that was really tapped (`window.__meadowTap`) and compares the idle cell's cover file + the card's cover + the anchor's `who` against the friend's `who`, (b) crops the real idle frame render and reports (advisory) which of the 12 covers it looks most like. Jupiter: 13/13 same file and same `who`; Mercury: same.
