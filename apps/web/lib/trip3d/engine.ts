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
import { World, creatureAt, creatureId, hash32, type Creature, type WorldCfg } from './world';
import { RING_HIT, RING_LIFT, groundH, newRollState, ringsNear, wantDir, type RingPad, type RollCfg, type RollState } from './roll';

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
  /** the medium's inertia (movement family 'fly' presets): how fast turning / climbing ease in and out (1/s). Air (Jupiter) 3.2 / 4; water (Neptune) is heavier, 2.2 / 2.6 */
  turnEase?: number;
  climbEase?: number;
  /** where the trip starts (height); default = the band's floor + 22 (above the Jupiter forest) */
  startY?: number;
  /** the steering scheme (controls.ts): legacy | a | b | c; default legacy */
  ctl?: 'legacy' | 'a' | 'b' | 'c' | 'slow';
  /** the cruising height the flight settles toward (simple Jupiter: a low band, coming down needs no input) */
  cruiseY?: number;
  /** where new outer trees grow: near | mid | far (simple Jupiter; ?spawn=) */
  spawn?: 'near' | 'mid' | 'far';
  /** calm mode stretches tap-dashes (1 = normal) */
  dashScale?: number;
  /** set = the ground-rolling kind of trip (Saturn's kororin race): momentum, terrain, jumps, boost rings (see ./roll.ts); unset = free flight */
  roll?: RollCfg;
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
  /** creatures spawned ahead to keep the sky lively (ids −1000, −1001 …) */
  spawned: number;
  finale: { x: number; z: number; arrived: number; /** where the arrival burst opens (in front of you) */ bx: number; bz: number } | null;
  /** the automatic dash toward a tapped creature (null when steering) */
  dash: { id: number; t: number; dur: number; sx: number; sy: number; sz: number; syaw: number; bl: boolean; /** sideways detour round a trunk, eased back out */ ox: number; oz: number } | null;
  /** one tap waiting for Bluena to be free (taps in a chain) */
  queue: number | null;
  /** chained catches: how many in a row (a catch within COMBO_GAP seconds of the last), and when the last one landed */
  combo: number;
  lastCatch: number;
  /** rolling trips only: velocity, camera heading, boost… (null in flight) */
  roll: RollState | null;
  ended: boolean;
  reason: EndReason | null;
};
/** what the controls hand the engine each frame: holding moves you and steers toward (dx, dy) ∈ [−1, 1] (right +, up +) */
/** `ctl` = the finger's offset from your figure (right +, up +, in reaches) for the steering schemes (controls.ts); dx/dy stay for the legacy scheme */
export type TripInput = { hold: boolean; dx: number; dy: number; ctl?: { fx: number; up: number } };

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
  // a rolling trip starts a little way from the member's own monument at the centre, facing it
  if (m.roll) world.extraDecor.push({ card: m.roll.homeCard, tint: 0.5, x: 0, y: 0, z: 0, scale: m.roll.homeScale, phase: 0, flip: false, landmark: true, solid: m.roll.homeScale * 0.3, top: 999 });
  return {
    t: 0,
    x: 0,
    y: m.roll ? groundH(cfg.seed, cfg.cell, m.roll, 0, 26) + m.roll.r : m.startY ?? m.yRange[0] + 22,
    z: m.roll ? 26 : 0,
    yaw: 0,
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
    roll: m.roll ? newRollState() : null,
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
    topUpCreatures(st, m);
    if (!st.ended && st.t >= m.duration + 25) end(st, 'time');
    stepFinale(st, m);
    stepBluena(st, dt);
    return st;
  }
  if (m.roll) {
    rollMove(st, inp, dt, m, m.roll);
    st.world.active(st.x, st.z);
    topUpCreatures(st, m);
    stepFinale(st, m);
    if (!st.ended && st.t >= m.duration + 25) end(st, 'time');
    stepBluena(st, dt);
    return st;
  }
  const hold = inp.hold && !st.ended;
  const want = hold ? m.speed : 0;
  st.speed += (want - st.speed) * ease(m.accel, dt);
  if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
  // turning: the finger's side turns you (eased in and out so a turn starts and ends softly); no turning when not holding
  const wantTurn = hold ? -clamp(inp.dx, -1, 1) * m.turn : 0;
  st.yawRate += (wantTurn - st.yawRate) * ease(m.turnEase ?? 3.2, dt);
  st.yaw += st.yawRate * dt;
  const f = fwd(st.yaw);
  st.x += f.x * st.speed * dt;
  st.z += f.z * st.speed * dt;
  st.flown += st.speed * dt;
  // climbing: finger up/down; gentle, and the band's edges let go softly
  const wy = hold ? clamp(inp.dy, -1, 1) * m.steer : 0;
  st.vy += (wy - st.vy) * ease(m.climbEase ?? 4, dt);
  st.y = clamp(st.y + st.vy * dt, m.yRange[0], m.yRange[1]);
  st.world.active(st.x, st.z);
  pushOutOfTrunks(st);
  topUpCreatures(st, m);
  stepFinale(st, m);
  if (!st.ended && st.t >= m.duration + 25) end(st, 'time');
  stepBluena(st, dt);
  return st;
}

/**
 * Rolling (see ./roll.ts): the finger gives a direction on the ground (its "up" is the camera's forward); the ball accelerates
 * that way and keeps its momentum; slopes pull it; a crest or a mound can throw it into the air; a boost ring multiplies
 * the top speed for a moment; rocks bump it. The heading `yaw` follows the velocity and the camera follows the heading slowly.
 */
function rollMove(st: TripState, inp: TripInput, dt: number, m: TripSkinMotion, c: RollCfg) {
  const R = st.roll!;
  const W = st.world;
  const seed = W.cfg.seed;
  const cell = W.cfg.cell;
  const hold = inp.hold && !st.ended;
  const g0 = groundH(seed, cell, c, st.x, st.z) + c.r;
  const grounded = st.y <= g0 + 0.08 && st.vy <= 1.5;
  R.air = !grounded;
  let ax = 0;
  let az = 0;
  if (hold) {
    const w = wantDir(R.camYaw, inp.dx, inp.dy);
    ax = w.x * w.k * c.accel;
    az = w.z * w.k * c.accel;
  }
  if (grounded) {
    const e = 0.6;
    const gx = (groundH(seed, cell, c, st.x + e, st.z) - groundH(seed, cell, c, st.x - e, st.z)) / (2 * e);
    const gz = (groundH(seed, cell, c, st.x, st.z + e) - groundH(seed, cell, c, st.x, st.z - e)) / (2 * e);
    ax -= gx * c.slope;
    az -= gz * c.slope;
  } else (ax *= 0.3), (az *= 0.3);
  R.boost = Math.max(0, R.boost - dt);
  const vmax = m.speed * (R.boost > 0 ? c.boostMul : 1);
  R.vx += ax * dt;
  R.vz += az * dt;
  const drag = grounded ? (hold ? c.drag : c.drag * 2.2) : 0.12;
  const k = Math.exp(-drag * dt);
  R.vx *= k;
  R.vz *= k;
  let sp = Math.hypot(R.vx, R.vz);
  if (sp > vmax) {
    const s2 = (vmax + (sp - vmax) * Math.exp(-2.2 * dt)) / sp;
    R.vx *= s2;
    R.vz *= s2;
    sp = Math.hypot(R.vx, R.vz);
  }
  const x0 = st.x;
  const z0 = st.z;
  st.x += R.vx * dt;
  st.z += R.vz * dt;
  pushOutOfTrunks(st);
  // bump: the push-out direction is the rock's surface; bounce the velocity off it a little
  const px = st.x - (x0 + R.vx * dt);
  const pz = st.z - (z0 + R.vz * dt);
  const pl = Math.hypot(px, pz);
  if (pl > 1e-4) {
    const nx = px / pl;
    const nz = pz / pl;
    const vn = R.vx * nx + R.vz * nz;
    if (vn < 0) {
      R.vx -= 1.35 * vn * nx;
      R.vz -= 1.35 * vn * nz;
      if (st.t - R.bumpAt > 0.4 && -vn > 2) R.bumpAt = st.t;
    }
  }
  st.flown += Math.hypot(st.x - x0, st.z - z0);
  // vertical: gravity, the ground, and carrying the ground's own rise over a crest
  const g1 = groundH(seed, cell, c, st.x, st.z) + c.r;
  const vyPrev = st.vy;
  st.vy -= c.gravity * dt;
  let y = st.y + st.vy * dt;
  if (y <= g1) {
    if (R.air && vyPrev < -4) {
      R.landAt = st.t;
      R.landK = Math.min(1, -vyPrev / 14);
    }
    st.vy = Math.max(-3, Math.min(14, (g1 - st.y) / Math.max(dt, 1e-3)));
    y = g1;
  }
  st.y = y;
  // heading and camera
  sp = Math.hypot(R.vx, R.vz);
  st.speed = sp;
  if (sp > 1.4) {
    const want = Math.atan2(-R.vx, -R.vz);
    const d = Math.atan2(Math.sin(want - st.yaw), Math.cos(want - st.yaw));
    st.yaw += d * (1 - Math.exp(-5 * dt));
    st.yawRate = d * 5;
  } else st.yawRate *= 0.9;
  const cd = Math.atan2(Math.sin(st.yaw - R.camYaw), Math.cos(st.yaw - R.camYaw));
  R.camYaw += cd * (1 - Math.exp(-(sp > 1.4 ? 1.7 : 0.4) * dt));
  // boost rings
  for (const r of ringsNear(seed, cell, c, st.x, st.z, ringTmp)) {
    if (R.ringsHit.has(r.id)) continue;
    const gy = groundH(seed, cell, c, r.x, r.z) + RING_LIFT;
    if (Math.hypot(st.x - r.x, st.z - r.z) < RING_HIT && Math.abs(st.y - gy) < 3.4) {
      R.ringsHit.add(r.id);
      R.rings++;
      R.boost = c.boostTime;
      R.ringAt = st.t;
      R.ringPos = { x: r.x, y: gy, z: r.z };
      const f = fwd(st.yaw);
      const s3 = Math.max(sp, m.speed * 0.8) * 1.25;
      R.vx = f.x * s3;
      R.vz = f.z * s3;
    }
  }
  if (R.ringsHit.size > 400) R.ringsHit.clear();
}
const ringTmp: RingPad[] = [];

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
  const gy = m.roll ? groundH(st.world.cfg.seed, st.world.cfg.cell, m.roll, gx, gz) + m.roll.r : clamp(tmpPos.y - 0.4, m.yRange[0], m.yRange[1]);
  const k = Math.min(1, d.t / d.dur);
  const e = easeIO(k);
  const px = st.x;
  const pz = st.z;
  const bx = d.sx + (gx - d.sx) * e;
  const bz = d.sz + (gz - d.sz) * e;
  if (k >= 0.97) (d.ox = 0), (d.oz = 0);
  st.x = bx + d.ox;
  st.z = bz + d.oz;
  pushOutOfTrunks(st);
  // keep the detour, easing it away toward arrival
  d.ox = (st.x - bx) * Math.exp(-2.5 * dt);
  d.oz = (st.z - bz) * Math.exp(-2.5 * dt);
  const py = st.y;
  st.y = d.sy + (gy - d.sy) * e + (m.roll ? Math.sin(Math.PI * k) * m.roll.hop : 0);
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
    if (st.roll) syncRoll(st);
  }
}
/** a rolling trip's velocity follows the heading and speed (after a dash, or when one is cancelled) */
function syncRoll(st: TripState) {
  const f = fwd(st.yaw);
  st.roll!.vx = f.x * st.speed;
  st.roll!.vz = f.z * st.speed;
  st.roll!.air = false;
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
  if (st.roll) syncRoll(st);
}

/** soft collision: great trunks and crowns push you sideways (you never fly through a tree; go round, or rise above the crown) */
function pushOutOfTrunks(st: TripState) {
  const W = st.world;
  const test = (d: { x: number; z: number; solid?: number; top?: number; crown?: { y0: number; y1: number; r: number } }) => {
    let r = 0;
    if (d.solid && st.y <= (d.top ?? 0)) r = d.solid;
    if (d.crown && st.y >= d.crown.y0 - 2 && st.y <= d.crown.y1 + 1) r = Math.max(r, d.crown.r + 7); // + the camera behind you
    if (!r) return;
    const dx = st.x - d.x;
    const dz = st.z - d.z;
    const rr = r + (st.roll ? 1.3 : 8); // trunks keep you (and the camera behind you) well clear; a rolling ball only needs its own size
    const dist2 = dx * dx + dz * dz;
    if (dist2 >= rr * rr) return;
    const dist = Math.sqrt(dist2) || 0.001;
    // slide out along the surface
    st.x = d.x + (dx / dist) * rr;
    st.z = d.z + (dz / dist) * rr;
    st.speed *= 0.985;
    // glide round it: turn the heading toward the tangent (the side we are already leaning to), so a straight flight at a trunk slides past
    const f = fwd(st.yaw);
    const into = -(f.x * dx + f.z * dz) / dist; // 1 = flying straight at the trunk
    if (into > 0.05) {
      const side = f.x * dz - f.z * dx >= 0 ? -1 : 1; // on the right of it → bear right (yaw falls)
      st.yaw += side * Math.min(1, into * 1.4) * 0.045;
    }
  };
  for (const c of W.active(st.x, st.z)) {
    if (Math.abs(c.cx * W.cfg.cell + W.cfg.cell / 2 - st.x) > W.cfg.cell * 3.2 || Math.abs(c.cz * W.cfg.cell + W.cfg.cell / 2 - st.z) > W.cfg.cell * 3.2) continue;
    for (const d of c.decor) test(d);
  }
  for (const d of W.extraDecor) test(d);
}

const liveTmp: Creature[] = [];
/** the population rule: keep 6–12 characters alive around you; when too few (you collected them) new ones appear AHEAD, among and above the trees */
function topUpCreatures(st: TripState, m: TripSkinMotion) {
  const W = st.world;
  const slot = Math.floor(st.t * 2);
  if (slot === Math.floor((st.t - 0.02) * 2) && st.t > 0.1) return;
  // forget spawned ones far behind
  for (let i = W.extraCreatures.length - 1; i >= 0; i--) {
    const c = W.extraCreatures[i];
    if (c.id <= -1000 && (W.taken.has(c.id) || (c.x - st.x) ** 2 + (c.z - st.z) ** 2 > 260 * 260)) W.extraCreatures.splice(i, 1);
  }
  const sp = W.cfg.creatures.spawn ?? [95, 150];
  const live = W.creaturesNear(st.x, st.z, sp[1] + 30, liveTmp).length;
  if (live >= 6) return;
  const h = hash32(W.cfg.seed, st.spawned, 991);
  const u = (n: number) => ((hash32(h, n, 7) >>> 0) % 10000) / 10000;
  const f = fwd(st.yaw + (u(1) - 0.5) * 1.6);
  const dist = (m.roll ? 80 : sp[0]) + u(2) * (m.roll ? 55 : sp[1] - sp[0]);
  const story = !m.roll && u(3) < 0.15;
  let who = 1 + Math.floor(u(4) * (story ? 12 : 7));
  if (!story && who >= W.selfMini) who++;
  const gd = W.cfg.creatures.ground;
  const sy = gd && !story ? gd[0] + u(5) * (gd[1] - gd[0]) : gd ? W.cfg.creatures.y[0] + u(5) * (W.cfg.creatures.y[1] - W.cfg.creatures.y[0]) : m.roll ? 0 : m.yRange[0] + 8 + u(5) * (m.yRange[1] - m.yRange[0] - 14);
  W.extraCreatures.push({ id: -1000 - st.spawned++, still: !!gd && !story, x: st.x + f.x * dist, y: sy, z: st.z + f.z * dist, kind: story ? 'story' : 'mini', who: story ? who - 1 : who, view: 'side', heading: u(6) * 6.28, phase: u(7) * 6.28, work: Math.floor(u(8) * 12), radius: 0.8 + u(9) * 1.6 });
}
void creatureId;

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
    const fx = st.x + f.x * 190;
    const fz = st.z + f.z * 190;
    st.finale = { x: fx, z: fz, arrived: -1, bx: fx, bz: fz };
    if (m.roll) {
      // a rolling trip's finale: a great gate on the ground with a ring of kororins round it
      w.extraDecor.push({ card: m.roll.gateCard, tint: 0.5, x: fx, y: 0, z: fz, scale: m.roll.gateScale, phase: 0, flip: false, landmark: true });
      const n = 14;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const rr = 16 + (k % 3) * 5;
        const r = seeded(1000 + k);
        w.extraCreatures.push({ id: -1 - k, x: fx + Math.cos(a) * rr, y: 0, z: fz + Math.sin(a) * rr, kind: 'mini', who: 1 + (k % 8), view: 'side', heading: a + Math.PI / 2, phase: r() * 6.28, work: k % 12, radius: 1.2 });
      }
      return;
    }
    if (w.cfg.finale) for (const pr of w.cfg.finale.props) w.extraDecor.push({ card: pr.card, tint: 0.5, x: fx + pr.dx, y: pr.y, z: fz + pr.dz, scale: pr.scale, phase: pr.dx, flip: pr.dx < 0, landmark: true });
    const gt = (model: number, x: number, z: number, h: number) => ({ card: -1, model, tint: 0.5, x, y: 0, z, scale: h, phase: 0, flip: false, landmark: true, solid: 0.085 * h, top: 0.55 * h, crown: { y0: 0.5 * h, y1: h, r: 0.46 * h } });
    if (!w.cfg.finale) w.extraDecor.push(gt(0, fx, fz, 260));
    if (!w.cfg.finale) for (let k = 0; k < 6; k++) w.extraDecor.push(gt(k % 2, fx + Math.cos(k * 1.05) * 150, fz + Math.sin(k * 1.05) * 150, 70 + (k % 3) * 12));
    if (!w.cfg.finale) for (let k = 0; k < 3; k++) w.extraDecor.push({ card: 2, tint: 0.5, x: fx + (k - 1) * 60, y: 90 + k * 20, z: fz + (k % 2 ? -70 : 60), scale: 5, phase: k, flip: k === 1, landmark: true });
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = 52 + (k % 3) * 9;
      const r = seeded(1000 + k);
      w.extraCreatures.push({ id: -1 - k, x: fx + Math.cos(a) * rr, y: w.cfg.creatures.ground ? w.cfg.creatures.ground[0] + (k % 3) : 24 + (k % 4) * 9, still: !!w.cfg.creatures.ground, z: fz + Math.sin(a) * rr, kind: 'mini', who: 1 + (k % 8), view: k % 3 === 0 ? 'back' : k % 3 === 1 ? 'side' : 'front', heading: a + Math.PI / 2, phase: r() * 6.28, work: k % 12, radius: 1.2 });
    }
  }
  const fn = st.finale;
  if (fn && fn.arrived < 0 && Math.hypot(st.x - fn.x, st.z - fn.z) < (m.roll ? m.roll.arrive : 80)) {
    fn.arrived = st.t;
    const f = fwd(st.yaw);
    fn.bx = st.x + f.x * 30;
    fn.bz = st.z + f.z * 30;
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
  st.dash = { id, t: 0, dur: dashTime(dist) * (m?.dashScale ?? 1), sx: st.x, sy: st.y, sz: st.z, syaw: st.yaw, bl: false, ox: 0, oz: 0 };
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
  const tgt = st.finale && st.finale.arrived < 0 ? st.finale : st.roll ? { x: 0, z: 0 } : st.world.nearestLandmark(st.x, st.z);
  if (!tgt) return null;
  const dx = tgt.x - st.x;
  const dz = tgt.z - st.z;
  const f = fwd(st.yaw);
  return { dist: Math.hypot(dx, dz), bearing: -Math.atan2(f.x * dz - f.z * dx, f.x * dx + f.z * dz) };
}
/** mark landmarks you have reached (call a few times a second) */
export function visitLandmarks(st: TripState): number {
  const lm = st.world.nearestLandmark(st.x, st.z, 3);
  if (lm && Math.hypot(lm.x - st.x, lm.z - st.z) < 75 && !st.world.visited.has(lm.id)) {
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
