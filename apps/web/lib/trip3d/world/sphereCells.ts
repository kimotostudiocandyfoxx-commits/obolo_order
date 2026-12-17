/**
 * The closed-sphere trip world (client 2026-12-16: a small planet you can circle, home at its centre). Pure maths — no
 * three.js, no DOM — so every planet's trip skin can use it; unit-tested. See ./sphere.ts for the frame maths and
 * design/spec/trip-engine.md ("球の世界") for how a skin adopts it.
 *
 * The planet is a cube-sphere grid of 6·N·N cells. A cell's content (decor, creatures, a landmark) is a pure function of
 * (seed, cell index) — the same place is always the same place, so landmarks and friends' trees have fixed spots. There is
 * one HOME object ("My Tree" on Jupiter) at a fixed point (`home`), the return point. Positions are planet-space unit
 * vectors + an altitude; the player turns the planet under themselves (sphere.ts Frame) and everything is read in the
 * player's local flat frame. Cost is constant: cells further than the view angle are culled each frame.
 */
import { cellRng, hash32 } from './rng';
import { terrainAt, type TerrainCfg } from './terrain';
import { angleBetween, cellFromIndex, cellIndex, cross, cubeDir, dot, fromLocal, norm, toLocal, type Frame, type V3 } from './sphere';

export type SphereDecorSpec = {
  /** which art card (index into skin.art.cards), or — if `model` is set — a 3D model (index into skin.art.models) whose `scale` range is its HEIGHT in world units */
  card: number;
  model?: number;
  /** a tree's crown (the leafy top is solid too): from y0·H, radius r·H (fractions of its height) */
  crown?: { y0: number; r: number };
  /** probability that a cell has this kind, and the most copies in one cell (1..max copies) */
  p: number;
  max: number;
  /** altitude band of the card's anchor and scale range */
  y: [number, number];
  scale: [number, number];
  /** keep this far (arc, world units) from a landmark's centre */
  clearOfLandmark?: number;
  /** a trunk you cannot fly through: horizontal radius per unit of scale (soft push, below `solidTop`) */
  solid?: number;
  solidTop?: number;
  /** this model is the landmark world-tree (the others ring it) */
  landmarkTree?: boolean;
};

export type SphereCfg = {
  seed: number;
  /** the planet's radius (world units); a lap is 2πR — pick it so a lap takes ~60-90 s at cruising speed */
  R: number;
  /** cells per face edge (6·N·N cells in all) */
  N: number;
  /** how far (arc) from the player the world is drawn/active — the fog distance of the skin */
  view: number;
  decor: SphereDecorSpec[];
  /** creatures (other members' minis with wings): chance per cell and the most in one cell */
  creatures: { p: number; max: number; y: [number, number]; count: number; stories: number };
  /** the home object ("My Tree") at `home` (a unit vector), friends' landmark trees in 1 of `every` cells (by hash, never touching) */
  landmark: { every: number; ring: number; homeH: number; friendH: number; home: V3 };
  /** painted leaf cards hung round every tree's crown (they hide the model's smooth crown silhouette): card indices and how many per tree */
  leaves?: { cards: number[]; per: number };
  /** how far from home the player starts (arc), looking at it */
  startDist: number;
  /**
   * The SKY LAYER (design 2026-12-16): above My Tree's crown a cloud layer (altitude `cloud`), and above it a sky world with genre islands
   * (`islands`: azimuth round My Tree, arc distance from it, altitude, scale of the island card). `secret`: the antipode of the planet (~half a lap away)
   * holds a hidden grove with other people (the "other people's area").
   */
  /** the 2D home's world, in 3D: which way you face at the start (rad, + = turn right of My Tree, so the tree stands left like the home painting) */
  startYaw?: number;
  /** the SIMPLE world (client 2026-12-17): only My Tree + category trees that grow ahead of you + their butterflies; ringR = the arc radius of the pushed-trees ring round My Tree */
  simple?: boolean;
  /** the GARDEN (lab, ?world=garden): a bounded round plate of this radius round My Tree; the player stays inside, no infinite tree flow */
  garden?: number;
  /** ?world=islands: small category plates round the home plate (azimuth and arc distance from My Tree, radius) reached over stepping-stone paths; the home plate gets the cream tray rim */
  islands?: { az: number; dist: number; r: number }[];
  tray?: boolean;
  /** category tree height override (the garden's smaller trees) */
  treeH?: number;
  /** the home tree's name tag and compass label (a visited friend's: 「ミオのツリー」); default 「マイツリー」 */
  homeName?: string;
  ringR?: number;
  /** fixed terrain landmarks (river ring, lake with the secret island, mountains, canyon): see world/terrain.ts */
  terrain?: TerrainCfg;
  /** things set round My Tree by hand (cards: lantern posts, blue mushrooms, the door at the trunk's foot, floating cliffs, the bridge, the throne…): either `az`/`dist` (azimuth from My Tree's tangent basis, arc distance) or `x`/`f` (metres right / ahead of where you start, facing the start heading); altitude y, size scale */
  homeSet?: ({ card: number; y: number; scale: number; flip?: boolean; far?: boolean; fixed?: boolean } & ({ az: number; dist: number } | { x: number; f: number }))[];
  sky?: { cloud: [number, number]; islandCard: number; islands: { name: string; az: number; dist: number; y: number; scale: number }[]; secret?: boolean };
};
export type SkyIsland = { i: number; name: string; dir: V3; y: number; scale: number };

export type SphereDecor = {
  card: number;
  model?: number;
  /** 0..1, per-instance colour variation */
  tint: number;
  /** planet-space position (unit vector) and altitude above the ground */
  dir: V3;
  y: number;
  scale: number;
  phase: number;
  flip: boolean;
  landmark?: boolean;
  /** a hand-set piece round My Tree (always drawn within the view) */
  setPiece?: boolean;
  /** stands facing the start (not a billboard turning to the camera: the door must not seem to follow you round the tree) */
  fixed?: boolean;
  /** a far silhouette (mountain range, mesa): drawn out to ~2.6× the view distance, not fogged away */
  far?: boolean;
  /** a sky island (drawn only when you are up in the sky layer's reach; never collides) */
  sky?: boolean;
  /** the home object */
  home?: boolean;
  /** trunk radius (0 = none) and the altitude under which it blocks */
  solid?: number;
  top?: number;
  /** crown: solid from altitude y0 to y1, horizontal radius r (world units) */
  crown?: { y0: number; y1: number; r: number };
};
export type SphereCreature = {
  id: number;
  dir: V3;
  y: number;
  /** which sample mini (1..N, never the player's own) or a story character (kind 'story', art index) */
  kind: 'mini' | 'story';
  who: number;
  /** kept for the art (the renderer chooses the view from the flying angle) */
  view: 'back' | 'side' | 'front';
  heading: number;
  phase: number;
  work: number;
  /** its lazy loop radius around its spot */
  radius: number;
  /** the tree (or My Tree = 0) whose butterfly it is: it flies round that tree and goes when the tree goes */
  host?: number;
};
export type SphereLandmark = { id: number; dir: V3; cell: number; name: number; home: boolean; h: number };
export type SphereCell = { idx: number; center: V3; decor: SphereDecor[]; creatures: SphereCreature[]; landmark: SphereLandmark | null };

/** creature id ↔ cell: cell·8 + index (index 0..7); extras (spawned or finale) have negative ids */
export const sphereCreatureId = (cell: number, i: number) => cell * 8 + i;
export const sphereCellOfId = (id: number) => {
  const i = id % 8;
  return { cell: (id - i) / 8, i };
};

/** the tangent basis at a point (for offsets on the planet) */
export function tangentBasis(dir: V3): { e1: V3; e2: V3 } {
  const helper: V3 = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(dir, helper));
  return { e1, e2: cross(dir, e1) };
}
/** a point `dist` (arc, world units) from `dir` toward azimuth `az` in the tangent basis */
export function offsetDir(dir: V3, az: number, dist: number, R: number): V3 {
  const { e1, e2 } = tangentBasis(dir);
  const a = dist / R;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ca = Math.cos(az);
  const sa = Math.sin(az);
  return norm([dir[0] * c + (e1[0] * ca + e2[0] * sa) * s, dir[1] * c + (e1[1] * ca + e2[1] * sa) * s, dir[2] * c + (e1[2] * ca + e2[2] * sa) * s]);
}
export const arcDist = (a: V3, b: V3, R: number) => angleBetween(a, b) * R;

/** a creature's position now: a lazy loop around its spot — the local flat position, altitude and velocity (shared by the renderer and the engine's dash, so a tap lands where it is drawn) */
export function sphereCreatureAt(c: SphereCreature, t: number, f: Frame, R: number, out: { x: number; y: number; z: number; vx: number; vz: number }) {
  const w = 0.32 + (c.phase % 0.2) * 0.4;
  const pos = (tt: number) => {
    const a = tt * w + c.phase;
    return offsetDir(c.dir, a, c.radius * 1.6, R);
  };
  const p0 = toLocal(f, pos(t), R, tmpL0);
  const p1 = toLocal(f, pos(t + 0.05), R, tmpL1);
  out.x = p0.x;
  out.z = p0.z;
  out.y = c.y + Math.sin(t * 1.3 + c.phase) * 0.35;
  const vx = p1.x - p0.x;
  const vz = p1.z - p0.z;
  const l = Math.hypot(vx, vz) || 1;
  out.vx = vx / l;
  out.vz = vz / l;
  return out;
}
const tmpL0 = { x: 0, z: 0, arc: 0 };
const tmpL1 = { x: 0, z: 0, arc: 0 };

/** the cell that holds a direction (the cube face it is on) */
export function cellOfDir(N: number, d: V3): number {
  const ax = Math.abs(d[0]), ay = Math.abs(d[1]), az = Math.abs(d[2]);
  let face: number, s: number, t: number;
  if (az >= ax && az >= ay) (face = d[2] > 0 ? 0 : 1), (s = d[2] > 0 ? d[0] / az : -d[0] / az), (t = d[1] / az);
  else if (ax >= ay) (face = d[0] > 0 ? 2 : 3), (s = d[0] > 0 ? -d[2] / ax : d[2] / ax), (t = d[1] / ax);
  else (face = d[1] > 0 ? 4 : 5), (s = d[0] / ay), (t = d[1] > 0 ? -d[2] / ay : d[2] / ay);
  const toIdx = (v: number) => Math.max(0, Math.min(N - 1, Math.floor((Math.atan(v) / (Math.PI / 2) + 0.5) * N)));
  return cellIndex(face, N, toIdx(s), toIdx(t));
}

const HOME_CLEAR = 130;
/** the area round where you begin stays open too */
const START_CLEAR = 110;

/** the content of one cell — a pure function of (cfg, cell index) */
export function genSphereCell(cfg: SphereCfg, idx: number, miniCount = 8, storyCount = 12, selfMini = 2): SphereCell {
  const { face, i, j } = cellFromIndex(idx, cfg.N);
  const r = cellRng(cfg.seed, idx, 31);
  const R = cfg.R;
  const center = cubeDir(face, cfg.N, i, j, 0.5, 0.5);
  const decor: SphereDecor[] = [];
  const creatures: SphereCreature[] = [];
  const inCell = () => cubeDir(face, cfg.N, i, j, r(), r());
  const cellSize = ((Math.PI / 2) / cfg.N) * R;
  let landmark: SphereLandmark | null = null;
  const home = cfg.landmark.home;
  const startP = offsetDir(home, 0.3, cfg.startDist, R);
  // a dry place in the cell (friends' trees never stand in water, a canyon or on mountain rock)
  const dryAt = (d: V3) => {
    if (!cfg.terrain) return true;
    const tr = terrainAt(cfg.terrain, d);
    return tr.water < 0.02 && tr.canyon < 0.04 && tr.mount < 0.25 && tr.h > -5 && tr.shore < 0.04;
  };
  const dryDir = () => {
    let d = inCell();
    if (!cfg.terrain) return d;
    for (let t = 0; t < 8; t++) {
      const tr = terrainAt(cfg.terrain, d);
      if (tr.water < 0.02 && tr.canyon < 0.04 && tr.mount < 0.25 && tr.h > -5 && tr.shore < 0.04) break;
      d = inCell();
    }
    return d;
  };
  const isHomeCell = cellOfDir(cfg.N, home) === idx;
  if (isHomeCell) landmark = { id: hash32(idx, 1, 77), dir: home, cell: idx, name: 0, home: true, h: cfg.landmark.homeH };
  else if (isFriendCell(cfg, idx)) landmark = { id: hash32(idx, 2, 77), dir: dryDir(), cell: idx, name: Math.floor(r() * 6), home: false, h: cfg.landmark.friendH };
  if (landmark) {
    // the world-tree (a giant model seen from afar) with a ring of giant trees, floating islands in its crown and a glade of big flowers
    const lm = landmark;
    const wt = cfg.decor.find((d) => d.model != null && d.landmarkTree);
    const modelsN = Math.max(...cfg.decor.map((d) => d.model ?? 0)) + 1;
    const mk = (model: number, dir: V3, h: number, home2 = false): SphereDecor => ({ card: -1, model, tint: r(), dir, y: 0, scale: h, phase: r() * 6.28, flip: r() < 0.5, landmark: true, home: home2, solid: wt?.solid ? wt.solid * h : 0, top: wt?.solidTop ? wt.solidTop * h : 0, crown: wt?.crown ? { y0: wt.crown.y0 * h, y1: h, r: wt.crown.r * h } : undefined });
    if (wt && wt.model != null) {
      decor.push(mk(wt.model, lm.dir, lm.h, lm.home));
      const nRing = lm.home ? cfg.landmark.ring : cfg.landmark.ring + 2;
      for (let k = 0; k < nRing; k++) {
        const az = (k / nRing) * Math.PI * 2 + r() * 0.4;
        const rr = lm.home ? lm.h * 0.85 + r() * 14 : lm.h * 0.5 + r() * 12;
        const rd = offsetDir(lm.dir, az, rr, R);
        if (!dryAt(rd)) continue;
        decor.push(mk((wt.model + 1 + (k % Math.max(1, modelsN - 1))) % modelsN, rd, wt.scale[0] * (0.8 + r() * 0.5)));
      }
    }
    if (cfg.decor.find((d) => d.card === 2)) for (let k = 0; k < 3; k++) decor.push({ card: 2, tint: r(), dir: offsetDir(lm.dir, r() * 6.28, 28 + r() * 20, R), y: lm.h * 0.5 + k * 18 + r() * 10, scale: 4.4, phase: r() * 6.28, flip: k === 1, landmark: true });
    if (!lm.home && cfg.decor.find((d) => d.card === 3)) for (let k = 0; k < 14; k++) { const gd = offsetDir(lm.dir, r() * 6.28, 22 + r() * 44, R); if (dryAt(gd)) decor.push({ card: 3, tint: r(), dir: gd, y: 0, scale: 2.6 + r() * 2.2, phase: r() * 6.28, flip: r() < 0.5, landmark: true }); }
    for (let k = 0; k < cfg.landmark.ring; k++) {
      const az = (k / cfg.landmark.ring) * Math.PI * 2 + r();
      creatures.push(makeCreature(cfg, idx, 3 + k, offsetDir(lm.dir, az, 26 + r() * 26, R), 16 + r() * 55, r, miniCount, storyCount, selfMini, 0.15));
    }
  }
  for (const d of cfg.decor) {
    if (r() > d.p) continue;
    const n = 1 + Math.floor(r() * d.max);
    for (let k = 0; k < n; k++) {
      const dir = inCell();
      const y = d.y[0] + r() * (d.y[1] - d.y[0]);
      const scale = d.scale[0] + r() * (d.scale[1] - d.scale[0]);
      const ph = r() * 6.28;
      const fl = r() < 0.5;
      const tint = r();
      // the area round home stays open (the plaza you start in); and nothing stands on a landmark's glade
      if (d.model != null && (arcDist(dir, home, R) < HOME_CLEAR || arcDist(dir, startP, R) < START_CLEAR)) continue;
      // the plaza round My Tree stays clear of ground cards (flowers etc.) when the home set is laid out by hand
      if (cfg.homeSet && d.model == null && d.y[1] === 0 && arcDist(dir, home, R) < 85) continue;
      if (landmark && d.clearOfLandmark && arcDist(dir, landmark.dir, R) < d.clearOfLandmark) continue;
      // terrain: nothing grows in water, a canyon or on bare mountain rock; ground things stand ON the ground, floating ones rise with it
      let yy = y;
      if (cfg.terrain) {
        const tr = terrainAt(cfg.terrain, dir);
        if (tr.water > 0.02 || tr.canyon > 0.04 || (d.model != null && (tr.mount > 0.25 || tr.shore > 0.04)) || tr.h < -5) continue;
        yy = d.y[1] === 0 ? tr.h : y + Math.max(0, tr.h);
      }
      decor.push({ card: d.model != null ? -1 : d.card, model: d.model, tint, dir, y: yy, scale, phase: ph, flip: fl, solid: d.solid ? d.solid * scale : 0, top: d.solidTop ? d.solidTop * scale + yy : 0, crown: d.crown ? { y0: d.crown.y0 * scale + yy, y1: scale + yy, r: d.crown.r * scale } : undefined });
    }
  }
  const cr = cfg.creatures;
  if (r() < cr.p) {
    const n = Math.min(cr.max, 1 + Math.floor(r() * cr.max * 0.7));
    for (let k = 0; k < n; k++) creatures.push(makeCreature(cfg, idx, k, inCell(), cr.y[0] + r() * (cr.y[1] - cr.y[0]), r, miniCount, storyCount, selfMini, cr.stories));
  }
  void cellSize;
  // leaf cards round every crown: painted clusters at crown height, billboarded by the renderer
  if (cfg.leaves) {
    const lr = cellRng(cfg.seed + 3, idx, 91);
    for (const t of decor.slice()) {
      if (t.model == null || !t.crown) continue;
      for (let k = 0; k < cfg.leaves.per; k++) {
        const az = lr() * Math.PI * 2;
        const rad = t.crown.r * (0.3 + lr() * 0.7);
        const y = t.crown.y0 + (t.crown.y1 - t.crown.y0) * (0.1 + lr() * 0.8);
        decor.push({ card: cfg.leaves.cards[k % cfg.leaves.cards.length], tint: lr(), dir: offsetDir(t.dir, az, rad, R), y, scale: (t.scale / 80) * (0.6 + lr() * 0.5), phase: lr() * 6.28, flip: lr() < 0.5, landmark: t.landmark });
      }
    }
  }
  return { idx, center, decor, creatures, landmark };
}

/** friends' trees: 1 in `every` cells by hash, never within a cell of home and never two touching */
function isFriendCell(cfg: SphereCfg, idx: number): boolean {
  if (hash32(cfg.seed + 5, idx, 3) % cfg.landmark.every !== 0) return false;
  const { face, i, j } = cellFromIndex(idx, cfg.N);
  const c = cubeDir(face, cfg.N, i, j, 0.5, 0.5);
  if (arcDist(c, cfg.landmark.home, cfg.R) < HOME_CLEAR + 60) return false;
  if (cfg.terrain) {
    // no friend's tree on the big landforms: mountains, the canyon, the lake and the river ring
    const tr = terrainAt(cfg.terrain, c);
    if (tr.mount > 0.15 || tr.canyon > 0.02 || tr.lake > 0.02 || tr.river > 0.02 || tr.shore > 0.04) return false;
  }
  return true;
}

function makeCreature(cfg: SphereCfg, cell: number, i: number, dir: V3, y0: number, r: () => number, miniCount: number, storyCount: number, selfMini: number, storyP: number): SphereCreature {
  // creatures fly above the ground, mountains included
  const y = cfg.terrain ? y0 + Math.max(0, terrainAt(cfg.terrain, dir).h) : y0;
  const story = r() < storyP;
  let who = 1 + Math.floor(r() * (story ? storyCount : miniCount - 1));
  if (!story && who >= selfMini) who++;
  const v = r();
  return { id: sphereCreatureId(cell, i), dir, y, kind: story ? 'story' : 'mini', who: story ? who - 1 : who, view: v < 0.4 ? 'back' : v < 0.75 ? 'side' : 'front', heading: r() * Math.PI * 2, phase: r() * Math.PI * 2, work: Math.floor(r() * 12), radius: 0.8 + r() * 1.6 };
}

/**
 * The world: lazily generated cells (a closed planet has only 6·N² of them), the alive set by angle from the player, and the
 * trip's own extras (spawned friends, the finale's grove).
 */
export class SphereWorld {
  readonly cache = new Map<number, SphereCell>();
  private act: SphereCell[] = [];
  private lastP: V3 | null = null;
  private lastView = -1;
  /** extra things placed by the trip (the finale, spawned friends) */
  extraDecor: SphereDecor[] = [];
  extraCreatures: SphereCreature[] = [];
  /** creatures already collected (ids) and landmarks already visited */
  taken = new Set<number>();
  visited = new Set<number>();
  private lms: SphereLandmark[] | null = null;
  /** the sky islands (fixed places round My Tree, high above the cloud layer) and the secret grove at the antipode */
  readonly islands: SkyIsland[] = [];
  readonly secretDir: V3 | null;
  constructor(public cfg: SphereCfg, public selfMini = 2) {
    const sky = cfg.sky;
    this.secretDir = sky?.secret ? [-cfg.landmark.home[0], -cfg.landmark.home[1], -cfg.landmark.home[2]] : null;
    const f0 = sphereStartFrame(cfg);
    (cfg.homeSet ?? []).forEach((h, i) => this.extraDecor.push({ card: h.card, tint: 0.5, dir: 'az' in h ? offsetDir(cfg.landmark.home, h.az, h.dist, cfg.R) : fromLocal(f0, h.x, -h.f, cfg.R), y: h.y, scale: h.scale, phase: i * 1.7, flip: !!h.flip, landmark: true, setPiece: true, far: !!h.far, fixed: !!h.fixed }));
    if (!sky) return;
    sky.islands.forEach((is, i) => {
      const dir = offsetDir(cfg.landmark.home, is.az, is.dist, cfg.R);
      this.islands.push({ i, name: is.name, dir, y: is.y, scale: is.scale });
      this.extraDecor.push({ card: sky.islandCard, tint: 0.5, dir, y: is.y, scale: is.scale, phase: i, flip: i % 2 === 1, landmark: true, sky: true });
    });
    if (this.secretDir) this.buildSecret(this.secretDir);
  }

  /** the secret grove: a ring of tall trees round a hidden tree, a flower glade, and a few friends living there (ids −100…) */
  private buildSecret(c: V3) {
    const cfg = this.cfg;
    // with a lake round it, the grove sits on its island (a small ring of trees)
    const kk = cfg.terrain ? 0.34 : 1;
    const wt = cfg.decor.find((d) => d.model != null && d.landmarkTree);
    if (!wt || wt.model == null) return;
    const modelsN = Math.max(...cfg.decor.map((d) => d.model ?? 0)) + 1;
    const mk = (model: number, dir: V3, h: number): SphereDecor => ({ card: -1, model, tint: hash32(model, Math.round(h), 5) / 4294967295, dir, y: 0, scale: h, phase: h, flip: false, landmark: true, solid: wt.solid ? wt.solid * h : 0, top: wt.solidTop ? wt.solidTop * h : 0, crown: wt.crown ? { y0: wt.crown.y0 * h, y1: h, r: wt.crown.r * h } : undefined });
    this.extraDecor.push(mk(wt.model, c, cfg.terrain ? 85 : 105));
    for (let k = 0; k < 7; k++) this.extraDecor.push(mk((wt.model + 1 + (k % Math.max(1, modelsN - 1))) % modelsN, offsetDir(c, (k / 7) * Math.PI * 2 + 0.3, (48 + (k % 2) * 14) * kk, cfg.R), (52 + (k % 3) * 8) * (cfg.terrain ? 0.8 : 1)));
    for (let k = 0; k < 16; k++) this.extraDecor.push({ card: 3, tint: (k % 5) / 5, dir: offsetDir(c, k * 2.4, (14 + (k % 6) * 6) * kk, cfg.R), y: 0, scale: 2.8 + (k % 3), phase: k, flip: k % 2 === 0, landmark: true });
    for (let k = 0; k < 10; k++) this.extraCreatures.push({ id: -100 - k, dir: offsetDir(c, (k / 10) * Math.PI * 2, (16 + (k % 3) * 9) * kk, cfg.R), y: 10 + (k % 4) * 9, kind: 'mini', who: 1 + (k % 8), view: 'side', heading: k, phase: k * 0.7, work: k % 12, radius: 1.2 });
  }

  get R() {
    return this.cfg.R;
  }
  get cellCount() {
    return 6 * this.cfg.N * this.cfg.N;
  }

  cell(idx: number): SphereCell {
    let c = this.cache.get(idx);
    if (!c) this.cache.set(idx, (c = genSphereCell(this.cfg, idx, 8, 12, this.selfMini)));
    return c;
  }

  /** force the alive set to be recomputed (after a view change) */
  invalidate() {
    this.lastP = null;
  }

  /** the cells within the view angle of the player (culled by angle; the count is constant on a uniform grid); recomputed only after the player has moved a little */
  active(f: Frame): SphereCell[] {
    const view = this.cfg.view;
    if (this.lastP && this.lastView === view && angleBetween(this.lastP, f.P) < 0.02) return this.act;
    this.lastP = f.P;
    this.lastView = view;
    const lim = view / this.cfg.R + (Math.PI / this.cfg.N) * 0.8;
    this.act.length = 0;
    for (let k = 0; k < this.cellCount; k++) {
      const { face, i, j } = cellFromIndex(k, this.cfg.N);
      if (angleBetween(cubeDir(face, this.cfg.N, i, j, 0.5, 0.5), f.P) <= lim) this.act.push(this.cell(k));
    }
    return this.act;
  }

  /** a creature by id; null if unknown */
  creature(id: number): SphereCreature | null {
    if (id < 0) return this.extraCreatures.find((c) => c.id === id) ?? null;
    const { cell } = sphereCellOfId(id);
    return this.cell(cell).creatures.find((c) => c.id === id) ?? null;
  }

  /** free creatures within arc `r` of the player (alive cells + extras) */
  creaturesNear(f: Frame, r: number, out: SphereCreature[] = []): SphereCreature[] {
    out.length = 0;
    const lim = Math.cos(r / this.cfg.R);
    for (const c of this.active(f)) for (const k of c.creatures) if (!this.taken.has(k.id) && dot(k.dir, f.P) >= lim) out.push(k);
    for (const k of this.extraCreatures) if (!this.taken.has(k.id) && dot(k.dir, f.P) >= lim) out.push(k);
    return out;
  }

  /** every landmark of the planet (home first) — a closed world has few, fixed ones */
  landmarks(): SphereLandmark[] {
    if (!this.lms) {
      const out: SphereLandmark[] = [];
      for (let k = 0; k < this.cellCount; k++) {
        const { face, i, j } = cellFromIndex(k, this.cfg.N);
        void face; void i; void j;
        const lm = this.cell(k).landmark;
        if (lm) out.push(lm);
      }
      out.sort((a, b) => (a.home === b.home ? 0 : a.home ? -1 : 1));
      this.lms = out;
    }
    return this.lms;
  }
  /** the home object (My Tree) */
  home(): SphereLandmark {
    return this.landmarks()[0];
  }
  /** the nearest friend landmark not yet visited (arc), or null */
  nearestFriendTree(f: Frame): SphereLandmark | null {
    let best: SphereLandmark | null = null;
    let bd = Infinity;
    for (const lm of this.landmarks()) {
      if (lm.home || this.visited.has(lm.id)) continue;
      const d = angleBetween(lm.dir, f.P);
      if (d < bd) (bd = d), (best = lm);
    }
    return best;
  }
}

/** where the player starts: `startDist` from home, looking at it */
export function sphereStartFrame(cfg: SphereCfg): Frame {
  const home = cfg.landmark.home;
  const away = offsetDir(home, 0.3, cfg.startDist, cfg.R);
  // look toward home, turned a little to the right (the tree stands on the left of the picture, as in the 2D home)
  const P = away;
  let T = norm([home[0] - P[0] * dot(home, P), home[1] - P[1] * dot(home, P), home[2] - P[2] * dot(home, P)]);
  if (!Number.isFinite(T[0])) T = tangentBasis(P).e1;
  const B0 = cross(T, P);
  const a = cfg.startYaw ?? 0;
  if (a) {
    const c = Math.cos(a), s = Math.sin(a);
    T = norm([T[0] * c + B0[0] * s, T[1] * c + B0[1] * s, T[2] * c + B0[2] * s]);
    return { P, T, B: cross(T, P) };
  }
  return { P, T, B: B0 };
}


const tmpY0 = { x: 0, z: 0, arc: 0 };
const tmpY1 = { x: 0, z: 0, arc: 0 };
/** the planet-fixed heading of a spot, as a Y angle in the local flat frame: the local frame turns with the player (parallel transport on a sphere), so an object that keeps a constant Y angle there seems to rotate. Add this to the object's own turn to keep it rigid on the planet. */
export function localYaw(f: Frame, dir: V3, R: number): number {
  const a = toLocal(f, dir, R, tmpY0);
  const ax = a.x;
  const az = a.z;
  const b = toLocal(f, offsetDir(dir, 0, 4, R), R, tmpY1);
  return Math.atan2(b.x - ax, b.z - az);
}
