import { ALL_SITES, MY_SITE, OSHI_SITES, RING_R, START } from './config';

const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** soft dunes (never more than about 0.4 high), faded flat under every theatre. The SPHERE itself is the shared bend shader (lib/planet/sphereGround.ts), not this height. */
export function groundHeight(x: number, z: number): number {
  let free = 1; for (const s of ALL_SITES) { const d = Math.hypot(x - s.cx, z - s.cz); if (d < s.R + 3) free = Math.min(free, sm((d - s.solid) / (s.R + 3 - s.solid))); }
  return (0.2 * Math.sin(x * 0.13 + 0.7) * Math.cos(z * 0.11) + 0.12 * Math.sin((x + z) * 0.21)) * free;
}
/** the pale paths: a loop round My Theatre, a spoke from it toward every oshi theatre, the ring path that joins them (it runs inside the ring of theatres), a short way from there to the front of each theatre, and the start lane through the south gap to the door. Polylines + widths; painted into the ground by a mask (components/marsplay/world.ts) */
export type Trail = { id: string; pts: readonly (readonly [number, number])[]; w: number };
/** radius of the ring path */
export const RING_PATH = RING_R - 6.6;
export const TRAILS: readonly Trail[] = (() => {
  const loop: [number, number][] = []; for (let i = 0; i <= 48; i++) { const a = (i / 48) * Math.PI * 2, r = 8.4 + Math.sin(a * 3 + 0.5) * 0.35; loop.push([Math.sin(a) * r, 0.9 - Math.cos(a) * r * 1.1]); }
  const ring: [number, number][] = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, r = RING_PATH + Math.sin(a * 8) * 0.35; ring.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  const t: Trail[] = [{ id: 'loop', pts: loop, w: 2.3 }, { id: 'ring', pts: ring, w: 2.6 }, { id: 'start', pts: [[-0.6, 56], [0.6, 46], [-0.4, 37], [START.x, START.z], [0.9, 22], [0.2, 15.5], [1.6, 11], [MY_SITE.stand.x, MY_SITE.stand.z - 0.8]], w: 4 }];
  for (const s of OSHI_SITES) { const u = s.cx / RING_R, v = s.cz / RING_R, side = Math.sign(s.cx), gz = s.cz + s.stand.z, bow = 0.9 * side * Math.sign(s.cz); t.push({ id: 'spoke-' + s.id, pts: [[u * 9, 0.9 + v * 9], [u * 17 - v * bow, v * 17 + u * bow], [u * RING_PATH, v * RING_PATH]], w: 2.4 });
    const from: [number, number] = v > 0.8 ? [side * 0.8, gz + 1.4] : Math.abs(gz) < RING_PATH - 0.5 ? [side * Math.sqrt(RING_PATH ** 2 - gz * gz), gz] : [u * RING_PATH, v * RING_PATH]; t.push({ id: 'way-' + s.id, pts: [from, [(from[0] + s.cx) / 2, (from[1] + gz) / 2 + 0.5], [s.cx, gz]], w: 2.6 }); }
  t.push({ id: 'plaza', pts: [[-2.4, 10.4], [1.4, 10.8], [4.2, 9.6]], w: 5.4 }, { id: 'junction', pts: [[-0.6, RING_PATH], [0.9, RING_PATH]], w: 5.4 });
  return t;
})();
/** a smooth curve through the points (Catmull-Rom, 6 steps per piece) */
const smooth = (p: readonly (readonly [number, number])[]): [number, number][] => { const o: [number, number][] = []; for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, t2 = t * t, t3 = t2 * t; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3)) as [number, number]); } } o.push([p[p.length - 1][0], p[p.length - 1][1]]); return o; };
const CURVES = TRAILS.map((t) => { const pts = t.id === 'loop' || t.id === 'ring' ? t.pts : smooth(t.pts), xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return { w: t.w, pts, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] as const }; });
/** is the path surely farther than `d` away? (its bounding box) */
const beyond = (c: (typeof CURVES)[number], x: number, z: number, d: number): boolean => Math.hypot(Math.max(c.box[0] - x, 0, x - c.box[1]), Math.max(c.box[2] - z, 0, z - c.box[3])) - c.w / 2 > d;
const seg = (px: number, pz: number, a: readonly [number, number], b: readonly [number, number]): number => { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz; const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
/** distance to the nearest path's edge (negative = on the path) */
export function pathDist(x: number, z: number): number { let best = Infinity; for (const t of CURVES) if (!beyond(t, x, z, best)) for (let i = 0; i + 1 < t.pts.length; i++) best = Math.min(best, seg(x, z, t.pts[i], t.pts[i + 1]) - t.w / 2); return best; }
/** the same with soft rounded joints where paths meet (a smooth minimum): what the ground is painted with */
export function pathSoft(x: number, z: number): number { const R = 1.5; let d = 9; for (const t of CURVES) { if (beyond(t, x, z, d + R)) continue; let b = Infinity; for (let i = 0; i + 1 < t.pts.length; i++) b = Math.min(b, seg(x, z, t.pts[i], t.pts[i + 1])); b -= t.w / 2; const h = Math.max(R - Math.abs(d - b), 0) / R; d = Math.min(d, b) - h * h * R * 0.25; } return d; }
