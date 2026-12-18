/**
 * The endless island field (sky exploration, client R119 feedback: 'fly any way and new islands keep coming'). The cloud sea is cut into
 * square chunks; each chunk places 0-2 floating islands from a seed (chunk coords + a per-user seed), so the same chunk always yields the
 * same islands for that user (landmarks stay put) and the field never ends. An island's IDENTITY (ramen, kpop, ... = an Island of
 * islands.ts) is drawn from the pool by weight (later: per-user recommendation weights), never the same identity within MIN_SAME of a
 * stronger neighbour; islands keep a clear gap; nothing near home (the garden at the origin is a fixed landmark).
 * Pure and deterministic (field.test.ts): no state, a small memo only.
 */
import { HOME_ISLAND, ISLANDS, ISLAND_BY_ID, type Island } from './islands';

/** chunk size (units): about one island per chunk. Seen from the sky camera this is the meadow's own spacing of its oshi trees (~19
 *  units at 30 away -> ~110 at ~175 away), so with the parity speed islands come by at the meadow's pace (~1.3 s), several in view */
export const CHUNK = 110;
/** no two islands of the same identity closer than this (with a pool of 4; an island that finds every identity taken is left out) */
export const MIN_SAME = 170;
/** clear sky between two islands' rims */
export const MIN_GAP = 40;
/** no islands this close to home */
export const HOME_CLEAR = 50;

export type FieldIsland = {
  /** instance id: `${identity}@${cx}_${cz}_${k}` */
  id: string;
  identity: string;
  x: number;
  z: number;
  r: number;
  /** look variants (tint shift, outline stretch, rotation, cloud ring) from the seed */
  v: { hue: number; sx: number; sz: number; rot: number; puffs: number };
  /** tie-break priority (higher wins the spacing / identity rules) */
  pri: number;
  cx: number;
  cz: number;
};
export type Pool = { id: string; w: number }[];
/** the default pool: every island identity, equal weight */
export const DEFAULT_POOL: Pool = ISLANDS.map((i) => ({ id: i.id, w: 1 }));

function hash(...n: number[]): number {
  let h = 2166136261 >>> 0;
  for (const v of n) {
    h = Math.imul(h ^ (v | 0), 16777619) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 2246822519) >>> 0;
  }
  return (h ^ (h >>> 16)) >>> 0;
}
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** an identity preference order for a candidate: weighted draw without replacement */
export function preference(pool: Pool, r: () => number): string[] {
  const left = pool.filter((p) => p.w > 0).map((p) => ({ ...p }));
  const out: string[] = [];
  while (left.length) {
    const tot = left.reduce((a, p) => a + p.w, 0);
    let x = r() * tot, i = 0;
    while (i < left.length - 1 && x >= left[i].w) (x -= left[i].w), i++;
    out.push(left[i].id);
    left.splice(i, 1);
  }
  return out;
}

type Cand = { cx: number; cz: number; k: number; x: number; z: number; r: number; pri: number; pref: string[]; v: FieldIsland['v'] };
/** the raw candidates of one chunk (before the spacing / identity rules) */
function candidates(cx: number, cz: number, seed: number, pool: Pool): Cand[] {
  const r = rnd(hash(cx, cz, seed, 7));
  const u = r();
  const n = u < 0.1 ? 0 : u < 0.82 ? 1 : 2;
  const out: Cand[] = [];
  for (let k = 0; k < n; k++) {
    const rad = 13 + r() * 6;
    // anywhere in the chunk (no margin: a margin would leave empty lanes along every chunk line); the spacing rule keeps the gaps
    const x = cx * CHUNK + r() * CHUNK, z = cz * CHUNK + r() * CHUNK;
    const v = { hue: (r() - 0.5) * 0.1, sx: 0.88 + r() * 0.3, sz: 0.88 + r() * 0.3, rot: r() * 6.283, puffs: 5 + Math.floor(r() * 4) };
    out.push({ cx, cz, k, x, z, r: rad, pri: hash(cx, cz, k, seed, 3), pref: preference(pool, r), v });
  }
  return out;
}

/** a field for one user seed and pool (memoised chunk results) */
export function createField(seed: number, pool: Pool = DEFAULT_POOL) {
  const candMemo = new Map<string, Cand[]>();
  const islandMemo = new Map<string, FieldIsland[]>();
  const identMemo = new Map<string, string | null>();
  const cands = (cx: number, cz: number) => {
    const key = cx + ',' + cz;
    let c = candMemo.get(key);
    if (!c) candMemo.set(key, (c = candidates(cx, cz, seed, pool)));
    return c;
  };
  const near = (c: Cand, R: number) => {
    const out: Cand[] = [];
    const n = Math.ceil(R / CHUNK);
    for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) for (const o of cands(c.cx + dx, c.cz + dz)) if (o !== c && Math.hypot(o.x - c.x, o.z - c.z) < R) out.push(o);
    return out;
  };
  const beats = (a: Cand, b: Cand) => a.pri > b.pri || (a.pri === b.pri && (a.cx * 1e6 + a.cz * 1e3 + a.k > b.cx * 1e6 + b.cz * 1e3 + b.k));
  /** kept: clear of home, and no stronger candidate too close (one level: deterministic, order-free) */
  const kept = (c: Cand) => Math.hypot(c.x, c.z) - c.r > HOME_CLEAR + HOME_ISLAND.r && !near(c, 2 * 19 + MIN_GAP).some((o) => beats(o, c) && Math.hypot(o.x - c.x, o.z - c.z) < o.r + c.r + MIN_GAP);
  /** identity: the first preferred one not taken by a stronger kept neighbour within MIN_SAME. Recursive along strictly rising
   *  priority (so it ends: a local priority maximum just takes its first choice), memoised; exact and independent of query order */
  const keptMemo = new Map<Cand, boolean>();
  const isKept = (c: Cand) => {
    let k = keptMemo.get(c);
    if (k == null) keptMemo.set(c, (k = kept(c)));
    return k;
  };
  const identity = (c: Cand): string | null => {
    const key = `${c.cx},${c.cz},${c.k}`;
    const m = identMemo.get(key);
    if (m !== undefined) return m;
    const taken = new Set<string>();
    for (const o of near(c, MIN_SAME)) if (beats(o, c) && isKept(o)) { const t = identity(o); if (t) taken.add(t); }
    const id = c.pref.find((p) => !taken.has(p)) ?? null;
    identMemo.set(key, id);
    return id;
  };
  const chunk = (cx: number, cz: number): FieldIsland[] => {
    const key = cx + ',' + cz;
    let out = islandMemo.get(key);
    if (out) return out;
    out = [];
    for (const c of cands(cx, cz)) {
      const idt = isKept(c) ? identity(c) : null;
      if (idt) out.push({ id: `${idt}@${cx}_${cz}_${c.k}`, identity: idt, x: c.x, z: c.z, r: c.r, v: c.v, pri: c.pri, cx, cz });
    }
    islandMemo.set(key, out);
    return out;
  };
  return {
    seed,
    chunk,
    /** every island whose centre is within R of (x, z), nearest first */
    near(x: number, z: number, R: number): (FieldIsland & { d: number })[] {
      const out: (FieldIsland & { d: number })[] = [];
      const x0 = Math.floor((x - R) / CHUNK), x1 = Math.floor((x + R) / CHUNK), z0 = Math.floor((z - R) / CHUNK), z1 = Math.floor((z + R) / CHUNK);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) for (const i of chunk(cx, cz)) {
        const d = Math.hypot(i.x - x, i.z - z);
        if (d < R) out.push({ ...i, d });
      }
      return out.sort((a, b) => a.d - b.d);
    },
    /** an island by its instance id (or null) */
    byId(id: string): FieldIsland | null {
      const m = /^([^@]+)@(-?\d+)_(-?\d+)_(\d+)$/.exec(id);
      if (!m) return null;
      return chunk(Number(m[2]), Number(m[3])).find((i) => i.id === id) ?? null;
    },
    /** 'fly to category X': the nearest instance of an identity (searching outward ring by ring, up to maxRings chunks away) */
    nearestOf(identity: string, x: number, z: number, maxRings = 12): FieldIsland | null {
      const cx0 = Math.floor(x / CHUNK), cz0 = Math.floor(z / CHUNK);
      let best: FieldIsland | null = null, bd = Infinity;
      for (let ring = 0; ring <= maxRings; ring++) {
        // anything in a farther ring is at least (ring - 1) chunks away: stop once that beats the best
        if (best && (ring - 1) * CHUNK > bd) break;
        for (let dx = -ring; dx <= ring; dx++)
          for (let dz = -ring; dz <= ring; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
            for (const i of chunk(cx0 + dx, cz0 + dz)) {
              if (i.identity !== identity) continue;
              const d = Math.hypot(i.x - x, i.z - z);
              if (d < bd) (bd = d), (best = i);
            }
          }
      }
      return best;
    },
  };
}
export type Field = ReturnType<typeof createField>;

/** the identity's data (word, subs, colours) of an island instance id (or an identity id) */
export function identityOf(id: string): Island | null {
  return ISLAND_BY_ID.get(id.split('@')[0]) ?? null;
}

/**
 * the live set of real (3D) islands round the view with hysteresis: an island comes in within rIn, goes out past rOut; at most max,
 * nearest first. Pure: returns the new set of ids.
 */
export function updateLive(prev: ReadonlySet<string>, near: { id: string; d: number }[], rIn: number, rOut: number, max: number): Set<string> {
  const keep = near.filter((i) => i.d < (prev.has(i.id) ? rOut : rIn)).sort((a, b) => a.d - b.d).slice(0, max);
  return new Set(keep.map((i) => i.id));
}

/** the on-screen speed parity: a ground speed that scrolls a plane `dist` away as fast as `speed` scrolls one `refDist` away */
export function paritySpeed(speed: number, refDist: number, dist: number, cap = Infinity): number {
  return Math.min(cap, (speed * dist) / refDist);
}
