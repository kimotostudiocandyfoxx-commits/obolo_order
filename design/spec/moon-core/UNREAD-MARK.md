# UNREAD-MARK: the unread-message mark of the Moon (FINAL, owner 12/20)

**Decision:** one thick dry-brush CRESCENT, and **no number anywhere** (no digits, no "+N", no "9+"). It shows when something new is waiting (unread count > 0). The count stays in the data and in tests; it is never drawn. The other five explored variants (seal, letter, moon phases, cloud, ribbon) and the brush numerals were removed.

## Look
Cream wash crescent (a wobbly disc with a wobbly bite), lavender dry-brush strokes on the low left, a pale-gold tip, a plum rim all round so it reads on the night sky and on the lavender quilt floor. No glow, no emoji, no icon glyphs. Painted once at load with seeded brush stamps into a tiny atlas (crescent + four white brush sparkles) in `components/moonmark/markAtlas.ts`.

## Behaviour (`components/moonmark/UnreadMark.tsx`, `<UnreadMark n={unreadCount} scale={…} />`)
- Shows when `hasUnread(n)` (n >= 1). `n` is never rendered (a test renders counts 1..1234 and asserts no digit in the markup).
- Idle: gentle bob / tilt (CSS only). NEW message (n goes up, or the lab's `arrive` changes): a 0.46 s pop and a ~1 s shimmer of six tiny white brush dabs. Static in light mode, `prefers-reduced-motion`, or `still`.
- Size is proportionate: in the plaza `markScale(friendPx)` = friend height on screen / 150 px, clamped 0.55..1.5 (60 px mark at a 150 px friend; an iPad friend is ~164 px = 20 % of 820). Base box 64 x 64 CSS px.
- Pointer: ignored by default (it sits on the friend; tapping the friend still shows the latest line; the plaza fades the mark while that bubble is up). With `onTap` it is a 44 px button.
- Perf: DOM + one 2D canvas painted from the shared atlas; no 3D material, no draw call (the plaza badge was already a projected DOM overlay).

## Where it is used
- 3D plaza: `components/moon3d/Moon3DLab.tsx` badge part (anchored at the friend's right shoulder, scaled by the friend's on-screen height).
- Older 2D lab (`/lab/moon`): `components/moon/art.tsx` `UnreadBadge` renders the crescent: friend / group / sofa badges; the sofa list (`Sofa.tsx`) shows it NEXT TO THE NAME instead of a number on the right.
- `/lab/moon-chat` (`components/moonchat/MoonChatView.tsx`): beside the friend's name (new lines waiting when opened) and on the "jump to newest" button (new lines while scrolled up). The provisional `?badge=dab|moon|ribbon` switch and `UnreadBadge.tsx` are gone; the unread state is unchanged, just never shown as a digit.
- Lab: `/lab/moon-unread` (the crescent on night / quilt, three sizes, idle and an arrival button, `?still=1`).

## Tests
`components/moonmark/unreadMark.test.ts`: when the mark shows, scale follows the friend height, and **no digit is rendered for any count**.
