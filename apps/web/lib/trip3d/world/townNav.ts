/**
 * Paths round the town's solid things (so a tap on a shop door always gets you there, even from a pocket between two shops).
 * A fine cube-sphere grid (about one world unit a cell) marks the cells that are blocked (a shop's body, a fountain, a lamp, the
 * balloon's mooring, grown by the walker's width) once per world; A* then finds the cell route and the walker follows it.
 */
import { angleBetween, cellFromIndex, cubeDir, frameAt, fromLocal, type V3 } from './sphere';
import { cellOfDir } from './sphereCells';
import { blockedAt, type TownWorld } from './sphereTown';

const NAV_N = 46;
type Nav = { N: number; dir: V3[]; free: Uint8Array; nb: Int32Array };
const cache = new WeakMap<TownWorld, Nav>();

function navOf(w: TownWorld): Nav {
  let n = cache.get(w);
  if (n) return n;
  const N = NAV_N;
  const C = 6 * N * N;
  const dir: V3[] = new Array(C);
  const free = new Uint8Array(C);
  for (let i = 0; i < C; i++) {
    const { face, i: a, j: b } = cellFromIndex(i, N);
    dir[i] = cubeDir(face, N, a, b, 0.5, 0.5);
    free[i] = blockedAt(w, dir[i], 0.55) ? 0 : 1;
  }
  const nb = new Int32Array(C * 8).fill(-1);
  const step = 1.15;
  const off = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  for (let i = 0; i < C; i++) {
    const f = frameAt(dir[i], Math.abs(dir[i][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
    off.forEach(([x, z], k) => {
      const j = cellOfDir(N, fromLocal(f, x * step, z * step, w.R));
      if (j !== i) nb[i * 8 + k] = j;
    });
  }
  n = { N, dir, free, nb };
  cache.set(w, n);
  return n;
}

/** a route of planet points from `from` to `to` (about 1 unit apart, thinned), or null when there is none */
export function findPath(w: TownWorld, from: V3, to: V3): V3[] | null {
  const nav = navOf(w);
  const near = (q: V3) => {
    let c = cellOfDir(nav.N, q);
    if (nav.free[c]) return c;
    // the nearest free cell (breadth first over neighbours)
    const seen = new Set<number>([c]);
    let ring = [c];
    for (let d = 0; d < 6; d++) {
      const nx: number[] = [];
      for (const a of ring)
        for (let k = 0; k < 8; k++) {
          const b = nav.nb[a * 8 + k];
          if (b >= 0 && !seen.has(b)) {
            seen.add(b);
            if (nav.free[b]) return b;
            nx.push(b);
          }
        }
      ring = nx;
    }
    return c;
  };
  const s = near(from);
  const g = near(to);
  if (s === g) return [to];
  const C = nav.dir.length;
  const cost = new Float32Array(C).fill(Infinity);
  const prev = new Int32Array(C).fill(-1);
  const closed = new Uint8Array(C);
  // a binary heap on f = g + h
  const heap: [number, number][] = [];
  const push = (f: number, id: number) => {
    heap.push([f, id]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[s] = 0;
  push(angleBetween(nav.dir[s], nav.dir[g]) * w.R, s);
  while (heap.length) {
    const [, a] = pop();
    if (a === g) break;
    if (closed[a]) continue;
    closed[a] = 1;
    for (let k = 0; k < 8; k++) {
      const b = nav.nb[a * 8 + k];
      if (b < 0 || !nav.free[b] || closed[b]) continue;
      const c = cost[a] + angleBetween(nav.dir[a], nav.dir[b]) * w.R;
      if (c < cost[b]) {
        cost[b] = c;
        prev[b] = a;
        push(c + angleBetween(nav.dir[b], nav.dir[g]) * w.R, b);
      }
    }
  }
  if (prev[g] < 0) return null;
  const out: V3[] = [];
  for (let a = g; a >= 0; a = prev[a]) out.push(nav.dir[a]);
  out.reverse();
  // thin: keep a point only when the straight line from the last kept point to the point after it would leave the free cells
  const keep: V3[] = [];
  let anchor = 0;
  const lineFree = (p: V3, q: V3) => {
    const len = angleBetween(p, q) * w.R;
    const n = Math.max(2, Math.ceil(len / 0.5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const m: V3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      const l = Math.hypot(...m);
      const d: V3 = [m[0] / l, m[1] / l, m[2] / l];
      if (!nav.free[cellOfDir(nav.N, d)]) return false;
    }
    return true;
  };
  for (let i = 2; i < out.length; i++) {
    if (!lineFree(out[anchor], out[i])) {
      keep.push(out[i - 1]);
      anchor = i - 1;
    }
  }
  keep.push(to);
  return keep;
}
