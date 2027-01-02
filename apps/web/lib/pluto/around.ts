import { MY_SITE } from './config';
import type { PlutoBook } from './types';

/**
 * The books of the last 88 hours (they FLY). Pure placement, no three.js.
 * Round My Library: fixed spots in front and at both sides, the newest in the lowest row; each bobs and sways on its own spot (behind the building nobody could see or reach them). Beside an oshi library: three, over the back of its roof, never in front of the door.
 */
const A = Math.PI / 180;
export const AROUND = { rows: [{ r: 9, h: 5.4, deg: [26, -29, 78, -82] }, { r: 10.4, h: 9, deg: [56, -52, 104, -100] }, { r: 11.4, h: 12.6, deg: [38, -42, 76, -72] }] as const, bob: 0.35, sway: 0.06 } as const;
export const aroundCapacity = (): number => AROUND.rows.reduce((a, r) => a + r.deg.length, 0);
export type Floating = { book: PlutoBook; x: number; y: number; z: number; yaw: number; scale?: number };
/** positions at time t for up to `cap` books (newest first); `reduced` = they stand still */
export function placeAround(books: readonly PlutoBook[], t: number, cap: number, reduced = false): Floating[] {
  const out: Floating[] = []; let i = 0;
  for (const row of AROUND.rows) for (const d of row.deg) { if (i >= Math.min(cap, books.length)) return out; const a = d * A + (reduced ? 0 : Math.sin(t * 0.35 + i * 1.7) * AROUND.sway); out.push({ book: books[i], x: MY_SITE.cx + Math.sin(a) * row.r, z: MY_SITE.cz + Math.cos(a) * row.r, y: row.h + (i % 3) * 0.5 + (reduced ? 0 : Math.sin(t * 0.9 + i) * AROUND.bob), yaw: a }); i++; }
  return out;
}
export function placeBeside(site: { cx: number; cz: number }, books: readonly PlutoBook[], t: number, cap = 3, reduced = false): Floating[] {
  const n = Math.min(cap, books.length), out: Floating[] = [];
  for (let k = 0; k < n; k++) { const q = n > 1 ? k / (n - 1) - 0.5 : 0; out.push({ book: books[k], x: site.cx + q * 6.6 + (reduced ? 0 : Math.sin(t * 0.5 + k * 2) * 0.15), z: site.cz - 1.6 + Math.abs(q) * 2.4, y: 6.9 - Math.abs(q) * 3 + (reduced ? 0 : Math.sin(t * 0.9 + k) * 0.25), yaw: q, scale: 0.72 }); }
  return out;
}
/** where the rider stops for a floating book: on the snow in front of it, outside the building */
export function meetSpot(f: { x: number; z: number }, house: { cx: number; cz: number } | null): { x: number; z: number } {
  if (house) return { x: house.cx + Math.max(-2.7, Math.min(3, f.x - house.cx)), z: house.cz + 5 };
  const a = Math.atan2(f.x - MY_SITE.cx, f.z - MY_SITE.cz), r = Math.hypot(f.x, f.z) + 1.6; return { x: MY_SITE.cx + Math.sin(a) * r, z: MY_SITE.cz + Math.cos(a) * r + 1.4 };
}
