import { LIBRARY, MY_SITE, OSHI_RING_R, OSHI_SITES, PARK, START } from './config';

/**
 * The TRAILS of My Pluto (owner 2027-01-01: the sphere must READ like Jupiter's, whose path runs up and over the hill): a winding start trail to the library door, a spoke from the library glade to each oshi library and a ring trail round the
 * middle. They are painted into the ground by a mask (components/pluto/world.ts) and the lamp posts stand along them; pure polylines + a distance field here (tested), no three.js.
 */
export type Trail = { id: string; pts: readonly (readonly [number, number])[]; w: number };
const wob = (i: number, a: number) => Math.sin(i * 2.3 + a) * 1.6 + Math.sin(i * 0.9 + a * 2) * 0.9;
/** a gently winding polyline from a to b (perpendicular wobble, none at the ends) */
function winding(a: readonly [number, number], b: readonly [number, number], n: number, seed: number, amp = 1): [number, number][] {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L; const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, k = Math.sin(t * Math.PI) * wob(i, seed) * Math.min(1, L / 26) * amp; out.push([a[0] + dx * t + px * k, a[1] + dz * t + pz * k]); }
  return out;
}
/** the round clearing in front of the library door, where the start trail opens out (painted into the ground mask and kept free of props) */
export const CLEARING = { x: 0, z: 5.6, r: 6 } as const;
/** the fence and the lantern posts stand this far outside the trail edge */
export const FENCE_OFF = 0.75;
/** the start trail's sideways sway and its centre line x at a given z */
const START_SWAY = 0;
export function startCenterX(z: number): number { const z0 = START.z + 16, z1 = MY_SITE.cz + LIBRARY.doorStand.z, t = Math.max(0, Math.min(1, (z - z0) / (z1 - z0))); return START.x + START_SWAY * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI); }
/** a gentle single bow from a to b (sine offset, `k` of the length): smooth curves for the spokes (30 points, no zigzag) */
function bow(a: readonly [number, number], b: readonly [number, number], k: number): [number, number][] { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L, out: [number, number][] = []; for (let i = 0; i <= 30; i++) { const t = i / 30, o = Math.sin(t * Math.PI) * L * k; out.push([a[0] + dx * t + px * o, a[1] + dz * t + pz * o]); } return out; }
export const TRAIL_W = { start: 4.6, spoke: 3.8, ring: 3 } as const;
export const RING_TRAIL_R = OSHI_RING_R;
export const TRAILS: readonly Trail[] = (() => {
  const t: Trail[] = [{ id: 'start', pts: (() => { const z0 = START.z + 16, z1 = MY_SITE.cz + LIBRARY.doorStand.z, out: [number, number][] = []; for (let i = 0; i <= 22; i++) { const t = i / 22; out.push([START.x + START_SWAY * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI), z0 + (z1 - z0) * t]); } return out; })(), w: TRAIL_W.start }];
  for (const s of OSHI_SITES) {
    const L = Math.hypot(s.cx, s.cz), ux = s.cx / L, uz = s.cz / L; const a: [number, number] = [ux * 10.5, uz * 10.5], b: [number, number] = [s.cx + PARK.oshi.x + 1.6, s.cz + PARK.oshi.z]; // ends on the snow in front of the house
    t.push({ id: 'spoke-' + s.id, pts: bow(a, b, 0.03 * (s.cx > 0 ? 1 : -1)), w: TRAIL_W.spoke });
  }
  // the ring trail passes in FRONT of every house and is drawn a little toward the straight line between two neighbours, because that is how one rides
  const ring: [number, number][] = [], stop = OSHI_SITES.map((s) => [s.cx + PARK.oshi.x * 0.5, s.cz + PARK.oshi.z + 0.6] as const);
  for (let k = 0; k < stop.length; k++) { const a = stop[k], b = stop[(k + 1) % stop.length], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(mx, mz) || 1; for (let i = 0; i < 12; i++) { const t = i / 12, o = Math.sin(t * Math.PI) * 2; ring.push([a[0] + (b[0] - a[0]) * t + (mx / L) * o, a[1] + (b[1] - a[1]) * t + (mz / L) * o]); } } ring.push(ring[0]);
  t.push({ id: 'ring', pts: ring, w: TRAIL_W.ring });
  return t;
})();
const segDist = (px: number, pz: number, a: readonly [number, number], b: readonly [number, number]): number => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0; return Math.hypot(px - (a[0] + dx * t), pz - (a[1] + dz * t));
};
/** distance from (x, z) to the nearest trail centre line (and which trail) */
export function trailDist(x: number, z: number): { d: number; w: number } {
  let best = { d: Infinity, w: 0 };
  for (const tr of TRAILS) for (let i = 0; i + 1 < tr.pts.length; i++) { const d = segDist(x, z, tr.pts[i], tr.pts[i + 1]); if (d < best.d) best = { d, w: tr.w }; }
  const dc = Math.hypot(x - CLEARING.x, z - CLEARING.z); if (dc < best.d) best = { d: dc, w: CLEARING.r * 2 };
  return best;
}
/** a grid of `trailDist` (2 units a cell), made once: the forest asks it tens of thousands of times */
const GRID = { half: 92, cell: 2, n: 93 }; let grid: Float32Array | null = null;
export function trailNear(x: number, z: number): number {
  if (!grid) { grid = new Float32Array(GRID.n * GRID.n); for (let j = 0; j < GRID.n; j++) for (let i = 0; i < GRID.n; i++) { const t = trailDist(i * GRID.cell - GRID.half, j * GRID.cell - GRID.half); grid[j * GRID.n + i] = t.d - t.w / 2; } }
  const u = Math.max(0, Math.min(GRID.n - 1.001, (x + GRID.half) / GRID.cell)), v = Math.max(0, Math.min(GRID.n - 1.001, (z + GRID.half) / GRID.cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, g = (p: number, q: number) => grid![q * GRID.n + p];
  return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
}
/**
 * How high a tree may be at (x, z) so that it neither stands on a trail nor hides somebody who rides on one. The camera is always south of the rider (`back` behind, `up` above), so what matters is the strip just SOUTH of a trail:
 * low bushes at its edge, higher trees further off. 0 = nothing may stand here. `half` = half the width of the thing per unit of height.
 */
export const SIGHT = { up: 9, back: 12.4, margin: 0.7 } as const;
export function roomFor(x: number, z: number, h: number, half = 0.3): number {
  let top = h; for (let guard = 0; guard < 3; guard++) { if (trailNear(x, z) < top * half + SIGHT.margin) { top = (trailNear(x, z) - SIGHT.margin) / half; } if (top < 1.2) return 0; }
  for (let s = 1; s <= SIGHT.back; s += 1.2) { const line = (s / SIGHT.back) * SIGHT.up; if (line + 0.4 < top && trailNear(x, z - s) < top * half * 0.7) top = Math.max(0, line + 0.4); }
  return top;
}
/** 0 = off the trails, 1 = on a trail's centre; soft edge over the outer 40 % of the half width */
export function trailWeight(x: number, z: number): number { const { d, w } = trailDist(x, z); const h = w / 2; return d >= h ? 0 : Math.min(1, (h - d) / (h * 0.4)); }
/** the short fence round the front of the clearing: FENCE_SPANS spans a side on an arc (radius FENCE_R round the clearing centre, from FENCE_PHI0 degrees off the lane axis, FENCE_DPHI apart), mirrored left / right; each span has the yaw of its tangent so the row follows the edge; a lantern post at both ends of each side */
export const FENCE_R = 7.4, FENCE_PHI0 = 34, FENCE_DPHI = 9, FENCE_SPANS = 4;
export function fenceSide(sd: -1 | 1): { spans: { x: number; z: number; yaw: number }[]; lamps: [number, number][] } {
  const at = (deg: number): [number, number] => { const a = (deg * Math.PI) / 180; return [CLEARING.x + sd * Math.sin(a) * FENCE_R, CLEARING.z + Math.cos(a) * FENCE_R]; };
  const spans = Array.from({ length: FENCE_SPANS }, (_, i) => { const [x, z] = at(FENCE_PHI0 + FENCE_DPHI * (i + 0.5)); const a = ((FENCE_PHI0 + FENCE_DPHI * (i + 0.5)) * Math.PI) / 180; return { x, z, yaw: sd * a * 0.85 }; });
  return { spans, lamps: [at(FENCE_PHI0), at(FENCE_PHI0 + FENCE_DPHI * FENCE_SPANS)] };
}
/** lamp post spots: the four fence ends beside the clearing */
export function lampSpots(): [number, number][] { return [...fenceSide(-1).lamps, ...fenceSide(1).lamps]; }
