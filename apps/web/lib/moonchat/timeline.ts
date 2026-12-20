/**
 * The chat is ONE vertical, chronological timeline like an ordinary chat (owner 12/20): OLDEST at the top, NEWEST at the BOTTOM of the text area,
 * auto-scrolling to the newest, scroll UP for the past. Your own lines are aligned RIGHT (at most 70 % wide), the friend's LEFT; no bubbles.
 * `bottom` is the default; `top` (newest first, scroll down for the past) is kept only as a hidden experiment (?order=top). Inside one message its chunks
 * always read top to bottom.
 */
export type Order = 'top' | 'bottom';
export const parseOrder = (v: string | null | undefined): Order => (v === 'top' ? 'top' : 'bottom');
/** the widest a line of YOUR own may be, as a fraction of the text area, so it never touches the left side */
export const OWN_MAX = 0.7;

/** the entries as they are laid out from the top of the column down (entries come oldest first) */
export function displayOrder<T>(entries: readonly T[], order: Order): T[] {
  return order === 'top' ? [...entries].reverse() : [...entries];
}

/** whether the scroller shows the newest edge (then a new line scrolls into view by itself; otherwise a "jump to newest" button appears) */
export function atNewest(m: { scrollTop: number; clientHeight: number; scrollHeight: number }, order: Order, slop = 48): boolean {
  return order === 'top' ? m.scrollTop <= slop : m.scrollHeight - m.clientHeight - m.scrollTop <= slop;
}
/** the scrollTop that shows the newest edge */
export const newestScrollTop = (m: { clientHeight: number; scrollHeight: number }, order: Order): number => (order === 'top' ? 0 : Math.max(0, m.scrollHeight - m.clientHeight));
