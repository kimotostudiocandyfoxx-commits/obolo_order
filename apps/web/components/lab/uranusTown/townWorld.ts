import { CellCache, cellsAround, hash2, rng } from '@/lib/trip3d/chunks';

/**
 * The town's endless layout (client 2026-12-16: no walls, no dead ends, the planet wraps for ever). The flat town is cut
 * into 16-unit cells (lib/trip3d/chunks.ts); every cell is one of four moods made from its own hash — a plaza with a
 * fountain and two shops, a lane (two shops facing each other under bunting, the lane turning from cell to cell), a
 * garden (one shop turned any way, planters) or an open green. Cell (0, 0) is always the home plaza. Everything is open
 * ground except what you can see is solid: a shop's body and a fountain's basin. Nothing else stops you, and the world
 * has no edge, so a walk in any direction keeps meeting new corners.
 */
export const CELL = 16;
export const FOUNTAIN_R = 1.9;
export const SHOP_H = 5.6;
export const HOME: [number, number] = [0, 5.2];
/** shops further than this (flat distance from the walker) are not drawn: they are under the horizon */
export const CULL_D = 27;
export const MAX_SHOPS_SHOWN = 12;

/** the painted fronts the town can use: width on the ground and where the door is (fractions of the front) */
let fronts: { w: number; door: [number, number, number, number]; depth?: number }[] = [{ w: 7, door: [0.5, 0.7, 0.2, 0.3] }];
const cells = new CellCache<Cell>((i, j) => build(i, j), 300);
export function configureFronts(f: { w: number; door: [number, number, number, number]; depth?: number }[]) {
  fronts = f;
}

export interface Shop {
  /** unique and stable: it names the shop in the cell (i, j), number k */
  key: number;
  x: number;
  z: number;
  /** the front faces (sin yaw, cos yaw) */
  yaw: number;
  /** which painted front */
  fi: number;
  w: number;
}
export type DecorKind = 'lamp' | 'planter' | 'bunting';
export interface Decor {
  kind: DecorKind;
  x: number;
  z: number;
  /** bunting: its fixed yaw (the others turn to the camera) */
  yaw: number;
}
export interface Cell {
  i: number;
  j: number;
  plaza: boolean;
  shops: Shop[];
  fountains: [number, number][];
  decor: Decor[];
}

const keyOf = (i: number, j: number, k: number) => ((i + 2048) * 4096 + (j + 2048)) * 4 + k;
const unkey = (key: number): [number, number, number] => {
  const k = key % 4;
  const c = Math.floor(key / 4);
  return [Math.floor(c / 4096) - 2048, (c % 4096) - 2048, k];
};

/** a shop's body on the ground, in its own frame (x across, z out of the front): where it is solid */
const depthOf = (s: Shop) => fronts[s.fi]?.depth ?? s.w * 0.62;
const faceTo = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(tx - fx, tz - fz);

function build(i: number, j: number): Cell {
  const r = rng(hash2(i, j, 7));
  const cx = i * CELL;
  const cz = j * CELL;
  const home = i === 0 && j === 0;
  const u = r();
  const mood = home ? 'plaza' : u < 0.2 ? 'plaza' : u < 0.55 ? 'lane' : u < 0.82 ? 'garden' : 'open';
  const cell: Cell = { i, j, plaza: mood === 'plaza', shops: [], fountains: [], decor: [] };
  const nf = fronts.length;
  const add = (x: number, z: number, yaw: number) => {
    const fi = Math.floor(r() * nf) % nf;
    cell.shops.push({ key: keyOf(i, j, cell.shops.length), x, z, yaw, fi, w: fronts[fi].w });
  };
  if (mood === 'plaza') {
    cell.fountains.push([cx, cz]);
    const a0 = home ? Math.PI / 4 : r() * Math.PI * 2;
    for (let k = 0; k < 4; k++) {
      // four shops round the fountain, a street left between each pair
      const a = a0 + (k * Math.PI) / 2 + (home ? 0 : (r() - 0.5) * 0.25);
      const d = 5.5;
      const x = cx + Math.sin(a) * d;
      const z = cz - Math.cos(a) * d;
      add(x, z, faceTo(x, z, cx, cz));
    }
    for (let k = 0; k < 4; k++) {
      const a = a0 + Math.PI / 4 + (k * Math.PI) / 2;
      cell.decor.push({ kind: k % 2 ? 'planter' : 'lamp', x: cx + Math.sin(a) * 3.6, z: cz - Math.cos(a) * 3.6, yaw: 0 });
    }
  } else if (mood === 'lane') {
    const a0 = r() * Math.PI;
    const qx = Math.cos(a0);
    const qz = Math.sin(a0);
    const tx = -qz;
    const tz = qx;
    const gap = 3.3;
    for (const side of [-1, 1])
      for (const k of [-1, 1]) {
        const t = k * 2.9 + (r() - 0.5) * 0.5;
        const x = cx + qx * gap * side + tx * t;
        const z = cz + qz * gap * side + tz * t;
        add(x, z, faceTo(x, z, cx + tx * t, cz + tz * t) + (r() - 0.5) * 0.2);
      }
    cell.decor.push({ kind: 'bunting', x: cx, z: cz, yaw: -a0 });
    for (const side of [-1, 1]) cell.decor.push({ kind: 'lamp', x: cx + qx * (gap - 0.8) * side, z: cz + qz * (gap - 0.8) * side, yaw: 0 });
  } else if (mood === 'garden') {
    const a = r() * Math.PI * 2;
    for (const side of [-1, 1]) {
      const x = cx + Math.sin(a) * 4.2 * side + (r() - 0.5) * 2;
      const z = cz - Math.cos(a) * 4.2 * side + (r() - 0.5) * 2;
      add(x, z, r() * Math.PI * 2);
    }
    for (let k = 0; k < 4; k++) {
      const b = r() * Math.PI * 2;
      const d = 1 + r() * 2.5;
      cell.decor.push({ kind: k % 2 ? 'planter' : 'lamp', x: cx + Math.sin(b) * d, z: cz - Math.cos(b) * d, yaw: 0 });
    }
  } else {
    add(cx + (r() - 0.5) * 6, cz + (r() - 0.5) * 6, r() * Math.PI * 2);
    for (let k = 0; k < 5; k++) cell.decor.push({ kind: k % 3 ? 'planter' : 'lamp', x: cx + (r() - 0.5) * 14, z: cz + (r() - 0.5) * 14, yaw: 0 });
  }
  // nothing stands inside a shop or a fountain
  cell.decor = cell.decor.filter((d) => d.kind === 'bunting' || !(cell.shops.some((s) => inShopBody(s, d.x, d.z, 0.8)) || cell.fountains.some(([fx, fz]) => Math.hypot(d.x - fx, d.z - fz) < FOUNTAIN_R + 0.8)));
  return cell;
}

export const cell = (i: number, j: number) => cells.get(i, j);

/** is (x, z) inside the shop's body (grown by `pad`)? The front is the open side: you may stand right at it. */
function inShopBody(s: Shop, x: number, z: number, pad: number): boolean {
  const dx = x - s.x;
  const dz = z - s.z;
  const c = Math.cos(s.yaw);
  const sn = Math.sin(s.yaw);
  // the front's across axis is (cos yaw, −sin yaw), its out axis (sin yaw, cos yaw)
  const lx = dx * c - dz * sn;
  const lz = dx * sn + dz * c;
  return Math.abs(lx) < s.w / 2 - 0.15 + pad && lz < 0.05 + pad * 0.35 && lz > -depthOf(s) - pad;
}

/** every shop within r of (x, z), nearest first */
export function shopsNear(x: number, z: number, r: number): Shop[] {
  const out: { s: Shop; d: number }[] = [];
  for (const [i, j] of cellsAround(x, z, CELL, r + 6))
    for (const s of cells.get(i, j).shops) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d <= r) out.push({ s, d });
    }
  return out.sort((a, b) => a.d - b.d).map((o) => o.s);
}

export function shopByKey(key: number): Shop | null {
  const [i, j, k] = unkey(key);
  return cells.get(i, j).shops[k] ?? null;
}

/** the spot in front of a shop's door where the walker stands to go in */
export function doorOf(key: number): { x: number; z: number } {
  const s = shopByKey(key);
  if (!s) return { x: 0, z: 0 };
  const d = fronts[s.fi].door;
  const across = (d[0] - 0.5) * s.w;
  return { x: s.x + Math.cos(s.yaw) * across + Math.sin(s.yaw) * 1.25, z: s.z - Math.sin(s.yaw) * across + Math.cos(s.yaw) * 1.25 };
}

/** the shop whose door is within `range` of (x, z), or null */
export function nearDoor(x: number, z: number, range: number): number | null {
  let best: number | null = null;
  let bd = range;
  for (const s of shopsNear(x, z, range + 5)) {
    const d = doorOf(s.key);
    const n = Math.hypot(d.x - x, d.z - z);
    if (n < bd) {
      bd = n;
      best = s.key;
    }
  }
  return best;
}

/** the fountains within r of (x, z), nearest first */
export function fountainsNear(x: number, z: number, r: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [i, j] of cellsAround(x, z, CELL, r)) for (const f of cells.get(i, j).fountains) if (Math.hypot(f[0] - x, f[1] - z) <= r) out.push(f);
  return out.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z));
}

export function decorNear(x: number, z: number, r: number): Decor[] {
  const out: Decor[] = [];
  for (const [i, j] of cellsAround(x, z, CELL, r)) out.push(...cells.get(i, j).decor);
  return out;
}

const PAD = 0.32;
/** the solid thing at (x, z), if any, with the unit normal that leads out of it nearest, and its centre */
function solidAt(x: number, z: number): { nx: number; nz: number; cx: number; cz: number } | null {
  const i0 = Math.round(x / CELL);
  const j0 = Math.round(z / CELL);
  for (let i = i0 - 1; i <= i0 + 1; i++)
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = cells.get(i, j);
      for (const s of c.shops)
        if (inShopBody(s, x, z, PAD)) {
          const dx = x - s.x;
          const dz = z - s.z;
          const co = Math.cos(s.yaw);
          const sn = Math.sin(s.yaw);
          const lx = dx * co - dz * sn;
          const lz = dx * sn + dz * co;
          const hw = s.w / 2 - 0.15 + PAD;
          const d = depthOf(s) + PAD;
          // distances to the four faces; the front (out, +z) is the open side
          const opts: [number, number, number][] = [
            [hw - lx, 1, 0],
            [hw + lx, -1, 0],
            [0.05 + PAD * 0.35 - lz, 0, 1],
            [lz + d, 0, -1],
          ];
          opts.sort((p, q) => p[0] - q[0]);
          const [, ax, az] = opts[0];
          // local normal (ax, az) to world: across (cos, −sin), out (sin, cos)
          return { nx: ax * co + az * sn, nz: -ax * sn + az * co, cx: s.x, cz: s.z };
        }
      for (const [fx, fz] of c.fountains) {
        const r = Math.hypot(x - fx, z - fz);
        if (r < FOUNTAIN_R) return { nx: (x - fx) / (r || 1), nz: r ? (z - fz) / r : 1, cx: fx, cz: fz };
      }
    }
  return null;
}
const blocked = (x: number, z: number) => solidAt(x, z) !== null;

/**
 * One step of the walker: free ground everywhere except the solid things you can see (a shop's body, a fountain's basin).
 * A blocked step slides along the face (the part of the step across it is dropped); run straight at a face and you are
 * turned to whichever side you are nearer, so there is never a standstill against a wall.
 */
export function walkable(x0: number, z0: number, x1: number, z1: number): [number, number] {
  const hit = solidAt(x1, z1);
  if (!hit) return [x1, z1];
  // already inside (put there by a jump): step out by the nearest face
  const inside = solidAt(x0, z0);
  if (inside) return [x0 + inside.nx * 0.25, z0 + inside.nz * 0.25];
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-9) return [x0, z0];
  const { nx, nz } = hit;
  const dn = dx * nx + dz * nz;
  let tx = dx - dn * nx;
  let tz = dz - dn * nz;
  if (Math.hypot(tx, tz) < len * 0.35) {
    // head on: go to the side of the face you are already on
    const px = (x0 - hit.cx) * -nz + (z0 - hit.cz) * nx;
    const sg = px >= 0 ? 1 : -1;
    tx = -nz * sg * len * 0.8;
    tz = nx * sg * len * 0.8;
  }
  // slide, leaning a little out of the face so it does not graze it
  for (const sg of [1, -1])
    for (const out of [0.1, 0.5, 0]) {
      const sx = x0 + tx * sg + nx * len * out;
      const sz = z0 + tz * sg + nz * len * out;
      if (!blocked(sx, sz)) return [sx, sz];
    }
  return [x0, z0];
}

/** a stable pick among n for a shop key (which maker keeps it) */
export const identityOf = (key: number, n: number) => hash2(key, 3, 11) % n;
