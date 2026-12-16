/**
 * Closed-sphere maths for the trip worlds (client 2026-12-16: the world is a SMALL CLOSED PLANET you can circle).
 * Pure functions, no three.js. The player is never given latitude/longitude (that has a pole singularity); instead the
 * planet is turned under the player: a `Frame` is the player's orientation — three orthonormal vectors in planet space:
 *   P = up (where the player is, a unit vector), T = forward (tangent), B = right (= T × P).
 * Moving forward by an arc `a` rotates the frame about P×T; turning rotates T and B about P. Nothing ever degenerates.
 *
 * Everything the renderer and the engine need is then a point in the PLAYER'S LOCAL FLAT FRAME (azimuthal equidistant):
 * x = right, z = −forward, in world units of arc length, with the player at the origin facing −z; heights are altitudes above the ground.
 * That local frame is exactly what the shared bend shader (bend.ts / lens.ts bendPoint) wraps back onto a sphere of radius R.
 */
export type V3 = [number, number, number];
export type Frame = { P: V3; T: V3; B: V3 };

export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const addScaled = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

/** rotate v about the unit axis by angle (Rodrigues) */
export function rotate(v: V3, axis: V3, angle: number): V3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = cross(axis, v);
  const d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
}

/** a frame standing at `P` looking toward the point `toward` (planet space) */
export function frameAt(P: V3, toward: V3): Frame {
  const p = norm(P);
  let t = addScaled(toward, p, -dot(toward, p));
  if (Math.hypot(...t) < 1e-6) t = Math.abs(p[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  t = norm(addScaled(t, p, -dot(t, p)));
  return { P: p, T: t, B: cross(t, p) };
}

/** keep the frame orthonormal (call every frame: float drift over a long trip) */
export function orthonormalize(f: Frame): Frame {
  const P = norm(f.P);
  const T = norm(addScaled(f.T, P, -dot(f.T, P)));
  return { P, T, B: cross(T, P) };
}

/** turn left by `ang` (rad; right is negative): rotates the heading about the up vector */
export function turnFrame(f: Frame, ang: number): Frame {
  return { P: f.P, T: rotate(f.T, f.P, ang), B: rotate(f.B, f.P, ang) };
}

/** move by arc `a` (radians of the planet) toward azimuth `az` (0 = forward, + = right); the heading is carried along (parallel transport) */
export function advanceFrame(f: Frame, az: number, a: number): Frame {
  if (Math.abs(a) < 1e-12) return f;
  const dir = addScaled([f.T[0] * Math.cos(az), f.T[1] * Math.cos(az), f.T[2] * Math.cos(az)], f.B, Math.sin(az));
  const axis = norm(cross(f.P, dir));
  return orthonormalize({ P: rotate(f.P, axis, a), T: rotate(f.T, axis, a), B: rotate(f.B, axis, a) });
}

/** planet-space direction → the player's local flat frame (x right, z −forward, arc length in world units for a planet of radius R) */
export function toLocal(f: Frame, q: V3, R: number, out: { x: number; z: number; arc: number } = { x: 0, z: 0, arc: 0 }) {
  const c = Math.max(-1, Math.min(1, dot(q, f.P)));
  const a = Math.acos(c);
  out.arc = a * R;
  if (a < 1e-7) {
    out.x = 0;
    out.z = 0;
    return out;
  }
  const u = dot(q, f.T);
  const w = dot(q, f.B);
  const h = Math.hypot(u, w) || 1;
  out.x = (w / h) * a * R;
  out.z = -(u / h) * a * R;
  return out;
}

/** local flat (x right, z −forward) → planet-space direction (inverse of toLocal) */
export function fromLocal(f: Frame, x: number, z: number, R: number): V3 {
  const d = Math.hypot(x, z);
  if (d < 1e-9) return f.P;
  const a = d / R;
  const az = Math.atan2(x, -z);
  const dir = addScaled([f.T[0] * Math.cos(az), f.T[1] * Math.cos(az), f.T[2] * Math.cos(az)], f.B, Math.sin(az));
  return norm(addScaled([f.P[0] * Math.cos(a), f.P[1] * Math.cos(a), f.P[2] * Math.cos(a)], dir, Math.sin(a)));
}

/** angle (rad) between two planet directions */
export const angleBetween = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

/**
 * Cube-sphere grid: 6 faces × N × N cells, a fixed layout (index = (face·N + i)·N + j). A cell's content is a pure function of
 * its index, so a place is always the same place. Cells are nearly equal in area (largest/smallest ≈ 1.3).
 */
const FACE: { n: V3; u: V3; v: V3 }[] = [
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
];
/** a point inside cell (face f, i, j): (s, t) ∈ [0,1]² within the cell → unit direction (the cube point, tan-warped for even cells) */
export function cubeDir(face: number, N: number, i: number, j: number, s: number, t: number): V3 {
  const F = FACE[face];
  const a = Math.tan(((i + s) / N - 0.5) * (Math.PI / 2));
  const b = Math.tan(((j + t) / N - 0.5) * (Math.PI / 2));
  return norm([F.n[0] + F.u[0] * a + F.v[0] * b, F.n[1] + F.u[1] * a + F.v[1] * b, F.n[2] + F.u[2] * a + F.v[2] * b]);
}
export const cellIndex = (face: number, N: number, i: number, j: number) => (face * N + i) * N + j;
export const cellFromIndex = (idx: number, N: number) => {
  const j = idx % N;
  const r = (idx - j) / N;
  const i = r % N;
  return { face: (r - i) / N, i, j };
};
