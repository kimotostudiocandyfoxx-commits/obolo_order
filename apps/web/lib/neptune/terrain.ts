import { ALL_SITES, type Site } from './config';

const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** the dip of one hollow at distance d from its centre: flat floor inside floorR, a cosine wall up to the rim, 0 outside */
export function dipOf(s: Site, d: number): number {
  if (d >= s.R) return 0;
  if (d <= s.floorR) return -s.depth;
  return -s.depth * (1 - sm((d - s.floorR) / (s.R - s.floorR)));
}
/** soft sand ripples, never more than 0.3 high, faded out inside every hollow so floors stay flat */
function ripple(x: number, z: number): number { return 0.15 * Math.sin(x * 0.13 + 0.4) * Math.cos(z * 0.1) + 0.1 * Math.sin((x - z) * 0.21); }
/** the sea-floor height at (x, z) on the flat map (the globe bend is applied on top, by the shared shader) */
export function groundHeight(x: number, z: number): number {
  let h = 0, free = 1;
  for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); h += dipOf(s, d); if (d < s.R) free = Math.min(free, sm((d - s.floorR * 0.6) / (s.R - s.floorR * 0.6))); }
  return h + ripple(x, z) * free;
}
/** the site whose rim contains the point (nearest centre wins), or null */
export function siteAt(x: number, z: number): Site | null {
  let best: Site | null = null, bd = Infinity;
  for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R && d < bd) { best = s; bd = d; } }
  return best;
}
/** how far the globe bend drops a point (matches components/meadow/look.ts bendY): for CPU-placed things (sea-snow, bubbles) so they roll away with the floor */
export const bendDrop = (bend: number, x: number, z: number, fx: number, fz: number): number => -bend * ((x - fx) ** 2 + (z - fz) ** 2);
