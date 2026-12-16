/**
 * Endless worlds from seeded chunks (shared by the trips; first user: the Uranus town, components/lab/uranusTown/townWorld.ts).
 * The world is a flat (x, z) plane cut into square cells of `size`; what is in cell (i, j) comes only from hash(i, j, seed),
 * so it is the same every visit and needs no storage. A scene asks for the cells around the walker, draws the nearest few
 * (a constant count, pooled/instanced), and the lens (lens.ts) bends the plane onto a small planet, so walking any way
 * goes on for ever with no edge and no wall.
 */

/** a 32-bit hash of a cell (i, j) and a seed */
export function hash2(i: number, j: number, seed = 0): number {
  let h = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** a small seeded random (mulberry32): call it for the next number in [0, 1) */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296);
  };
}

/** the cell a point is in */
export const cellOf = (v: number, size: number) => Math.round(v / size);

/** the cells (i, j) whose squares reach within `r` of (x, z), nearest first */
export function cellsAround(x: number, z: number, size: number, r: number): [number, number][] {
  const i0 = cellOf(x, size);
  const j0 = cellOf(z, size);
  const n = Math.ceil((r + size / 2) / size);
  const out: [number, number, number][] = [];
  for (let i = i0 - n; i <= i0 + n; i++)
    for (let j = j0 - n; j <= j0 + n; j++) {
      const dx = Math.max(0, Math.abs(i * size - x) - size / 2);
      const dz = Math.max(0, Math.abs(j * size - z) - size / 2);
      if (dx * dx + dz * dz <= r * r) out.push([i, j, dx * dx + dz * dz]);
    }
  return out.sort((a, b) => a[2] - b[2]).map(([i, j]) => [i, j]);
}

/** a small cache of generated cells (the oldest go first) */
export class CellCache<T> {
  private m = new Map<number, T>();
  constructor(
    private make: (i: number, j: number) => T,
    private limit = 400,
  ) {}
  get(i: number, j: number): T {
    const k = (i + 32768) * 65536 + (j + 32768);
    let v = this.m.get(k);
    if (v === undefined) {
      v = this.make(i, j);
      this.m.set(k, v);
      if (this.m.size > this.limit) this.m.delete(this.m.keys().next().value as number);
    }
    return v;
  }
}
