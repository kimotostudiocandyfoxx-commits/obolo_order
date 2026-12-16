/**
 * Mercury's jellyfish, production body (2026-12-16, v3): the ONE painted jelly picture is drawn as horizontal bands
 * (no cut-out tentacle strips, so no seams or ragged tips). Every band is shifted and scaled by pure maths here:
 * the bell pulses (volume kept), the skirt closes the most, the tentacles trail the bell on a small lagging chain
 * (a tip can never drift off: it is the same sheet), a wave runs down them. Pure maths, no DOM (tested).
 */
import { bellScale, rng, sliceScale, squeeze } from './jelly';

export interface BodyDef {
  w: number;
  h: number;
  /** the bell [x, y, w, h] in picture px */
  bell: [number, number, number, number];
  /** where a rider's hips rest (picture px) */
  seat: { x: number; y: number };
}

/** points of the lagging chain the tentacles hang on */
export const CHAIN = 8;

export interface Body {
  seed: number;
  hx: number;
  hy: number;
  /** CSS px per picture px */
  s: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  period: number;
  phase: number;
  tapAt: number;
  k: number;
  sx: number;
  sy: number;
  light: number;
  /** the chain, measured down the body: x / y offsets from the bell (CSS px), and their lag state */
  off: number[];
  stretch: number[];
  w1: number;
  w2: number;
  /** the last bell world position the chain saw (it keeps its own) */
  cx: number[];
  cy: number[];
}

export function makeBody(def: BodyDef, seed: number, hx: number, hy: number, s: number): Body {
  const r = rng(seed);
  return {
    seed, hx, hy, s, x: hx, y: hy, vx: 0, vy: 0, angle: 0,
    period: 2.6 + r() * 1.0, phase: r(), tapAt: -1, k: 0, sx: 1, sy: 1, light: 0.2,
    off: new Array(CHAIN).fill(0), stretch: new Array(CHAIN).fill(0),
    w1: r() * 10, w2: r() * 10,
    cx: new Array(CHAIN).fill(hx), cy: new Array(CHAIN).fill(hy),
  };
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (x: number) => { const c = clamp(x); return c * c * (3 - 2 * c); };

export interface BodyOpts {
  /** reduced motion: the light breathes, nothing moves */
  still?: boolean;
  /** how far it may wander from home (CSS px) */
  roam?: number;
  /** wave strength (1 = default) */
  wave?: number;
  /** a slow bob up and down as a share of the bell's width (swimming in a swell) */
  bob?: number;
}

/** advance one jelly by dt seconds at time t (s) */
export function stepBody(def: BodyDef, b: Body, t: number, dt: number, o: BodyOpts = {}) {
  const d = Math.min(dt, 1 / 20);
  const u = (t / b.period + b.phase) % 1;
  if (o.still) {
    b.k = 0; b.sx = 1; b.sy = 1; b.angle = 0; b.x = b.hx; b.y = b.hy;
    b.light = 0.3 + 0.18 * Math.sin(u * Math.PI * 2);
    b.off.fill(0); b.stretch.fill(0);
    return;
  }
  const kPrev = b.k;
  let k = squeeze(u);
  const tau = b.tapAt >= 0 ? t - b.tapAt : -1;
  if (tau >= 0 && tau < 2) k += 0.5 * Math.exp(-tau / 0.4) * Math.cos(tau * 13);
  b.k = k;
  const bs = bellScale(k);
  b.sx = bs.sx;
  b.sy = bs.sy;
  const U = def.bell[2] * b.s;
  const dk = (k - kPrev) / Math.max(d, 1e-3);
  const thrust = Math.max(0, dk) * 0.3 * U;
  b.vx += Math.sin(b.angle) * thrust * d;
  b.vy -= Math.cos(b.angle) * thrust * d;
  if (tau >= 0 && tau < 0.2) b.vy -= 1.2 * U * d;
  const roam = o.roam ?? 8;
  const wx = b.hx + Math.sin(t * 0.13 + b.w1) * roam + Math.sin(t * 0.07 + b.w2) * roam * 0.5;
  const wy = b.hy + Math.sin(t * 0.11 + b.w2) * roam * 0.35 + Math.sin(t * 1.05 + b.w1) * U * (o.bob ?? 0);
  b.vy += 0.05 * U * d;
  b.vx += (wx - b.x) * 1.6 * d;
  b.vy += (wy - b.y) * 3 * d;
  const drag = Math.exp(-2.4 * d);
  b.vx *= drag;
  b.vy *= drag;
  b.x += b.vx * d;
  b.y += b.vy * d;
  const lean = clamp(b.vx / (0.7 * U + 1e-3), -1, 1) * 0.16 + Math.sin(t * 0.8 + b.w1) * 0.03;
  b.angle += (lean - b.angle) * (1 - Math.exp(-3 * d));
  b.light = clamp(0.18 + 0.12 * Math.sin(t * 0.9 + b.w2) + 0.45 * Math.max(0, k));
  // the chain: each point follows the one above with a growing lag (world space), so the tentacles trail the bell
  const wv = (o.wave ?? 1) * 0.085 * U;
  b.cx[0] = b.x;
  b.cy[0] = b.y;
  for (let i = 1; i < CHAIN; i++) {
    const rate = 1 - Math.exp(-d * (16 - i * 1.5));
    b.cx[i] += (b.cx[i - 1] - b.cx[i]) * rate;
    b.cy[i] += (b.cy[i - 1] - b.cy[i]) * rate;
    const f = i / (CHAIN - 1);
    const wave = Math.sin(t * 2.1 - i * 0.7 + b.w1) * wv * Math.pow(f, 1.2);
    b.off[i] = clamp(b.cx[i] - b.x, -0.45 * U, 0.45 * U) + wave;
    // the tip trails below the bell while it climbs (a bounded stretch, never a gap)
    b.stretch[i] = clamp((b.cy[i] - b.y) / (def.h * b.s), -0.12, 0.2) * f;
  }
  b.off[0] = 0;
  b.stretch[0] = 0;
}

export interface Band {
  /** source rect (picture px) */
  sy: number;
  sh: number;
  /** destination rect (CSS px) */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  /** 0 in the bell .. 1 at the tentacle tips */
  depth: number;
}

/** the bands of a body at its current state, top to bottom; `step` is the band height in picture px */
export function bandsOf(def: BodyDef, b: Body, step = 8, snap = 0): Band[] {
  const [, by, bw, bh] = def.bell;
  const bx = def.bell[0];
  const cxs = bx + bw / 2;
  const cys = by + bh / 2;
  const belly = by + bh;
  const out: Band[] = [];
  const H = def.h;
  const n = Math.ceil(H / step);
  const s = b.s;
  // the top of the picture sits above the bell's centre by (cys) bell-heights
  let y = b.y - cys * s * b.sy;
  const sk = sliceScale(b.sx, 1);
  const ca = Math.tan(b.angle);
  for (let i = 0; i < n; i++) {
    const y0 = i * step;
    const h = Math.min(step, H - y0);
    const mid = y0 + h / 2;
    const inBell = mid < belly;
    const u = clamp((mid - cys) / (H - cys));
    const pos = u * (CHAIN - 1);
    const i0 = Math.floor(pos);
    const i1 = Math.min(CHAIN - 1, i0 + 1);
    const fr = pos - i0;
    const off = b.off[i0] * (1 - fr) + b.off[i1] * fr;
    const str = b.stretch[i0] * (1 - fr) + b.stretch[i1] * fr;
    const f = clamp((mid - by) / bh);
    const ds = smooth((mid - (by + bh * 0.88)) / (H - (by + bh * 0.88)));
    const ws = inBell ? sliceScale(b.sx, f) : 1 + (sk - 1) * (1 - ds);
    const ys = inBell ? b.sy : 1;
    const dh = h * s * ys * (1 + (inBell ? 0 : str));
    const tilt = ca * (y + dh / 2 - b.y) * (1 - clamp(u * 2.2));
    out.push({
      sy: y0, sh: h,
      dx: b.x + off + tilt - cxs * s * ws,
      dy: y,
      dw: def.w * s * ws,
      dh,
      depth: u,
    });
    y += dh;
  }
  if (snap > 0) {
    // band edges on whole device pixels: no half-covered pixel at a seam (a seam would show as a faint line)
    const q = (v: number) => Math.round(v * snap) / snap;
    for (let i = 0; i < out.length; i++) {
      const a = out[i];
      const end = i + 1 < out.length ? q(out[i + 1].dy) : q(a.dy + a.dh);
      a.dy = q(a.dy);
      a.dh = Math.max(1 / snap, end - a.dy);
    }
  }
  // each band is centred on the bell: its left edge is x - (cxs) * s * ws, with the picture's own centre offset
  return out;
}

/** the rider's seat point on the bell (CSS px) */
export function seatOf(def: BodyDef, b: Body) {
  const [, by, bw, bh] = def.bell;
  const bx = def.bell[0];
  const lx = (def.seat.x - (bx + bw / 2)) * b.s * sliceScale(b.sx, 0.1);
  const ly = (def.seat.y - (by + bh / 2)) * b.s * b.sy;
  const ca = Math.cos(b.angle), sa = Math.sin(b.angle);
  return { x: b.x + lx * ca - ly * sa, y: b.y + lx * sa + ly * ca };
}

/** a rider's follow spring: the sprite lags the seat and rocks when the bell jerks, never snaps */
export interface RiderSpring { x: number; y: number; vx: number; vy: number; a: number; va: number }
export function makeSpring(x: number, y: number): RiderSpring { return { x, y, vx: 0, vy: 0, a: 0, va: 0 }; }
export function stepSpring(r: RiderSpring, tx: number, ty: number, U: number, angle: number, t: number, dt: number, still: boolean, w1 = 0) {
  if (still) { r.x = tx; r.y = ty; r.vx = r.vy = r.a = r.va = 0; return; }
  const d = Math.min(dt, 1 / 30);
  const kx = 70, c = 8;
  r.vx += ((tx - r.x) * kx - r.vx * c) * d;
  r.vy += ((ty - r.y) * kx * 1.3 - r.vy * c * 1.1) * d;
  r.x += r.vx * d;
  r.y += r.vy * d;
  // a hop may lift it, a jolt may slide it, but the hips never leave the bell
  const mx = 0.1 * U, up = 0.34 * U, dn = 0.06 * U;
  if (r.x - tx > mx) { r.x = tx + mx; r.vx = Math.min(0, r.vx); } else if (tx - r.x > mx) { r.x = tx - mx; r.vx = Math.max(0, r.vx); }
  if (ty - r.y > up) { r.y = ty - up; r.vy = Math.max(0, r.vy); } else if (r.y - ty > dn) { r.y = ty + dn; r.vy = Math.min(0, r.vy); }
  const lag = (r.x - tx) / Math.max(1, U);
  const want = angle * 0.6 - lag * 1.4 + Math.sin(t * 1.1 + w1) * 0.02;
  r.va += ((want - r.a) * 60 - r.va * 7) * d;
  r.a += r.va * d;
}
