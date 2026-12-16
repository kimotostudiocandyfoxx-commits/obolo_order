/**
 * The shared trip engine (client 2026-12-16: every planet's trip is "a trip to collect into Bluena", travelled in the
 * member's own home-mini form, same controls everywhere). Pure state + maths only (no three.js, no DOM) so every planet's
 * skin runs on it and it is unit-tested.
 *
 * v2 (client 2026-12-16, after playing): NO RAILS. The world is free in 360° and never ends (see ./world: chunk-streamed
 * cells, deterministic per seed). You fly with a heading `yaw` (0 = toward −z; positive turns left): holding moves you
 * along the heading and steers — the finger's side turns you, its up/down climbs or descends gently; release = hover.
 * The camera follows behind the heading. The creatures are other members' minis (and story characters) with butterfly
 * wings; tapping one sends Bluena out to draw its work in. A trip ends by time (with a big finale), by an exit button, or both.
 * See design/spec/trip-engine.md.
 */
import { World, creatureAt, type Creature, type WorldCfg } from './world';

export type TripSkinMotion = {
  /** forward speed while held (world units per second) — moderate for comfort */
  speed: number;
  /** how fast forward speed eases in/out (1/s) */
  accel: number;
  /** climb/descend speed at full deflection (units/s) */
  steer: number;
  /** turn rate at full deflection (rad/s) */
  turn: number;
  /** the height band you can fly in */
  yRange: [number, number];
  /** the trip's length in seconds (the finale starts `finale` seconds before it); reaching the finale's tree ends it early */
  duration: number;
  finale: number;
  /** the collect button (landscape) looks this far ahead; taps have NO range limit (anything drawn can be tapped) */
  captureRange: number;
  /** calm mode stretches tap-dashes (1 = normal) */
  dashScale?: number;
};

export type BluenaPhase = 'idle' | 'out' | 'absorb' | 'back';
export type Bluena = { phase: BluenaPhase; t: number; target: number | null };
/** one thing in Bluena. stars: 0 = not rated yet, 1–3 = the Moon's rating; removed = deleted from Bluena (kept in the list so a sync can tell) */
export type CollectedWork = { work: number; itemId: number; at: number; stars: 0 | 1 | 2 | 3; removed: boolean };
export type EndReason = 'finale' | 'time' | 'exit';
export type TripState = {
  t: number;
  /** absolute position and heading */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** current turn rate (rad/s, smoothed) — the figure banks with it */
  yawRate: number;
  speed: number;
  vy: number;
  /** distance flown (for the readout) */
  flown: number;
  world: World;
  bl: Bluena;
  /** works collected into Bluena, in order — the shape the Moon's sorting later rates / deletes */
  collected: CollectedWork[];
  /** the finale: where the great grove is (null before it starts), and the burst when you arrive */
  finale: { x: number; z: number; arrived: number; /** where the arrival burst opens (in front of you) */ bx: number; bz: number } | null;
  /** the automatic dash toward a tapped creature (null when steering) */
  dash: { id: number; t: number; dur: number; sx: number; sy: number; sz: number; syaw: number; bl: boolean } | null;
  /** one tap waiting for Bluena to be free (taps in a chain) */
  queue: number | null;
  /** chained catches: how many in a row (a catch within COMBO_GAP seconds of the last), and when the last one landed */
  combo: number;
  lastCatch: number;
  ended: boolean;
  reason: EndReason | null;
};
/** what the controls hand the engine each frame: holding moves you and steers toward (dx, dy) ∈ [−1, 1] (right +, up +) */
export type TripInput = { hold: boolean; dx: number; dy: number };

/** Bluena's capture timeline (seconds) */
export const BL_OUT = 0.42;
export const BL_ABSORB = 0.62;
export const BL_BACK = 0.45;
/** a tap-dash lasts this long (s) whatever the distance: a short hop is quick, a far one only a little longer */
export const dashTime = (dist: number) => clamp(0.55 + dist * 0.011, 0.6, 1.3);
/** stop this far from the creature (units), so you arrive beside it */
export const DASH_STOP = 3.4;
/** catches closer together than this (s) chain into a combo */
export const COMBO_GAP = 3.2;
/** a new tap may take over from a catch in progress once its absorb is this far along (s) */
export const ABSORB_CUT = 0.3;
/** seconds the finale's arrival burst plays before the trip ends */
export const FINALE_BURST = 3.2;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

/** a small seeded random (for tests and small things) */
export function seeded(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function startTrip(m: TripSkinMotion, cfg: WorldCfg, selfMini = 2): TripState {
  const world = new World(cfg, selfMini);
  return {
    t: 0,
    x: 0,
    y: (m.yRange[0] + m.yRange[1]) / 2,
    z: 0,
    yaw: 0,
    yawRate: 0,
    speed: 0,
    vy: 0,
    flown: 0,
    world,
    bl: { phase: 'idle', t: 0, target: null },
    collected: [],
    finale: null,
    dash: null,
    queue: null,
    combo: 0,
    lastCatch: -99,
    ended: false,
    reason: null,
  };
}

/** forward unit vector of a heading */
export const fwd = (yaw: number) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });

/** advance one frame */
export function step(st: TripState, inp: TripInput, dt: number, m: TripSkinMotion): TripState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  // a new finger-hold hands control back to steering at once
  if (st.dash && inp.hold && st.dash.t > 0.08) cancelDash(st);
  if (st.dash) {
    stepDash(st, dt, m);
    st.world.active(st.x, st.z);
    if (!st.ended && st.t >= m.duration + 25) end(st, 'time');
    stepFinale(st, m);
    stepBluena(st, dt);
    return st;
  }
  const hold = inp.hold && !st.ended;
  const want = hold ? m.speed : 0;
  st.speed += (want - st.speed) * ease(m.accel, dt);
  if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
  // turning: the finger's side turns you (eased in and out so a turn starts and ends softly); no turning when not holding
  const wantTurn = hold ? -clamp(inp.dx, -1, 1) * m.turn : 0;
  st.yawRate += (wantTurn - st.yawRate) * ease(3.2, dt);
  st.yaw += st.yawRate * dt;
  const f = fwd(st.yaw);
  st.x += f.x * st.speed * dt;
  st.z += f.z * st.speed * dt;
  st.flown += st.speed * dt;
  // climbing: finger up/down; gentle, and the band's edges let go softly
  const wy = hold ? clamp(inp.dy, -1, 1) * m.steer : 0;
  st.vy += (wy - st.vy) * ease(4, dt);
  st.y = clamp(st.y + st.vy * dt, m.yRange[0], m.yRange[1]);
  st.world.active(st.x, st.z);
  pushOutOfTrunks(st);
  stepFinale(st, m);
  if (!st.ended && st.t >= m.duration + 25) end(st, 'time');
  stepBluena(st, dt);
  return st;
}

const tmpPos = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
const easeIO = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/** fly toward the tapped creature: eased, a fixed short time, turning to face it; Bluena goes out just before arriving; keeps the heading and some speed after */
function stepDash(st: TripState, dt: number, m: TripSkinMotion) {
  const d = st.dash!;
  const c = st.world.creature(d.id);
  d.t += dt;
  if (!c) return cancelDash(st);
  creatureAt(c, st.t, tmpPos);
  // aim for a point beside it, on our side
  const dx = tmpPos.x - d.sx;
  const dz = tmpPos.z - d.sz;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const stop = Math.min(DASH_STOP, len * 0.5);
  const gx = tmpPos.x - (dx / len) * stop;
  const gz = tmpPos.z - (dz / len) * stop;
  const gy = clamp(tmpPos.y - 0.4, m.yRange[0], m.yRange[1]);
  const k = Math.min(1, d.t / d.dur);
  const e = easeIO(k);
  const px = st.x;
  const pz = st.z;
  st.x = d.sx + (gx - d.sx) * e;
  st.z = d.sz + (gz - d.sz) * e;
  const py = st.y;
  st.y = d.sy + (gy - d.sy) * e;
  // face the creature (turn the short way, quickly at first, so the camera swings behind us)
  const wantYaw = Math.atan2(-dx, -dz);
  const dy = Math.atan2(Math.sin(wantYaw - st.yaw), Math.cos(wantYaw - st.yaw));
  st.yaw += dy * (1 - Math.exp(-7 * dt));
  st.yawRate = (dy * 7) * 0.6;
  st.speed = dt > 0 ? Math.hypot(st.x - px, st.z - pz) / dt : st.speed;
  st.vy = dt > 0 ? (st.y - py) / dt : 0;
  st.flown += Math.hypot(st.x - px, st.z - pz);
  // Bluena opens as we arrive
  if (!d.bl && d.dur - d.t <= BL_OUT && st.bl.phase !== 'out' && st.bl.phase !== 'absorb') {
    d.bl = true;
    st.bl = { phase: 'out', t: 0, target: d.id };
  }
  if (k >= 1) {
    st.dash = null;
    // carry on with the heading toward the creature, at a good share of cruising speed, so the next tap chains smoothly
    st.yaw = wantYaw;
    st.yawRate = 0;
    st.speed = Math.min(st.speed, m.speed) * 0.8;
    st.vy = 0;
  }
}
function cancelDash(st: TripState) {
  const d = st.dash;
  st.dash = null;
  if (d && st.bl.phase === 'out' && st.bl.target === d.id) {
    // we left before arriving: Bluena comes home without it
    st.bl = { phase: 'back', t: 0, target: null };
  }
  // keep a flying speed so the hand-over is smooth
  st.speed = Math.max(st.speed, 0);
}

/** soft collision: great trunks push you sideways (you never fly through a tree; fly over, or round) */
function pushOutOfTrunks(st: TripState) {
  const W = st.world;
  const cells = W.active(st.x, st.z);
  const test = (d: { x: number; z: number; solid?: number; top?: number }) => {
    if (!d.solid || st.y > (d.top ?? 0)) return;
    const dx = st.x - d.x;
    const dz = st.z - d.z;
    const rr = d.solid + 1.6;
    const dist2 = dx * dx + dz * dz;
    if (dist2 >= rr * rr) return;
    const dist = Math.sqrt(dist2) || 0.001;
    // slide out along the surface; the nearer, the stronger
    st.x = d.x + (dx / dist) * rr;
    st.z = d.z + (dz / dist) * rr;
    st.speed *= 0.97;
  };
  for (const c of cells) {
    if (Math.abs(c.cx * W.cfg.cell + W.cfg.cell / 2 - st.x) > W.cfg.cell * 1.6 || Math.abs(c.cz * W.cfg.cell + W.cfg.cell / 2 - st.z) > W.cfg.cell * 1.6) continue;
    for (const d of c.decor) test(d);
  }
  for (const d of W.extraDecor) test(d);
}

function end(st: TripState, why: EndReason) {
  if (st.ended) return;
  st.ended = true;
  st.reason = why;
}
/** the exit button */
export const exitTrip = (st: TripState) => end(st, 'exit');

/** the finale: shortly before the end a great grove appears ahead — giant tree, islands, a ring of creatures; reaching it ends the trip with a burst */
function stepFinale(st: TripState, m: TripSkinMotion) {
  const w = st.world;
  if (!st.finale && st.t >= m.duration - m.finale) {
    const f = fwd(st.yaw);
    const fx = st.x + f.x * 62;
    const fz = st.z + f.z * 62;
    st.finale = { x: fx, z: fz, arrived: -1, bx: fx, bz: fz };
    w.extraDecor.push({ card: 0, x: fx, y: -2, z: fz, scale: 3.4, phase: 0, flip: false, landmark: true, solid: 6.4, top: 40 });
    for (let k = 0; k < 2; k++) w.extraDecor.push({ card: 2, x: fx + (k ? 13 : -14), y: 8 + k * 4, z: fz + (k ? -8 : 9), scale: 1.5, phase: k, flip: k === 1, landmark: true });
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = 9 + (k % 3) * 2.2;
      const r = seeded(1000 + k);
      w.extraCreatures.push({ id: -1 - k, x: fx + Math.cos(a) * rr, y: 5 + (k % 4) * 1.8, z: fz + Math.sin(a) * rr, kind: 'mini', who: 1 + (k % 8), view: k % 3 === 0 ? 'back' : k % 3 === 1 ? 'side' : 'front', heading: a + Math.PI / 2, phase: r() * 6.28, work: k % 12, radius: 1.2 });
    }
  }
  const fn = st.finale;
  if (fn && fn.arrived < 0 && Math.hypot(st.x - fn.x, st.z - fn.z) < 26) {
    fn.arrived = st.t;
    const f = fwd(st.yaw);
    fn.bx = st.x + f.x * 16;
    fn.bz = st.z + f.z * 16;
  }
  if (fn && fn.arrived >= 0 && st.t - fn.arrived >= FINALE_BURST && st.bl.phase === 'idle') end(st, 'finale');
}

function stepBluena(st: TripState, dt: number): void {
  const b = st.bl;
  if (b.phase !== 'idle') {
    b.t += dt;
    if (b.phase === 'out' && b.t >= BL_OUT) {
      b.phase = 'absorb';
      b.t = 0;
      const it = b.target != null ? st.world.creature(b.target) : null;
      if (it && b.target != null && !st.world.taken.has(b.target)) {
        st.world.taken.add(b.target);
        st.collected.push({ work: it.work, itemId: it.id, at: Math.round(st.t * 10) / 10, stars: 0, removed: false });
        st.combo = st.t - st.lastCatch <= COMBO_GAP ? st.combo + 1 : 1;
        st.lastCatch = st.t;
      }
    } else if (b.phase === 'absorb' && b.t >= BL_ABSORB) {
      b.phase = 'back';
      b.t = 0;
    } else if (b.phase === 'back' && b.t >= BL_BACK) {
      b.phase = 'idle';
      b.t = 0;
      b.target = null;
    }
  }
  // a tap waiting for Bluena to be free
  if (st.queue != null && (b.phase === 'idle' || b.phase === 'back' || (b.phase === 'absorb' && b.t >= ABSORB_CUT))) {
    const id = st.queue;
    st.queue = null;
    capture(st, id, null as unknown as TripSkinMotion);
  }
}

/** distance from you (3D) and the angle off your heading (rad, 0 = dead ahead) */
export function relTo(st: TripState, c: { x: number; y: number; z: number }) {
  const dx = c.x - st.x;
  const dz = c.z - st.z;
  const f = fwd(st.yaw);
  const ang = Math.abs(Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz));
  return { dist: Math.hypot(dx, c.y - st.y, dz), ang };
}

/** can this creature be tapped now? Anything drawn can — no reach limit. Only: still free, the trip is on, and it is not already the one we are going for */
export function canCapture(st: TripState, it: Creature, _m?: TripSkinMotion): boolean {
  if (st.world.taken.has(it.id) || st.ended) return false;
  if (st.dash?.id === it.id) return false;
  return !(st.bl.target === it.id && st.bl.phase !== 'back' && st.bl.phase !== 'idle');
}

/**
 * A tap on a creature (anywhere on screen): start the auto-dash toward it. If Bluena is mid-catch the tap waits for its
 * turn (one slot, the latest tap wins); a tap during another dash simply retargets.
 */
export function capture(st: TripState, id: number, m: TripSkinMotion): boolean {
  const it = st.world.creature(id);
  if (!it || !canCapture(st, it)) return false;
  const b = st.bl;
  const busy = b.phase === 'out' || (b.phase === 'absorb' && b.t < ABSORB_CUT);
  if (busy) {
    st.queue = id;
    return true;
  }
  creatureAt(it, st.t, tmpPos);
  const dist = Math.hypot(tmpPos.x - st.x, tmpPos.y - st.y, tmpPos.z - st.z);
  st.dash = { id, t: 0, dur: dashTime(dist) * (m?.dashScale ?? 1), sx: st.x, sy: st.y, sz: st.z, syaw: st.yaw, bl: false };
  if (b.phase === 'absorb' || b.phase === 'back') st.bl = { phase: 'idle', t: 0, target: null };
  return true;
}

/** the collect button (landscape): the creature in front that is easiest to go for — nearest, and near your line of flight */
export function nearestTarget(st: TripState, m: TripSkinMotion): Creature | null {
  let best: Creature | null = null;
  let score = Infinity;
  for (const it of st.world.creaturesNear(st.x, st.z, m.captureRange)) {
    if (!canCapture(st, it)) continue;
    const r = relTo(st, it);
    if (r.ang > 1.2) continue;
    const sc = r.dist + r.ang * 6;
    if (sc < score) (score = sc), (best = it);
  }
  return best;
}

/** 0..1 how far through the trip's time */
export const progress = (st: TripState, m: TripSkinMotion) => clamp(st.t / m.duration, 0, 1);

/** the soft compass: the nearest unvisited landmark (or the finale's grove) — its distance and bearing relative to your heading (+ = to the right) */
export function compass(st: TripState): { dist: number; bearing: number } | null {
  const tgt = st.finale && st.finale.arrived < 0 ? st.finale : st.world.nearestLandmark(st.x, st.z);
  if (!tgt) return null;
  const dx = tgt.x - st.x;
  const dz = tgt.z - st.z;
  const f = fwd(st.yaw);
  return { dist: Math.hypot(dx, dz), bearing: -Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz) };
}
/** mark landmarks you have reached (call a few times a second) */
export function visitLandmarks(st: TripState): number {
  const lm = st.world.nearestLandmark(st.x, st.z, 3);
  if (lm && Math.hypot(lm.x - st.x, lm.z - st.z) < 18 && !st.world.visited.has(lm.id)) {
    st.world.visited.add(lm.id);
    return lm.id;
  }
  return 0;
}

/** rate a collected work 1–3 stars (the Moon's sorting) */
export function rateWork(list: CollectedWork[], itemId: number, stars: 1 | 2 | 3): CollectedWork[] {
  return list.map((c) => (c.itemId === itemId ? { ...c, stars } : c));
}
/** delete a work from Bluena (the Moon's sorting) */
export function removeWork(list: CollectedWork[], itemId: number): CollectedWork[] {
  return list.map((c) => (c.itemId === itemId ? { ...c, removed: true } : c));
}
/** the end-of-trip summary: no sorting here, just how many things were put in Bluena */
export const tripSummary = (st: TripState) => ({ count: st.collected.filter((c) => !c.removed).length, works: st.collected.filter((c) => !c.removed).map((c) => c.work), seconds: Math.round(st.t), flown: Math.round(st.flown), landmarks: st.world.visited.size });
