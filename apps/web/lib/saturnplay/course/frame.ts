// Position / tangent / normal on a course at (s, d) and the nearest-s search (SATURN-EXPLORE-DESIGN 4.5). Pure. s wraps mod length; d is the lateral offset, positive to the RIGHT of travel.
import { COURSE, type Course } from './generate';

export const wrapS = (c: Pick<Course, 'length'>, s: number) => { const L = c.length; s %= L; return s < 0 ? s + L : s; };
/** signed shortest arc from `from` to `to` along the loop (to - from, in (-L/2, L/2]) */
export const dS = (c: Pick<Course, 'length'>, from: number, to: number) => { const L = c.length; let d = (to - from) % L; if (d > L / 2) d -= L; if (d <= -L / 2) d += L; return d; };

export type Sample = { x: number; z: number; /** tangent heading (forward = (sin h, cos h)) */ h: number; /** signed curvature, > 0 = left */ k: number; y: number };
/** the centre-line sample at s (linear between the 1 u samples; the heading is interpolated on the unwrapped angle) */
export function sampleAt(c: Course, s: number): Sample {
  const t = wrapS(c, s) / c.ds, i = Math.floor(t) % c.n, j = (i + 1) % c.n, w = t - Math.floor(t);
  const h0 = c.h[i], h1 = j === 0 ? h0 + wrapNear(c.h[0] - h0) : c.h[j]; // over the seam the unwrapped heading continues by the short way
  return { x: c.x[i] + (c.x[j] - c.x[i]) * w, z: c.z[i] + (c.z[j] - c.z[i]) * w, h: h0 + (h1 - h0) * w, k: c.k[i] + (c.k[j] - c.k[i]) * w, y: c.y[i] + (c.y[j] - c.y[i]) * w };
}
const wrapNear = (a: number) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };

/** the world point at (s, d): d to the right of the centre line */
export function posAt(c: Course, s: number, d = 0): { x: number; y: number; z: number; h: number; k: number } {
  const p = sampleAt(c, s); return { x: p.x - Math.cos(p.h) * d, y: p.y, z: p.z + Math.sin(p.h) * d, h: p.h, k: p.k };
}
/** unit tangent (forward) and the right-hand normal at s */
export const tangentAt = (c: Course, s: number) => { const h = sampleAt(c, s).h; return { x: Math.sin(h), z: Math.cos(h) }; };
export const normalAt = (c: Course, s: number) => { const h = sampleAt(c, s).h; return { x: -Math.cos(h), z: Math.sin(h) }; };

/** the s of the centre-line sample nearest to (x, z), searched near `hint` first (window in u), else the whole loop */
export function nearestS(c: Course, x: number, z: number, hint?: number, window = 40): { s: number; dist: number; d: number } {
  let best = Infinity, bi = 0; const n = c.n;
  const test = (i: number) => { const dd = (c.x[i] - x) ** 2 + (c.z[i] - z) ** 2; if (dd < best) { best = dd; bi = i; } };
  if (hint !== undefined) { const m = Math.ceil(window / c.ds), h0 = Math.round(wrapS(c, hint) / c.ds); for (let q = -m; q <= m; q++) test((h0 + q + n * 4) % n); } else for (let i = 0; i < n; i++) test(i);
  // refine on the segment bi -> bi+1 and bi-1 -> bi
  let bs = bi * c.ds, bd = Math.sqrt(best);
  for (const o of [-1, 0]) { const i = (bi + o + n) % n, j = (i + 1) % n; const ax = c.x[i], az = c.z[i], bx = c.x[j], bz = c.z[j]; const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1; const w = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)); const dd = Math.hypot(ax + vx * w - x, az + vz * w - z); if (dd < bd) { bd = dd; bs = i * c.ds + w * c.ds; } }
  const p = sampleAt(c, bs); const side = (x - p.x) * -Math.cos(p.h) + (z - p.z) * Math.sin(p.h);
  return { s: wrapS(c, bs), dist: bd, d: side };
}

/** optional gentle hills (closed by construction); the slope stays under ~6 degrees. amp 0 = flat (the default). */
export function elevationAt(c: Course, s: number, amp: number): number {
  if (!amp) return 0; const u = (wrapS(c, s) / c.length) * Math.PI * 2, p1 = ((c.seed >>> 3) % 628) / 100, p2 = ((c.seed >>> 11) % 628) / 100;
  return Math.min(3, amp) * (0.7 * Math.sin(u + p1) + 0.3 * Math.sin(2 * u + p2));
}
/** the visual cross-section tilt of the road on a bend (rad), at most 5 degrees: roll = clamp(0.8 * k * v^2 / g) */
export const bankAt = (k: number, v: number) => Math.max(-0.0873, Math.min(0.0873, 0.8 * k * v * v / 9.8));
/** the lane offset (right-positive) of a lane -1 | 0 | 1 */
export const laneOffset = (u: number) => u * COURSE.laneW;
