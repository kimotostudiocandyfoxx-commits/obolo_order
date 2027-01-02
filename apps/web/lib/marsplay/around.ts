import type { MarsFilm } from './types';

/** friends' and oshi's films of the last 88 hours float round My Theatre on two slow rings (above the heads, outside the tent). Pure placement; the newest film takes the inner ring */
export const AROUND = { rings: [{ r: 7.5, n: 6, h: 10.4, speed: 0.045 }, { r: 12, n: 8, h: 12.2, speed: -0.03 }], bob: 0.3 } as const;
export const aroundCapacity = (): number => AROUND.rings.reduce((a, r) => a + r.n, 0);
export type Floating = { film: MarsFilm; x: number; y: number; z: number; tilt: number };
export function placeAround(films: readonly MarsFilm[], t: number, cap: number, reduced = false): Floating[] {
  const out: Floating[] = []; let i = 0;
  AROUND.rings.forEach((ring, ri) => { for (let k = 0; k < ring.n && i < Math.min(cap, films.length); k++, i++) { const a = (k / ring.n) * Math.PI * 2 + (reduced ? 0 : t * ring.speed) + ri * 0.4 + 0.35; out.push({ film: films[i], x: Math.sin(a) * ring.r, z: Math.cos(a) * ring.r, y: ring.h + (reduced ? 0 : Math.sin(t * 0.9 + i * 1.7) * AROUND.bob), tilt: Math.sin(i * 2.1) * 0.14 + (reduced ? 0 : Math.sin(t * 0.6 + i) * 0.05) }); } });
  return out;
}
