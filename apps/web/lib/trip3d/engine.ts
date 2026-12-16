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
import { World, advanceFrame, creatureAt, cross, fromLocal, hash32, offsetDir, orthonormalize, startFrame, toLocal, turnFrame, type Creature, type Decor, type Frame, type V3, type WorldCfg } from './world';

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
  /** the player's orientation on the closed planet (sphere.ts): P up/position, T forward, B right. The planet turns under the player; there is no latitude/longitude */
  frame: Frame;
  /** altitude above the ground */
  y: number;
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
  /** creatures spawned ahead to keep the sky lively (ids −1000, −1001 …) */
  spawned: number;
  /** the finale: the burst when you arrive home (null before the finale starts); `bdir` is where the ink ring opens, in front of you */
  finale: { arrived: number; bdir: V3 } | null;
  /** the automatic dash toward a tapped creature (null when steering) */
  dash: { id: number; t: number; dur: number; e: number; bl: boolean } | null;
  /** one tap waiting for Bluena to be free (taps in a chain) */
  queue: number | null;
  /** chained catches: how many in a row (a catch within COMBO_GAP seconds of the last), and when the last one landed */
  combo: number;
  lastCatch: number;
  /** this frame's change of the local frame, for the camera: a world-fixed point p becomes R(−th)·(p − (tx, tz)) (R = rotation about up) */
  mv: { tx: number; tz: number; th: number };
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
    frame: startFrame(cfg),
    y: m.yRange[0] + 22,
    yawRate: 0,
    speed: 0,
    vy: 0,
    flown: 0,
    world,
    bl: { phase: 'idle', t: 0, target: null },
    collected: [],
    finale: null,
    spawned: 0,
    dash: null,
    queue: null,
    combo: 0,
    lastCatch: -99,
    mv: { tx: 0, tz: 0, th: 0 },
    ended: false,
    reason: null,
  };
}

const LOC = { x: 0, z: 0, arc: 0 };
/** a planet direction in the player's local flat frame (x right, z −forward) */
export const localOf = (st: TripState, dir: V3, out = { x: 0, z: 0, arc: 0 }) => toLocal(st.frame, dir, st.world.R, out);

/** turn left by `ang` (rad); the camera follows through `mv` */
function turn(st: TripState, ang: number) {
  st.frame = turnFrame(st.frame, ang);
  st.mv.th += ang;
}
/** move the player by a local displacement (x right, z back) along the ground; the camera follows through `mv` */
function moveLocal(st: TripState, x: number, z: number) {
  const d = Math.hypot(x, z);
  if (d < 1e-9) return;
  st.frame = advanceFrame(st.frame, Math.atan2(x, -z), d / st.world.R);
  const th = st.mv.th;
  st.mv.tx += x * Math.cos(th) + z * Math.sin(th);
  st.mv.tz += -x * Math.sin(th) + z * Math.cos(th);
}

/** advance one frame */
export function step(st: TripState, inp: TripInput, dt: number, m: TripSkinMotion): TripState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  st.mv = { tx: 0, tz: 0, th: 0 };
  // a new finger-hold hands control back to steering at once
  if (st.dash && inp.hold && st.dash.t > 0.08) cancelDash(st);
  if (st.dash) {
    stepDash(st, dt, m);
  } else {
    const hold = inp.hold && !st.ended;
    const want = hold ? m.speed : 0;
    st.speed += (want - st.speed) * ease(m.accel, dt);
    if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
    // turning: the finger's side turns you (eased in and out so a turn starts and ends softly); no turning when not holding
    const wantTurn = hold ? -clamp(inp.dx, -1, 1) * m.turn : 0;
    st.yawRate += (wantTurn - st.yawRate) * ease(3.2, dt);
    turn(st, st.yawRate * dt);
    moveLocal(st, 0, -st.speed * dt);
    st.flown += st.speed * dt;
    // climbing: finger up/down; gentle, and the band's edges let go softly
    const wy = hold ? clamp(inp.dy, -1, 1) * m.steer : 0;
    st.vy += (wy - st.vy) * ease(4, dt);
    st.y = clamp(st.y + st.vy * dt, m.yRange[0], m.yRange[1]);
  }
  st.frame = orthonormalize(st.frame);
  st.world.active(st.frame);
  pushOutOfTrunks(st);
  topUpCreatures(st, m);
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
  creatureAt(c, st.t, st.frame, st.world.R, tmpPos);
  // aim for a point beside it, on our side (local coordinates: the player is at the origin)
  const len = Math.max(0.001, Math.hypot(tmpPos.x, tmpPos.z));
  const stop = Math.min(DASH_STOP, len * 0.5);
  const gx = tmpPos.x - (tmpPos.x / len) * stop;
  const gz = tmpPos.z - (tmpPos.z / len) * stop;
  const gy = clamp(tmpPos.y - 0.4, m.yRange[0], m.yRange[1]);
  const k = Math.min(1, d.t / d.dur);
  const e = easeIO(k);
  // the share of what is LEFT to cover this frame: converges exactly on arrival, however the target and trunks move us meanwhile
  const f = e >= 1 ? 1 : clamp((e - d.e) / (1 - d.e), 0, 1);
  d.e = e;
  moveLocal(st, gx * f, gz * f);
  const py = st.y;
  st.y += (gy - st.y) * f;
  // face the creature (the short way, quickly at first, so the camera swings behind us)
  const az = Math.atan2(tmpPos.x, -tmpPos.z);
  turn(st, -az * (1 - Math.exp(-7 * dt)));
  st.yawRate = -az * 7 * 0.6;
  st.speed = dt > 0 ? (Math.hypot(gx, gz) * f) / dt : st.speed;
  st.vy = dt > 0 ? (st.y - py) / dt : 0;
  st.flown += Math.hypot(gx, gz) * f;
  // Bluena opens as we arrive
  if (!d.bl && d.dur - d.t <= BL_OUT && st.bl.phase !== 'out' && st.bl.phase !== 'absorb') {
    d.bl = true;
    st.bl = { phase: 'out', t: 0, target: d.id };
  }
  if (k >= 1) {
    st.dash = null;
    // carry on with the heading toward the creature, at a good share of cruising speed, so the next tap chains smoothly
    creatureAt(c, st.t, st.frame, st.world.R, tmpPos);
    turn(st, -Math.atan2(tmpPos.x, -tmpPos.z));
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
}

/** soft collision: great trunks and crowns push you sideways (you never fly through a tree; go round, or rise above the crown) */
function pushOutOfTrunks(st: TripState) {
  const W = st.world;
  const test = (d: Decor) => {
    let r = 0;
    if (d.solid && st.y <= (d.top ?? 0)) r = d.solid;
    if (d.crown && st.y >= d.crown.y0 - 2 && st.y <= d.crown.y1 + 1) r = Math.max(r, d.crown.r + 7); // + the camera behind you
    if (!r) return;
    const L = toLocal(st.frame, d.dir, W.R, LOC);
    const rr = r + 8; // trunks keep you (and the camera behind you) well clear
    const dist = Math.hypot(L.x, L.z);
    if (dist >= rr) return;
    const dd = dist || 0.001;
    // slide out along the surface
    moveLocal(st, (-L.x / dd) * (rr - dist), (-L.z / dd) * (rr - dist));
    st.speed *= 0.985;
    // glide round it: bend the heading away from the trunk, so a straight flight at it slides past
    const into = -L.z / dd; // 1 = flying straight at the trunk
    if (into > 0.05) turn(st, (L.x > 0 ? 1 : -1) * Math.min(1, into * 1.4) * 0.045);
  };
  for (const c of W.active(st.frame)) {
    if (c.decor.length === 0) continue;
    const near = toLocal(st.frame, c.center, W.R, LOC);
    if (Math.hypot(near.x, near.z) > W.cfg.view + 150) continue;
    for (const d of c.decor) if (d.solid || d.crown) test(d);
  }
  for (const d of W.extraDecor) if (d.solid || d.crown) test(d);
}

const liveTmp: Creature[] = [];
/**
 * The population rule: keep 6–12 characters alive around you, and always a few IN FRONT of you (collecting is the game): when too
 * few (you collected them) new ones appear AHEAD, among and above the trees.
 */
function topUpCreatures(st: TripState, m: TripSkinMotion) {
  const W = st.world;
  const slot = Math.floor(st.t * 2);
  if (slot === Math.floor((st.t - 0.02) * 2) && st.t > 0.1) return;
  // forget spawned ones far behind
  for (let i = W.extraCreatures.length - 1; i >= 0; i--) {
    const c = W.extraCreatures[i];
    if (c.id <= -1000 && (W.taken.has(c.id) || toLocal(st.frame, c.dir, W.R, LOC).arc > 300)) W.extraCreatures.splice(i, 1);
  }
  const live = W.creaturesNear(st.frame, 180, liveTmp);
  let front = 0;
  for (const c of live) {
    const L = toLocal(st.frame, c.dir, W.R, LOC);
    if (L.arc > 30 && L.arc < 150 && Math.abs(Math.atan2(L.x, -L.z)) < 0.8) front++;
  }
  if (live.length >= 6 && front >= 3) return;
  const h = hash32(W.cfg.seed, st.spawned, 991);
  const u = (n: number) => ((hash32(h, n, 7) >>> 0) % 10000) / 10000;
  const az = (u(1) - 0.5) * (front < 3 ? 1.2 : 2.4);
  const dist = 80 + u(2) * 60;
  const story = u(3) < 0.15;
  let who = 1 + Math.floor(u(4) * (story ? 12 : 7));
  if (!story && who >= W.selfMini) who++;
  W.extraCreatures.push({ id: -1000 - st.spawned++, dir: fromLocal(st.frame, Math.sin(az) * dist, -Math.cos(az) * dist, W.R), y: m.yRange[0] + 8 + u(5) * (m.yRange[1] - m.yRange[0] - 14), kind: story ? 'story' : 'mini', who: story ? who - 1 : who, view: 'side', heading: u(6) * 6.28, phase: u(7) * 6.28, work: Math.floor(u(8) * 12), radius: 0.8 + u(9) * 1.6 });
}

function end(st: TripState, why: EndReason) {
  if (st.ended) return;
  st.ended = true;
  st.reason = why;
}
/** the exit button */
export const exitTrip = (st: TripState) => end(st, 'exit');

/** the finale: near the end the way home lights up — a ring of friends and islands appears round My Tree; reaching it ends the trip with a burst */
function stepFinale(st: TripState, m: TripSkinMotion) {
  const w = st.world;
  const home = w.home();
  if (!st.finale && st.t >= m.duration - m.finale) {
    st.finale = { arrived: -1, bdir: home.dir };
    for (let k = 0; k < 3; k++) w.extraDecor.push({ card: 2, tint: 0.5, dir: offsetDir(home.dir, k * 2.1, 70, w.R), y: 70 + k * 18, scale: 5, phase: k, flip: k === 1, landmark: true });
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const r = seeded(1000 + k);
      w.extraCreatures.push({ id: -1 - k, dir: offsetDir(home.dir, a, 52 + (k % 3) * 9, w.R), y: 24 + (k % 4) * 9, kind: 'mini', who: 1 + (k % 8), view: k % 3 === 0 ? 'back' : k % 3 === 1 ? 'side' : 'front', heading: a + Math.PI / 2, phase: r() * 6.28, work: k % 12, radius: 1.2 });
    }
  }
  const fn = st.finale;
  if (fn && fn.arrived < 0 && toLocal(st.frame, home.dir, w.R, LOC).arc < 80) {
    fn.arrived = st.t;
    fn.bdir = fromLocal(st.frame, 0, -30, w.R);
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

/** distance from you (arc, plus the height difference) and the angle off your heading (rad, 0 = dead ahead) to a planet point at altitude y */
export function relTo(st: TripState, c: { dir: V3; y: number }) {
  const L = toLocal(st.frame, c.dir, st.world.R, LOC);
  return { dist: Math.hypot(L.arc, c.y - st.y), ang: Math.abs(Math.atan2(L.x, -L.z)) };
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
  creatureAt(it, st.t, st.frame, st.world.R, tmpPos);
  const dist = Math.hypot(tmpPos.x, tmpPos.y - st.y, tmpPos.z);
  st.dash = { id, t: 0, dur: dashTime(dist) * (m?.dashScale ?? 1), e: 0, bl: false };
  if (b.phase === 'absorb' || b.phase === 'back') st.bl = { phase: 'idle', t: 0, target: null };
  return true;
}

/** the collect button (landscape): the creature in front that is easiest to go for — nearest, and near your line of flight */
export function nearestTarget(st: TripState, m: TripSkinMotion): Creature | null {
  let best: Creature | null = null;
  let score = Infinity;
  for (const it of st.world.creaturesNear(st.frame, m.captureRange)) {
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

/** the soft compass: the way home — My Tree (the return point) — its distance (arc) and bearing relative to your heading (+ = to the right) */
export function compass(st: TripState): { dist: number; bearing: number; kind: 'home' } | null {
  const home = st.world.home();
  if (!home) return null;
  const L = toLocal(st.frame, home.dir, st.world.R, LOC);
  return { dist: L.arc, bearing: Math.atan2(L.x, -L.z), kind: 'home' };
}
/** the nearest friend's tree not visited yet (a second, quieter target), same shape */
export function friendCompass(st: TripState): { dist: number; bearing: number } | null {
  const lm = st.world.nearestFriendTree(st.frame);
  if (!lm) return null;
  const L = toLocal(st.frame, lm.dir, st.world.R, LOC);
  return { dist: L.arc, bearing: Math.atan2(L.x, -L.z) };
}
/** is the player at home (within `r` of My Tree's trunk)? */
export const nearHome = (st: TripState, r = 60) => toLocal(st.frame, st.world.home().dir, st.world.R, LOC).arc < r;
/** mark friends' trees you have reached (call a few times a second) */
export function visitLandmarks(st: TripState): number {
  for (const lm of st.world.landmarks()) {
    if (lm.home || st.world.visited.has(lm.id)) continue;
    if (toLocal(st.frame, lm.dir, st.world.R, LOC).arc < 75) {
      st.world.visited.add(lm.id);
      return lm.id;
    }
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
