/**
 * The shared trip engine, CLOSED-SPHERE variant (client 2026-12-16: a small planet you can circle, home — "My Tree" — at its
 * centre). Same game as ./engine.ts (hold to fly and steer, tap anything drawn to dash to it, Bluena collects, combo, population
 * rule, finale, compass) but on a planet turned under the player (world/sphere.ts Frame) instead of an endless flat plane.
 * Pure state + maths only (no three.js, no DOM); unit-tested in engineSphere.test.ts. A skin adopts it with `skin.sphere` + `canvas: 'sphere'`.
 * The flat engine and its skins (Saturn's roll, Neptune's sea) are untouched; see design/spec/trip-engine.md "球の世界".
 */
import { ABSORB_CUT, BL_ABSORB, BL_BACK, BL_OUT, COMBO_GAP, DASH_STOP, FINALE_BURST, dashTime, seeded, type Bluena, type CollectedWork, type EndReason, type TripInput, type TripSkinMotion } from './engine';
import { terrainAt } from './world/terrain';
import { isGentle, steerCommand } from './controls';
import { CATEGORIES, MAX_PUSHED, slotAzimuth, type PushedTree } from './categoryTrees';
import { arcDist } from './world';
import { SphereWorld, advanceFrame, fromLocal, offsetDir, tangentBasis, orthonormalize, sphereCreatureAt, sphereStartFrame, toLocal, turnFrame, hash32, type Frame, type SphereCfg, type SphereCreature, type SphereDecor, type V3 } from './world';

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
  /** the category trees alive now (simple world): My Tree's pushed ring + the wandering 2-3 that grow ahead of you */
  trees: CatTree[];
  /** which side a finger exactly behind you turns toward (kept so it does not flip) */
  ctlSign: number;
  /** the continuous tree flow: switched on once you have left My Tree's zone; last spawn time, rotating category pointer, recent categories */
  flowOn: boolean;
  /** the garden's fixed trees were placed */
  gardenSeeded: boolean;
  flow: { last: number; rotor: number; recent: number[] };
  spawnMode: 'near' | 'mid' | 'far';
  /** angular acceleration (rad/s2) of the heading, smoothed (the gentle schemes) */
  yawAcc: number;
  /** a visited member's butterflies round the home tree: the mini they wear and their fresh works (indices into the works list); null = My Tree's own friends */
  homeHost: { who: number; works: number[] } | null;
  /** the pushed list (shape stored per member: see categoryTrees.ts); the order is the slot order */
  pushed: PushedTree[];
  /** where the current wandering cluster stands (null before the first) and counters for deterministic choices / unique ids */
  cluster: { center: V3 | null; seq: number; uid: number; host: number; nextCheck: number };
  /** the sky layer (above My Tree's crown, above the clouds): the tap-dash to a genre island, and where you are */
  sky: { dash: { i: number; t: number; dur: number; e: number } | null; at: number | null; atT: number; broke: boolean; brokeAt: number };
  ended: boolean;
  reason: EndReason | null;
};

/** the forest's canopy tops out here (the highest crown is My Tree's); the cloud layer sits above it, and the sky world above that */
export const CANOPY_TOP = 80;
/** where a held flight settles in the steering schemes (a low flight over the plaza and the trees) */
const CRUISE_Y = 14;
/** is this altitude up in the sky world (above the cloud layer)? */
export const inSky = (cfg: SphereCfg, y: number) => !!cfg.sky && y > cfg.sky.cloud[1] + 4;

/** a category tree: grows from below in ~1 s (k 0→1), dissolves by strokes (k →0); its butterflies fly round it */
export type CatTree = { uid: number; cat: number; dir: V3; h: number; r: number; k: number; state: 'grow' | 'live' | 'dying'; pushed: boolean; born: number; nextFill: number };
export const CAT_TREE_H = 18;
export const TREE_GROW = 1.0;
export const TREE_DISSOLVE = 0.8;

export function startSphereTrip(m: TripSkinMotion, cfg: SphereCfg, selfMini = 2, opts: { pushed?: PushedTree[]; homeHost?: { who: number; works: number[] } } = {}): SphereTripState {
  const world = new SphereWorld(cfg, selfMini);
  const st = makeState(m, cfg, world);
  st.homeHost = opts.homeHost ?? null;
  if (cfg.simple) {
    st.pushed = (opts.pushed ?? []).slice(0, MAX_PUSHED);
    syncPushedTrees(st, true);
    // My Tree's own butterflies (friends and oshi), a ring that refills as you collect them
    for (let i = 0; i < homeHostCount(st); i++) spawnHostCreature(st, 0, world.home().dir, (world.cfg.garden ? 0.55 * world.cfg.garden : 12) + (i % 3) * (world.cfg.garden ? 7 : 5), 8 + (i % 4) * 6, true);
  }
  return st;
}
function makeState(m: TripSkinMotion, cfg: SphereCfg, world: SphereWorld): SphereTripState {
  return {
    trees: [],
    ctlSign: 1,
    flowOn: false,
    gardenSeeded: false,
    flow: { last: -9, rotor: 0, recent: [] },
    spawnMode: m.spawn ?? 'mid',
    yawAcc: 0,
    homeHost: null,
    pushed: [],
    cluster: { center: null, seq: 0, uid: 1, host: 1, nextCheck: 0 },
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
    // the steering scheme (controls.ts): a / b / c read the finger's offset from your figure; legacy reads dx / dy
    const scheme = hold && inp.ctl && m.ctl && m.ctl !== 'legacy' ? m.ctl : null;
    const cmd = scheme ? steerCommand(scheme, inp.ctl!.fx, inp.ctl!.up, m.turn, st.ctlSign) : null;
    if (cmd) st.ctlSign = cmd.sign;
    const want = hold ? m.speed * (cmd ? cmd.go : 1) : 0;
    st.speed += (want - st.speed) * ease(cmd ? Math.max(m.accel, 5) : m.accel, dt);
    if (Math.abs(st.speed) < 0.01 && !hold) st.speed = 0;
    // turning: the finger's side turns you (eased in and out so a turn starts and ends softly); no turning when not holding
    const wantTurn = cmd ? -cmd.turnRight : hold ? -clamp(inp.dx, -1, 1) * m.turn : 0;
    if (cmd && isGentle(m.ctl)) {
      // gentle schemes: the yaw rate follows the wish through an acceleration limit (up 1.6, down 2.6 rad/s2) that is itself smoothed (no jerk)
      const gap = wantTurn - st.yawRate;
      const lim = Math.abs(wantTurn) > Math.abs(st.yawRate) && wantTurn * (st.yawRate || wantTurn) > 0 ? 1.6 : 2.6;
      st.yawAcc += (clamp(gap * 3, -lim, lim) - st.yawAcc) * ease(9, dt);
      st.yawRate += st.yawAcc * dt;
    } else {
      if (!cmd || !hold) st.yawAcc = 0;
      st.yawRate += (wantTurn - st.yawRate) * ease(cmd ? 7 : 3.2, dt);
    }
    turnSphere(st, st.yawRate * dt);
    moveLocalSphere(st, 0, -st.speed * dt);
    st.flown += st.speed * dt;
    // climbing: finger up/down; gentle, and the band's edges let go softly
    // schemes: climb while the finger is well above you; otherwise a held flight settles gently toward a low cruising height
    // a finger well above you climbs; otherwise a held flight settles toward the cruising height (from above AND below: coming down needs no input);
    // with a low cruise band (the simple Jupiter) it settles even when idle
    const cr = m.cruiseY ?? CRUISE_Y;
    const settle = m.cruiseY != null ? clamp((cr - st.y) * 0.7, -3.5, 3.5) : st.y > CRUISE_Y ? -Math.min(3, (st.y - CRUISE_Y) * 0.5) : 0;
    const wy = cmd ? cmd.climb * m.steer + (cmd.climb === 0 ? settle : 0) : hold ? clamp(inp.dy, -1, 1) * m.steer : m.cruiseY != null ? settle * 0.6 : 0;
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
  if (st.world.cfg.garden) keepInGarden(st);
  if (st.world.cfg.simple) stepCategoryTrees(st, dt);
  else topUpSphereCreatures(st, m);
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
    const rr = r + (st.world.cfg.garden ? 3 : 8); // trunks keep you (and the camera behind you) well clear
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
  // category trees: a slim trunk and a round crown you fly round (or over)
  for (const t of st.trees) {
    if (t.k < 0.5) continue;
    const L = toLocal(st.frame, t.dir, W.R, LOC);
    const dist = Math.hypot(L.x, L.z) || 0.001;
    let r = 0;
    const gm = W.cfg.garden ? 1.5 : 5; // the garden is small: trees keep you only a little clear
    if (st.y <= t.h * 0.6) r = t.h * 0.08 + (W.cfg.garden ? 1 : 3);
    if (st.y >= t.h * 0.45 && st.y <= t.h + 1) r = Math.max(r, t.r * (W.cfg.garden ? 0.6 : 0.9) + (W.cfg.garden ? 1 : 4));
    if (!r || dist >= r + gm) continue;
    moveLocalSphere(st, (-L.x / dist) * (r + gm - dist), (-L.z / dist) * (r + gm - dist));
    st.speed *= 0.985;
  }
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
    if (!w.cfg.simple) for (let k = 0; k < 3; k++) w.extraDecor.push({ card: 2, tint: 0.5, dir: offsetDir(home.dir, k * 2.1, 70, w.R), y: 70 + k * 18, scale: 5, phase: k, flip: k === 1, landmark: true });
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

// ---------------------------------------------------------------------------------------------------------------------------------
// The SIMPLE world's category trees (client 2026-12-17): see categoryTrees.ts and design/spec/trip-jupiter-simple.md
// ---------------------------------------------------------------------------------------------------------------------------------

/** the trees' butterflies: how many each host keeps (My Tree 8, a category tree 4); collected ones are replaced after a short pause */
const HOST_COUNT = (host: number) => (host === 0 ? 8 : 4);
const homeHostCount = (st: SphereTripState) => (st.world.cfg.garden ? 16 : st.homeHost ? Math.min(8, Math.max(1, st.homeHost.works.length)) : 8); // the garden: ~16 friends' minis about
let creatureSeq = 0;

/** a butterfly of `host` appears round it (its spot: round the tree, in the crown's height) */
export function spawnHostCreature(st: SphereTripState, host: number, dir: V3, dist: number, y: number, first = false) {
  const W = st.world;
  const n = creatureSeq++;
  const h = hash32(W.cfg.seed, n, 4141);
  const u = (k: number) => ((hash32(h, k, 9) >>> 0) % 10000) / 10000;
  // outside the tree the member is the winged-mini butterfly (never the winged artwork: that is inside the tree)
  let who = 1 + Math.floor(u(2) * 7);
  if (who >= W.selfMini) who++;
  let work = Math.floor(u(8) * 12);
  if (host === 0 && st.homeHost) {
    who = st.homeHost.who;
    work = st.homeHost.works[n % Math.max(1, st.homeHost.works.length)] ?? 0;
  }
  W.extraCreatures.push({ id: -6000 - n, dir: offsetDir(dir, u(3) * 6.28, dist * (0.75 + u(4) * 0.5), W.R), y: W.cfg.garden ? 2.3 + u(5) * 1.4 : W.cfg.simple ? 3.2 + u(5) * 5.5 : y + u(5) * 4, kind: 'mini', who, view: 'side', heading: u(6) * 6.28, phase: u(7) * 6.28, work, radius: 1 + u(9) * 1.6, host });
  void first;
}

/** make the live tree list match the pushed list (the ring round My Tree); new ones grow, removed ones dissolve */
export function syncPushedTrees(st: SphereTripState, instant = false) {
  const W = st.world;
  const ringR = W.cfg.ringR ?? 22;
  const home = W.home().dir;
  st.pushed.forEach((p, i) => {
    const cat = CATEGORIES.findIndex((c) => c.id === p.categoryId);
    if (cat < 0) return;
    const t = st.trees.find((x) => x.pushed && x.cat === cat && x.state !== 'dying');
    const dir = offsetDir(home, slotAzimuth(i), ringR, W.R);
    if (t) {
      t.dir = dir;
      return;
    }
    // a wandering tree of that category just became yours: it dissolves where it stood, and grows in its slot
    const h = (st.world.cfg.treeH ?? CAT_TREE_H) * CATEGORIES[cat].size;
    const nt: CatTree = { uid: st.cluster.uid++, cat, dir, h, r: h * 0.5, k: instant ? 1 : 0, state: instant ? 'live' : 'grow', pushed: true, born: st.t, nextFill: st.t + 0.5 };
    st.trees.push(nt);
    for (let k = 0; k < HOST_COUNT(nt.uid); k++) spawnHostCreature(st, nt.uid, dir, nt.r + 4, 6 + (k % 3) * 5);
  });
  // pushed trees whose category is no longer pushed dissolve
  for (const t of st.trees) if (t.pushed && t.state !== 'dying' && !st.pushed.some((p) => CATEGORIES[t.cat]?.id === p.categoryId)) t.state = 'dying';
}

/** 推す: the pushed list gets the category (the ring grows a tree); false if full / already */
export function pushTreeCategory(st: SphereTripState, uid: number): 'ok' | 'full' | 'already' | 'none' {
  const t = st.trees.find((x) => x.uid === uid);
  if (!t) return 'none';
  const id = CATEGORIES[t.cat].id;
  if (st.pushed.some((p) => p.categoryId === id)) return 'already';
  if (st.pushed.length >= MAX_PUSHED) return 'full';
  st.pushed.push({ categoryId: id, pushedAt: Date.now() });
  // the tapped wandering tree dissolves in the field (it will stand in the ring from now on)
  if (!t.pushed) t.state = 'dying';
  syncPushedTrees(st);
  return 'ok';
}
/** 推すをやめる */
export function unpushTreeCategory(st: SphereTripState, categoryId: string): boolean {
  const i = st.pushed.findIndex((p) => p.categoryId === categoryId);
  if (i < 0) return false;
  st.pushed.splice(i, 1);
  syncPushedTrees(st);
  return true;
}

/** one frame of the category trees: growth / dissolve, the wandering cluster ahead of you, the butterflies of every host */
export function stepCategoryTrees(st: SphereTripState, dt: number) {
  const W = st.world;
  const home = W.home().dir;
  if (W.cfg.garden && !st.gardenSeeded) {
    // the garden's fixed set: three category trees inside the plate (a bit apart from the pushed ring), no spawning afterwards
    st.gardenSeeded = true;
    const G = W.cfg.garden;
    const free = CATEGORIES.map((_, i) => i).filter((i) => !st.pushed.some((p) => p.categoryId === CATEGORIES[i].id));
    const place = (az: number, dist: number, cat: number) => {
      const h = (W.cfg.treeH ?? CAT_TREE_H) * CATEGORIES[cat].size;
      st.trees.push({ uid: st.cluster.uid++, cat, dir: offsetDir(home, az, dist, W.R), h, r: h * 0.5, k: 1, state: 'live', pushed: false, born: st.t, nextFill: st.t });
    };
    if (W.cfg.islands?.length) {
      // two category trees on each island
      W.cfg.islands.forEach((isl, n) => {
        for (let k = 0; k < 2; k++) {
          const cat = free[(n * 2 + k) % free.length];
          const a = isl.az + (k ? 0.22 : -0.22);
          const cx = isl.dist * Math.cos(isl.az) + 6 * Math.cos(isl.az + (k ? 1.6 : -1.6)), cz = isl.dist * Math.sin(isl.az) + 6 * Math.sin(isl.az + (k ? 1.6 : -1.6));
          void a;
          place(Math.atan2(cz, cx), Math.hypot(cx, cz), cat);
        }
      });
    } else {
      free.filter((_, i) => i % 3 === 1).slice(0, 4).forEach((cat, i) => place(0.7 + i * 1.7, G * 0.68, cat));
    }
  }
  for (const t of st.trees) {
    if (t.state === 'grow') {
      t.k = Math.min(1, t.k + dt / TREE_GROW);
      if (t.k >= 1) t.state = 'live';
    } else if (t.state === 'dying') t.k = Math.max(0, t.k - dt / TREE_DISSOLVE);
  }
  for (let i = st.trees.length - 1; i >= 0; i--) {
    const t = st.trees[i];
    if (t.state === 'dying' && t.k <= 0) {
      // its butterflies go with it
      for (let j = W.extraCreatures.length - 1; j >= 0; j--) if (W.extraCreatures[j].host === t.uid) W.extraCreatures.splice(j, 1);
      st.trees.splice(i, 1);
    }
  }
  if (st.t >= st.cluster.nextCheck) {
    st.cluster.nextCheck = st.t + 0.25;
    // a continuous flow of outer trees (see spawnFlow): away from My Tree there are always a few round you
    if (!W.cfg.garden && arcDist(st.frame.P, home, W.R) > 40) st.flowOn = true;
    if (st.flowOn) flowTrees(st);
    // butterflies: keep each host's few round it (collected ones are replaced)
    const hosts: { id: number; dir: V3; r: number; y: number }[] = [{ id: 0, dir: home, r: W.cfg.garden ? W.cfg.garden * 0.62 : 18, y: 10 }];
    for (const t of st.trees) if (t.state !== 'dying') hosts.push({ id: t.uid, dir: t.dir, r: t.r + 4, y: 6 });
    for (let j = W.extraCreatures.length - 1; j >= 0; j--) {
      const c = W.extraCreatures[j];
      if (c.host != null && W.taken.has(c.id)) W.extraCreatures.splice(j, 1);
    }
    for (const h of hosts) {
      let n = 0;
      for (const c of W.extraCreatures) if (c.host === h.id) n++;
      if (n < (h.id === 0 ? homeHostCount(st) : HOST_COUNT(h.id))) spawnHostCreature(st, h.id, h.dir, h.r, h.y + (n % 4) * 5);
    }
  }
}

/** spawn presets (?spawn=near|mid|far): distance range ahead of the player (units); the speed adds a little */
export const SPAWN_RANGE = { near: [22, 38], mid: [30, 52], far: [42, 72] } as const;
export const FLOW_TARGET = 4;
export const FLOW_CAP = 7;

/**
 * The continuous tree flow (R107, "fly toward the horizon and keep meeting new trees"): about 4 live outer trees within view at all times
 * (cap 7). When fewer, one more grows (at most one per ~1.1 s) at a distance ahead of you (faster flight = a bit farther), mostly in the
 * direction of travel but sometimes anywhere round you; never on the straight line you are flying, never within 17 units of another tree,
 * never inside My Tree's ring. Categories rotate (steps of 5 through the list: neighbouring trees differ in colour), skipping the ones in
 * use, pushed, or spawned lately. Trees left far behind (or beyond the cap) dissolve.
 */
export function flowTrees(st: SphereTripState, mode: 'near' | 'mid' | 'far' = st.spawnMode) {
  const W = st.world;
  const home = W.home().dir;
  const ringR = W.cfg.ringR ?? 22;
  const outer = st.trees.filter((t) => !t.pushed && t.state !== 'dying');
  const L = { x: 0, z: 0, arc: 0 };
  // dissolve what is far behind, then anything over the cap (farthest first)
  const withD = outer.map((t) => ({ t, d: arcDist(st.frame.P, t.dir, W.R) })).sort((a, b) => a.d - b.d);
  for (const { t, d } of withD) { const l = toLocal(st.frame, t.dir, W.R, L); if (d > 115 || (d > 70 && l.z > 20)) t.state = 'dying'; }
  const live = withD.filter((x) => x.t.state !== 'dying');
  while (live.length > FLOW_CAP) live.pop()!.t.state = 'dying';
  // trees count while they are ahead of you or beside you (one you have passed no longer fills the view)
  const inView = live.filter((x) => { const l = toLocal(st.frame, x.t.dir, W.R, L); return x.d < 88 && l.z < 10; }).length;
  if (inView >= FLOW_TARGET || live.length >= FLOW_CAP || st.t - st.flow.last < 1.1) return;
  const seq = st.cluster.seq++;
  const rnd = (k: number) => ((hash32(W.cfg.seed, seq, 713 + k) >>> 0) % 10000) / 10000;
  const [d0, d1] = SPAWN_RANGE[mode];
  const used = new Set<number>();
  for (const t of st.trees) if (t.state !== 'dying') used.add(t.cat);
  const free = CATEGORIES.map((_, i) => i).filter((i) => !used.has(i) && !st.pushed.some((p) => p.categoryId === CATEGORIES[i].id) && !st.flow.recent.includes(i));
  if (!free.length) return;
  for (let k = 0; k < 24; k++) {
    const fwd = rnd(k * 3) < 0.75;
    const a = fwd ? (rnd(k * 3 + 1) - 0.5) * 1.9 : (rnd(k * 3 + 1) - 0.5) * Math.PI * 2;
    const d = d0 + rnd(k * 3 + 2) * (d1 - d0) + Math.min(14, st.speed * 1.2);
    const x = Math.sin(a) * d;
    const z = -Math.cos(a) * d;
    if (z < 0 && Math.abs(x) < 6.5) continue; // not on the flight line
    const dir = fromLocal(st.frame, x, z, W.R);
    if (arcDist(dir, home, W.R) < ringR + 14) continue;
    if (st.trees.some((t) => t.state !== 'dying' && arcDist(t.dir, dir, W.R) < 17)) continue;
    // rotating category choice
    st.flow.rotor = (st.flow.rotor + 5) % CATEGORIES.length;
    let cat = -1;
    for (let j = 0; j < CATEGORIES.length; j++) { const c = (st.flow.rotor + j) % CATEGORIES.length; if (free.includes(c)) { cat = c; break; } }
    if (cat < 0) return;
    const h = (st.world.cfg.treeH ?? CAT_TREE_H) * CATEGORIES[cat].size;
    st.trees.push({ uid: st.cluster.uid++, cat, dir, h, r: h * 0.5, k: 0, state: 'grow', pushed: false, born: st.t, nextFill: st.t });
    st.flow.recent.push(cat);
    if (st.flow.recent.length > 4) st.flow.recent.shift();
    st.flow.last = st.t;
    return;
  }
}

/** a category tree by its uid */
export const catTreeByUid = (st: SphereTripState, uid: number) => st.trees.find((t) => t.uid === uid) ?? null;

/** where you may be in the garden / islands world: the home plate, each island plate and the stepping-stone corridors between (planet arc distances from My Tree) */
export function gardenZones(cfg: SphereCfg) {
  const G = cfg.garden ?? 0;
  const out: { az: number; dist: number; r: number }[] = [{ az: 0, dist: 0, r: G }];
  for (const i of cfg.islands ?? []) out.push(i);
  return out;
}
/** how far (arc units) a point (az, d from My Tree) lies outside the allowed zones; 0 = inside */
export function gardenOutside(cfg: SphereCfg, az: number, d: number): number {
  const G = cfg.garden ?? 0;
  let best = d - (G - 2.5);
  const px = d * Math.cos(az), pz = d * Math.sin(az);
  for (const i of cfg.islands ?? []) {
    const cx = i.dist * Math.cos(i.az), cz = i.dist * Math.sin(i.az);
    best = Math.min(best, Math.hypot(px - cx, pz - cz) - (i.r - 2.5));
    // the corridor from the home plate's edge to the island's edge (half-width 3.5)
    const ux = Math.cos(i.az), uz = Math.sin(i.az);
    const t = Math.min(i.dist, Math.max(0, px * ux + pz * uz));
    best = Math.min(best, Math.hypot(px - ux * t, pz - uz * t) - 3.5);
  }
  return Math.max(0, best);
}

/** the garden's soft wall: past the allowed zones you are eased back toward the nearest part and your heading turns inward a little */
function keepInGarden(st: SphereTripState) {
  const W = st.world;
  const cfg = W.cfg;
  const home = W.home().dir;
  const L = toLocal(st.frame, home, W.R, LOC);
  const d = Math.hypot(L.x, L.z);
  if (!cfg.islands?.length) {
    const lim = (cfg.garden ?? 0) - 2.5;
    if (d <= lim) return;
    const over = d - lim;
    moveLocalSphere(st, (L.x / d) * over * 0.5, (L.z / d) * over * 0.5);
    st.speed *= 0.97;
    if (-L.z < 0) turnSphere(st, (L.x > 0 ? -1 : 1) * Math.min(1, over * 0.4) * 0.03);
    return;
  }
  // islands: the player's polar position about My Tree, in the planet-fixed azimuth of the home's reference tangent
  const { e1, e2 } = tangentBasis(home);
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const P = st.frame.P;
  const arc = Math.acos(Math.max(-1, Math.min(1, dot(P, home)))) * W.R;
  const x = dot(P, e1), z = dot(P, e2);
  const az = Math.atan2(z, x);
  const out = gardenOutside(cfg, az, arc);
  if (out <= 0.01) return;
  // find the nearest allowed point by sampling the zones' centres and the paths, then ease toward it
  let tx = 0, tz = 0, bd = 1e9;
  const px = arc * Math.cos(az), pz = arc * Math.sin(az);
  const cand: [number, number][] = [[0, 0]];
  for (const i of cfg.islands) for (let k = 0; k <= 8; k++) cand.push([Math.cos(i.az) * (i.dist * k) / 8, Math.sin(i.az) * (i.dist * k) / 8]);
  for (const i of cfg.islands) cand.push([Math.cos(i.az) * i.dist, Math.sin(i.az) * i.dist]);
  for (const [cx, cz] of cand) { const dd = Math.hypot(px - cx, pz - cz); if (dd < bd) { bd = dd; tx = cx; tz = cz; } }
  // the target as a planet point, then its local position
  const tdir = offsetDir(home, Math.atan2(tz, tx), Math.hypot(tx, tz), W.R);
  const T = toLocal(st.frame, tdir, W.R, LOC);
  const td = Math.hypot(T.x, T.z) || 1;
  moveLocalSphere(st, (T.x / td) * out * 0.5, (T.z / td) * out * 0.5);
  st.speed *= 0.97;
}
