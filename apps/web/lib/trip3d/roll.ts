/**
 * Rolling on the ground (client 2026-12-16, Saturn's kororin race): the second kind of motion for the shared trip engine.
 * Flight (Jupiter) keeps a heading and a height; rolling keeps a VELOCITY (momentum), follows a gentle terrain, and may
 * leave the ground over a crest or a mound. A skin switches it on with `motion.roll` (see ./engine.ts `step`); everything
 * else (the chunk world, tap-dash, Bluena, combo, finale, population) is shared and unchanged.
 *
 * Pure maths only (no three.js): the terrain is a few analytic waves, so the GPU (ground vertex shader) can evaluate the
 * very same function — `TERRAIN_GLSL` is generated from the same table, keep them together.
 */
import { hash32 } from './world';

export type RollCfg = {
  /** the ball's radius (world units) */
  r: number;
  /** acceleration toward the finger (units/s²) while on the ground */
  accel: number;
  /** rolling drag (1/s); it is stronger when the finger is off */
  drag: number;
  /** how strongly slopes pull (downhill acceleration per unit of slope) */
  slope: number;
  gravity: number;
  /** a speed boost ring multiplies the top speed for this long */
  boostMul: number;
  boostTime: number;
  /** a tap-dash is a leap this high (units) */
  hop: number;
  /** the finale gate: art card index, its height, and how close counts as arriving */
  /** the member's own monument at the planet's centre (Saturn: マイレコード): art card index and height; the compass always points to it */
  homeCard: number;
  homeScale: number;
  gateCard: number;
  gateScale: number;
  arrive: number;
  /** how many boost rings and mounds per cell (probabilities) */
  ringP: number;
  moundP: number;
};

export type RollState = {
  vx: number;
  vz: number;
  /** the camera's heading: it follows the direction of travel slowly, and the finger's "up" is relative to it */
  camYaw: number;
  /** seconds of boost left */
  boost: number;
  air: boolean;
  /** the last landing: when (trip time) and how hard (0..1), for the squash and the dust */
  landAt: number;
  landK: number;
  /** boost rings already passed through (ids) and how many */
  ringsHit: Set<number>;
  rings: number;
  /** the last time a ring was hit, and which (for the burst) */
  ringAt: number;
  ringPos: { x: number; y: number; z: number };
  /** bumps into rocks (for a soft sound/shake) */
  bumpAt: number;
};

export const newRollState = (): RollState => ({ vx: 0, vz: 0, camYaw: 0, boost: 0, air: false, landAt: -9, landK: 0, ringsHit: new Set(), rings: 0, ringAt: -9, ringPos: { x: 0, y: 0, z: 0 }, bumpAt: -9 });

// ------------------------------------------------------------------------------------------------ terrain
/** amplitude, x frequency, z frequency, phase — a few smooth waves: long gentle swells with a little ripple on top */
export const WAVES: [number, number, number, number][] = [
  [2.4, 0.04, 0.027, 0.6],
  [1.8, -0.031, 0.046, 2.1],
  [0.7, 0.093, -0.071, 4.0],
  [0.3, 0.17, 0.21, 1.3],
];

/** the ground's height from the waves alone (absolute x, z) */
export function terrainH(x: number, z: number): number {
  let h = 0;
  for (const [a, fx, fz, p] of WAVES) h += a * Math.sin(fx * x + fz * z + p);
  return h;
}

/** the same function for the GPU (absolute x, z in `xz`) */
export const TERRAIN_GLSL = /* glsl */ `
float terrainH(vec2 xz) {
  float h = 0.0;
${WAVES.map(([a, fx, fz, p]) => `  h += ${a.toFixed(3)} * sin(${fx.toFixed(4)} * xz.x + ${fz.toFixed(4)} * xz.y + ${p.toFixed(3)});`).join('\n')}
  return h;
}
float moundH(vec2 xz, vec4 m) {
  float u = length(xz - m.xy) / m.z;
  float k = max(0.0, 1.0 - u * u);
  return m.w * k * k;
}
`;

export type Mound = { x: number; z: number; r: number; h: number };
export type RingPad = { id: number; x: number; z: number };

const unit = (h: number) => (h >>> 0) / 4294967296;

/** the mounds (smooth little hills you can jump off) and the boost rings of one cell — pure functions of (seed, cx, cz) */
export function cellFeatures(seed: number, cell: number, cx: number, cz: number, cfg: RollCfg, mounds: Mound[], rings: RingPad[]) {
  const h = (n: number) => unit(hash32(seed + 91, cx * 7 + n, cz * 13 + n * 3));
  if (h(1) < cfg.moundP) {
    const n = 1 + (h(2) < 0.3 ? 1 : 0);
    for (let k = 0; k < n; k++) mounds.push({ x: (cx + 0.15 + h(3 + k * 4) * 0.7) * cell, z: (cz + 0.15 + h(4 + k * 4) * 0.7) * cell, r: 6 + h(5 + k * 4) * 4, h: 2.2 + h(6 + k * 4) * 1.4 });
  }
  if (h(20) < cfg.ringP) {
    const n = h(21) < 0.35 ? 3 : 1;
    const x0 = (cx + 0.2 + h(22) * 0.6) * cell;
    const z0 = (cz + 0.2 + h(23) * 0.6) * cell;
    const a = h(24) * 6.283;
    // a short line of rings (a boost lane) or a single one
    for (let k = 0; k < n; k++) rings.push({ id: hash32(seed + 3, cx * 31 + k, cz * 17 + 5), x: x0 + Math.cos(a) * k * 9, z: z0 + Math.sin(a) * k * 9 });
  }
}

const _m: Mound[] = [];
const _r: RingPad[] = [];

/** the ground's height with the mounds of the cells around (x, z) */
export function groundH(seed: number, cell: number, cfg: RollCfg, x: number, z: number): number {
  let h = terrainH(x, z);
  const cx = Math.floor(x / cell);
  const cz = Math.floor(z / cell);
  _m.length = 0;
  _r.length = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) cellFeatures(seed, cell, cx + dx, cz + dz, cfg, _m, _r);
  for (const m of _m) {
    const u = Math.hypot(x - m.x, z - m.z) / m.r;
    if (u < 1) h += m.h * (1 - u * u) * (1 - u * u);
  }
  return h;
}

/** the boost rings near (x, z): the cell's own and its neighbours' */
export function ringsNear(seed: number, cell: number, cfg: RollCfg, x: number, z: number, out: RingPad[] = []): RingPad[] {
  out.length = 0;
  const cx = Math.floor(x / cell);
  const cz = Math.floor(z / cell);
  _m.length = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) cellFeatures(seed, cell, cx + dx, cz + dz, cfg, _m, out);
  return out;
}

/** a ring's centre height above the ground */
export const RING_LIFT = 2.1;
/** how close (horizontally, and in height) the ball must pass to a ring's centre to go through it */
export const RING_HIT = 3.3;

/** the direction on the ground a finger asks for: the finger's up is the camera's forward (dx right +, dy up +) */
export function wantDir(camYaw: number, dx: number, dy: number): { x: number; z: number; k: number } {
  const fx = -Math.sin(camYaw);
  const fz = -Math.cos(camYaw);
  const rx = Math.cos(camYaw);
  const rz = -Math.sin(camYaw);
  const x = fx * dy + rx * dx;
  const z = fz * dy + rz * dx;
  const len = Math.hypot(x, z);
  const k = Math.min(1, Math.hypot(dx, dy));
  return len < 1e-4 ? { x: 0, z: 0, k: 0 } : { x: x / len, z: z / len, k };
}
