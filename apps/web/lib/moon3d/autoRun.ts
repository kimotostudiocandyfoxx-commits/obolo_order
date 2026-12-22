import type { Circle, V2 } from './chatCam';

/**
 * THE HERO RUNS TO A TAPPED / SUMMONED FRIEND (owner 12/21, reversing "the hero never moves" for friends): the chat is the hero's FIRST-PERSON view, so the hero has to be at a conversation
 * distance from the friend first. Pure maths and a pure state machine (tested), avatar heights as units.
 *   stopPointFor  where the hero stops (and the camera ends): on the friend -> hero line at the conversation distance, turned round the friend to the nearest clear ground when that spot is blocked
 *   planRun       the way there: a straight line with a sidestep round any obstacle (the sofa / dome / other friends), up to a few waypoints
 *   stepRun       the 'autoRun' state: it can never latch (a hard 6 s limit; it ends on arrival, on timeout, on any new pointerdown or on abort) and tells the world which way to steer
 */
export const RUN = {
  /** the conversation distance, hero heights (1.6 - 2.2); the world multiplies by the hero's height */
  heights: 2.1,
  /** the camera starts its glide when the hero is this close to the stop point (about 2 Jupiter units), avatar heights */
  glideR: 0.7,
  /** arrived within this of the stop point */
  arriveR: 0.25,
  /** closer than this to the stop point the hero does not run at all (only the camera glides) */
  skipR: 1.2,
  /** the hard limit (the owner asked for 6 s: the plaza takes about 5 s to cross at the run speed x 1.25, so 8 s covers the longest way round the sofa) */
  maxS: 8,
  /** the auto-run is a hurried run: the run speed x this */
  speedK: 1.25,
  /** clearance kept from an obstacle's edge while running / when choosing the stop */
  margin: 0.5,
} as const;

const d2 = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.z - b.z);
const gap = (p: V2, c: Circle) => d2(p, c) - c.r;
/** the distance of p from the segment a-b */
export function segDist(p: V2, a: V2, b: V2): number {
  const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
  const t = l2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

export type StopPick = { p: V2; /** radians turned away from the hero's own side of the friend */ turn: number; ok: boolean };
/**
 * Where the hero stops: `dist` from the friend, on the hero's side of it (so the run is the shortest); when that spot (or the line to it) is inside an obstacle / outside the plaza the
 * candidate turns round the friend in 15 degree steps, alternating sides, until a clear one is found.
 */
export function stopPointFor(o: { friend: V2; hero: V2; dist: number; circles: Circle[]; bound: { centre: V2; r: number } }): StopPick {
  const { friend, hero, dist, circles, bound } = o;
  let hx = hero.x - friend.x, hz = hero.z - friend.z;
  const hl = Math.hypot(hx, hz);
  if (hl < 1e-4) { hx = 0; hz = 1; } else { hx /= hl; hz /= hl; }
  const base = Math.atan2(hx, hz);
  let best: (StopPick & { score: number }) | null = null;
  for (let k = 0; k <= 12; k++) for (const sgn of k === 0 ? [1] : [1, -1]) {
    const a = base + sgn * k * (Math.PI / 12);
    const p = { x: friend.x + Math.sin(a) * dist, z: friend.z + Math.cos(a) * dist };
    const inside = d2(p, bound.centre) <= bound.r;
    let clear = Infinity;
    for (const c of circles) { clear = Math.min(clear, gap(p, c)); for (let t = 0.4; t <= 0.9; t += 0.25) clear = Math.min(clear, gap({ x: friend.x + (p.x - friend.x) * t, z: friend.z + (p.z - friend.z) * t }, c) + 0.2); }
    const ok = inside && clear >= RUN.margin;
    const pick = { p, turn: Math.abs(k * (Math.PI / 12)), ok, score: (inside ? 0 : -100) + Math.min(clear, 5) - k * 0.01 };
    if (ok) return { p, turn: pick.turn, ok };
    if (!best || pick.score > best.score) best = pick;
  }
  return best ? { p: best.p, turn: best.turn, ok: false } : { p: { x: friend.x + hx * dist, z: friend.z + hz * dist }, turn: 0, ok: false };
}

/**
 * The way from a to b: straight when clear; else a waypoint beside the blocking obstacle (on the side nearer the straight line's middle, margin + radius out from its centre), repeated on each
 * half (at most 4 waypoints). The goal circle(s) near b are the caller's business (pass only the obstacles to avoid).
 */
export function planRun(a: V2, b: V2, circles: Circle[], margin = RUN.margin, depth = 3): V2[] {
  let worst: { c: Circle; d: number } | null = null;
  for (const c of circles) { const d = segDist(c, a, b) - c.r - margin; if (d < 0 && d2(c, a) > c.r && d2(c, b) > c.r && (!worst || d < worst.d)) worst = { c, d }; }
  if (!worst || depth <= 0) return [b];
  const { c } = worst;
  let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
  const nx = -tz, nz = tx, side = (c.x - a.x) * nx + (c.z - a.z) * nz >= 0 ? -1 : 1; // pass on the far side from the centre
  const R = c.r + margin + 0.9; // the way to the waypoint is a chord: it needs room beyond the margin
  const via = { x: c.x + nx * side * R, z: c.z + nz * side * R };
  return [...planRun(a, via, circles.filter((q) => q !== c), margin, depth - 1).slice(0, -1), via, ...planRun(via, b, circles.filter((q) => q !== c), margin, depth - 1)];
}

/** the way left from `pos` through waypoint i to the goal (a way round an obstacle is longer than the straight line: the camera must not glide in while the hero still has far to go) */
export function pathLeftFrom(pos: V2, wp: V2[], i: number): number {
  let l = 0, a = pos;
  for (let k = i; k < wp.length; k++) { l += d2(a, wp[k]); a = wp[k]; }
  return l;
}
export type RunPhase = 'idle' | 'running' | 'arrived' | 'timeout' | 'aborted';
export type RunState = { phase: RunPhase; wp: V2[]; i: number; t: number };
export const idleRun = (): RunState => ({ phase: 'idle', wp: [], i: 0, t: 0 });
export const startRun = (from: V2, to: V2, circles: Circle[]): RunState => ({ phase: 'running', wp: planRun(from, to, circles), i: 0, t: 0 });
export type RunStep = { s: RunState; /** unit direction to steer (null = stop) */ dir: V2 | null; /** the hero is close enough that the camera may start its glide */ glide: boolean };
/** one step of dt seconds from the hero's position `pos`; `pointer` = a new pointerdown arrived (aborts); `abort` = leaving / another state */
export function stepRun(s: RunState, o: { dt: number; pos: V2; pointer?: boolean; abort?: boolean; /** the camera may start its glide this close to the stop point (default RUN.glideR) */ glideR?: number; /** arrived within this of the stop (default RUN.arriveR): the two-shot hands the last stretch to a smooth settle */ arriveR?: number }): RunStep {
  if (s.phase !== 'running') return { s, dir: null, glide: false };
  if (o.pointer || o.abort) return { s: { ...s, phase: 'aborted' }, dir: null, glide: false };
  const t = s.t + o.dt;
  if (t > RUN.maxS) return { s: { ...s, t, phase: 'timeout' }, dir: null, glide: false };
  const goal = s.wp[s.wp.length - 1];
  const toGoal = d2(o.pos, goal);
  if (toGoal <= (o.arriveR ?? RUN.arriveR)) return { s: { ...s, t, phase: 'arrived' }, dir: null, glide: true };
  let i = s.i;
  while (i < s.wp.length - 1 && d2(o.pos, s.wp[i]) < 0.35) i++;
  const w = s.wp[i], l = d2(o.pos, w) || 1;
  return { s: { ...s, t, i }, dir: { x: (w.x - o.pos.x) / l, z: (w.z - o.pos.z) / l }, glide: pathLeftFrom(o.pos, s.wp, i) <= (o.glideR ?? RUN.glideR) };
}
