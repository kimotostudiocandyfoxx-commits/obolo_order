/**
 * The chunk-streamed world (client 2026-12-16: no rails, free in 360°, no end). Pure maths — no three.js, no DOM — so every
 * planet's trip skin can use it and it is unit-tested (see design/spec/trip-engine.md "chunk world").
 *
 * The plane is a grid of square cells. Each cell's content is a pure function of (seed, cx, cz): decor (trees, vines,
 * islands, flowers, clouds…), "creatures" (other members' minis to collect) and, on a sparse sub-grid, a landmark.
 * Only the cells within `radius` of the player are alive, so cost is constant however far you fly. The renderer keeps
 * fixed pools of instances and fills them from `World.active()`. Positions are absolute doubles; the renderer subtracts
 * `world.origin` (rebased to a cell corner, so float32 stays precise).
 *
 * A round planet (Uranus) uses the same idea with cells on a sphere's surface: swap `cellOf` / `genCell`; the streamer and pools are unchanged.
 */
import { cellRng, hash32 } from './rng';

export type DecorSpec = {
  /** which art card (index into skin.art.cards), or — if `model` is set — a 3D model (index into skin.art.models) whose `scale` range is its HEIGHT in world units */
  card: number;
  model?: number;
  /** a tree's crown (the leafy top is solid too): from y0·H, radius r·H (fractions of its height) */
  crown?: { y0: number; r: number };
  /** probability that a cell has this kind, and the most copies in one cell (≥1 copies: 1..max) */
  p: number;
  max: number;
  /** height band of the card's anchor (world y) and scale range */
  y: [number, number];
  scale: [number, number];
  /** keep this far from a landmark's centre (so the landmark stays readable) */
  clearOfLandmark?: number;
  /** this model is the landmark's world-tree (the others ring it) */
  landmarkTree?: boolean;
  /** a trunk you cannot fly through: horizontal radius per unit of scale (soft push, below `solidTop`) */
  solid?: number;
  solidTop?: number;
};

export type WorldCfg = {
  seed: number;
  /** cell edge (world units) and how many cells out from the player stay alive */
  cell: number;
  radius: number;
  decor: DecorSpec[];
  /** creatures (other members' minis with wings): chance per cell and the most in one cell (rest 0..max) */
  creatures: {
    p: number; max: number; y: [number, number]; count: number; stories: number;
    /** shell skins (Neptune): a non-story creature sits still at this height band (a game shell on the seabed); stories keep drifting (floating bubbles) */
    ground?: [number, number];
    /** distance band ahead where topUp spawns new ones (default 95–150) */
    spawn?: [number, number];
  };
  /** a landmark in 1 of `every` cells (by hash), plus forced ones, which must always exist (the start's first sight) */
  /** keep decor this far from the origin (a monument stands there) */
  clearOrigin?: number;
  landmark: {
    every: number; forced: [number, number][]; ring: number;
    /** a skin's own landmark set-dressing (cards placed round the landmark); when given, the forest's island/flower extras are skipped */
    /** ground trips (no world-tree model): the landmark is a big card with `sat` smaller ones round it */
    card?: { card: number; scale: number; sat?: number; satScale?: number };
    creatureY?: [number, number];
    props?: { card: number; n: number; r: [number, number]; y: [number, number]; scale: [number, number] }[];
  };
  /** the finale's set-dressing (cards, offsets from the finale centre) for skins without giant tree models; the creature ring is the same */
  finale?: { props: { card: number; dx: number; dz: number; y: number; scale: number }[] };
};

export type Decor = { card: number; model?: number; /** 0..1, per-instance colour variation */ tint: number; /** crown: solid from y0 up to the top, horizontal radius r (world units) */ crown?: { y0: number; y1: number; r: number }; x: number; y: number; z: number; scale: number; phase: number; flip: boolean; landmark?: boolean; /** trunk radius (0 = none) and the height under which it blocks */ solid?: number; top?: number };
export type Creature = {
  id: number;
  x: number;
  y: number;
  z: number;
  /** which sample mini (1..N, never the player's own) or a story character (kind 'story', art index) */
  kind: 'mini' | 'story';
  who: number;
  /** how it is seen: 'back' | 'side' | 'front' (mixed, so the sky feels alive) */
  view: 'back' | 'side' | 'front';
  /** which way it faces / drifts (radians) and its lazy loop */
  heading: number;
  phase: number;
  work: number;
  radius: number;
  /** sits still (a shell on the seabed) */
  still?: boolean;
};
export type Landmark = { id: number; x: number; y: number; z: number; cx: number; cz: number; name: number };
export type CellData = { cx: number; cz: number; decor: Decor[]; creatures: Creature[]; landmark: Landmark | null };

const BIAS = 32768;
/** creature id ↔ cell: ((cx+BIAS)·65536 + (cz+BIAS))·8 + index (index 0..7) */
export const creatureId = (cx: number, cz: number, i: number) => ((cx + BIAS) * 65536 + (cz + BIAS)) * 8 + i;
export const cellOfId = (id: number) => {
  const i = id % 8;
  const c = (id - i) / 8;
  const cz = c % 65536;
  return { cx: (c - cz) / 65536 - BIAS, cz: cz - BIAS, i };
};
export const cellKey = (cx: number, cz: number) => cx * 100003 + cz;

export const cellOf = (cfg: WorldCfg, x: number, z: number) => ({ cx: Math.floor(x / cfg.cell), cz: Math.floor(z / cfg.cell) });

function isLandmarkCell(cfg: WorldCfg, cx: number, cz: number): boolean {
  if (cfg.landmark.forced.some(([a, b]) => a === cx && b === cz)) return true;
  // never next to the start, and never two touching (a hash that is a landmark claims its neighbours)
  if (Math.abs(cx) <= 4 && Math.abs(cz) <= 4) return false;
  if (hash32(cfg.seed + 5, cx, cz) % cfg.landmark.every !== 0) return false;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if ((dx || dz) && hash32(cfg.seed + 5, cx + dx, cz + dz) % cfg.landmark.every === 0 && hash32(cfg.seed + 6, cx + dx, cz + dz) > hash32(cfg.seed + 6, cx, cz)) return false;
  return true;
}

/** the content of one cell — a pure function of (cfg, cx, cz) */
export function genCell(cfg: WorldCfg, cx: number, cz: number, miniCount = 8, storyCount = 12, selfMini = 2): CellData {
  const r = cellRng(cfg.seed, cx, cz);
  const C = cfg.cell;
  const x0 = cx * C;
  const z0 = cz * C;
  const decor: Decor[] = [];
  const creatures: Creature[] = [];
  let landmark: Landmark | null = null;
  if (isLandmarkCell(cfg, cx, cz)) {
    const lx = x0 + C * (0.35 + r() * 0.3);
    const lz = z0 + C * (0.35 + r() * 0.3);
    landmark = { id: hash32(cx, cz, 77), x: lx, y: 0, z: lz, cx, cz, name: Math.floor(r() * 6) };
    // the world-tree (a giant model you can see from afar), a ring of giant trees round it, floating islands in its crown, a glade of big flowers
    const wt = cfg.decor.find((d) => d.model != null && d.landmarkTree);
    const modelsN = Math.max(...cfg.decor.map((d) => d.model ?? 0)) + 1;
    const wtH = wt ? wt.scale[1] * 2.4 : 200;
    if (wt && wt.model != null) {
      decor.push({ card: -1, model: wt.model, tint: r(), x: lx, y: 0, z: lz, scale: wtH, phase: r() * 6.28, flip: false, landmark: true, solid: wt.solid ? wt.solid * wtH : 0, top: wt.solidTop ? wt.solidTop * wtH : 0, crown: wt.crown ? { y0: wt.crown.y0 * wtH, y1: wtH, r: wt.crown.r * wtH } : undefined });
      const nRing = 6;
      for (let k = 0; k < nRing; k++) {
        const a = (k / nRing) * Math.PI * 2 + r() * 0.4;
        const rr = wtH * 0.62 + r() * 20;
        const h = wt.scale[0] * (0.9 + r() * 0.5);
        decor.push({ card: -1, model: (wt.model + 1 + (k % Math.max(1, modelsN - 1))) % modelsN, tint: r(), x: lx + Math.cos(a) * rr, y: 0, z: lz + Math.sin(a) * rr, scale: h, phase: r() * 6.28, flip: k % 2 === 0, landmark: true, solid: wt.solid ? wt.solid * h : 0, top: wt.solidTop ? wt.solidTop * h : 0, crown: wt.crown ? { y0: wt.crown.y0 * h, y1: h, r: wt.crown.r * h } : undefined });
      }
    }
    const lc = cfg.landmark.card;
    if (!wt && lc) {
      decor.push({ card: lc.card, tint: r(), x: lx, y: 0, z: lz, scale: lc.scale, phase: 0, flip: r() < 0.5, landmark: true });
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + r() * 0.5;
        decor.push({ card: lc.sat ?? lc.card, tint: r(), x: lx + Math.cos(a) * (14 + r() * 8), y: 0, z: lz + Math.sin(a) * (14 + r() * 8), scale: (lc.satScale ?? lc.scale * 0.4) * (0.8 + r() * 0.5), phase: 0, flip: k % 2 === 0, landmark: true });
      }
    }
    const islandSpec = cfg.decor.find((d) => d.card === 2);
    if (islandSpec && !cfg.landmark.props) for (let k = 0; k < 3; k++) decor.push({ card: 2, tint: r(), x: lx + (k - 1) * 30, y: 70 + k * 18 + r() * 10, z: lz + (k % 2 ? -34 : 30), scale: 4.4, phase: r() * 6.28, flip: k === 1, landmark: true });
    const flowerSpec = cfg.decor.find((d) => d.card === 3);
    if (flowerSpec && !cfg.landmark.props) for (let k = 0; k < 14; k++) { const a2 = r() * 6.28, rr2 = 25 + r() * 45; decor.push({ card: 3, tint: r(), x: lx + Math.cos(a2) * rr2, y: 0, z: lz + Math.sin(a2) * rr2, scale: 2.6 + r() * 2.2, phase: r() * 6.28, flip: r() < 0.5, landmark: true }); }
    for (const pr of cfg.landmark.props ?? []) for (let k = 0; k < pr.n; k++) {
      const a = (k / pr.n) * Math.PI * 2 + r() * 0.6;
      const rr = pr.r[0] + r() * (pr.r[1] - pr.r[0]);
      decor.push({ card: pr.card, tint: r(), x: lx + Math.cos(a) * rr, y: pr.y[0] + r() * (pr.y[1] - pr.y[0]), z: lz + Math.sin(a) * rr, scale: pr.scale[0] + r() * (pr.scale[1] - pr.scale[0]), phase: r() * 6.28, flip: r() < 0.5, landmark: true });
    }
    for (let k = 0; k < cfg.landmark.ring; k++) {
      const a = (k / cfg.landmark.ring) * Math.PI * 2 + r();
      const rr = 30 + r() * 28;
      creatures.push(makeCreature(cfg, cx, cz, 3 + k, lx + Math.cos(a) * rr, cfg.landmark.creatureY ? cfg.landmark.creatureY[0] + r() * (cfg.landmark.creatureY[1] - cfg.landmark.creatureY[0]) : 16 + r() * 55, lz + Math.sin(a) * rr, r, miniCount, storyCount, selfMini, 0.15));
    }
  }
  const lmClear = landmark;
  cfg.decor.forEach((d) => {
    if (r() > d.p) return;
    const n = 1 + Math.floor(r() * d.max);
    for (let k = 0; k < n; k++) {
      const x = x0 + r() * C;
      const z = z0 + r() * C;
      const y = d.y[0] + r() * (d.y[1] - d.y[0]);
      const scale = d.scale[0] + r() * (d.scale[1] - d.scale[0]);
      const ph = r() * 6.28;
      const fl = r() < 0.5;
      // the start stays open: no giant tree near where you begin
      if (d.model != null && Math.abs(cx) <= 2 && Math.abs(cz) <= 2) continue;
      if (cfg.clearOrigin && Math.hypot(x, z) < cfg.clearOrigin) continue;
      if (lmClear && d.clearOfLandmark && Math.hypot(x - lmClear.x, z - lmClear.z) < d.clearOfLandmark) continue;
      decor.push({ card: d.model != null ? -1 : d.card, model: d.model, tint: r(), x, y, z, scale, phase: ph, flip: fl, solid: d.solid ? d.solid * scale : 0, top: d.solidTop ? d.solidTop * scale + y : 0, crown: d.crown ? { y0: d.crown.y0 * scale + y, y1: scale + y, r: d.crown.r * scale } : undefined });
    }
  });
  // creatures: mostly singles, sometimes a small drifting pair (so the sky has company without being crowded)
  const cr = cfg.creatures;
  const forcedHere = cfg.landmark.forced.some(([a, b]) => a === cx && b === cz - 1);
  if (r() < cr.p || forcedHere) {
    const n = Math.min(cr.max, 1 + Math.floor(r() * cr.max * 0.7));
    for (let k = 0; k < n; k++) creatures.push(makeCreature(cfg, cx, cz, k, x0 + r() * C, cr.y[0] + r() * (cr.y[1] - cr.y[0]), z0 + r() * C, r, miniCount, storyCount, selfMini, cr.stories));
  }
  return { cx, cz, decor, creatures, landmark };
}

function makeCreature(cfg: WorldCfg, cx: number, cz: number, i: number, x: number, y: number, z: number, r: () => number, miniCount: number, storyCount: number, selfMini: number, storyP: number): Creature {
  const story = r() < storyP;
  let who = 1 + Math.floor(r() * (story ? storyCount : miniCount - 1));
  if (!story && who >= selfMini) who++;
  const v = r();
  const c: Creature = { id: creatureId(cx, cz, i), x, y, z, kind: story ? 'story' : 'mini', who: story ? who - 1 : who, view: v < 0.4 ? 'back' : v < 0.75 ? 'side' : 'front', heading: r() * Math.PI * 2, phase: r() * Math.PI * 2, work: Math.floor(r() * 12), radius: 0.8 + r() * 1.6 };
  const gd = cfg.creatures.ground;
  if (gd && !story) (c.y = gd[0] + r() * (gd[1] - gd[0])), (c.still = true);
  else if (gd) c.y = cfg.creatures.y[0] + r() * (cfg.creatures.y[1] - cfg.creatures.y[0]);
  return c;
}

/** a creature's position at time t: a lazy loop around its spot (shared by the renderer and the engine's dash, so a tap lands where it is drawn) */
export function creatureAt(c: Creature, t: number, out: { x: number; y: number; z: number; vx: number; vz: number }) {
  const w = 0.32 + (c.phase % 0.2) * 0.4;
  const a = t * w + c.phase;
  const k = c.still ? 0 : 1;
  out.x = c.x + Math.cos(a) * c.radius * 1.6 * k;
  out.z = c.z + Math.sin(a) * c.radius * 1.6 * k;
  out.y = c.y + Math.sin(t * 1.3 + c.phase) * 0.35 * k;
  out.vx = -Math.sin(a);
  out.vz = Math.cos(a);
  return out;
}

/**
 * The streamer: keeps the cells around the player alive (a small cache with hysteresis so crossing a border never thrashes),
 * and rebases the render origin to keep coordinates small.
 */
export class World {
  readonly cache = new Map<number, CellData>();
  /** the cells currently around the player (reused array) */
  private act: CellData[] = [];
  private lastKey = Number.NaN;
  /** render origin: subtract from absolute x/z (changes only in whole-cell steps) */
  origin = { x: 0, z: 0 };
  /** extra things placed by the trip (the finale) */
  extraDecor: Decor[] = [];
  extraCreatures: Creature[] = [];
  /** creatures already collected (ids) and landmarks already visited */
  taken = new Set<number>();
  visited = new Set<number>();
  constructor(public cfg: WorldCfg, public selfMini = 2) {}

  /** force the alive set to be recomputed (after a radius change) */
  invalidate() {
    this.lastKey = Number.NaN;
  }

  cell(cx: number, cz: number): CellData {
    const k = cellKey(cx, cz);
    let c = this.cache.get(k);
    if (!c) this.cache.set(k, (c = genCell(this.cfg, cx, cz, 8, 12, this.selfMini)));
    return c;
  }

  /** the alive cells for a position (circle of `radius` cells); recomputed only when the player's cell changes */
  active(x: number, z: number): CellData[] {
    const { cx, cz } = cellOf(this.cfg, x, z);
    const key = cellKey(cx, cz);
    if (key !== this.lastKey) {
      this.lastKey = key;
      const R = this.cfg.radius;
      this.act.length = 0;
      for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) if (dx * dx + dz * dz <= (R + 0.4) * (R + 0.4)) this.act.push(this.cell(cx + dx, cz + dz));
      // drop cells well outside (keeps memory constant on a long trip)
      if (this.cache.size > (2 * R + 1) ** 2 * 2) for (const [k, c] of this.cache) if (Math.abs(c.cx - cx) > R + 2 || Math.abs(c.cz - cz) > R + 2) this.cache.delete(k);
      // rebase the render origin to the player's cell when it has drifted far (float32 precision)
      if (Math.abs(cx * this.cfg.cell - this.origin.x) > this.cfg.cell * 40 || Math.abs(cz * this.cfg.cell - this.origin.z) > this.cfg.cell * 40) this.origin = { x: cx * this.cfg.cell, z: cz * this.cfg.cell };
    }
    return this.act;
  }

  /** a creature by id (its cell is in the id); null if its cell is gone or it is an extra */
  creature(id: number): Creature | null {
    const ex = this.extraCreatures.find((c) => c.id === id);
    if (ex) return ex;
    const { cx, cz, i } = cellOfId(id);
    return this.cell(cx, cz).creatures.find((c) => c.id === creatureId(cx, cz, i)) ?? null;
  }

  /** creatures within `r` of a point that are still free (alive cells + extras) */
  creaturesNear(x: number, z: number, r: number, out: Creature[] = []): Creature[] {
    out.length = 0;
    const r2 = r * r;
    for (const c of this.active(x, z)) for (const k of c.creatures) if (!this.taken.has(k.id) && (k.x - x) ** 2 + (k.z - z) ** 2 <= r2) out.push(k);
    for (const k of this.extraCreatures) if (!this.taken.has(k.id) && (k.x - x) ** 2 + (k.z - z) ** 2 <= r2) out.push(k);
    return out;
  }

  /** the nearest landmark not yet visited, searched on the sub-grid up to `maxCells` away (the soft compass) */
  nearestLandmark(x: number, z: number, maxCells = 12): Landmark | null {
    const { cx, cz } = cellOf(this.cfg, x, z);
    let best: Landmark | null = null;
    let bd = Infinity;
    for (let dx = -maxCells; dx <= maxCells; dx++)
      for (let dz = -maxCells; dz <= maxCells; dz++) {
        if (!isLandmarkCell(this.cfg, cx + dx, cz + dz)) continue;
        const lm = this.cell(cx + dx, cz + dz).landmark;
        if (!lm || this.visited.has(lm.id)) continue;
        const d = (lm.x - x) ** 2 + (lm.z - z) ** 2;
        if (d < bd) (bd = d), (best = lm);
      }
    return best;
  }
}
