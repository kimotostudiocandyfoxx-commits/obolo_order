import { OSHI_SITES, THEATRE_SCALE, hasPiece } from './config';
import { groundHeight, pathDist } from './ground';
import type ATLAS from './atlas.json';

/**
 * Where the painted cut-outs and the lantern strings of My Mars stand. Pure and deterministic. The camera never turns (it looks north), so cut-outs are always seen from the front, like in the goal painting marsR4. The START VIEW is composed by hand for an iPhone in portrait: two banks of
 * blossom fill the lower corners, white pillars with globe lamps and star banners lead up the lane, two topiary islands stand before My Theatre. A seeded scatter fills the rest with blossom and keeps paths and doors free.
 */
export type CardKind = Exclude<keyof typeof ATLAS, '_screen' | 'bankL@2' | 'bankR@2'>;
/** x, z = the foot; h = height in world units; y = lifted (lanterns, screens); yaw = turned a little */
export type Card = { n: CardKind; x: number; z: number; h: number; y?: number; flip?: boolean; yaw?: number };
export type P3 = readonly [number, number, number];
export const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const POST_H = 3.5;
/** slim gold posts that carry the lantern strings: round My Theatre and at the shoulders of every oshi theatre */
export const MY_POSTS: readonly (readonly [number, number])[] = [[-7.3, 5.4], [7.5, 5.4], [-7.7, -3.6], [7.9, -3.6]];
export const SITE_POSTS: readonly (readonly [number, number])[] = OSHI_SITES.flatMap((s) => [[s.cx - 3.8 * s.k, s.cz + 0.4] as const, [s.cx + 3.8 * s.k, s.cz + 0.4] as const]);
/** the edge of My Theatre's roof, where the front lanterns hang */
export const EAVE = { r: 6.5, y: 4.5 } as const;
/** the two banks of big blossom in the lower corners of the start view: x, z, height */
export const BANKS = [{ side: -1, x: -5.5, z: 30.2, h: 5.4 }, { side: 1, x: 5.7, z: 30.2, h: 5.4 }] as const;

export function cards(stage: number, scatter: number): Card[] {
  const c: Card[] = []; const a = (n: CardKind, x: number, z: number, h: number, flip = false) => c.push({ n, x, z, h, flip }); const two = (n: CardKind, x: number, z: number, h: number, dz = 0.4) => { a(n, x, z, h); a(n, -x, z + dz, h, true); };
  // ---- the lane from the lower edge up to the plaza
  two('pillar', 2.95, 30.7, 2.9, 0.1); two('pillar', 2.6, 23.6, 2.2, 0.2); two('pillar', 2.55, 19.2, 1.8, 0.2); two('banner', 3.15, 32, 1.5, 0.1); two('pillar', 2.75, 27.2, 2.5, 0.1); two('wall', -4.1, 23.2, 1.15); two('tree', 8.4, 30.7, 4.7); two('bushWide', 6.7, 31, 1.5); two('tree', 5.9, 28.6, 4.8); two('bushTall', 4.5, 30.6, 2); two('bushWide', 4.2, 26.6, 1.5); two('tree', 6.7, 24.2, 4.4); two('flowers', 3.5, 31.6, 0.9);
  a('cart', -4.9, 20.6, 2.1); a('planter', -3.5, 19.4, 1); a('bushTall', -5.9, 21.4, 1.9); a('tree', -8.2, 19.2, 4.6); a('tree', -8.8, 14, 4.4); a('bushTall', -5.9, 17.6, 1.8, true); a('tree', 7.3, 13.2, 4); a('planter', 4.1, 15.6, 1);
  // ---- two little islands with topiary where the lane meets the plaza
  two('topiary', 3.1, 13.2, 2.5, 0.2); two('flowers', 2.5, 14, 0.75, 0.2); two('flowers', 3.9, 13.9, 0.8, 0.2); two('lamp', 2, 16.9, 2.6, 0.2); two('bushWide', 3.9, 12.6, 1);
  // ---- the small round visitors of the painting, in front of My Theatre (they belong to the place, they are not members)
  a('bunny', 2.9, 10.3, 1.5); a('bear', -1.1, 11.3, 1.2); a('cub', 1, 9.7, 1.2); a('pair', -3.4, 9.9, 1.75);
  const h = rng(23), K: CardKind[] = ['bushTall', 'bushWide', 'flowers', 'bushWide', 'planter', 'bushTall', 'flowers', 'bushWide']; let hi = 0;
  const hedge = (pts: readonly (readonly [number, number])[], gap: number, size: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { const t = (k + 0.2 + h() * 0.6) / n, kind = K[hi++ % K.length], x = x0 + (x1 - x0) * t + (h() - 0.5) * 0.7, z = z0 + (z1 - z0) * t; if (pathDist(x, z) < 0.1) continue; a(kind, x, z, size * (kind === 'bushTall' ? 1.4 : kind === 'flowers' ? 0.7 : kind === 'planter' ? 0.85 : 1) * (0.85 + h() * 0.35), h() < 0.5); } } };
  hedge([[-3.2, 30], [-3.2, 21.6], [-3.3, 17.6], [-4.9, 14.6], [-8, 12.4]], 1, 1.1); hedge([[3.2, 30], [3.2, 24.6]], 1, 1.1); hedge([[3.2, 18.6], [3.6, 16.4], [5.6, 14.2], [8.2, 12.8]], 1, 1.1); hedge([[-4.8, 28], [-5, 22.6]], 1.3, 1.6); hedge([[4.8, 28], [5.2, 24.8]], 1.3, 1.6);
  // ---- My Theatre
  if (hasPiece(stage, 'shrubs')) { a('bushTall', -7, 5, 2.4); a('bushTall', 7.2, 5, 2.4, true); a('bushWide', -7.9, 2, 1.9); a('bushWide', 8.1, 1.8, 1.9, true); a('bushTall', -7.9, -1.4, 2.7); a('bushTall', 8.1, -1.6, 2.7, true); a('cypress', -6.5, 7, 2.3); a('cypress', 7.1, 7.3, 2.3); }
  if (hasPiece(stage, 'cart')) a('cart', -6.5, 9, 2.2, true); if (hasPiece(stage, 'trees')) { a('tree', -14.4, 0.8, 4.3); a('tree', 14.6, 0.6, 4.4, true); a('green', -4.6, -8, 4); a('green', 5, -8.2, 4); }
  if (stage < 2) { a('flowers', -1.8, 2.6, 1.1); a('planter', 1.9, 1.6, 1.2); }
  // ---- every oshi theatre in its own little garden; trees stand BEHIND it and on the outer side, so that the next theatre in the picture stays whole
  OSHI_SITES.forEach((s, i) => {
    const k = i % 2 ? 1 : -1, out = s.cx === 0 ? 1 : Math.sign(s.cx); a('tree', s.cx + out * 4.9 * s.k, s.cz - 2.2 * s.k, 4.3, out < 0); if (s.cz < 14) a('tree', s.cx + out * 2.2, s.cz - 4.4, 4.2, out > 0); if (s.cz < 14) a('tree', s.cx - out * 1.8, s.cz - 4.8, 3.9); if (s.cx === 0) a('tree', -5, s.cz - 2.4 * s.k, 4.2); a('cypress', s.cx - out * 4.1 * s.k, s.cz - 2.6 * s.k, 2.9);
    a('bushTall', s.cx - 3.9 * s.k, s.cz + 1 * s.k, 1.8); a('bushTall', s.cx + 3.9 * s.k, s.cz + 1.2 * s.k, 1.7, true); a('bushWide', s.cx - 3.7 * s.k, s.cz + 2.5 * s.k, 1.05); a('planter', s.cx + (k > 0 ? 3 : -2.9) * s.k, s.cz + 3.2 * s.k, 0.95); a('flowers', s.cx + k * 3.6 * s.k, s.cz + 3.7 * s.k, 0.8); a('flowers', s.cx - k * 2.9 * s.k, s.cz + 4.1 * s.k, 0.75, true); if (i % 3 === 1) a('cart', s.cx - k * 4.5 * s.k, s.cz + 3.2 * s.k, 1.9, k > 0); a('lamp', s.cx - out * 2.6 * s.k, s.cz + 5.3 * s.k, 2.5);
  });
  // ---- the sides that only a wide screen (iPad lying down) shows: a wood of blossom left and right of the lane
  for (let z = 4; z < 34; z += 3.4) for (const s of [-1, 1]) for (const x of [12.5, 16.2, 20]) { const u = h(), v = h(), px = s * (x + (u - 0.5) * 2), pz = z + (v - 0.5) * 2.4; if (Math.hypot(px - 12.6, pz - 7) < 5.6 || pathDist(px, pz) < 1.2 || Math.abs(Math.abs(px) - 16.6) < 1) continue; a(u > 0.86 ? 'green' : v > 0.85 ? 'cypress' : u < 0.25 ? 'bushTall' : 'tree', px, pz, u < 0.25 ? 2 : 3.4 + v, v > 0.5); }
  // ---- the far side of the planet: blossom, cypresses and round green trees up to the edge, as in the painting; then the scatter
  const r = rng(7), F: CardKind[] = ['tree', 'tree', 'cypress', 'tree', 'green', 'bushWide', 'tree', 'green', 'tree'], N: CardKind[] = ['bushWide', 'flowers', 'bushTall', 'flowers', 'tree', 'bushWide', 'bushTall', 'tree', 'flowers', 'cypress']; let n = 0;
  const free = (x: number, z: number, m: number) => pathDist(x, z) > m && Math.hypot(x, z) > 9.4 && !OSHI_SITES.some((s) => Math.abs(x - s.cx) < 4.6 && z > s.cz - 2.5 && z < s.cz + 9) && !(Math.abs(x) < 4.8 && z > 11) && !c.some((q) => Math.hypot(q.x - x, q.z - z) < 1.6);
  for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 64, z = -36 - r() * 24 + Math.abs(x) * 0.28; if (c.some((q) => Math.hypot(q.x - x, q.z - z) < 2)) continue; const kind = F[i % F.length]; a(kind, x, z, kind === 'tree' ? 3.8 + r() * 1.4 : kind === 'cypress' ? 3.4 : kind === 'green' ? 3.4 : 1.5, r() < 0.5); }
  for (let g = 0; n < scatter && g < scatter * 60; g++) { const ang = r() * 6.283, d = Math.sqrt(r()), x = Math.sin(ang) * (7 + d * 18), z = Math.max(-33, -2 + Math.cos(ang) * (8 + d * 31)), kind = N[Math.floor(r() * N.length)], tree = kind === 'tree'; if (!free(x, z, tree ? 1.5 : 0.6)) continue; a(kind, x, z, tree ? 3.8 + r() * 1.5 : kind === 'cypress' ? 2.9 : kind === 'flowers' ? 0.8 + r() * 0.4 : 1 + r(), r() < 0.5); n++; }
  // ---- clearings: nothing tall stands in front of a theatre that the start view shows whole
  return c.filter((q) => !SEEN.some((s) => { const w = (q.n === 'tree' || q.n === 'green' ? 4.9 : q.n === 'cypress' ? 3.6 : 3.3) * s.k; return Math.abs(q.x - s.cx) < w && q.z > s.cz - (q.n === 'tree' ? 1.5 : 0.5) && q.z < s.cz + (s.cz < 14 && q.h > 2 ? 15 : 7.5) && !(q.h < 0.9 && q.z > s.cz + 2.6 * s.k) && !(q.n === 'pillar' && Math.abs(q.x) < 3); }));
}
/** the theatres that the start view shows whole */
const SEEN = OSHI_SITES.filter((s) => s.k < 1);
const sag = (a: P3, b: P3, d: number, n = 8): P3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const; });
/** hanging strings (chains of points): over the front of every oshi theatre, on to the next one, and in swags round My Theatre */
export function strings(stage: number): P3[][] {
  const out: P3[][] = []; const top = (p: readonly [number, number], k = 1): P3 => [p[0], groundHeight(p[0], p[1]) + POST_H * k, p[1]]; const by = (i: number): [P3, P3] => [top(SITE_POSTS[i * 2]), top(SITE_POSTS[i * 2 + 1])]; OSHI_SITES.forEach((_, i) => { const [a, b] = by(i); out.push(sag(a, b, 0.45)); });
  const join = (i: number, ii: 0 | 1, j: number, jj: 0 | 1, d = 0.8) => out.push(sag(by(i)[ii], by(j)[jj], d)); join(0, 1, 1, 0); join(0, 0, 7, 1); join(1, 1, 2, 1); join(7, 0, 6, 0); join(2, 1, 3, 1);
  if (hasPiece(stage, 'posts')) { const P = MY_POSTS.map((p) => top(p, 1.3)); out.push(sag(P[0], P[2], 0.6)); out.push(sag(P[1], P[3], 0.6)); if (hasPiece(stage, 'strings')) { const k = THEATRE_SCALE[stage], eave = [-1.02, -0.52, 0, 0.52, 1.02].map((a): P3 => [Math.sin(a) * EAVE.r * k, EAVE.y * k, Math.cos(a) * EAVE.r * k]); out.push(sag(P[0], eave[0], 0.25, 4)); for (let i = 0; i < 4; i++) out.push(sag(eave[i], eave[i + 1], 0.3, 6)); out.push(sag(eave[4], P[1], 0.25, 4)); } out.push(sag(P[2], by(6)[1], 0.7)); out.push(sag(P[3], by(2)[0], 0.7)); }
  return out;
}
/** lantern places along the strings, about `gap` units apart */
export function bulbs(list: readonly P3[][], gap = 1.5): P3[] { const out: P3[] = []; for (const s of list) { let L = 0; const seg = s.slice(1).map((b, i) => { const a = s[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L += d; return d; }); const n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { let w = ((k + 0.5) / n) * L, i = 0; while (i < seg.length - 1 && w > seg[i]) w -= seg[i++]; const t = w / seg[i], a = s[i], b = s[i + 1]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return out; }
