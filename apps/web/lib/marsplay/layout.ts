import { OSHI_SITES, hasPiece } from './config';
import { groundHeight, pathDist } from './ground';
import type ATLAS from './atlas.json';

/**
 * Where the painted cut-outs and the lantern strings of My Mars stand. Pure and deterministic. The camera never turns (it looks north), so cut-outs are always seen from the front, like in the goal paintings. The START VIEW is composed by hand for an iPhone in portrait
 * (marsG2, marsR1-R4): blossoms and rocks fill both lower corners and run up both sides of the lane; a seeded scatter fills the rest and keeps paths and doors free.
 */
export type CardKind = keyof typeof ATLAS;
/** x, z = the foot; h = height in world units; y = lifted (lanterns) */
export type Card = { n: CardKind; x: number; z: number; h: number; y?: number; flip?: boolean };
export type P3 = readonly [number, number, number];
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const POST_H = 3.4;
/** lantern posts: two behind the shoulders of every oshi theatre, four round My Theatre, pairs along the start lane */
export const LANE_POSTS: readonly (readonly [number, number])[] = [[-2.9, 27.2], [2.9, 27.2], [-2.8, 20.6], [3.1, 16], [-2.9, 15]];
export const MY_POSTS: readonly (readonly [number, number])[] = [[-7.4, 4.6], [7.6, 4.6], [-7.5, -4.6], [7.7, -4.6]];
export const SITE_POSTS: readonly (readonly [number, number])[] = OSHI_SITES.flatMap((s) => [[s.cx - 4, s.cz - 0.6] as const, [s.cx + 4, s.cz - 0.6] as const]);

export function cards(stage: number, scatter: number): Card[] {
  const c: Card[] = []; const a = (n: CardKind, x: number, z: number, h: number, flip = false) => c.push({ n, x, z, h, flip }); const two = (n: CardKind, x: number, z: number, h: number) => { a(n, x, z, h); a(n, -x - 0.3, z + 0.5, h * 0.95, true); };
  // ---- the frame of the start view: lower corners, then up both sides of the lane
  two('tree', 4.4, 31.4, 4.8); two('shrubTall', 3.2, 32.6, 2.1); two('rocks', 3, 34, 1.5); two('rockBush', 3, 30.6, 1.5); two('shrubTall', 4.4, 29.4, 2); two('tree2', 5.7, 27, 4.4); two('tree', 6.4, 23.6, 4.5);
  a('cart', -4.6, 19.8, 2.1); a('crate', -3.2, 18.8, 0.95); a('picnic', -3.5, 16.3, 0.95); a('tree2', -7.6, 18, 4.4); a('tree', -8.8, 13.2, 4.4); a('crate', 3.5, 14.2, 0.95); a('tree', 7.6, 11.9, 4);
  // blossom hedges with rocks along both sides of the lane and round the loop: clusters, never single stickers
  const h = rng(23), K: CardKind[] = ['shrubTall', 'shrubWide', 'rockBush', 'shrubWide', 'shrubSmall', 'shrubTall', 'rocks', 'grass']; let hi = 0; const hedge = (pts: readonly (readonly [number, number])[], gap: number, size: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { const t = (k + 0.2 + h() * 0.6) / n, kind = K[hi++ % K.length], x = x0 + (x1 - x0) * t + (h() - 0.5) * 0.9, z = z0 + (z1 - z0) * t; if (pathDist(x, z) < 0.15) continue; a(kind, x, z, size * (kind === 'shrubTall' ? 1.35 : kind === 'shrubSmall' || kind === 'grass' ? 0.8 : 0.95) * (0.85 + h() * 0.35), h() < 0.5); } } };
  hedge([[-3, 29], [-3.1, 23], [-2.9, 17.5], [-3.4, 13.4], [-6.2, 11.4], [-9.4, 9.8]], 0.95, 1.05); hedge([[3, 29], [3.1, 24.6], [3.3, 22]], 0.95, 1.05); hedge([[3, 17.2], [3.3, 13.6], [5.6, 11.8], [8.6, 10.6]], 0.95, 1.05); hedge([[-4.4, 27], [-4.8, 21.4]], 1.3, 1.5); hedge([[4.4, 26], [5, 23.4]], 1.3, 1.5);
  // ---- My Theatre
  if (hasPiece(stage, 'shrubs')) { a('shrubTall', -6.5, 5.8, 2.3); a('rocks', -5.4, 6.8, 1.25); a('crate', -4.1, 6.5, 1.15); a('shrubWide', 0.9, 6.9, 1.1); a('crate', 5.4, 6.5, 1.15); a('shrubTall', 6.9, 5.7, 2.4, true); a('rocks', 6.2, 6.9, 1.1, true); a('rockBush', -8, 3.4, 1.7); a('shrubWide', 8.1, 3.2, 1.7); a('shrubTall', -7.3, 0, 2.6); a('shrubTall', 7.5, -0.4, 2.6, true); }
  if (hasPiece(stage, 'cart')) a('cart', -6.7, 8.3, 2.3, true); if (hasPiece(stage, 'trees')) { a('tree', -14.6, 0.6, 4.2); a('tree2', 14.8, 0.4, 4.3); }
  if (stage < 2) { a('picnic', -1.6, 2.6, 1.9); a('picnic', 1.9, 1.4, 1.6, true); }
  if (hasPiece(stage, 'posts')) for (const [x, z] of MY_POSTS) a('post', x, z, POST_H * 1.1, x > 0);
  // ---- every oshi theatre has its own little garden; the front stays free
  OSHI_SITES.forEach((s, i) => {
    const k = i % 2 ? 1 : -1, out = s.cx === 0 ? 1 : Math.sign(s.cx); // trees stand BEHIND and on the outer side, so the next theatre in the picture stays whole
    a('tree', s.cx + out * 4.9, s.cz - 2.2, 4.3, out < 0); a('tree2', s.cx + out * 2.2, s.cz - 4.4, 4.2, out > 0); a('tree', s.cx - out * 1.8, s.cz - 4.8, 3.9); if (s.cx === 0) a('tree2', -5, s.cz - 2.4, 4.2);
    a('shrubTall', s.cx - 3.9, s.cz + 0.7, 1.9); a('shrubWide', s.cx + 4, s.cz + 0.9, 1.45); a('rocks', s.cx - 3.6, s.cz + 2.3, 0.95); a('crate', s.cx + (k > 0 ? 2.9 : -2.7), s.cz + 3, 0.95); a('cart', s.cx - k * 3.6, s.cz + 2.7, 1.9, k > 0); a('shrubSmall', s.cx + k * 3.7, s.cz + 3.4, 1.05); a('picnic', s.cx - k * 1.9, s.cz + 4.6, 0.8, k > 0);
  });
  for (const [x, z] of [...SITE_POSTS, ...LANE_POSTS]) a('post', x, z, POST_H, x > 0);
  // ---- mesas stand behind the edge of the planet
  for (const [x, z, h, f] of [[-17, -52, 9, 0], [14, -54, 10.5, 1], [-34, -40, 9, 1], [33, -41, 9.5, 0], [0, -62, 9, 0], [-46, -14, 9, 0], [47, -12, 9, 1]] as const) a('mesa', x, z, h, !!f);
  // ---- blossom rim: the far ground ends in a soft line of cherry trees and shrubs, as in the paintings; then a seeded scatter
  const r = rng(7), N: CardKind[] = ['grass', 'shrubSmall', 'shrubWide', 'rocks', 'shrubTall', 'rockBush', 'shrubTall', 'tree', 'tree2', 'shrubWide']; let n = 0;
  const free = (x: number, z: number, m: number) => pathDist(x, z) > m && Math.hypot(x, z) > 9 && !OSHI_SITES.some((s) => Math.abs(x - s.cx) < 4.6 && z > s.cz - 2.5 && z < s.cz + 9) && !(Math.abs(x) < 4.6 && z > 12) && !c.some((q) => Math.hypot(q.x - x, q.z - z) < 1.7);
  for (let g = 0; n < scatter && g < scatter * 60; g++) { const ang = r() * 6.283, d = Math.sqrt(r()), x = Math.sin(ang) * (7 + d * 17), z = Math.max(-31, -2 + Math.cos(ang) * (8 + d * 31)), k = N[Math.floor(r() * N.length)], tree = k === 'tree' || k === 'tree2'; if (!free(x, z, tree ? 1.5 : 0.7)) continue; a(k, x, z, tree ? 3.8 + r() * 1.6 : 0.9 + r() * 1.1, r() < 0.5); n++; }
  return c;
}
const sag = (a: P3, b: P3, d: number, n = 8): P3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const; });
/** hanging strings (chains of points): over every oshi theatre from post to post, on to the next theatre, along the lane, and over My Theatre's eaves */
export function strings(stage: number): P3[][] {
  const out: P3[][] = []; const top = (p: readonly [number, number], k = 1): P3 => [p[0], groundHeight(p[0], p[1]) + POST_H * 0.96 * k, p[1]]; const S = SITE_POSTS, L = LANE_POSTS;
  const by = (i: number): [P3, P3] => [top(S[i * 2]), top(S[i * 2 + 1])]; OSHI_SITES.forEach((_, i) => { const [a, b] = by(i); out.push(sag(a, b, 0.35)); });
  const join = (i: number, ii: 0 | 1, j: number, jj: 0 | 1, d = 0.8) => out.push(sag(by(i)[ii], by(j)[jj], d)); join(0, 1, 1, 0); join(0, 0, 7, 1); join(1, 1, 2, 1); join(7, 0, 6, 0); join(2, 1, 3, 1); join(6, 0, 5, 0); join(3, 1, 4, 1);
  out.push(sag(top(L[0]), top(L[2]), 0.5)); out.push(sag(top(L[2]), top(L[4]), 0.5)); out.push(sag(top(L[1]), by(4)[0], 0.6)); out.push(sag(top(L[3]), by(3)[0], 0.6)); out.push(sag(top(L[4]), by(5)[1], 0.6)); out.push(sag(by(4)[0], top(L[3]), 0.5));
  if (hasPiece(stage, 'posts')) { const P = MY_POSTS.map((p) => top(p, 1.1)); out.push(sag(P[0], P[2], 0.6)); out.push(sag(P[1], P[3], 0.6)); if (hasPiece(stage, 'strings')) { const e: P3[] = [[-4.6, 5.5, 3.9], [-1.6, 6.1, 4.5], [1.6, 6.1, 4.5], [4.6, 5.5, 3.9]]; out.push(sag(P[0], e[0], 0.35)); for (let i = 0; i < 3; i++) out.push(sag(e[i], e[i + 1], 0.55, 6)); out.push(sag(e[3], P[1], 0.35)); } out.push(sag(P[0], by(6)[1], 0.7)); out.push(sag(P[1], by(2)[0], 0.7)); }
  return out;
}
/** lantern places along the strings, about `gap` units apart */
export function bulbs(list: readonly P3[][], gap = 1.35): P3[] { const out: P3[] = []; for (const s of list) { let L = 0; const seg = s.slice(1).map((b, i) => { const a = s[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L += d; return d; }); const n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { let w = ((k + 0.5) / n) * L, i = 0; while (i < seg.length - 1 && w > seg[i]) w -= seg[i++]; const t = w / seg[i], a = s[i], b = s[i + 1]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return out; }
