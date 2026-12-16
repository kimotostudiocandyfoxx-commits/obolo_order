/**
 * The Uranus town on a closed little planet (client 2026-12-16: the town is a sphere you can walk round, a lap ~60-90 s,
 * no walls, My Shop at the centre). Pure maths — no three.js, no DOM — on top of ./sphere.ts (Frame, toLocal, fromLocal,
 * cube-sphere cells). The layout is a pure function of the seed: the same place is always the same place, nothing is stored.
 *
 * The planet is a cube-sphere of 6·N·N cells (N = 3 → 54 cells of ~16 units). Each cell is one of four moods (a plaza with
 * a fountain and four shops, a lane of shops under bunting, a garden, an open green). The cell around HOME is special: it is
 * MY SHOP (the member's own, big, with a fountain forecourt and the home balloon moored beside it) and the player starts in
 * front of it. Objects are planet-space unit vectors with a heading (a unit tangent): to draw them the scene reads each one
 * in the player's local flat frame (toLocal), exactly as the Jupiter sphere world does.
 */
import { cellRng, hash32 } from './rng';
import { findPath } from './townNav';
import { advanceFrame, angleBetween, cubeDir, dot, frameAt, fromLocal, norm, rotate, toLocal, type Frame, type V3 } from './sphere';

export const TOWN_R = 32;
export const TOWN_N = 3;
/** the stepped round terrace My Shop stands on: radius from its centre and the top height of each step (world units) */
export const TERRACE: [number, number][] = [
  [10.4, 0.3],
  [9.2, 0.6],
  [8.0, 0.9],
];
/** the walker's/shop's height above the ground at arc distance `d` from My Shop's centre (smooth over each step) */
export function terraceHeight(d: number): number {
  let h = 0;
  for (const [r, top] of TERRACE) h = Math.max(h, top * Math.min(1, Math.max(0, (r - d) / 0.5 + 0.5)));
  return h;
}
/** the planet's own centre of My Shop (a unit vector) */
export const HOME_DIR: V3 = [0, 0, 1];
/** a typical shop is this tall (world units); My Shop is MINE_SCALE times that */
export const SHOP_H = 6.2;
export const MINE_SCALE = 1.85;
/** the shop model's footprint, as fractions of its height (public/models3d/uranus/manifest.json) */
export const SHOP_W = 0.84;
export const SHOP_D = 0.84;
export const FOUNTAIN_R = 1.9;
export const LAMP_R = 0.28;

export type ShopKind = 'mine' | 'other';
export interface TownShop {
  /** stable: the cell number * 8 + k (My Shop is 0) */
  id: number;
  kind: ShopKind;
  /** planet-space position (unit) and heading (unit tangent: where the front faces) */
  d: V3;
  fwd: V3;
  /** world height */
  h: number;
  /** footprint on the ground (width across the front, depth behind it) */
  w: number;
  depth: number;
  /** which balloon-house of the family (0 = My Shop's hero, 1..3 the ordinary ones) */
  variant: number;
  /** colour drift 0..1 and which maker (an index the lab maps onto its list) */
  tint: number;
  maker: number;
  /** where you stand to go in (planet-space) */
  door: V3;
}
export type PropKind = 'lamp' | 'planter' | 'bunting' | 'urn';
export interface TownProp {
  kind: PropKind;
  d: V3;
  fwd: V3;
  tint: number;
}
export interface TownFountain {
  d: V3;
  big: boolean;
}
export interface TownWorld {
  R: number;
  shops: TownShop[];
  props: TownProp[];
  fountains: TownFountain[];
  /** the moored home balloon (the way out) */
  balloon: { d: V3; fwd: V3; h: number; r: number; stand: V3 };
  /** where the player starts, and facing */
  start: Frame;
  /** the cell moods (for the ground and the minimap), per cell index */
  moods: ('plaza' | 'lane' | 'garden' | 'open' | 'home')[];
  /** meadow patches (centre, radius) for the ground */
  greens: { d: V3; r: number }[];
}

export const advanceDir = (d: V3, fwd: V3, arc: number, R: number): V3 => advanceFrame({ P: d, T: fwd, B: [0, 0, 0] }, 0, arc / R).P;

/** a tangent heading at planet point q pointing toward planet point `to` */
export function headingToward(q: V3, to: V3): V3 {
  const k = dot(to, q);
  const t: V3 = [to[0] - q[0] * k, to[1] - q[1] * k, to[2] - q[2] * k];
  if (Math.hypot(...t) < 1e-9) return Math.abs(q[1]) < 0.9 ? norm([0, 1, 0]) : [1, 0, 0];
  return norm(t);
}
/** a heading rotated about the up vector by `ang` (left is positive, as turnFrame) */
export const turnHeading = (q: V3, t: V3, ang: number): V3 => rotate(t, q, ang);

const ARC_OVERLAP = 0.92;

export function buildTown(seed = 7, R = TOWN_R, N = TOWN_N): TownWorld {
  const shops: TownShop[] = [];
  const props: TownProp[] = [];
  const fountains: TownFountain[] = [];
  const moods: TownWorld['moods'] = [];
  const greens: { d: V3; r: number }[] = [];
  const arc = (a: V3, b: V3) => angleBetween(a, b) * R;
  /** footprint radius of a shop for the "do not overlap" test */
  const rad = (h: number) => h * Math.hypot(SHOP_W, SHOP_D) * 0.5;
  const free = (d: V3, r: number) => {
    for (const s of shops) if (arc(s.d, d) < (rad(s.h) + r) * ARC_OVERLAP) return false;
    for (const f of fountains) if (arc(f.d, d) < (f.big ? 2.9 : FOUNTAIN_R + 0.6) + r) return false;
    return true;
  };
  const addShop = (id: number, kind: ShopKind, d: V3, fwd: V3, h: number, rnd: () => number, force = false): boolean => {
    const r = rad(h);
    if (!force && !free(d, r)) return false;
    const w = h * SHOP_W;
    const depth = h * SHOP_D;
    const tint = rnd();
    const maker = Math.floor(rnd() * 1000);
    shops.push({ id, kind, d, fwd, h, w, depth, variant: kind === 'mine' ? 0 : 1 + (maker % 3), tint, maker, door: advanceDir(d, fwd, depth * 0.5 + 0.6 + h * 0.06, R) });
    return true;
  };

  // --- My Shop: the centre. Big, the front toward -z of the home frame (the player starts out in front and looks at it).
  const homeFrame = frameAt(HOME_DIR, [0, 1, 0]);
  const at = (f: Frame, x: number, z: number) => fromLocal(f, x, z, R);
  const toward = (f: Frame, x: number, z: number, tx: number, tz: number): V3 => headingToward(at(f, x, z), at(f, tx, tz));
  const rm = cellRng(seed, 9001, 3);
  // the shop stands at the home point, its front turned toward the player's start (local +z of the home frame)
  const mineFwd = headingToward(HOME_DIR, at(homeFrame, 0, 20));
  addShop(0, 'mine', HOME_DIR, mineFwd, SHOP_H * MINE_SCALE, rm, true);
  // the forecourt (the Uranus home painting's foreground): My Shop on a round stepped terrace, a stone urn with lavender on a
  // pedestal and a lantern at the left foreground, the fountain and a second urn to the right, the balloon moored up the left
  const fc = advanceDir(HOME_DIR, mineFwd, 15.5, R);
  const front = frameAt(fc, advanceDir(fc, mineFwd, 3, R));
  // near(x, z): x > 0 is the LEFT of a player who faces the shop, z < 0 is toward that player
  const near = (x: number, z: number) => at(front, x, z);
  fountains.push({ d: near(-9.5, 1.5), big: true });
  props.push({ kind: 'lamp', d: near(9.6, -4.4), fwd: mineFwd, tint: rm() });
  props.push({ kind: 'lamp', d: near(-3.6, -6.5), fwd: mineFwd, tint: rm() });
  props.push({ kind: 'lamp', d: near(14.5, 6.5), fwd: mineFwd, tint: rm() });
  props.push({ kind: 'lamp', d: near(-14.2, -5.5), fwd: mineFwd, tint: rm() });
  for (const [x, z] of [[12.6, -6.2], [-6.6, -9.4], [-13.5, 5.2]] as [number, number][]) props.push({ kind: 'urn', d: near(x, z), fwd: mineFwd, tint: rm() });
  for (const [x, z] of [[3.4, -6.5], [-1.4, -7.2], [12.4, 4.4], [-10.6, -2.8]] as [number, number][]) props.push({ kind: 'planter', d: near(x, z), fwd: mineFwd, tint: rm() });
  // the moored balloon: up the left of the forecourt (the way out), in the sky of the first view
  const bd = near(12.8, 7.2);
  const bfwd = headingToward(bd, fc);
  const balloon = { d: bd, fwd: bfwd, h: 9.5, r: 3.0, stand: advanceDir(bd, bfwd, 4.6, R) };

  // --- the cells
  const C = 6 * N * N;
  for (let idx = 0; idx < C; idx++) {
    const face = Math.floor(idx / (N * N));
    const i = Math.floor((idx % (N * N)) / N);
    const j = idx % N;
    const c = cubeDir(face, N, i, j, 0.5, 0.5);
    const homeish = angleBetween(c, HOME_DIR) * R < 17.5;
    const r = cellRng(seed, idx, 17);
    const u = r();
    const mood: TownWorld['moods'][number] = homeish ? 'home' : u < 0.2 ? 'plaza' : u < 0.52 ? 'lane' : u < 0.8 ? 'garden' : 'open';
    moods.push(mood);
    if (mood === 'home') continue;
    const cf = frameAt(c, Math.abs(c[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    const P = (x: number, z: number) => at(cf, x, z);
    const H = SHOP_H * (0.92 + r() * 0.2);
    const add = (x: number, z: number, tx: number, tz: number, yawJitter = 0) => {
      const d = P(x, z);
      let fwd = toward(cf, x, z, tx, tz);
      if (yawJitter) fwd = turnHeading(d, fwd, yawJitter);
      addShop(idx * 8 + shops.length % 8, 'other', d, fwd, H * (0.94 + r() * 0.12), r);
    };
    if (mood === 'plaza') {
      const fd = c;
      if (free(fd, FOUNTAIN_R)) fountains.push({ d: fd, big: false });
      const a0 = r() * Math.PI * 2;
      for (let k = 0; k < 4; k++) {
        const a = a0 + (k * Math.PI) / 2 + (r() - 0.5) * 0.25;
        add(Math.sin(a) * 6.4, -Math.cos(a) * 6.4, 0, 0);
      }
      for (let k = 0; k < 4; k++) {
        const a = a0 + Math.PI / 4 + (k * Math.PI) / 2;
        props.push({ kind: k % 2 ? 'planter' : 'lamp', d: P(Math.sin(a) * 3.9, -Math.cos(a) * 3.9), fwd: [0, 0, 1], tint: r() });
      }
    } else if (mood === 'lane') {
      const a0 = r() * Math.PI;
      const qx = Math.cos(a0);
      const qz = Math.sin(a0);
      const tx = -qz;
      const tz = qx;
      const gap = 3.9;
      for (const side of [-1, 1])
        for (const k of [-1, 1]) {
          const t = k * 3.3 + (r() - 0.5) * 0.5;
          add(qx * gap * side + tx * t, qz * gap * side + tz * t, tx * t, tz * t, (r() - 0.5) * 0.2);
        }
      props.push({ kind: 'bunting', d: c, fwd: P(tx * 4, tz * 4), tint: r() });
      for (const side of [-1, 1]) props.push({ kind: 'lamp', d: P(qx * (gap - 0.9) * side, qz * (gap - 0.9) * side), fwd: [0, 0, 1], tint: r() });
    } else if (mood === 'garden') {
      greens.push({ d: P((r() - 0.5) * 4, (r() - 0.5) * 4), r: 5 + r() * 2.5 });
      const a = r() * Math.PI * 2;
      for (const side of [-1, 1]) add(Math.sin(a) * 4.6 * side + (r() - 0.5) * 2, -Math.cos(a) * 4.6 * side + (r() - 0.5) * 2, 0, 0, (r() - 0.5) * 3);
      for (let k = 0; k < 4; k++) {
        const b = r() * Math.PI * 2;
        const dd = 1 + r() * 3;
        props.push({ kind: k % 2 ? 'planter' : 'lamp', d: P(Math.sin(b) * dd, -Math.cos(b) * dd), fwd: [0, 0, 1], tint: r() });
      }
    } else {
      greens.push({ d: P((r() - 0.5) * 4, (r() - 0.5) * 4), r: 6 + r() * 3 });
      add((r() - 0.5) * 6, (r() - 0.5) * 6, 0, 0, r() * Math.PI * 2);
      for (let k = 0; k < 4; k++) props.push({ kind: k % 3 ? 'planter' : 'lamp', d: P((r() - 0.5) * 12, (r() - 0.5) * 12), fwd: [0, 0, 1], tint: r() });
    }
  }
  // nothing stands inside a shop, a fountain or the balloon's mooring
  const keep = props.filter((p) => {
    if (p.kind === 'bunting') return true;
    for (const s of shops) if (inShopBody(s, p.d, R, 0.9)) return false;
    for (const f of fountains) if (arc(f.d, p.d) < (f.big ? 2.9 : FOUNTAIN_R) + 0.9) return false;
    if (arc(balloon.d, p.d) < balloon.r + 0.8) return false;
    return true;
  });
  // the player starts in front of My Shop, beyond the fountain, looking at the shop
  // the player stands where the home painting's avatar stands: low left of the plaza, the shop up the steps to the right
  const sd = near(7, -3.5);
  const start = frameAt(sd, near(7, 30));
  // you board from the side you come from: the stand is on the start's side of the balloon
  balloon.stand = advanceDir(balloon.d, headingToward(balloon.d, sd), 4.4, R);
  let town: TownWorld = { R, shops, props: keep, fountains, balloon, start, moods, greens };
  // every door must be reachable on foot: a shop whose door sits in a closed pocket is not built
  const ok = town.shops.filter((s) => findPath(town, start.P, s.door) != null || s.kind === 'mine');
  if (ok.length !== town.shops.length) town = { ...town, shops: ok };
  return town;
}

const SF: Frame = { P: [0, 0, 1], T: [0, 1, 0], B: [1, 0, 0] };
const tmpL = { x: 0, z: 0, arc: 0 };
function setShopFrame(s: TownShop) {
  SF.P = s.d;
  SF.T = s.fwd;
  SF.B = [s.fwd[1] * s.d[2] - s.fwd[2] * s.d[1], s.fwd[2] * s.d[0] - s.fwd[0] * s.d[2], s.fwd[0] * s.d[1] - s.fwd[1] * s.d[0]];
}
/** a planet point in a shop's own frame (origin = the shop's centre): x across its front, o out of the front (negative = behind the centre) */
export function shopLocal(s: TownShop, q: V3, R: number): { x: number; o: number } {
  setShopFrame(s);
  toLocal(SF, q, R, tmpL);
  // toLocal: z = −forward, so the distance out of the front is −z
  return { x: tmpL.x, o: -tmpL.z };
}
/** is planet point q inside the shop's body (grown by pad)? */
export function inShopBody(s: TownShop, q: V3, R: number, pad: number): boolean {
  const l = shopLocal(s, q, R);
  return Math.hypot(l.x, l.o) < s.w / 2 - 0.05 + pad;
}

const PAD = 0.34;
const circleCache = new WeakMap<TownWorld, [V3, number][]>();
function circlesOf(w: TownWorld): [V3, number][] {
  let c = circleCache.get(w);
  if (!c) {
    c = [];
    for (const f of w.fountains) c.push([f.d, f.big ? 2.7 : FOUNTAIN_R]);
    c.push([w.balloon.d, w.balloon.r * 0.5]);
    for (const p of w.props) if (p.kind !== 'bunting') c.push([p.d, p.kind === 'lamp' ? LAMP_R : p.kind === 'urn' ? 0.75 : 0.55]);
    circleCache.set(w, c);
  }
  return c;
}
/**
 * One step of the walker on the closed planet: the candidate point `q` (already advanced) is pushed out of whatever solid it is
 * in — a shop's body, a fountain's basin, a lamp post, the balloon's mooring — along the nearest face, so a blocked step slides
 * along the face. Head-on into a flat face the push leans to the nearer side, so there is never a dead stop against a wall.
 * Returns the corrected planet point (q itself when free). `moveArc` is the length of the step that led here.
 */
export function pushOut(w: TownWorld, q: V3, moveArc: number): V3 {
  const R = w.R;
  let cur = q;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const s of w.shops) {
      if (dot(s.d, cur) < Math.cos((s.h * 0.95) / R)) continue;
      const l = shopLocal(s, cur, R);
      const rr = s.w / 2 - 0.05 + PAD;
      const dd = Math.hypot(l.x, l.o);
      if (dd >= rr) continue;
      // a round body: push straight out along the radius (a head-on step slides round it)
      const k = (rr + 0.03) / (dd || 1e-6);
      const nx = dd < 1e-6 ? rr : l.x * k;
      const no = dd < 1e-6 ? 0 : l.o * k;
      setShopFrame(s);
      cur = fromLocal(SF, nx, -no, R);
      moved = true;
    }
    const circles = circlesOf(w);
    for (const [cd, cr] of circles) {
      if (dot(cd, cur) < Math.cos((cr + 1) / R)) continue;
      const a = angleBetween(cd, cur) * R;
      if (a < cr + PAD * 0.5) {
        const away = headingToward(cur, [cur[0] * 2 - cd[0], cur[1] * 2 - cd[1], cur[2] * 2 - cd[2]]);
        cur = advanceDir(cur, away, cr + PAD * 0.5 - a + 0.03, R);
        moved = true;
      }
    }
    if (!moved) break;
  }
  return cur;
}

/** is the planet point inside something solid (grown by `pad`)? */
export function blockedAt(w: TownWorld, q: V3, pad: number): boolean {
  const R = w.R;
  for (const s of w.shops) {
    if (dot(s.d, q) < Math.cos((s.h * 0.95) / R)) continue;
    const l = shopLocal(s, q, R);
    if (Math.hypot(l.x, l.o) < s.w / 2 - 0.05 + pad) return true;
  }
  for (const [cd, cr] of circlesOf(w)) {
    if (dot(cd, q) < Math.cos((cr + pad + 1) / R)) continue;
    if (angleBetween(cd, q) * R < cr + pad) return true;
  }
  return false;
}

/** the nearest shop whose door is within `range` (arc) of the planet point, or null */
export function nearDoor(w: TownWorld, q: V3, range: number): TownShop | null {
  let best: TownShop | null = null;
  let bd = range;
  for (const s of w.shops) {
    const d = angleBetween(s.door, q) * w.R;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

export const townHash = hash32;
