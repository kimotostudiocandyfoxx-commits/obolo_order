/**
 * Client 2026-12-07 (idea 5): a light tap of the phone on the moments that should be felt — a cheer, a warp landing, a
 * kororin's bounce. Only on touch phones that can (navigator.vibrate: Android Chrome; iPhone Safari has none and stays
 * silent), never when the viewer asked for less motion, never more often than every 60 ms.
 */
export type Buzz = 'cheer' | 'land' | 'bounce' | 'tap';

export const BUZZ: Record<Buzz, number | number[]> = {
  cheer: [12, 40, 12],
  land: 22,
  bounce: 8,
  tap: 6,
};

let last = 0;

/** whether this device and viewer get haptics (exported for the tests) */
export function canBuzz(w: { navigator?: Navigator; matchMedia?: (q: string) => { matches: boolean } } | undefined = typeof window === 'undefined' ? undefined : window): boolean {
  if (!w?.navigator || typeof w.navigator.vibrate !== 'function') return false;
  const mm = (q: string) => !!w.matchMedia?.(q).matches;
  if (mm('(prefers-reduced-motion: reduce)')) return false;
  return mm('(pointer: coarse)');
}

export function buzz(kind: Buzz, now = Date.now()): boolean {
  if (!canBuzz()) return false;
  if (now - last < 60) return false;
  last = now;
  try {
    return navigator.vibrate(BUZZ[kind]);
  } catch {
    return false;
  }
}
