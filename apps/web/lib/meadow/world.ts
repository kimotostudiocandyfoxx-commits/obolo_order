/**
 * The Jupiter MEADOW (lab `?world=meadow`, client 2026-12-17; design/spec/meadow-look.md): a small bounded flat meadow island floating
 * in Jupiter's sky, built fresh (not the sphere trip engine). Pure layout + game state, no three.js, unit-tested (world.test.ts).
 * Coordinates: x right, z toward the camera (south), y up; My Tree at the origin; the camera never turns (you move toward the finger).
 * The world is flat for all gameplay maths; only the renderer bends it into a small globe.
 */
import { CATEGORIES, MAX_PUSHED, type PushedTree } from '../trip3d/categoryTrees';
import { currentPlanet } from '../planet/current';
import { PLAZA_CROWD } from '../planet/planets';

export const HOVER_Y = 1.0;
/** the island's outline radius at angle a (rad; 0 = +x, π/2 = +z): soft lobes and bays, no straight line */
/** the default meadow is the bigger plate for the faster player (client R112: 2x speed, ~4 s across); ?look=base keeps the R111 plate */
export const BASE_LOOK = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'base';
export const RX = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('rx') : '') || (BASE_LOOK ? 14 : 38);
/** client R116: a round plaza with My Tree at its exact centre and the 8 oshi trees in an even ring round it */
/** client R114: a wide plaza in FRONT of My Tree (toward the start) holding the 8 oshi trees far apart (>= 22 units), ~5 s across at 2x */
export const RZ = BASE_LOOK ? 20 : 38;
export function edgeR(a: number): number {
  // a long rounded meadow (narrow across, so its cliff rims stay in view on both sides; long toward the camera for the front yard)
  const e = 1 / Math.sqrt((Math.cos(a) / RX) ** 2 + (Math.sin(a) / RZ) ** 2);
  // plus soft scallops along the rim (rounded grass lobes)
  const sc = Math.abs(Math.sin(a * 13 + 0.4));
  return e + 1.6 * Math.sin(3 * a + 0.6) + 1.1 * Math.sin(5 * a + 1.9) + 0.7 * Math.sin(7 * a + 0.3) + 0.75 * Math.sqrt(sc) - 0.5;
}
/** the island's centre: My Tree stands north of it (its back near the north rim, the wide front yard south, toward the camera) */
export const CZ = BASE_LOOK ? 6 : 0;
export const edgeAt = (x: number, z: number) => edgeR(Math.atan2(z - CZ, x));
/** distance from the island's centre */
export const islandD = (x: number, z: number) => Math.hypot(x, z - CZ);
/** a point at angle a, distance d from the island's centre */
export const polar = (a: number, d: number): [number, number] => [Math.cos(a) * d, CZ + Math.sin(a) * d];

/** the one way out: a gate on the north-east edge, the path from My Tree's door to it (polyline), stepping clouds beyond */
export const GATE_A = BASE_LOOK ? -0.95 : Math.PI / 2;
export function gate() {
  const [x, z] = polar(GATE_A, edgeR(GATE_A) - 1.2);
  return { x, z, a: GATE_A };
}
export function pathPoints(): [number, number][] {
  const g = gate();
  // default look: from the door (south face of My Tree) gently winding south through the gap between the two southern oshi trees to the
  // gate on the south rim (the start side); base look: round My Tree's east side to the north-east gate
  if (!BASE_LOOK) return [[0, 5], [1.6, 11], [-1.2, 18], [1.0, 25], [g.x - 0.4, g.z - 4], [g.x, g.z]];
  return [[0, 5], [4, 7.5], [8.5, 6], [10.5, 0.5], [g.x - 0.3, g.z + 3], [g.x, g.z]];
}
/** stepping clouds from the gate out over the cloud sea */
export function steps(): { x: number; z: number; r: number }[] {
  const g = gate();
  const ux = Math.cos(GATE_A), uz = Math.sin(GATE_A); // outward from the centre
  return [0, 1, 2, 3].map((k) => ({ x: g.x + ux * (4.2 + k * 3.6), z: g.z + uz * (4.2 + k * 3.6) + Math.sin(k * 1.7) * 0.8, r: 1.5 - k * 0.12 }));
}

/** a tiny deterministic random */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export type TreeSpot = { x: number; z: number; h: number; kind: 'home' | 'ring' | 'cat' | 'plain'; cat: number; uid: number; /** sky exploration (optional): the uchiwa word, crown colour, a tree with no posts yet (sleeping) */ word?: string; crown?: string; sleep?: boolean };
export const RING_R = 9;
/** the trees: My Tree, the pushed ring (up to 8, the open south side kept free for the door and path), category trees, plain trees */
/** the 8 pushed trees shown when the member has pushed fewer (mock until the server supplies the list) */
/** ?fx=old | rich (default rich): the plaza's vanish / appear effects (components/meadow/extras.ts) */
export const FX_RICH = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('fx') !== 'old';
export const DEFAULT_PUSHED = ['ramen', 'kpop', 'game', 'cat', 'music', 'anime', 'travel', 'sports'];
/** fill the pushed list up to 8 with the default categories (the meadow always shows exactly 8 pushed trees) */
export function eightPushed(pushed: PushedTree[]): PushedTree[] {
  const out = pushed.filter((p) => CATEGORIES.some((c) => c.id === p.categoryId)).slice(0, MAX_PUSHED);
  for (const id of DEFAULT_PUSHED) if (out.length < MAX_PUSHED && !out.some((p) => p.categoryId === id)) out.push({ categoryId: id, pushedAt: 1e12 + out.length });
  return out;
}
/** ring radius of the 8 pushed trees round My Tree (default meadow) and the open sector toward the start (south, the door and the path) */
export const RING8_R = 14.6;
/** the plaza of the 8 oshi trees (default look): one tree at its centre, seven round it on a ring open toward My Tree (north) */
export const RING = { r: 25, a0Deg: 22.5 };
/** where the player starts (default look): between the ring and the south rim, on the path in the ring's southern gap, looking at My Tree (it fills the view with the far side of the ring and its fans behind it) */
export const START = BASE_LOOK ? { x: 0, z: 17 } : { x: 0, z: 28 };
/** each oshi tree's accent (its uchiwa rim and the tint of the butterflies / friends gathered round it): warm and cool pastels that stand
 *  off the green meadow, all different, ordered so neighbours on the plaza contrast */
/** My Tree's own cluster: mixed pastels by member */
export const HOME_ACCENTS = ['#f49ac1', '#7fc8f8', '#ffc857', '#b39ddb', '#ff9f80', '#7ed6df'];
export const TREE_ACCENTS = ['#ef6f8e', '#f2b63c', '#8f7fe8', '#ef8a4a', '#5fb0d8', '#e07ad0', '#f4d04a', '#6f8ff0'];
export function treeSpots(pushed: PushedTree[]): TreeSpot[] {
  const out: TreeSpot[] = [{ x: 0, z: 0, h: 9, kind: 'home', cat: -1, uid: 0 }];
  let uid = 1;
  if (!BASE_LOOK) {
    // client R116: My Tree at the plaza's centre, exactly 8 pushed trees in an even ring round it (equal angles, one radius), offset half a
    // step so the south (the start, the path to the gate) passes through a gap; well clear of the rim and of My Tree
    eightPushed(pushed).forEach((p, i) => {
      const cat = CATEGORIES.findIndex((c) => c.id === p.categoryId);
      const a = ((RING.a0Deg + i * 45) * Math.PI) / 180;
      // the word: the pushed tree's own, else the planet's own oshi word for this ring place (Mercury's song words), else the category's
      const word = p.word ?? currentPlanet().oshiWords?.[i];
      out.push({ x: Math.cos(a) * RING.r, z: Math.sin(a) * RING.r, h: 5.6, kind: 'ring', cat, uid: uid++, ...(word ? { word } : {}) });
    });
    return out;
  }
  pushed.slice(0, MAX_PUSHED).forEach((p, i) => {
    const cat = CATEGORIES.findIndex((c) => c.id === p.categoryId);
    if (cat < 0) return;
    // slots fan from the back (north) round both sides, leaving the south (door) open
    const order = [0, 1, -1, 2, -2, 3, -3, 4];
    const a = -Math.PI / 2 + (order[i] * Math.PI) / 4.6;
    out.push({ x: Math.cos(a) * RING_R, z: Math.sin(a) * RING_R, h: 5.4, kind: 'ring', cat, uid: uid++ });
  });
  const free = CATEGORIES.map((_, i) => i).filter((i) => !pushed.some((p) => p.categoryId === CATEGORIES[i].id));
  const catAt: [number, number][] = [[-8.5, -6], [9, -5.5], [-8.2, 13.5], [8.6, 15]];
  catAt.forEach(([x, z], i) => out.push({ x, z, h: 5.6, kind: 'cat', cat: free[(i * 3 + 1) % free.length], uid: uid++ }));
  // plain trees near the rim (none in the gate's way or in front of the camera's start)
  [-2.45, -1.85, -1.3, 0.25, 2.6, 3.3].forEach((a, i) => {
    const [x, z] = polar(a, edgeR(a) - 3.2 - (i % 2) * 1.2);
    out.push({ x, z, h: 5 + (i % 3) * 0.5, kind: 'plain', cat: -1, uid: uid++ });
  });
  return out;
}

/** bushes (clusters of 3-5 balls) and flower clusters: deterministic spots on the meadow, off the path and away from trunks */
export function bushSpots(trees: TreeSpot[]) {
  const r = rng(91);
  const out: { x: number; z: number; s: number }[] = [];
  for (const t of trees) if (t.kind !== 'home' && t.kind !== 'plain') out.push({ x: t.x + 1.9, z: t.z + 1.2, s: 0.65 });
  for (let i = 0; out.length < (BASE_LOOK ? 22 : 60) && i < 2000; i++) {
    const a = r() * Math.PI * 2;
    const [x, z] = polar(a, edgeR(a) - 2.5 - r() * (out.length < 9 ? 3 : BASE_LOOK ? 10 : 18));
    if (Math.abs(a - GATE_A) < 0.25) continue;
    if (distToPath(x, z) < 3.5 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.kind === 'home' ? 6.5 : BASE_LOOK ? 3.5 : 7)) || out.some((b) => Math.hypot(b.x - x, b.z - z) < 5) || Math.hypot(x - START.x, z - START.z) < 4) continue;
    out.push({ x, z, s: 0.9 + r() * 0.5 });
  }
  return out;
}
export function distToPath(x: number, z: number): number {
  const p = pathPoints();
  let best = 1e9;
  for (let i = 0; i < p.length - 1; i++) {
    const [ax, az] = p[i], [bx, bz] = p[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// --------------------------------------------------------------------------------------------------------------------------
// game state
// --------------------------------------------------------------------------------------------------------------------------
export type Friend = { /** the visited plaza's owner standing by their My-○○ (online; visit-plaza.md): no orbit, never replaced by a stranger */ owner?: boolean; id: number; who: number; ax: number; az: number; rad: number; ph: number; w: number; host: number; taken: boolean; x: number; z: number; y: number; pop: number; /** 0..1 appear progress of a REPLACEMENT friend (undefined = already there); drives the appear scale + strokes */ born?: number; /** 激推しモード (lib/gekioshi/pull.ts): 0..1 fly-in progress toward the hero and where it started */ pull?: number; pullX?: number; pullY?: number; pullZ?: number };
export type MeadowState = {
  t: number;
  x: number;
  z: number;
  /** facing (rad, 0 = toward −z / north, + = turning right/east) — the figure turns, the camera does not */
  face: number;
  vx: number;
  vz: number;
  trees: TreeSpot[];
  friends: Friend[];
  dash: { id: number; t: number; dur: number; x0: number; z0: number } | null;
  collected: number[];
  /** standing on the gate / the steps (the way out) */
  atGate: boolean;
  /** the friend you flew to (its work is shown; a second tap keeps it in Bluena) */
  preview: number | null;
  /** lab ?speed=: the player's speed multiplier (1 = 7.5 units/s); turning, dashes and the camera follow scale with it */
  speedMul: number;
  seq: number;
  /** My Tree's size relative to the full-grown meadow tree (stage 7 = 1; components/meadow/myTreeGrowth.ts): its trunk push and door */
  homeK?: number;
  /** solid furniture the player walks round (the Showtime sofa and tree seats): capsules along the piece's local x (rotation.y = yaw) */
  solids?: Solid[];
  /** a scene with its own feed (a sky island, lib/sky/island.ts): a collected friend is replaced by this tree's next post (or none
   * when the tree has no more), never by a mock stranger; missing = the plaza's mock replacement */
  spawn?: (host: number) => Friend | null;
  /** the forgiving edge's slow-down while pushing out past the rim (lib/meadow/edgeGrace.ts; missing = 1) */
  edgeMul?: number;
};
/** a solid piece on the ground: a capsule of radius r round the segment centre +- half along its local x (world dir (cos yaw, -sin yaw)) */
export type Solid = { x: number; z: number; yaw: number; half: number; r: number };
/** push a point out of a capsule (pure): returns the pushed point, or null when it is outside */
export function pushOutOf(c: Solid, px: number, pz: number): { x: number; z: number } | null {
  const ax = Math.cos(c.yaw), az = -Math.sin(c.yaw);
  const t = Math.max(-c.half, Math.min(c.half, (px - c.x) * ax + (pz - c.z) * az));
  const qx = c.x + ax * t, qz = c.z + az * t;
  let dx = px - qx, dz = pz - qz;
  const d = Math.hypot(dx, dz);
  if (d >= c.r) return null;
  // dead centre: out the front (local +z = (sin yaw, cos yaw))
  if (d < 1e-4) (dx = Math.sin(c.yaw)), (dz = Math.cos(c.yaw));
  const l = Math.hypot(dx, dz);
  return { x: qx + (dx / l) * c.r, z: qz + (dz / l) * c.r };
}
export type MeadowInput = { hold: boolean; /** wanted direction in world xz (unit or 0) */ dx: number; dz: number; /** 0..1 how far the finger is */ amt: number };

export const SPEED = 7.5;
export function startMeadow(pushed: PushedTree[], selfMini = 2): MeadowState {
  const trees = treeSpots(pushed);
  const st: MeadowState = { t: 0, x: START.x, z: START.z, face: 0, vx: 0, vz: 0, trees, friends: [], dash: null, collected: [], atGate: false, preview: null, speedMul: 1, seq: 0 };
  const r = rng(7);
  // My Tree's own cluster (friends' and oshi posts) and, in the default look, a cluster round each oshi tree (its posts): the planet's
  // crowd (PlanetConfig.crowd / PLAZA_CROWD, owner 12/19: fewer at once, a rotating stream; ?crowd=home,perOshi)
  const crowd = crowdOf();
  for (let i = 0; i < (BASE_LOOK ? 5 : crowd.home); i++) addFriend(st, 0, r, selfMini);
  for (const t of trees) if (t.kind === 'cat' || (t.kind === 'ring' && (!BASE_LOOK || t.uid % 2 === 1))) for (let k = 0; k < (BASE_LOOK ? 1 : crowd.perOshi); k++) addFriend(st, t.uid, r, selfMini);
  return st;
}
/** butterflies per oshi tree in the old default look (before the crowd config) */
export const CLUSTER = 3;
/** the plaza crowd now: the planet's (or PLAZA_CROWD), lab ?crowd=home,perOshi */
export function crowdOf(): { home: number; perOshi: number } {
  const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('crowd') : null;
  const m = q && /^(\d{1,2}),(\d{1,2})$/.exec(q);
  if (m) return { home: Math.min(12, +m[1]), perOshi: Math.min(6, +m[2]) };
  return currentPlanet().crowd ?? PLAZA_CROWD;
}
function addFriend(st: MeadowState, host: number, r: () => number, selfMini: number) {
  const t = st.trees.find((x) => x.uid === host)!;
  const tight = !BASE_LOOK;
  const a = host === 0 ? Math.PI * (0.1 + r() * 0.8) + (r() < 0.25 ? Math.PI : 0) : r() * Math.PI * 2;
  // default look: tight clusters (My Tree within ~10, an oshi tree within ~4.5) so it is obvious whose butterfly is whose
  const d = host === 0 ? (tight ? 5 + r() * 5 : 5 + r() * 9) : tight ? 2.9 + r() * 1.4 : 3 + r() * 2;
  let ax = t.x + Math.cos(a) * d, az = t.z + Math.sin(a) * d;
  const e = edgeAt(ax, az) - 3;
  const rr = islandD(ax, az);
  if (rr > e) (ax *= e / rr), (az = CZ + (az - CZ) * (e / rr));
  // keep friends apart (no clumps of overlapping riders)
  if (tight && host !== 0) {
    // round its own tree: try other angles on the same small ring
    for (let k = 0; k < 10 && st.friends.some((o) => Math.hypot(o.ax - ax, o.az - az) < 2.4); k++) {
      const a2 = r() * Math.PI * 2;
      ax = t.x + Math.cos(a2) * d;
      az = t.z + Math.sin(a2) * d;
    }
  } else
    for (let k = 0; k < 8 && st.friends.some((o) => Math.hypot(o.ax - ax, o.az - az) < 3.2); k++) {
      const a2 = r() * Math.PI * 2;
      ax += Math.cos(a2) * 2.5;
      az += Math.sin(a2) * 2.5;
    }
  let who = 1 + Math.floor(r() * 7);
  if (who >= selfMini) who++;
  st.friends.push({ id: st.seq++, who, ax, az, rad: tight && host !== 0 ? 0.5 + r() * 0.6 : 0.8 + r() * 1.4, ph: r() * 6.28, w: (0.25 + r() * 0.25) * (r() < 0.5 ? -1 : 1), host, taken: false, x: ax, z: az, y: HOVER_Y + 0.6 + r() * 0.5, pop: 0 });
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * Math.min(dt, 0.1));

/** may the player stand here? the island (minus a margin), plus the gate and the stepping clouds */
export function inside(x: number, z: number): boolean {
  if (islandD(x, z) < edgeAt(x, z) - 1.6) return true;
  const g = gate();
  if (Math.hypot(x - g.x, z - g.z) < 2.6) return true;
  return steps().some((s) => Math.hypot(x - s.x, z - s.z) < s.r + 0.6);
}

export function stepMeadow(st: MeadowState, inp: MeadowInput, dt: number): MeadowState {
  dt = clamp(dt, 0, 0.1);
  st.t += dt;
  for (const f of st.friends) {
    const a = st.t * f.w + f.ph;
    f.x = f.ax + Math.cos(a) * f.rad;
    f.z = f.az + Math.sin(a) * f.rad;
    if (f.taken) f.pop = Math.min(1, f.pop + dt / (FX_RICH ? 0.16 : 0.5));
    else if (f.born !== undefined && f.born < 1) f.born = Math.min(1, f.born + dt / 0.6);
  }
  if (inp.hold && st.dash && st.dash.t > 0.1) st.dash = null;
  if (st.dash) {
    const d = st.dash;
    const f = st.friends.find((x) => x.id === d.id);
    d.t += dt;
    if (!f) st.dash = null;
    else {
      const k = Math.min(1, d.t / d.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const dx = f.x - d.x0, dz = f.z - d.z0, len = Math.hypot(dx, dz) || 1;
      const stop = Math.min(1.6, len * 0.5);
      const nx = d.x0 + dx * e - (dx / len) * stop * e, nz = d.z0 + dz * e - (dz / len) * stop * e;
      st.vx = (nx - st.x) / Math.max(dt, 1e-3);
      st.vz = (nz - st.z) / Math.max(dt, 1e-3);
      st.x = nx;
      st.z = nz;
      st.face = turnToward(st.face, Math.atan2(dx, -dz), dt, 12);
      if (k >= 1) {
        // arrived: the friend's work shows (preview); keeping it is a second tap (keepFriend)
        if (!f.taken) st.preview = f.id;
        st.dash = null;
      }
    }
  } else {
    const k = st.speedMul;
    const want = inp.hold ? SPEED * k * (st.edgeMul ?? 1) * clamp(inp.amt, 0.35, 1) : 0;
    const tx = inp.hold ? inp.dx * want : 0, tz = inp.hold ? inp.dz * want : 0;
    // a faster player also gets up to speed and stops a little quicker (keeps the same feel of control)
    st.vx += (tx - st.vx) * ease((inp.hold ? 7 : 5) * Math.sqrt(k), dt);
    st.vz += (tz - st.vz) * ease((inp.hold ? 7 : 5) * Math.sqrt(k), dt);
    if (inp.hold && (inp.dx || inp.dz)) st.face = turnToward(st.face, Math.atan2(inp.dx, -inp.dz), dt, 9 * Math.sqrt(k));
    if (st.preview != null) {
      const pf = st.friends.find((x) => x.id === st.preview);
      if (!pf || pf.taken || Math.hypot(pf.x - st.x, pf.z - st.z) > 7) st.preview = null;
    }
    // sub-steps of at most 0.35 units: a fast player can never skip through a trunk or past the rim
    const len = Math.hypot(st.vx, st.vz) * dt;
    const nSub = Math.max(1, Math.ceil(len / 0.35));
    for (let i = 0; i < nSub; i++) {
      let nx = st.x + (st.vx * dt) / nSub, nz = st.z + (st.vz * dt) / nSub;
      if (!inside(nx, nz)) {
        // slide along the edge: try each axis alone, else stop
        if (inside(nx, st.z)) nz = st.z;
        else if (inside(st.x, nz)) nx = st.x;
        else (nx = st.x), (nz = st.z), (st.vx *= 0.5), (st.vz *= 0.5);
      }
      st.x = nx;
      st.z = nz;
      pushOffTrunks(st);
    }
  }
  pushOffTrunks(st);
  const g = gate();
  st.atGate = Math.hypot(st.x - g.x, st.z - g.z) < 3 || steps().some((s) => Math.hypot(st.x - s.x, st.z - s.z) < s.r + 0.6);
  // collected friends are replaced after a while somewhere round their host
  for (let i = st.friends.length - 1; i >= 0; i--) {
    const f = st.friends[i];
    if (f.taken && f.pop >= 1) {
      // the owner keeps standing there (a fresh id: their next work)
      if (f.owner) {
        Object.assign(f, { id: st.seq++, taken: false, pop: 0 });
        continue;
      }
      st.friends.splice(i, 1);
      const nf = st.spawn ? st.spawn(f.host) : (addFriend(st, f.host, rng(st.seq * 31 + 5), 2), st.friends[st.friends.length - 1]);
      if (FX_RICH && nf) nf.born = 0; // the replacement builds up with strokes (MeadowCanvas), not by popping in
    }
  }
  return st;
}
/** trunks push you round them */
function pushOffTrunks(st: MeadowState) {
  for (const t of st.trees) {
    // Mercury's reef (components/planet/reef): My Island and the oshi islands are wider than trunks; My Tree grows (homeK)
    const reef = currentPlanet().world.style === 'reef' || currentPlanet().world.style === 'library' || currentPlanet().world.style === 'dunes' || currentPlanet().world.style === 'dome';
    const rr = t.kind === 'home' ? (reef ? 5 : 3.4 * Math.max(0.4, st.homeK ?? 1)) : reef && t.kind === 'ring' ? 3 : 1.4;
    const dx = st.x - t.x, dz = st.z - t.z, d = Math.hypot(dx, dz);
    if (d < rr && d > 1e-4) (st.x = t.x + (dx / d) * rr), (st.z = t.z + (dz / d) * rr);
  }
  // the sofa and the tree seats are solid: walking into one slides round it (sitting is only ever a tap on it)
  for (const c of st.solids ?? []) {
    const p = pushOutOf(c, st.x, st.z);
    if (p) (st.x = p.x), (st.z = p.z);
  }
}
function turnToward(a: number, b: number, dt: number, rate: number) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * ease(rate, dt);
}

/** where a visitor arrives: in front of the visited My-○○'s door, a few steps out so the tree and its owner are both in view */
export const VISIT_ARRIVE = { x: 0, z: 10.5 };
/** the visited plaza's owner (online): stands beside their My-○○'s door, left of the path, facing the visitor (visit-plaza.md) */
export function addOwner(st: MeadowState, who: number): Friend {
  const f: Friend = { owner: true, id: st.seq++, who, ax: -2.3, az: 7.4, rad: 0, ph: 0.6, w: 0, host: 0, taken: false, x: 0, z: 0, y: HOVER_Y + 0.5, pop: 0 };
  f.x = f.ax;
  f.z = f.az;
  st.friends.push(f);
  return f;
}

/** keep a friend's work in Bluena (the second tap on a previewed friend, or a double tap) */
export function keepFriend(st: MeadowState, id: number): boolean {
  const f = st.friends.find((x) => x.id === id);
  if (!f || f.taken) return false;
  f.taken = true;
  st.collected.push(f.id);
  if (st.preview === id) st.preview = null;
  return true;
}

/** tap a friend: dash to it (eased, short); its work shows on arrival */
export function dashTo(st: MeadowState, id: number): boolean {
  const f = st.friends.find((x) => x.id === id);
  if (!f || f.taken) return false;
  const dist = Math.hypot(f.x - st.x, f.z - st.z);
  st.dash = { id, t: 0, dur: clamp(0.35 + dist * 0.045, 0.45, 1.4) / Math.sqrt(st.speedMul), x0: st.x, z0: st.z };
  return true;
}
