import { useSyncExternalStore } from 'react';

/**
 * The shared 'round / square' view setting of the winged container (client 2026-12-18: works are round by default, because they are only cut out of
 * square pictures; a user may want to see them square). One key for every place that shows a container (the meadow's idle frames and tap card, My Tree's
 * interior, Showtime, ...): read it with `useFrameShape()`, change it with `setFrameShape()`. Stored per viewer in this browser (the later server profile setting
 * can mirror it). Pure helpers are tested in shape.test.ts.
 */
export type FrameShape = 'round' | 'square';
export const FRAME_SHAPE_KEY = 'obolo.frameShape';
const EVENT = 'obolo:frame-shape';

export const frameShapeOf = (stored: string | null | undefined): FrameShape => (stored === 'square' ? 'square' : 'round');

/** the setting as it stands: ?shape= (lab / test override) first, then the page-only fallback (blocked storage), then the stored choice */
export function getFrameShape(): FrameShape {
  const q = fromQuery();
  if (q) return q;
  if (memo) return memo;
  try {
    return frameShapeOf(typeof localStorage === 'undefined' ? null : localStorage.getItem(FRAME_SHAPE_KEY));
  } catch {
    return 'round';
  }
}

export function setFrameShape(s: FrameShape): void {
  try {
    localStorage.setItem(FRAME_SHAPE_KEY, s);
  } catch {
    /* private window: the setting lives for this page only */
    memo = s;
  }
  window.dispatchEvent(new Event(EVENT));
}
let memo: FrameShape | null = null;

const subscribe = (cb: () => void) => {
  // a change made in another tab (the 'storage' event) wins over this page's fallback
  const onStorage = () => {
    memo = null;
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', onStorage);
  };
};
/** ?shape=square|round overrides for a lab / test page */
const fromQuery = (): FrameShape | null => {
  if (typeof window === 'undefined') return null;
  const v = new URLSearchParams(window.location.search).get('shape');
  return v === 'square' || v === 'round' ? v : null;
};

export function useFrameShape(): FrameShape {
  return useSyncExternalStore(subscribe, getFrameShape, () => 'round');
}
