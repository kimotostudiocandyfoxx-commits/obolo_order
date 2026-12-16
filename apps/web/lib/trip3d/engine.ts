/**
 * The shared trip engine (client 2026-12-16: every planet's trip is "a trip to collect into Bluena", travelled in the
 * member's own home-mini form, always forward INTO the screen, with the same controls everywhere).
 * Pure state + maths only (no three.js, no DOM) so every planet's skin runs on it and it is unit-tested.
 *
 * World: the member flies along −z. `s` is the distance travelled (z = −s); x is sideways (right +), y is height.
 * Items (other members' works) wait ahead; tapping one sends the Bluena companion out to collect it.
 * See design/spec/trip-engine.md.
 */

export type TripSkinMotion = {
  /** forward speed while held (world units per second) — moderate for comfort */
  speed: number;
  /** how fast forward speed eases in/out (1/s) */
  accel: number;
  /** sideways / vertical steering speed at full deflection (units/s) */
  steer: number;
  /** how far you may wander sideways (±) and the height band */
  xRange: number;
  yRange: [number, number];
  /** the trip's length (units); reaching it ends the trip */
  length: number;
  /** spacing of items along the way, and how many works there are to cycle through */
  itemGap: number;
  /** how far ahead (in z) an item can be collected */
  captureRange: number;
};

export type Item = { id: number; x: number; y: number; z: number; work: number; phase: number; taken: boolean };
export type BluenaPhase = 'idle' | 'out' | 'absorb' | 'back';
export type Bluena = { phase: BluenaPhase; t: number; target: number | null };
/** one thing in Bluena. stars: 0 = not rated yet, 1–3 = the Moon's rating; removed = deleted from Bluena (kept in the list so a sync can tell) */
export type CollectedWork = { work: number; itemId: number; at: number; stars: 0 | 1 | 2 | 3; removed: boolean };
export type TripState = {
  t: number;
  s: number;
  speed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  items: Item[];
  bl: Bluena;
  /** works collected into Bluena, in order — the shape the Moon's sorting later rates / deletes */
  collected: CollectedWork[];
  ended: boolean;
};
/** what the controls hand the engine each frame: holding moves you forward and steers toward (dx, dy) ∈ [−1, 1] */
export type TripInput = { hold: boolean; dx: number; dy: number };

/** Bluena's capture timeline (seconds) */
export const BL_OUT = 0.42;
export const BL_ABSORB = 0.62;
export const BL_BACK = 0.45;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

/** a small seeded random, so a trip lays out the same each time for the same seed */
export function seeded(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** items spaced along the way, never two in a straight row, inside the reachable band */
export function makeItems(m: TripSkinMotion, works: number, seed = 7): Item[] {
  const r = seeded(seed);
  const out: Item[] = [];
  let side = r() < 0.5 ? -1 : 1;
  for (let i = 0, z = 14; z < m.length - 6; i++, z += m.itemGap * (0.8 + r() * 0.4)) {
    side = r() < 0.7 ? -side : side;
    const x = side * (0.25 + r() * 0.7) * m.xRange;
    const y = m.yRange[0] + (0.15 + r() * 0.7) * (m.yRange[1] - m.yRange[0]);
    out.push({ id: i, x, y, z: -z, work: i % Math.max(1, works), phase: r() * Math.PI * 2, taken: false });
  }
  return out;
}

export function startTrip(m: TripSkinMotion, works: number, seed = 7): TripState {
  return {
    t: 0,
    s: 0,
    speed: 0,
    x: 0,
    y: (m.yRange[0] + m.yRange[1]) / 2,
    vx: 0,
    vy: 0,
    items: makeItems(m, works, seed),
    bl: { phase: 'idle', t: 0, target: null },
    collected: [],
    ended: false,
  };
}

/** advance one frame */
export function step(st: TripState, inp: TripInput, dt: number, m: TripSkinMotion): TripState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  const hold = inp.hold && !st.ended;
  const want = hold ? m.speed : 0;
  st.speed += (want - st.speed) * ease(m.accel, dt);
  if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
  st.s = Math.min(m.length, st.s + st.speed * dt);
  // steering eases in and out, and lets go of the edges gently
  const wx = hold ? clamp(inp.dx, -1, 1) * m.steer : 0;
  const wy = hold ? clamp(inp.dy, -1, 1) * m.steer * 0.8 : 0;
  st.vx += (wx - st.vx) * ease(5, dt);
  st.vy += (wy - st.vy) * ease(5, dt);
  st.x = clamp(st.x + st.vx * dt, -m.xRange, m.xRange);
  st.y = clamp(st.y + st.vy * dt, m.yRange[0], m.yRange[1]);
  if (st.s >= m.length && !st.ended) st.ended = true;
  stepBluena(st, dt);
  return st;
}

function stepBluena(st: TripState, dt: number): void {
  const b = st.bl;
  if (b.phase === 'idle') return;
  b.t += dt;
  if (b.phase === 'out' && b.t >= BL_OUT) {
    b.phase = 'absorb';
    b.t = 0;
    const it = st.items.find((i) => i.id === b.target);
    if (it) it.taken = true;
  } else if (b.phase === 'absorb' && b.t >= BL_ABSORB) {
    const it = st.items.find((i) => i.id === b.target);
    if (it) st.collected.push({ work: it.work, itemId: it.id, at: Math.round(st.t * 10) / 10, stars: 0, removed: false });
    b.phase = 'back';
    b.t = 0;
  } else if (b.phase === 'back' && b.t >= BL_BACK) {
    b.phase = 'idle';
    b.t = 0;
    b.target = null;
  }
}

/** how far ahead an item is (positive = in front of you) */
export const ahead = (st: TripState, it: Item) => -it.z - st.s;

/** can this item be collected now? (free, in front, within reach, Bluena at home) */
export function canCapture(st: TripState, it: Item, m: TripSkinMotion): boolean {
  const d = ahead(st, it);
  return !it.taken && st.bl.phase === 'idle' && !st.ended && d > 0.6 && d <= m.captureRange;
}

/** a tap on an item: send Bluena out if it can go */
export function capture(st: TripState, id: number, m: TripSkinMotion): boolean {
  const it = st.items.find((i) => i.id === id);
  if (!it || !canCapture(st, it, m)) return false;
  st.bl = { phase: 'out', t: 0, target: id };
  return true;
}

/** the collect button (landscape): the item ahead that is easiest to reach — nearest in z, then closest to your line */
export function nearestTarget(st: TripState, m: TripSkinMotion): Item | null {
  let best: Item | null = null;
  let score = Infinity;
  for (const it of st.items) {
    if (!canCapture(st, it, m)) continue;
    const d = ahead(st, it);
    const off = Math.hypot(it.x - st.x, it.y - st.y);
    const sc = d + off * 1.6;
    if (sc < score) (score = sc), (best = it);
  }
  return best;
}

/** 0..1 progress along the trip */
export const progress = (st: TripState, m: TripSkinMotion) => clamp(st.s / m.length, 0, 1);

/** rate a collected work 1–3 stars (the Moon's sorting) */
export function rateWork(list: CollectedWork[], itemId: number, stars: 1 | 2 | 3): CollectedWork[] {
  return list.map((c) => (c.itemId === itemId ? { ...c, stars } : c));
}
/** delete a work from Bluena (the Moon's sorting) */
export function removeWork(list: CollectedWork[], itemId: number): CollectedWork[] {
  return list.map((c) => (c.itemId === itemId ? { ...c, removed: true } : c));
}
/** the end-of-trip summary: no sorting here, just how many things were put in Bluena */
export const tripSummary = (st: TripState) => ({ count: st.collected.filter((c) => !c.removed).length, works: st.collected.filter((c) => !c.removed).map((c) => c.work), seconds: Math.round(st.t) });
