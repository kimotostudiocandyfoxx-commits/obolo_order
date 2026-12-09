/**
 * client 2026-12-09 — Bluena's results must show "several were found" at a glance (Bati said 「3こ見つけたよ」 but one
 * card showed; the others needed a swipe). Two layouts, both flat transforms (no 3D ring that hides the neighbours):
 *   arc  — a wide screen (iPad / landscape) with ≤ 4 results: all side by side on a gentle arc;
 *   peek — everything else: the current card large in the middle, its neighbours peeking on both sides (smaller,
 *          dimmer), the next ones faint, the rest hidden; a dot row under it says 「1 / 3」.
 */

export type CardMode = 'arc' | 'peek';

/** the most cards an arc holds */
export const ARC_MAX = 4;

export function cardMode(count: number, wide: boolean): CardMode {
  return wide && count > 0 && count <= ARC_MAX ? 'arc' : 'peek';
}

export type CardPlace = { x: number; y: number; rotate: number; scale: number; opacity: number; z: number; tappable: boolean };

/**
 * where card k sits. `cur`: the card in the middle (peek); `drag`: the finger's offset in px while swiping (peek);
 * `w`: the card's width in px; `spread`: how far the neighbours sit out (wider screens show more of them).
 */
export function cardPlace(k: number, count: number, mode: CardMode, cur: number, w: number, drag = 0, spread = 1): CardPlace {
  if (mode === 'arc') {
    const c = k - (count - 1) / 2;
    return { x: c * w * 1.12, y: c * c * 10, rotate: c * 5, scale: 1, opacity: 1, z: 10 - Math.round(Math.abs(c) * 2), tappable: true };
  }
  const rel = k - cur + drag / (w * 0.78 * spread);
  const a = Math.abs(rel);
  const scale = Math.max(0.6, 1 - 0.2 * a);
  const opacity = a > 2.4 ? 0 : a > 1.5 ? 0.35 : a > 0.5 ? 0.75 : 1;
  // the neighbours tuck in a little so they peek rather than sit beside
  const x = Math.sign(rel) * (Math.min(a, 1) * w * 0.78 * spread + Math.max(0, a - 1) * w * 0.4 * spread);
  return { x, y: a * 8, rotate: rel * 4, scale, opacity, z: 20 - Math.round(a * 4), tappable: a < 1.6 };
}

/** the card width that lets an arc of `count` fit `vw` px (rotation and the gentle arc included), at most `max` */
export function arcWidth(count: number, vw: number, max: number): number {
  const span = 1 + (count - 1) * 1.12 + 0.18;
  return Math.max(96, Math.min(max, Math.floor((vw * 0.92) / span)));
}

/** after a swipe of `dx` px, the card that comes to the middle */
export function cardAfterSwipe(cur: number, count: number, dx: number, w: number): number {
  if (count <= 1) return 0;
  const steps = Math.round(-dx / (w * 0.75));
  return Math.min(count - 1, Math.max(0, cur + steps));
}

/** the dealt-in delay of card k (seconds): one after another, so the count registers */
export const dealDelay = (k: number) => Math.min(k, 7) * 0.09;
