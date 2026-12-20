/**
 * Pure gesture / scroll-anchoring logic for the chat text area (owner 12/20: scrolling the past lines must never leave the chat).
 *  - a pointer that moved more than MOVE_PX is a scroll, never a tap (a tap completes the line being revealed)
 *  - leaving the chat comes ONLY from the back button or Escape: no swipe / drag / tap on the text area or the figure leaves
 *  - while scrolled away from the newest edge, new lines never move the view (the jump-to-newest button counts them instead)
 */
export const MOVE_PX = 8;

export type Pt = { x: number; y: number };
/** whether the pointer travelled far enough to count as a scroll / drag instead of a tap */
export const isScrollMove = (a: Pt, b: Pt, px = MOVE_PX): boolean => Math.hypot(b.x - a.x, b.y - a.y) > px;
export const isTap = (a: Pt, b: Pt, px = MOVE_PX): boolean => !isScrollMove(a, b, px);

export type LeaveSource = 'back-button' | 'escape' | 'swipe' | 'drag' | 'tap-text' | 'tap-figure' | 'tap-background';
/** the only sources that may start the leaving motion */
export const mayLeave = (s: LeaveSource): boolean => s === 'back-button' || s === 'escape';

/** whether the view follows the newest edge (new lines / growth scroll it); the user scrolling up releases it */
export function followsNewest(m: { scrollTop: number; clientHeight: number; scrollHeight: number }, slop = 24): boolean {
  return m.scrollHeight - m.clientHeight - m.scrollTop <= slop;
}
export type Anchor = { follow: boolean; unseenAdd: number };
/** what to do when `added` lines arrive: follow = scroll to newest; otherwise keep the position and count them for the jump button */
export const onNewLines = (following: boolean, added: number): Anchor => (following ? { follow: true, unseenAdd: 0 } : { follow: false, unseenAdd: Math.max(0, added) });
