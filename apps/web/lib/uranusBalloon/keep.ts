/**
 * Keeping a work met outside is the shared rule of all planets (lib/planet/plaza/card.ts). Only this is Uranus's own: the 3D work that came near can be TURNED with a finger, so a slow drag on it turns it (the count waits) and only a quick flick is the swipe that throws it away.
 */
export const isFlick = (dx: number, dy: number, ms: number): boolean => { const d = Math.hypot(dx, dy); return d > 40 && ms < 280 && d / Math.max(1, ms) > 0.45; };
/** the near work flies to the pouch, or away, for this long (s) */
export const FLY_SEC = 0.55;
