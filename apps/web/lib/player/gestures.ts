/**
 * The one set of gestures for every planet (client 2026-12-06, 「操作の決まり」): the same move means the same thing on
 * every screen —
 *   ← (top left)              one step back
 *   a swipe down              closes what is open on top (a card, a player, a profile)
 *   a swipe left / right      next / previous in the same row (the next song, film, page)
 *   a tap on an icon or name  that person's profile
 *   a double tap              a cheer (hearts fly)
 *   two fingers apart / in    bigger / smaller (the picture alone without the bands; the book's letters)
 * Buttons always stay (a gesture is a shortcut). Pure: the screens feed pointer numbers in (gestures.test.ts);
 * components/player/useGestures.tsx is the hook every screen uses.
 */

/** a finger that moved less than this is a tap */
export const TAP_SLOP = 10;
/** a sideways swipe: at least this far, and clearly more sideways than up or down */
export const SIDE_PX = 60;
/** the second tap of a double tap comes within this long … */
export const DOUBLE_TAP_MS = 300;
/** … and this close to the first */
export const DOUBLE_TAP_PX = 40;

/** a swipe down: far enough (80 px, or 12% of the screen on a tall one) and mostly downwards */
export const isSwipeDown = (dx: number, dy: number, h: number) => dy > Math.max(80, h * 0.12) && dy > Math.abs(dx) * 1.5;
/** a swipe up (the profile's sheet to the full screen): the same, upwards */
export const isSwipeUp = (dx: number, dy: number, h: number) => isSwipeDown(dx, -dy, h);
/** a swipe sideways: 1 = to the left (the next), -1 = to the right (the previous) */
export const sideOf = (dx: number, dy: number): 1 | -1 | null => (Math.abs(dx) > SIDE_PX && Math.abs(dx) > Math.abs(dy) * 1.5 ? (dx < 0 ? 1 : -1) : null);

export type Stroke = 'tap' | 'next' | 'prev' | 'down' | 'up' | null;

/** what one finger's move (from where it went down to where it came up) was */
export function strokeOf(dx: number, dy: number, h: number): Stroke {
  if (Math.hypot(dx, dy) < TAP_SLOP) return 'tap';
  if (isSwipeDown(dx, dy, h)) return 'down';
  if (isSwipeUp(dx, dy, h)) return 'up';
  const side = sideOf(dx, dy);
  return side === 1 ? 'next' : side === -1 ? 'prev' : null;
}

/** taps in a row: `tap` says whether this one is the second of a double tap (a third starts again) */
export class DoubleTap {
  private last: { t: number; x: number; y: number } | null = null;
  tap(t: number, x: number, y: number): boolean {
    const l = this.last;
    if (l && t - l.t <= DOUBLE_TAP_MS && Math.hypot(x - l.x, y - l.y) <= DOUBLE_TAP_PX) {
      this.last = null;
      return true;
    }
    this.last = { t, x, y };
    return false;
  }
  reset(): void {
    this.last = null;
  }
}

/** the hearts a cheer sends up: where each flies to and how big it is (fixed, so nothing jumps between renders) */
export const CHEER_HEARTS = 9;
export function cheerHeart(k: number): { dx: number; dy: number; size: number; delay: number } {
  return { dx: ((k * 53) % 140) - 70, dy: -90 - ((k * 37) % 110), size: 18 + ((k * 29) % 16), delay: (k % 4) * 0.05 };
}

/** the book's letters: two fingers apart → bigger, together → smaller, within these sizes (px) */
export const BOOK_TEXT_SIZES = [13, 15, 18, 21, 25] as const;
export const bookTextStep = (i: number, pinch: 'in' | 'out') => Math.max(0, Math.min(BOOK_TEXT_SIZES.length - 1, i + (pinch === 'out' ? 1 : -1)));
