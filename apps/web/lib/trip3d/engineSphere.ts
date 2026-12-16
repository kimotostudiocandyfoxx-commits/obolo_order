/**
 * The shared trip engine, CLOSED-SPHERE variant (client 2026-12-16: a small planet you can circle, home — "My Tree" — at its
 * centre). Same game as ./engine.ts (hold to fly and steer, tap anything drawn to dash to it, Bluena collects, combo, population
 * rule, finale, compass) but on a planet turned under the player (world/sphere.ts Frame) instead of an endless flat plane.
 * Pure state + maths only (no three.js, no DOM); unit-tested in engineSphere.test.ts. A skin adopts it with `skin.sphere` + `canvas: 'sphere'`.
 * The flat engine and its skins (Saturn's roll, Neptune's sea) are untouched; see design/spec/trip-engine.md "球の世界".
 */
import { ABSORB_CUT, BL_ABSORB, BL_BACK, BL_OUT, COMBO_GAP, DASH_STOP, FINALE_BURST, dashTime, seeded, type Bluena, type CollectedWork, type EndReason, type TripInput, type TripSkinMotion } from './engine';
import { terrainAt } from './world/terrain';
import { SphereWorld, advanceFrame, fromLocal, offsetDir, orthonormalize, sphereCreatureAt, sphereStartFrame, toLocal, turnFrame, hash32, type Frame, type SphereCfg, type SphereCreature, type SphereDecor, type V3 } from './world';

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

export type SphereTripState = {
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
  world: SphereWorld;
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
  /** the sky layer (above My Tree's crown, above the clouds): the tap-dash to a genre island, and where you are */
  sky: { dash: { i: number; t: number; dur: number; e: number } | null; at: number | null; atT: number; broke: boolean; brokeAt: number };
  ended: boolean;
  reason: EndReason | null;
};

/** the forest's canopy tops out here (the highest crown is My Tree's); the cloud layer sits above it, and the sky world above that */
export const CANOPY_TOP = 80;
/** is this altitude up in the sky world (above the cloud layer)? */
export const inSky = (cfg: SphereCfg, y: number) => !!cfg.sky && y > cfg.sky.cloud[1] + 4;

export function startSphereTrip(m: TripSkinMotion, cfg: SphereCfg, selfMini = 2): SphereTripState {
  const world = new SphereWorld(cfg, selfMini);
  return {
    t: 0,
    frame: sphereStartFrame(cfg),
    y: m.startY ?? m.yRange[0] + 22,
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
    sky: { dash: null, at: null, atT: -99, broke: false, brokeAt: -1 },
    ended: false,
    reason: null,
  };
}

const LOC = { x: 0, z: 0, arc: 0 };
/** a planet direction in the player's local flat frame (x right, z −forward) */
export const localOfSphere = (st: SphereTripState, dir: V3, out = { x: 0, z: 0, arc: 0 }) => toLocal(st.frame, dir, st.world.R, out);

/** turn left by `ang` (rad); the camera follows through `mv` */
function turnSphere(st: SphereTripState, ang: number) {
  st.frame = turnFrame(st.frame, ang);
  st.mv.th += ang;
}
/** move the player by a local displacement (x right, z back) along the ground; the camera follows through `mv` */
function moveLocalSphere(st: SphereTripState, x: number, z: number) {
  const d = Math.hypot(x, z);
  if (d < 1e-9) return;
  st.frame = advanceFrame(st.frame, Math.atan2(x, -z), d / st.world.R);
  const th = st.mv.th;
  st.mv.tx += x * Math.cos(th) + z * Math.sin(th);
  st.mv.tz += -x * Math.sin(th) + z * Math.cos(th);
}

/** advance one frame */
export function stepSphere(st: SphereTripState, inp: TripInput, dt: number, m: TripSkinMotion): SphereTripState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  st.mv = { tx: 0, tz: 0, th: 0 };
  // a new finger-hold hands control back to steering at once
  if (st.dash && inp.hold && st.dash.t > 0.08) cancelSphereDash(st);
  if (st.sky.dash && inp.hold && st.sky.dash.t > 0.08) st.sky.dash = null;
  if (st.sky.dash) {
    stepSkyDash(st, dt, m);
  } else if (st.dash) {
    stepSphereDash(st, dt, m);
  } else {
    const hold = inp.hold && !st.ended;
    const want = hold ? m.speed : 0;
    st.speed += (want - st.speed) * ease(m.accel, dt);
    if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
    // turning: the finger's side turns you (eased in and out so a turn starts and ends softly); no turning when not holding
    const wantTurn = hold ? -clamp(inp.dx, -1, 1) * m.turn : 0;
    st.yawRate += (wantTurn - st.yawRate) * ease(3.2, dt);
    turnSphere(st, st.yawRate * dt);
    moveLocalSphere(st, 0, -st.speed * dt);
    st.flown += st.speed * dt;
    // climbing: finger up/down; gentle, and the band's edges let go softly
    const wy = hold ? clamp(inp.dy, -1, 1) * m.steer : 0;
    st.vy += (wy - st.vy) * ease(4, dt);
    st.y = clamp(st.y + st.vy * dt, m.yRange[0], m.yRange[1]);
  }
  st.frame = orthonormalize(st.frame);
  st.world.active(st.frame);
  // ground clearance: over a mountain the player is lifted above the ground (the terrain is analytic: see world/terrain.ts)
  if (st.world.cfg.terrain) {
    const gh = terrainAt(st.world.cfg.terrain, st.frame.P).h;
    const floor = Math.max(0, gh) + 5;
    if (st.y < floor) st.y += (floor - st.y) * ease(8, dt);
  }
  if (!st.sky.broke && inSky(st.world.cfg, st.y)) (st.sky.broke = true), (st.sky.brokeAt = st.t);
  pushOutOfTrunksSphere(st);
  topUpSphereCreatures(st, m);
  stepSphereFinale(st, m);
  if (!st.ended && st.t >= m.duration + 25) endSphere(st, 'time');
  stepSphereBluena(st, dt);
  return st;
}

const tmpPos = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };

/** tap a sky island: auto-dash up to it (the same eased, short flight as a creature dash, a bit longer for the distance); false if there is none or no sky */
export function flyToIsland(st: SphereTripState, i: number, m?: TripSkinMotion): boolean {
  const isl = st.world.islands[i];
  if (!isl || st.ended) return false;
  if (st.dash) cancelSphereDash(st);
  const L = toLocal(st.frame, isl.dir, st.world.R, LOC);
  const dist = Math.hypot(L.x, L.z, isl.y - st.y);
  st.sky.dash = { i, t: 0, dur: clamp(dashTime(dist) * 1.25, 1.1, 2.7) * (m?.dashScale ?? 1), e: 0 };
  st.queue = null;
  return true;
}
function stepSkyDash(st: SphereTripState, dt: number, m: TripSkinMotion) {
  const d = st.sky.dash!;
  const isl = st.world.islands[d.i];
  d.t += dt;
  if (!isl) return void (st.sky.dash = null);
  const L = toLocal(st.frame, isl.dir, st.world.R, LOC);
  const len = Math.max(0.001, Math.hypot(L.x, L.z));
  // hover above the island's top, a little short of its centre
  const stop = Math.min(len * 0.5, isl.scale * 1.8);
  const gx = L.x - (L.x / len) * stop;
  const gz = L.z - (L.z / len) * stop;
  const gy = clamp(isl.y + isl.scale * 1.1, m.yRange[0], m.yRange[1]);
  const k = Math.min(1, d.t / d.dur);
  const e = easeIO(k);
  const f = e >= 1 ? 1 : clamp((e - d.e) / (1 - d.e), 0, 1);
  d.e = e;
  moveLocalSphere(st, gx * f, gz * f);
  const py = st.y;
  st.y += (gy - st.y) * f;
  turnSphere(st, -Math.atan2(L.x, -L.z) * (1 - Math.exp(-6 * dt)));
  st.yawRate = 0;
  st.speed = dt > 0 ? (Math.hypot(gx, gz) * f) / dt : st.speed;
  st.vy = dt > 0 ? (st.y - py) / dt : 0;
  st.flown += Math.hypot(gx, gz) * f;
  if (k >= 1) {
    st.sky.dash = null;
    st.sky.at = d.i;
    st.sky.atT = st.t;
    st.speed = Math.min(st.speed, m.speed) * 0.4;
    st.vy = 0;
  }
}
const easeIO = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);

/** fly toward the tapped creature: eased, a fixed short time, turning to face it; Bluena goes out just before arriving; keeps the heading and some speed after */
function stepSphereDash(st: SphereTripState, dt: number, m: TripSkinMotion) {
  const d = st.dash!;
  const c = st.world.creature(d.id);
  d.t += dt;
  if (!c) return cancelSphereDash(st);
  sphereCreatureAt(c, st.t, st.frame, st.world.R, tmpPos);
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
  moveLocalSphere(st, gx * f, gz * f);
  const py = st.y;
  st.y += (gy - st.y) * f;
  // face the creature (the short way, quickly at first, so the camera swings behind us)
  const az = Math.atan2(tmpPos.x, -tmpPos.z);
  turnSphere(st, -az * (1 - Math.exp(-7 * dt)));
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
    sphereCreatureAt(c, st.t, st.frame, st.world.R, tmpPos);
    turnSphere(st, -Math.atan2(tmpPos.x, -tmpPos.z));
    st.yawRate = 0;
    st.speed = Math.min(st.speed, m.speed) * 0.8;
    st.vy = 0;
  }
}
function cancelSphereDash(st: SphereTripState) {
  const d = st.dash;
  st.dash = null;
  if (d && st.bl.phase === 'out' && st.bl.target === d.id) {
    // we left before arriving: Bluena comes home without it
    st.bl = { phase: 'back', t: 0, target: null };
  }
}

/** soft collision: great trunks and crowns push you sideways (you never fly through a tree; go round, or rise above the crown) */
function pushOutOfTrunksSphere(st: SphereTripState) {
  const W = st.world;
  const test = (d: SphereDecor) => {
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
    moveLocalSphere(st, (-L.x / dd) * (rr - dist), (-L.z / dd) * (rr - dist));
    st.speed *= 0.985;
    // glide round it: bend the heading away from the trunk, so a straight flight at it slides past
    const into = -L.z / dd; // 1 = flying straight at the trunk
    if (into > 0.05) turnSphere(st, (L.x > 0 ? 1 : -1) * Math.min(1, into * 1.4) * 0.045);
  };
  for (const c of W.active(st.frame)) {
    if (c.decor.length === 0) continue;
    const near = toLocal(st.frame, c.center, W.R, LOC);
    if (Math.hypot(near.x, near.z) > W.cfg.view + 150) continue;
    for (const d of c.decor) if (d.solid || d.crown) test(d);
  }
  for (const d of W.extraDecor) if (d.solid || d.crown) test(d);
}

const liveTmp: SphereCreature[] = [];
/**
 * The population rule: keep 6–12 characters alive around you, and always a few IN FRONT of you (collecting is the game): when too
 * few (you collected them) new ones appear AHEAD, among and above the trees.
 */
function topUpSphereCreatures(st: SphereTripState, m: TripSkinMotion) {
  const W = st.world;
  const slot = Math.floor(st.t * 2);
  if (slot === Math.floor((st.t - 0.02) * 2) && st.t > 0.1) return;
  // forget spawned ones far behind
  for (let i = W.extraCreatures.length - 1; i >= 0; i--) {
    const c = W.extraCreatures[i];
    if (c.id <= -1000 && (W.taken.has(c.id) || toLocal(st.frame, c.dir, W.R, LOC).arc > 300)) W.extraCreatures.splice(i, 1);
  }
  const sky = inSky(W.cfg, st.y);
  const live = W.creaturesNear(st.frame, 180, liveTmp).filter((c) => (c.y > W.cfg.sky!.cloud[1] - 10 && !!W.cfg.sky) === sky);
  let front = 0;
  for (const c of live) {
    const L = toLocal(st.frame, c.dir, W.R, LOC);
    if (L.arc > 30 && L.arc < 150 && Math.abs(Math.atan2(L.x, -L.z)) < 0.8) front++;
  }
  if (live.length >= 8 && front >= 4) return;
  for (let rep = 0; rep < (front < 2 ? 2 : 1); rep++) {
    const h = hash32(W.cfg.seed, st.spawned, 991);
    const u = (n: number) => ((hash32(h, n, 7) >>> 0) % 10000) / 10000;
    // more of them right in front of the camera (the game is collecting): inside the cone ahead, near enough to tap and reach in ~1 s
    const az = (u(1) - 0.5) * (front < 4 ? 0.9 : 2.4);
    const dist = 48 + u(2) * 62;
    const story = u(3) < 0.15;
    let who = 1 + Math.floor(u(4) * (story ? 12 : 7));
    if (!story && who >= W.selfMini) who++;
    W.extraCreatures.push({ id: -1000 - st.spawned++, dir: fromLocal(st.frame, Math.sin(az) * dist, -Math.cos(az) * dist, W.R), y: sky ? W.cfg.sky!.cloud[1] + 30 + u(5) * 80 : Math.max(m.yRange[0] + 8, Math.min((W.cfg.sky ? W.cfg.sky.cloud[0] - 70 : CANOPY_TOP) - 6, st.y - 14 + u(5) * 34)), kind: story ? 'story' : 'mini', who: story ? who - 1 : who, view: 'side', heading: u(6) * 6.28, phase: u(7) * 6.28, work: Math.floor(u(8) * 12), radius: 0.8 + u(9) * 1.6 });

  }
}

function endSphere(st: SphereTripState, why: EndReason) {
  if (st.ended) return;
  st.ended = true;
  st.reason = why;
}
/** the exit button */
export const exitSphereTrip = (st: SphereTripState) => endSphere(st, 'exit');

/** the finale: near the end the way home lights up — a ring of friends and islands appears round My Tree; reaching it ends the trip with a burst */
function stepSphereFinale(st: SphereTripState, m: TripSkinMotion) {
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
  if (fn && fn.arrived >= 0 && st.t - fn.arrived >= FINALE_BURST && st.bl.phase === 'idle') endSphere(st, 'finale');
}

function stepSphereBluena(st: SphereTripState, dt: number): void {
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
    captureSphere(st, id, null as unknown as TripSkinMotion);
  }
}

/** distance from you (arc, plus the height difference) and the angle off your heading (rad, 0 = dead ahead) to a planet point at altitude y */
export function relToSphere(st: SphereTripState, c: { dir: V3; y: number }) {
  const L = toLocal(st.frame, c.dir, st.world.R, LOC);
  return { dist: Math.hypot(L.arc, c.y - st.y), ang: Math.abs(Math.atan2(L.x, -L.z)) };
}

/** can this creature be tapped now? Anything drawn can — no reach limit. Only: still free, the trip is on, and it is not already the one we are going for */
export function canCaptureSphere(st: SphereTripState, it: SphereCreature, _m?: TripSkinMotion): boolean {
  if (st.world.taken.has(it.id) || st.ended) return false;
  if (st.dash?.id === it.id) return false;
  return !(st.bl.target === it.id && st.bl.phase !== 'back' && st.bl.phase !== 'idle');
}

/**
 * A tap on a creature (anywhere on screen): start the auto-dash toward it. If Bluena is mid-catch the tap waits for its
 * turnSphere (one slot, the latest tap wins); a tap during another dash simply retargets.
 */
export function captureSphere(st: SphereTripState, id: number, m: TripSkinMotion): boolean {
  const it = st.world.creature(id);
  if (!it || !canCaptureSphere(st, it)) return false;
  const b = st.bl;
  const busy = b.phase === 'out' || (b.phase === 'absorb' && b.t < ABSORB_CUT);
  if (busy) {
    st.queue = id;
    return true;
  }
  sphereCreatureAt(it, st.t, st.frame, st.world.R, tmpPos);
  const dist = Math.hypot(tmpPos.x, tmpPos.y - st.y, tmpPos.z);
  st.dash = { id, t: 0, dur: dashTime(dist) * (m?.dashScale ?? 1), e: 0, bl: false };
  if (b.phase === 'absorb' || b.phase === 'back') st.bl = { phase: 'idle', t: 0, target: null };
  return true;
}

/** the collect button (landscape): the creature in front that is easiest to go for — nearest, and near your line of flight */
export function nearestTargetSphere(st: SphereTripState, m: TripSkinMotion): SphereCreature | null {
  let best: SphereCreature | null = null;
  let score = Infinity;
  for (const it of st.world.creaturesNear(st.frame, m.captureRange)) {
    if (!canCaptureSphere(st, it)) continue;
    const r = relToSphere(st, it);
    if (r.ang > 1.2) continue;
    const sc = r.dist + r.ang * 6;
    if (sc < score) (score = sc), (best = it);
  }
  return best;
}

/** 0..1 how far through the trip's time */
export const progress = (st: SphereTripState, m: TripSkinMotion) => clamp(st.t / m.duration, 0, 1);

/** the soft compass: the way home — My Tree (the return point) — its distance (arc) and bearing relative to your heading (+ = to the right) */
export function compassSphere(st: SphereTripState): { dist: number; bearing: number; kind: 'home' } | null {
  const home = st.world.home();
  if (!home) return null;
  const L = toLocal(st.frame, home.dir, st.world.R, LOC);
  return { dist: L.arc, bearing: Math.atan2(L.x, -L.z), kind: 'home' };
}
/** the nearest friend's tree not visited yet (a second, quieter target), same shape */
export function friendCompassSphere(st: SphereTripState): { dist: number; bearing: number } | null {
  const lm = st.world.nearestFriendTree(st.frame);
  if (!lm) return null;
  const L = toLocal(st.frame, lm.dir, st.world.R, LOC);
  return { dist: L.arc, bearing: Math.atan2(L.x, -L.z) };
}
/** is the player at home (within `r` of My Tree's trunk)? */
export const nearHomeSphere = (st: SphereTripState, r = 60) => toLocal(st.frame, st.world.home().dir, st.world.R, LOC).arc < r;
/** mark friends' trees you have reached (call a few times a second) */
export function visitSphereLandmarks(st: SphereTripState): number {
  for (const lm of st.world.landmarks()) {
    if (lm.home || st.world.visited.has(lm.id)) continue;
    if (toLocal(st.frame, lm.dir, st.world.R, LOC).arc < 75) {
      st.world.visited.add(lm.id);
      return lm.id;
    }
  }
  return 0;
}


/** the end-of-trip summary: how many things were put in Bluena, how long, how far and how many friends' trees were reached */
export const sphereSummary = (st: SphereTripState) => ({ count: st.collected.filter((c) => !c.removed).length, works: st.collected.filter((c) => !c.removed).map((c) => c.work), seconds: Math.round(st.t), flown: Math.round(st.flown), landmarks: st.world.visited.size });
/** 0..1 how far through the trip's time */
export const sphereProgress = (st: SphereTripState, m: TripSkinMotion) => clamp(st.t / m.duration, 0, 1);
