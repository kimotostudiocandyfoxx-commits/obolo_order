import { ALL_SITES, MY_SITE, OSHI_SITES, START } from './config';

const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** soft dunes (never more than about 0.4 high), faded flat under every theatre. The SPHERE itself is the shared bend shader (lib/planet/sphereGround.ts), not this height. */
export function groundHeight(x: number, z: number): number {
  let free = 1; for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R + 3) free = Math.min(free, sm((d - s.solid) / (s.R + 3 - s.solid))); }
  return (0.2 * Math.sin(x * 0.13 + 0.7) * Math.cos(z * 0.11) + 0.12 * Math.sin((x + z) * 0.21)) * free;
}
/** the pale paths of the goal paintings: a loop round My Theatre, a spoke to the front of every oshi theatre, the start lane to the door. Polylines + widths; painted into the ground by a mask (components/marsplay/world.ts) */
export type Trail = { id: string; pts: readonly (readonly [number, number])[]; w: number };
export const TRAILS: readonly Trail[] = (() => {
  const loop: [number, number][] = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, r = 8.4 + Math.sin(a * 3 + 0.5) * 0.35; loop.push([Math.sin(a) * r, 0.9 - Math.cos(a) * r * 1.1]); }
  const t: Trail[] = [{ id: 'loop', pts: loop, w: 2.3 }, { id: 'start', pts: [[-0.6, 50], [0.5, 38], [-0.4, 30], [START.x, START.z], [0.9, 15.5], [1.6, 11], [MY_SITE.stand.x, MY_SITE.stand.z - 0.8]], w: 4 }];
  for (const s of OSHI_SITES) { const gx = s.cx, gz = s.cz + s.stand.z; const south = s.cz > 14; const from: [number, number] = south ? [0.6, 20] : s.cz < -12 ? [Math.sign(s.cx) * 3.4, -7.6] : [Math.sign(s.cx) * 7.6, s.cz > 0 ? 5.6 : 0]; const m: [number, number] = [(from[0] + gx) / 2 + (south ? 0 : Math.sign(s.cx) * 0.8), (from[1] + gz) / 2 + 0.7]; t.push({ id: 'spoke-' + s.id, pts: [from, m, [gx, gz]], w: 2.4 }); }
  return t;
})();
const seg = (px: number, pz: number, a: readonly [number, number], b: readonly [number, number]): number => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
/** distance to the nearest path's edge (negative = on the path) */
export function pathDist(x: number, z: number): number { let best = Infinity; for (const t of TRAILS) for (let i = 0; i + 1 < t.pts.length; i++) best = Math.min(best, seg(x, z, t.pts[i], t.pts[i + 1]) - t.w / 2); return best; }
