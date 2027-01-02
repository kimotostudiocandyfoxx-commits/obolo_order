import { LIBRARY, MY_SITE, NOOK, OSHI_SITES, START } from './config';

/**
 * The TRAILS of My Pluto (owner 2027-01-01: the sphere must READ like Jupiter's, whose path runs up and over the hill): a winding start trail to the library door, a spoke from the library glade to each oshi library and a ring trail round the
 * middle. They are painted into the ground by a mask (components/pluto/world.ts) and the lamp posts stand along them; pure polylines + a distance field here (tested), no three.js.
 */
export type Trail = { id: string; pts: readonly (readonly [number, number])[]; w: number };
const wob = (i: number, a: number) => Math.sin(i * 2.3 + a) * 1.6 + Math.sin(i * 0.9 + a * 2) * 0.9;
/** a gently winding polyline from a to b (perpendicular wobble, none at the ends) */
function winding(a: readonly [number, number], b: readonly [number, number], n: number, seed: number): [number, number][] {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L; const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const t = i / n, k = Math.sin(t * Math.PI) * wob(i, seed); out.push([a[0] + dx * t + px * k, a[1] + dz * t + pz * k]); }
  return out;
}
export const TRAIL_W = { start: 6.5, spoke: 3.8, ring: 3 } as const;
export const RING_TRAIL_R = 26;
export const TRAILS: readonly Trail[] = (() => {
  const t: Trail[] = [{ id: 'start', pts: winding([START.x, START.z], [MY_SITE.cx + LIBRARY.doorStand.x, MY_SITE.cz + LIBRARY.doorStand.z], 10, 0.6), w: TRAIL_W.start }];
  for (const s of OSHI_SITES) {
    const L = Math.hypot(s.cx, s.cz), ux = s.cx / L, uz = s.cz / L; const a: [number, number] = [ux * 20, uz * 20], b: [number, number] = [s.cx + NOOK.bench.x - ux * 1.5, s.cz + NOOK.bench.z - uz * 1.5];
    t.push({ id: 'spoke-' + s.id, pts: winding(a, b, 8, s.cx * 0.13), w: TRAIL_W.spoke });
  }
  const ring: [number, number][] = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, r = RING_TRAIL_R + Math.sin(a * 3 + 0.5) * 1.2; ring.push([Math.sin(a) * r, -Math.cos(a) * r]); }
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
  return best;
}
/** 0 = off the trails, 1 = on a trail's centre; soft edge over the outer 40 % of the half width */
export function trailWeight(x: number, z: number): number { const { d, w } = trailDist(x, z); const h = w / 2; return d >= h ? 0 : Math.min(1, (h - d) / (h * 0.4)); }
/** lamp post spots: every `gap` units along the start trail (both sides) and along the ring trail */
export function lampSpots(gap = 9): [number, number][] {
  const out: [number, number][] = [];
  for (const id of ['start', 'ring']) {
    const tr = TRAILS.find((q) => q.id === id)!; let next = gap * 0.5, run = 0;
    for (let i = 0; i + 1 < tr.pts.length; i++) {
      const a = tr.pts[i], b = tr.pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
      while (next <= run + L) { const t = (next - run) / L, side = (out.length % 2 ? 1 : -1) * (tr.w / 2 + 0.9); out.push([a[0] + (b[0] - a[0]) * t + nx * side, a[1] + (b[1] - a[1]) * t + nz * side]); next += gap; }
      run += L;
    }
  }
  return out.filter(([x, z]) => trailDist(x, z).d > 1.3);
}
