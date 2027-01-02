import { ALL_SITES, type Site } from './config';

/** smoothstep */
const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** the dip of one glade at distance d from its centre: flat floor inside floorR, a cosine wall up to the rim, 0 outside */
export function dipOf(s: Site, d: number): number {
  if (d >= s.R) return 0;
  if (d <= s.floorR) return -s.depth;
  return -s.depth * (1 - sm((d - s.floorR) / (s.R - s.floorR)));
}
/** soft snow drifts: two slow sines, never more than 0.35 high, faded out inside every glade so floors stay flat */
function drift(x: number, z: number): number { return 0.18 * Math.sin(x * 0.11 + 0.7) * Math.cos(z * 0.09) + 0.12 * Math.sin((x + z) * 0.23); }
/** terraces under the oshi libraries (the sphere drops far ground below the horizon, so instead of flattening it the oshi places are LIFTED: the two beside the library by 2.6, the two behind it by 4.4) and a slope rising behind the library up to the mountains */
export function liftOf(x: number, z: number): number {
  let h = 0;
  for (const s of ALL_SITES) { if (s.kind !== 'oshi') continue; const top = Math.hypot(s.cx, s.cz) < 14 ? 2.6 : Math.hypot(s.cx, s.cz) < 22 ? 4.4 : 0; if (!top) continue; const d = Math.hypot(x - s.cx, z - s.cz); h += top * (1 - sm((d - 3.2) / 7.5)); }
  const r = Math.hypot(x, z); h += Math.min(9, 0.3 * Math.max(0, r - 15)) * sm((6 - z) / 10);
  return h;
}
/** the ground height at (x, z): drifts plus the 9 glades' dips plus the terraces and the back slope */
export function groundHeight(x: number, z: number): number {
  let h = liftOf(x, z), free = 1;
  for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); h += dipOf(s, d); if (d < s.R) free = Math.min(free, sm((d - s.floorR * 0.6) / (s.R - s.floorR * 0.6))); }
  return h + drift(x, z) * free;
}
/** the slope (dx, dz of the height) by central difference, for leaning the sled */
export function groundSlope(x: number, z: number): { sx: number; sz: number } { const e = 0.4; return { sx: (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e), sz: (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e) }; }
/** the site whose rim contains the point (nearest centre wins), or null */
export function siteAt(x: number, z: number): Site | null {
  let best: Site | null = null, bd = Infinity;
  for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R && d < bd) { best = s; bd = d; } }
  return best;
}
