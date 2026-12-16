/**
 * The sky planet picker's ring (client 2026-12-16: 空の惑星をタップ → 横にスワイプで行き先を選ぶ、「スワイプした時の感じは
 * 気持ちがいい感じに」). Pure maths, tested: the ring of planets is a float position `pos` (in planets; 0 = the first
 * planet centred) that follows the finger 1 : 1 while it is down, keeps its speed when the finger lifts (the flick is
 * projected to the planet it would coast to), and is pulled onto that planet by a soft spring with a slight overshoot.
 *
 * The ring WRAPS (after 冥王星 comes 月 again): nine places on one orbit have no "end" — a hard stop with a rubber band
 * would make the last planet a wall and the far side of the ring a long way back; wrapping keeps every planet at most
 * four flicks away in either direction and a strong flick never dies against an edge.
 */
export interface RingRules {
  /** the spring's stiffness (1/s²) and damping (1/s): ζ = c / (2·√k) ≈ 0.72 → about 4 % overshoot, settled in ~0.45 s */
  k: number;
  c: number;
  /** how long the lift speed is projected (s): the coast of the flick */
  coast: number;
  /** a flick never throws further than this many planets */
  maxThrow: number;
  /** a lift speed above this (planets/s) always moves at least one planet the way the finger went */
  flick: number;
  /** at rest: within this of the target (planets) and slower than this (planets/s) */
  restPos: number;
  restVel: number;
}

export const RING_RULES: RingRules = { k: 150, c: 17.6, coast: 0.22, maxThrow: 3, flick: 1.1, restPos: 0.002, restVel: 0.02 };

/** i modulo n, always 0 … n−1 */
export const wrapIndex = (i: number, n: number): number => ((Math.round(i) % n) + n) % n;

/** the signed shortest way round the ring from `pos` to planet `i` (in planets): −n/2 … n/2 */
export function ringOffset(i: number, pos: number, n: number): number {
  let d = (i - pos) % n;
  if (d > n / 2) d -= n;
  if (d < -n / 2) d += n;
  return d;
}

/** the finger moved `dx` px since it went down at ring position `pos0`: the ring follows 1 : 1 (`spacing` px a planet) */
export const dragPos = (pos0: number, dx: number, spacing: number): number => pos0 - dx / spacing;

/**
 * Where the ring settles after a lift at `pos` with speed `vel` (planets/s; + = towards higher indexes). The flick's
 * coast is projected and rounded to a planet; a clear flick moves at least one planet its way even when the drag was
 * short (a small thumb flick must count), a slow release goes to the nearest. Unbounded (the ring wraps).
 */
export function throwTarget(pos: number, vel: number, r: RingRules = RING_RULES): number {
  const coast = Math.max(-r.maxThrow, Math.min(r.maxThrow, vel * r.coast));
  let t = Math.round(pos + coast);
  if (Math.abs(vel) >= r.flick) {
    const dir = Math.sign(vel);
    const from = Math.round(pos - dir * 0.5 + dir * 1e-9); // the planet the finger started from, seen from the flick's side
    if ((t - from) * dir < 1) t = from + dir;
  }
  return t;
}

/** one step of the settle spring (semi-implicit Euler; `dt` s, split so a long frame stays stable) */
export function springStep(x: number, v: number, target: number, dt: number, r: RingRules = RING_RULES): { x: number; v: number } {
  const steps = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    v += (-r.k * (x - target) - r.c * v) * h;
    x += v * h;
  }
  return { x, v };
}

export const atRest = (x: number, v: number, target: number, r: RingRules = RING_RULES): boolean => Math.abs(x - target) < r.restPos && Math.abs(v) < r.restVel;

/**
 * How a planet `o` places from the centre (o = ringOffset) is drawn: the centred one full size, the neighbours peeking
 * in at the sides — smaller, a little higher (an orbit's arc), dimmer, and moving a touch slower than the finger near
 * the edge (parallax: the far ones seem further away). Uniform scale only.
 *  x: px from the centre (for `spacing` px a planet); y: px up (negative = higher); scale; opacity; z (paint order)
 */
export function slotOf(o: number, spacing: number): { x: number; y: number; scale: number; opacity: number; z: number; shown: boolean } {
  const a = Math.abs(o);
  const near = Math.min(1, a);
  // 1 → 0.52 over the first place, then slowly on to 0.34
  const scale = a <= 1 ? 1 - 0.48 * ease(near) : Math.max(0.34, 0.52 - 0.12 * (a - 1));
  // the far ones are pulled in a little (parallax): place 2 sits at 1.78 spacings, not 2
  const x = Math.sign(o) * spacing * (a <= 1 ? a : 1 + (a - 1) * 0.78);
  const y = -spacing * 0.1 * Math.min(1.6, a) ** 2;
  const opacity = a <= 1 ? 1 - 0.18 * near : Math.max(0, 0.82 - 0.55 * (a - 1));
  return { x, y, scale, opacity, z: 100 - Math.round(a * 10), shown: a < 2.4 };
}

/** a smooth 0 → 1 (cubic in-out) */
export function ease(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - (-2 * c + 2) ** 3 / 2;
}

/** the finger's speed at the lift (px/ms) from its last samples [x, t], newest last: the last `windowMs` only */
export function liftVelocity(samples: readonly (readonly [number, number])[], windowMs = 80): number {
  if (samples.length < 2) return 0;
  const [x1, t1] = samples[samples.length - 1];
  let k = samples.length - 2;
  while (k > 0 && t1 - samples[k][1] < windowMs) k--;
  const [x0, t0] = samples[k];
  // a finger that stopped before lifting has no speed, however fast it was before
  if (t1 - t0 <= 0 || t1 - samples[samples.length - 2][1] > 120) return 0;
  return (x1 - x0) / (t1 - t0);
}
