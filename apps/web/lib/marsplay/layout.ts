import { ALL_SITES, OSHI_SITES, RING_R, seatOf, START, THEATRE_SCALE, hasPiece } from './config';
import { RING_PATH, groundHeight, pathDist } from './ground';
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
export const SITE_POSTS: readonly (readonly [number, number])[] = OSHI_SITES.flatMap((s) => [[s.cx - 4, s.cz + 0.6] as const, [s.cx + 4, s.cz + 0.6] as const]);
/** the edge of My Theatre's roof, where the front lanterns hang */
export const EAVE = { r: 6.5, y: 4.5 } as const;
/** the two banks of big blossom in the lower corners of the start view: x, z, height */
export const BANKS = [{ side: -1, x: -5.5, z: START.z + 4.7, h: 5.4 }, { side: 1, x: 5.7, z: START.z + 4.7, h: 5.4 }] as const;

export function cards(stage: number, scatter: number): Card[] {
  const c: Card[] = []; const a = (n: CardKind, x: number, z: number, h: number, flip = false) => c.push({ n, x, z, h, flip }); const two = (n: CardKind, x: number, z: number, h: number, dz = 0.4) => { a(n, x, z, h); a(n, -x, z + dz, h, true); };
  const two2 = (cx: number, z: number, n: CardKind, x: number, h: number) => { a(n, cx - x, z, h); a(n, cx + x, z + 0.1, h, true); };
  // ---- the lane from the lower edge up to the ring path (S = the start, z counted from it)
  const S = START.z - 25.5;
  two('pillar', 2.95, S + 30.7, 2.9, 0.1); two('pillar', 2.75, S + 27.2, 2.5, 0.1); two('pillar', 2.7, S + 24, 2.3, 0.2); two('banner', 3.15, S + 32, 1.5, 0.1); two('wall', -4.1, S + 23.6, 1.15); two('tree', 5.9, S + 28.6, 4.8); two('bushTall', 4.5, S + 30.6, 2); two('bushWide', 4.2, S + 26.6, 1.5); two('tree', 6.4, S + 24.4, 4.2); two('flowers', 3.5, S + 31.6, 0.9); two('bushWide', 7.4, S + 31.2, 1.7); two('bushTall', 8.1, S + 30.2, 1.8);
  // ---- from the ring path to the plaza: lamps, popcorn carts, two islands with topiary, flower beds between the paths
  two('pillar', 2.9, RING_PATH - 2.6, 2.2, 0.1); two('pillar', 2.9, 18.6, 2, 0.1); two('topiary', 4.1, 15.2, 2.9, 0.1); two('flowers', 3.4, 16, 0.85, 0.2); two('flowers', 4.9, 15.9, 0.9, 0.2); two('bushWide', 4.4, 14.5, 1.2); two('lamp', 6.4, 9.9, 2.8, 0.1); two('topiary', 3.9, 20.9, 2.6, 0.1); two('bushWide', 3.9, 21.6, 1.15, 0.1); two('planter', 3.2, 21.9, 0.95, 0.1); two('bushTall', 4, 18.9, 1.9); two('flowers', 3.5, 19.6, 0.9, 0.1); two('bushWide', 5.2, 17.6, 1.5);
  a('cart', -4.3, 12.5, 2.3); a('cart', 5.6, 12.3, 2.2, true); two('tree', 9.2, 15.4, 4.6, 0.8); two('tree', 11, 20.4, 4.7, 0.6); two('tree', 8.4, 11, 4); two('tree', 12.6, 15.6, 4.5); two('bushTall', 7.2, 13.2, 2.2); two('bushTall', 8.9, 18.2, 2.2); two('bushWide', 6.6, 12, 1.5); two('cypress', 10.2, 13.2, 3.2); two('green', 13.4, 11.4, 4);
  // ---- the small round visitors of the painting, in front of My Theatre (they belong to the place, they are not members)
  a('bunny', 2.9, 10.3, 1.6); a('bear', -1.1, 11.3, 1.3); a('cub', 1, 9.7, 1.3); a('pair', -3, 10.3, 1.9);
  // ---- the striped cushions to sit on for Showtime
  for (const s of ALL_SITES) { const q = seatOf(s); a('cushion', q.x, q.z, 1.15); }
  const h = rng(23), K: CardKind[] = ['bushTall', 'bushWide', 'flowers', 'bushWide', 'planter', 'bushTall', 'flowers', 'bushWide']; let hi = 0;
  const hedge = (pts: readonly (readonly [number, number])[], gap: number, size: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { const t = (k + 0.2 + h() * 0.6) / n, kind = K[hi++ % K.length], x = x0 + (x1 - x0) * t + (h() - 0.5) * 0.7, z = z0 + (z1 - z0) * t; if (pathDist(x, z) < 0.1) continue; a(kind, x, z, size * (kind === 'bushTall' ? 1.4 : kind === 'flowers' ? 0.7 : kind === 'planter' ? 0.85 : 1) * (0.85 + h() * 0.35), h() < 0.5); } } };
  for (const s of [-1, 1]) { hedge([[s * 3.2, S + 30], [s * 3.2, S + 23]], 1, 1.1); hedge([[s * 4.8, S + 28], [s * 5, S + 23.6]], 1.3, 1.6); hedge([[s * 3.3, 23], [s * 4.2, 17], [s * 5.4, 12.6]], 1.1, 1.05); hedge([[s * 6.8, 22.4], [s * 9.6, 19.4], [s * 7.4, 12.6]], 1.2, 1.5); }
  // both edges of the ring path, with a gap where a path crosses
  const rim = (r: number, size: number) => { const p: [number, number][] = []; for (let i = 0; i <= 72; i++) { const q = (i / 72) * Math.PI * 2; p.push([Math.sin(q) * r, -Math.cos(q) * r]); } hedge(p, 2.3, size); }; rim(RING_PATH - 2.4, 1.1); rim(RING_PATH + 2.3, 0.95);
  // ---- My Theatre
  if (hasPiece(stage, 'shrubs')) { a('bushTall', -7, 5, 2.4); a('bushTall', 7.2, 5, 2.4, true); a('bushWide', -7.9, 2, 1.9); a('bushWide', 8.1, 1.8, 1.9, true); a('bushTall', -7.9, -1.4, 2.7); a('bushTall', 8.1, -1.6, 2.7, true); a('cypress', -6.5, 7, 2.3); a('cypress', 7.1, 7.3, 2.3); }
  if (hasPiece(stage, 'cart')) a('cart', -6.5, 9, 2.2, true); if (hasPiece(stage, 'trees')) { a('tree', -14.4, 0.8, 4.3); a('tree', 14.6, 0.6, 4.4, true); a('green', -4.6, -8, 4); a('green', 5, -8.2, 4); }
  if (stage < 2) { a('flowers', -1.8, 2.6, 1.1); a('planter', 1.9, 1.6, 1.2); }
  // ---- every oshi theatre stands in its own clearing: blossom behind and beside it, lamps and flowers in front, lanterns between its posts
  OSHI_SITES.forEach((s, i) => {
    const k = i % 2 ? 1 : -1; a('tree', s.cx - 5.2, s.cz - 2, 4.4); a('tree', s.cx + 5.2, s.cz - 2.3, 4.5, true); a('tree', s.cx - 2.6, s.cz - 4.8, 4.3, true); a('tree', s.cx + 2.7, s.cz - 5, 4.4); a('cypress', s.cx - k * 4.3, s.cz - 3.6, 3.5); a('green', s.cx + k * 6.6, s.cz - 4.6, 4.2);
    two2(s.cx, s.cz + 1.4, 'bushTall', 4.5, 1.9); two2(s.cx, s.cz + 2.9, 'bushWide', 4.3, 1.1); a('planter', s.cx - k * 2.9, s.cz + 3.2, 0.95); a('flowers', s.cx + k * 3.2, s.cz + 3.8, 0.8); two2(s.cx, s.cz + 5.9, 'lamp', 4.1, 2.6); a('cart', s.cx + k * 5.3, s.cz + 4.2, 2); a('bushTall', s.cx - k * 5.9, s.cz + 3.4, 2, k > 0);
  });
  // ---- the far side of the planet beyond the rail, then the blossom woods everywhere else (the door, the paths, the clearings and the view to every theatre stay free)
  const r = rng(7), F: CardKind[] = ['tree', 'tree', 'cypress', 'tree', 'green', 'tree', 'tree', 'green', 'tree'], N: CardKind[] = ['tree', 'bushWide', 'tree', 'bushTall', 'tree', 'flowers', 'bushTall', 'tree', 'bushWide', 'cypress', 'tree', 'green']; let n = 0;
  const tall = (q: { n: CardKind }) => /^(tree|green|cypress|cart)$/.test(q.n); const near = (x: number, z: number, d: number) => c.some((q) => Math.abs(q.x - x) < d && Math.hypot(q.x - x, q.z - z) < d);
  for (let i = 0; i < 130; i++) { const ang = (r() - 0.5) * 2.6, d = RING_R + 11 + Math.sqrt(r()) * 34, x = Math.sin(ang) * d, z = -Math.cos(ang) * d; if (near(x, z, 2)) continue; const kind = F[i % F.length]; a(kind, x, z, kind === 'tree' ? 4.2 + r() * 1.6 : kind === 'cypress' ? 3.8 : 3.8, r() < 0.5); }
  for (let g = 0; n < scatter && g < scatter * 12; g++) { const ang = r() * 6.283, d = 10 + Math.sqrt(r()) * 36, x = Math.sin(ang) * d, z = Math.cos(ang) * d, kind = N[Math.floor(r() * N.length)], big = tall({ n: kind });
    if (Math.abs(x) < 4.8 && z > 9) continue; if (OSHI_SITES.some((s) => Math.abs(x - s.cx) < (big ? 5 : 4.3) && z > s.cz - 3 && z < s.cz + (big ? 13 : 7))) continue; if (near(x, z, big ? 2.5 : 1.7) || pathDist(x, z) < (big ? 1.3 : 0.6)) continue; a(kind, x, z, kind === 'tree' ? 3.9 + r() * 1.5 : kind === 'cypress' ? 3.1 : kind === 'green' ? 3.8 : kind === 'flowers' ? 0.9 + r() * 0.4 : 1.2 + r(), r() < 0.5); n++; }
  // ---- clearings: nothing tall stands in front of a theatre
  return c.filter((q) => !OSHI_SITES.some((s) => q.h > 1.95 && q.n !== 'lamp' && q.n !== 'pillar' && Math.abs(q.x - s.cx) < 4.2 && q.z > s.cz - 1 && q.z < s.cz + 12));
}
const sag = (a: P3, b: P3, d: number, n = 8): P3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as const; });
/** hanging strings (chains of points): over the front of every oshi theatre and in swags round My Theatre */
export function strings(stage: number): P3[][] {
  const out: P3[][] = []; const top = (p: readonly [number, number], k = 1): P3 => [p[0], groundHeight(p[0], p[1]) + POST_H * k, p[1]]; const by = (i: number): [P3, P3] => [top(SITE_POSTS[i * 2]), top(SITE_POSTS[i * 2 + 1])]; OSHI_SITES.forEach((_, i) => { const [a, b] = by(i); out.push(sag(a, b, 0.45)); });
  if (hasPiece(stage, 'posts')) { const P = MY_POSTS.map((p) => top(p, 1.3)); out.push(sag(P[0], P[2], 0.6)); out.push(sag(P[1], P[3], 0.6)); if (hasPiece(stage, 'strings')) { const k = THEATRE_SCALE[stage], eave = [-1.02, -0.52, 0, 0.52, 1.02].map((a): P3 => [Math.sin(a) * EAVE.r * k, EAVE.y * k, Math.cos(a) * EAVE.r * k]); out.push(sag(P[0], eave[0], 0.25, 4)); for (let i = 0; i < 4; i++) out.push(sag(eave[i], eave[i + 1], 0.3, 6)); out.push(sag(eave[4], P[1], 0.25, 4)); } }
  return out;
}
/** lantern places along the strings, about `gap` units apart */
export function bulbs(list: readonly P3[][], gap = 1.5): P3[] { const out: P3[] = []; for (const s of list) { let L = 0; const seg = s.slice(1).map((b, i) => { const a = s[i], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); L += d; return d; }); const n = Math.max(1, Math.round(L / gap)); for (let k = 0; k < n; k++) { let w = ((k + 0.5) / n) * L, i = 0; while (i < seg.length - 1 && w > seg[i]) w -= seg[i++]; const t = w / seg[i], a = s[i], b = s[i + 1]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } } return out; }
