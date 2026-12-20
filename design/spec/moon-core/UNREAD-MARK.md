# UNREAD-MARK: the unread-message mark of the Moon (design exploration, 12/20)

Why: the flat red speech-bubble badge with a count looked cheap to the owner and clashes with the hand-painted world (the robes are the only red). Six replacement variants were built to be chosen from, all hand-painted, pastel, no emoji, no glow / bloom, no icon glyphs (no plus signs / 5-point stars / perfect circles), numbers in brush numerals (not a system font).

## Try it
- Lab (grid: counts 1 / 3 / 9 / 10+, night sky and lavender quilt, 1x and zoomed, on a friend, in a list row, an "arrival" button): `/lab/moon-unread` (`?still=1` no motion, `?zoom=2.4`)
- 3D plaza: `/lab/moon3d?unread=1..6` (default 1 until the owner chooses). `&ucount=N` makes every drawn friend carry N unread lines (for previews; the mock already gives f0 3, f2 1, f4 12, f9 2).
- 2D Moon (friend badges, group badge, sofa badge, sofa list): `/lab/moon?unread=1..6`

## Variants (`components/moonmark/unreadMark.ts`)
| # | name | what | count |
|---|------|------|-------|
| 1 | crescent | fat dry-brush crescent (silver-lavender, cream light, a gold tip) | numeral in the hollow, cream with a plum rim |
| 2 | wax seal | irregular painted lavender disc with a drip, a pale-gold pressed centre | plum numeral in the gold |
| 3 | letter | crooked cream folded note, gold ribbon string and bow | numeral in a lavender painted dab at the corner |
| 4 | moon path | up to 3: one phase dab per message (crescent, half, gibbous), no number; 4 or more: 3 dabs and a brushed "+N" (N = the rest, capped at 9) | only above 3 |
| 5 | cloud | watercolour speech cloud with a ragged pooled edge, tilted, bobbing | big plum numeral |
| 6 | ribbon | one brush-stroke streamer, lavender to gold, with a swallow tail and a knot | plum numeral on the band |
All: 1..9 shown as is, 10 and more as "9+". The painting is seeded and deterministic.

## How it is built (perf)
- ONE shared atlas (1152 x 280), painted once at first use with seeded brush stamps (same technique as `moon3d/lift.ts`): the bases, three moon-phase dabs, four white brush sparkles, and the hand-lettered numerals 0-9 + "+" in two colourways (cream with a plum rim for the sky / floor, plain plum for the light bases). Cells are 2x the CSS size (sharp on a 2x iPad).
- A mark is a small DOM element with 2D canvases blitted from the atlas (`markCompose.ts`, `UnreadMark.tsx`). In the plaza the badge is already a projected DOM overlay (`Moon3DLab` `[data-badge]`), so the 3D scene gets **no new material, no draw call, no per-friend texture** (the "+1 draw call" budget is unused). Cost: one 40 ms atlas paint on first use, then a `drawImage` per mark when its count changes.
- Idle: CSS transform bob / tilt only (compositor, no JS per frame). New message (count goes up, or the lab button): a 0.46 s pop and a 0.95 s shimmer of six tiny white brush dabs (one extra canvas that exists only during the shimmer). Light mode (`lightMode()`), `prefers-reduced-motion` or `still`: no motion at all.
- Tap: the mark ignores the pointer in the plaza (it sits on the friend; tapping the friend still shows the latest line, and the mark fades while that bubble is up). With an `onTap` prop it becomes a button with a 44 px hit area.
- Sizes (CSS px at scale 1): 1: 54x54, 2: 48x48, 3: 60x60, 4: 84x30 (+ plus), 5: 68x54, 6: 80x54.

## Code
- `components/moonmark/`: `unreadMark.ts` (registry, `variantFrom`, count formatting, phase layout; tested in `unreadMark.test.ts`), `markAtlas.ts`, `markCompose.ts`, `UnreadMark.tsx` (**the standalone component the chat can adopt**: `<UnreadMark n={3} variant={1} scale={1} />`), `UnreadLab.tsx`.
- Wired in: `components/moon/art.tsx` (`UnreadBadge` now renders `UnreadMark`, so `/lab/moon`'s friend / group / sofa badges and the sofa list change at once), `components/moon3d/Moon3DLab.tsx` (the plaza badge only: `?unread`, `?ucount`).
- Not touched: `components/moonchat/MoonChatView.tsx` (another agent is editing the chat layout; it has no unread count beside the name today, so it can just drop `<UnreadMark>` in).

## Owner question
Which number (1..6)? Once chosen the other five and the `?unread=` switch can be deleted. Also: should the count on a friend be shown exactly up to 9 (as now), or is "a mark, no number" (variant 4 up to 3) enough?
