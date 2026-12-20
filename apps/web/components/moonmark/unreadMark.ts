/**
 * The unread-message mark (owner 12/20): ONE thick dry-brush crescent, shown when something new is waiting, and NO number anywhere (no digits, no "+N", no "9+").
 * The count stays in the data (unread values, tests); this module only decides whether the mark shows and how big it is. Painting: markAtlas.ts, React: UnreadMark.tsx.
 */
/** the mark's box in CSS px at scale 1 */
export const MARK_W = 64;
export const MARK_H = 64;
/** the plaza anchor: x offset in friend heights from the head centre, y offset (down) from the head top */
export const ANCHOR = { dx: 0.25, dy: 0.2 };
/** the friend height (px on screen) at which the mark is at scale 1 (iPad plaza: a friend is ~ 20 % of 820 = 164 px) */
export const REF_FRIEND_PX = 150;

/** show the mark: something unread (any count above zero); NaN / negatives = nothing */
export function hasUnread(n: number): boolean {
  return Number.isFinite(n) && n >= 1;
}

/** scale of the mark for a friend that is `friendPx` tall on screen: proportionate, kept within a readable range */
export function markScale(friendPx: number): number {
  if (!Number.isFinite(friendPx) || friendPx <= 0) return 1;
  return Math.max(0.55, Math.min(1.5, friendPx / REF_FRIEND_PX));
}

/** the spoken label (never the count) */
export const MARK_LABEL = 'あたらしい メッセージ';
