import { MY_SITE } from './config';
import type { PlutoBook } from './types';

/**
 * The plaza of My Pluto: friends' and oshi's books posted within the last 88 hours (they FLY) drift around My Library in the open snow, as book objects. Pure placement, no three.js.
 * Slots sit on two rings round the library (inside the glade rim, outside the library's footprint), slowly orbiting; the newest book takes the nearest free slot. Capped by the tier.
 */
export const AROUND = { rings: [{ r: 8.6, n: 6, h: 8.4, speed: 0.05 }, { r: 10.4, n: 8, h: 12, speed: -0.035 }] as const, bob: 0.35 } as const;
export const aroundCapacity = (): number => AROUND.rings.reduce((a, r) => a + r.n, 0);
export type Floating = { book: PlutoBook; x: number; y: number; z: number; yaw: number };
/** positions at time t for up to `cap` books (newest first = inner ring first); `reduced` = no orbit, no bob */
export function placeAround(books: readonly PlutoBook[], t: number, cap: number, reduced = false): Floating[] {
  const out: Floating[] = []; let i = 0;
  for (const ring of AROUND.rings) for (let k = 0; k < ring.n && i < Math.min(cap, books.length); k++, i++) {
    const a = (k / ring.n) * Math.PI * 2 + (reduced ? 0 : t * ring.speed) + (ring === AROUND.rings[1] ? 0.4 : 0);
    out.push({ book: books[i], x: MY_SITE.cx + Math.sin(a) * ring.r, z: MY_SITE.cz + Math.cos(a) * ring.r, y: ring.h + (reduced ? 0 : Math.sin(t * 0.9 + i) * AROUND.bob), yaw: a + Math.PI / 2 });
  }
  return out;
}
