/**
 * Client 2026-12-16: the kororin moves like a slime — "ポヨン", satisfying to watch. The old hop (AcHomeScene's
 * `ac-idle-hop`, a 2.6 s keyframe loop of plain scales) read slow and stiff.
 *
 * One kororin = a few damped springs stepped at a fixed rate, and a small grid over its whole picture bent by them
 * (no part is cut out, so any painted kororin works):
 *  - `s`  squash/stretch of the height (the width answers so the volume stays: wide when low, thin when tall)
 *  - `l`  lean (the top slides sideways over the base) — pokes, drags, the landing's wobble
 *  - `r`  roll (a slight tilt about the base)
 *  - `ts`, `tl` the top's own slower springs: the hood, the ears and the ornament follow late and overshoot (overlap)
 * A hop: a squat first (anticipation), a launch that stretches, a stretch that follows the speed in the air, a big
 * squash on the landing whose spring rings 2–3 times, sometimes a small second bounce.
 * Everything is seeded per kororin, so a crowd never moves together. Pure (no DOM): the renderer is slimeGl.ts.
 */

export const SLIME_HZ = 120;
const DT = 1 / SLIME_HZ;

/** the grid over the picture: columns × rows of cells */
export const GRID_X = 6;
export const GRID_Y = 8;
export const GRID_VERTS = (GRID_X + 1) * (GRID_Y + 1);

export interface SlimeTune {
  /** the body spring: wobbles a second, and how fast they die (0.2 ≈ three clear wobbles) */
  hz: number;
  damp: number;
  /** the top's spring (hood, ears): slower and looser */
  topHz: number;
  topDamp: number;
  /** gravity and the hop's height, in body heights (a second², and the apex) */
  gravity: number;
  hop: number;
  /** seconds between idle hops (min, max) */
  rest: [number, number];
}
export const SLIME: SlimeTune = { hz: 3.4, damp: 0.2, topHz: 2.3, topDamp: 0.16, gravity: 9.5, hop: 0.42, rest: [0.45, 1.7] };

export function rand(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a ^= a << 13;
    a >>>= 0;
    a ^= a >>> 17;
    a ^= a << 5;
    a >>>= 0;
    return a / 4294967296;
  };
}

export interface Slime {
  seed: number;
  rnd: () => number;
  t: number;
  /** height above the ground and its speed (body heights) */
  y: number;
  vy: number;
  /** sideways drift of a hop (body widths) and its speed; it comes home between hops */
  x: number;
  vx: number;
  s: number;
  vs: number;
  l: number;
  vl: number;
  r: number;
  vr: number;
  ts: number;
  vts: number;
  tl: number;
  vtl: number;
  /** the hop: 'rest' waiting, 'squat' the anticipation, 'air', 'land' the first rings after the landing */
  phase: 'rest' | 'squat' | 'air' | 'land';
  /** seconds left in the phase (rest, squat) */
  left: number;
  /** this hop's strength (1 = SLIME.hop), and whether a small second bounce follows */
  power: number;
  bounce: boolean;
  /** a finger holding it: the pull in body sizes (x right, y up), null when free */
  drag: [number, number] | null;
  /** the last landing's time and strength (the renderer's splat / the happy face) */
  landedAt: number;
  landed: number;
  pokedAt: number;
  /** seconds to the next little shiver while resting */
  jig: number;
}

export function makeSlime(seed: number): Slime {
  const rnd = rand(seed + 11);
  return {
    seed, rnd, t: 0, y: 0, vy: 0, x: 0, vx: 0, s: 0, vs: 0, l: 0, vl: 0, r: 0, vr: 0, ts: 0, vts: 0, tl: 0, vtl: 0,
    phase: 'rest', left: 0.2 + rnd() * SLIME.rest[1], power: 1, bounce: false, drag: null, landedAt: -9, landed: 0, pokedAt: -9, jig: rnd(),
  };
}

/** one semi-implicit spring step toward `target`: returns [value, speed] */
function spring(x: number, v: number, target: number, hz: number, damp: number, dt: number): [number, number] {
  const w = 2 * Math.PI * hz;
  const a = -w * w * (x - target) - 2 * damp * w * v;
  const v2 = v + a * dt;
  return [x + v2 * dt, v2];
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

function launch(k: Slime, tune: SlimeTune) {
  const h = tune.hop * k.power;
  k.vy = Math.sqrt(2 * tune.gravity * h);
  k.y = 0.0001;
  k.phase = 'air';
  // the launch throws the body tall, and a little sideways (it comes back with the next hops)
  k.vs += 3.2 * k.power;
  k.vx = (k.rnd() - 0.5) * 0.5 - k.x * 0.9;
  k.vr += -k.vx * 2.2;
}

/** a tap: a bouncy poke. `ux` where on the body (−1 left … 1 right), `uy` (0 feet … 1 top) */
export function poke(k: Slime, ux: number, uy: number) {
  k.pokedAt = k.t;
  if (k.phase === 'air') {
    k.vl += -ux * 5;
    k.vr += ux * 3;
    return;
  }
  // from above it is pressed down, from the side pushed away; then it jumps for joy
  k.vs -= 3.2 + uy * 2.4;
  k.vl += -ux * 6.5;
  k.vtl += -ux * 3;
  k.phase = 'squat';
  k.left = 0.13;
  k.power = 1.25;
  k.bounce = true;
}

/** a finger takes it (the pull in body sizes) / lets it go: it snaps back and rings */
export function hold(k: Slime, pull: [number, number] | null) {
  if (!pull && k.drag) {
    // the release: the stored stretch becomes speed (the snap)
    k.vs += -k.s * 6;
    k.vl += -k.l * 7;
    k.phase = 'rest';
    k.left = 0.6 + k.rnd() * 0.6;
  }
  k.drag = pull ? [clamp(pull[0], -0.9, 0.9), clamp(pull[1], -0.45, 0.8)] : null;
}

/** advance by `dt` seconds (fixed inner steps) */
export function stepSlime(k: Slime, dt: number, tune: SlimeTune = SLIME) {
  let n = Math.min(24, Math.max(1, Math.round(dt * SLIME_HZ)));
  while (n-- > 0) {
    k.t += DT;
    // what the body wants to be right now
    let sT = Math.sin(k.t * 2 * Math.PI * 0.55 + k.seed) * 0.022; // breathing
    let lT = Math.sin(k.t * 2 * Math.PI * 0.31 + k.seed * 1.7) * 0.012;
    let hz = tune.hz;
    let damp = tune.damp;
    if (k.drag) {
      sT = k.drag[1] * 0.55;
      lT = k.drag[0] * 0.55;
      hz = tune.hz * 1.6; // it follows the finger closely
      damp = 0.45;
    } else if (k.phase === 'squat') {
      // the squat: quick and firm (no ringing before the jump), deeper for a big hop
      sT = -0.2 * k.power;
      hz = tune.hz * 1.7;
      damp = 0.6;
      k.left -= DT;
      if (k.left <= 0) launch(k, tune);
    } else if (k.phase === 'air') {
      k.vy -= tune.gravity * DT;
      k.y += k.vy * DT;
      k.x += k.vx * DT;
      // tall while it is fast (up or down), round at the top of the arc
      sT = clamp(Math.abs(k.vy) * 0.085, 0, 0.3);
      lT = clamp(-k.vx * 0.25, -0.2, 0.2);
      if (k.y <= 0 && k.vy < 0) {
        const hit = -k.vy;
        k.y = 0;
        k.landedAt = k.t;
        k.landed = hit;
        // the splat: the downward speed goes into the squash spring, the sideways speed into the lean and the roll
        k.vs -= hit * 3.7;
        k.vl += k.vx * 2.4;
        k.vr += k.vx * 1.6;
        k.vts -= hit * 1.2;
        if (k.bounce && hit > 1.6) {
          k.bounce = false;
          k.vy = hit * 0.42;
          k.y = 0.0001;
          k.vx *= 0.5;
        } else {
          k.vy = 0;
          k.vx = 0;
          k.phase = 'land';
          k.left = 0.5;
        }
      }
    } else {
      k.left -= DT;
      // resting is never still: now and then a little shiver ("ぷるっ") runs through it
      k.jig -= DT;
      if (k.jig <= 0) {
        k.jig = 0.5 + k.rnd() * 0.9;
        k.vs += (k.rnd() - 0.35) * 2.6;
        k.vl += (k.rnd() - 0.5) * 2.4;
        k.vtl += (k.rnd() - 0.5) * 1.2;
      }
      if (k.left <= 0) {
        if (k.phase === 'land') {
          k.phase = 'rest';
          k.left = tune.rest[0] + k.rnd() * (tune.rest[1] - tune.rest[0]);
        } else {
          k.phase = 'squat';
          const big = k.rnd();
          k.power = big > 0.8 ? 1.3 : big < 0.3 ? 0.55 : 0.9 + k.rnd() * 0.2;
          k.bounce = k.rnd() > 0.55;
          k.left = 0.14 + 0.05 * k.power;
        }
      }
    }
    [k.s, k.vs] = spring(k.s, k.vs, sT, hz, damp, DT);
    [k.l, k.vl] = spring(k.l, k.vl, lT, hz * 0.85, damp, DT);
    [k.r, k.vr] = spring(k.r, k.vr, 0, hz * 0.7, tune.damp * 1.4, DT);
    // the top follows the body late (overlap)
    [k.ts, k.vts] = spring(k.ts, k.vts, k.s, tune.topHz, tune.topDamp, DT);
    [k.tl, k.vtl] = spring(k.tl, k.vtl, k.l, tune.topHz, tune.topDamp, DT);
    k.s = clamp(k.s, -0.37, 0.5);
    k.l = clamp(k.l, -0.7, 0.7);
    k.ts = clamp(k.ts, -0.55, 0.7);
    k.tl = clamp(k.tl, -0.9, 0.9);
    k.r = clamp(k.r, -0.5, 0.5);
  }
}

/** the pose a renderer needs */
export interface SlimePose {
  y: number;
  x: number;
  s: number;
  l: number;
  r: number;
  ts: number;
  tl: number;
}
export const poseOf = (k: Slime): SlimePose => ({ y: k.y, x: k.x, s: k.s, l: k.l, r: k.r, ts: k.ts, tl: k.tl });
export const STILL: SlimePose = { y: 0, x: 0, s: 0, l: 0, r: 0, ts: 0, tl: 0 };

/** width for a height so the volume stays (a ball: the width answers a little less than 1/height) */
export const widthFor = (sy: number) => Math.pow(sy, -0.62);

/**
 * The bent grid: positions for the (GRID_X+1)×(GRID_Y+1) vertices, x right / y up from the ground point under the
 * kororin, in units of the picture's width `w` and height `h` (out: [x0, y0, x1, y1, …], row 0 = the bottom).
 * `body`: where the ball ends and the top (hood, ears) starts, 0..1 of the height — above it the top's springs rule.
 */
export function slimeMesh(p: SlimePose, w: number, h: number, out: Float32Array, body = 0.74): Float32Array {
  const sy = 1 + p.s;
  const sx = widthFor(sy);
  const cos = Math.cos(p.r);
  const sin = Math.sin(p.r);
  let o = 0;
  for (let j = 0; j <= GRID_Y; j++) {
    const v = j / GRID_Y;
    // squashed: the bottom spreads more than the top (a slime's belly); stretched: the middle thins
    const belly = p.s < 0 ? 1 + -p.s * (0.55 - v) * 0.9 : 1 - p.s * Math.sin(v * Math.PI) * 0.18;
    // the top part (hood, ears): its own late squash and lean, blended in above the ball
    const k = v <= body ? 0 : (v - body) / (1 - body);
    const topS = (p.ts - p.s) * k;
    const topL = (p.tl - p.l) * k * 1.6;
    const rowY = v * h * sy + topS * h * (1 - body) * 0.9;
    const lean = (p.l * Math.pow(v, 1.4) + topL * (1 - body)) * w;
    const rowW = w * sx * belly * (1 + (k > 0 ? -topS * 0.35 * k : 0));
    for (let i = 0; i <= GRID_X; i++) {
      const u = i / GRID_X - 0.5;
      const x = u * rowW + lean;
      // the roll about the ground point
      out[o++] = x * cos - rowY * sin + p.x * w;
      out[o++] = x * sin + rowY * cos + p.y * h;
    }
  }
  return out;
}

/**
 * The old motion, for the side-by-side: AcHomeScene's `ac-idle-hop` (2.6 s loop of plain scales and a lift).
 * Returns the same pose shape (no lean, no overlap, no volume rule — `sxOld` is the old width scale).
 */
const OLD: [number, number, number, number][] = [
  [0, 0, 1.12, 0.86], [0.09, 0, 1, 1], [0.55, 0, 1, 1], [0.63, 0, 1.08, 0.92], [0.69, 0.02, 0.92, 1.1], [0.84, 0.3, 0.97, 1.04], [0.94, 0.025, 0.96, 1.06], [1, 0, 1.12, 0.86],
];
export function oldHop(t: number, seed: number): { y: number; sx: number; sy: number } {
  const k = (((t + (seed % 7) * 0.37) / 2.6) % 1 + 1) % 1;
  let i = 0;
  while (i < OLD.length - 2 && OLD[i + 1][0] < k) i++;
  const a = OLD[i];
  const b = OLD[i + 1];
  const f = (k - a[0]) / (b[0] - a[0] || 1);
  return { y: a[1] + (b[1] - a[1]) * f, sx: a[2] + (b[2] - a[2]) * f, sy: a[3] + (b[3] - a[3]) * f };
}
