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
