// The look of a course after the owner's pick of the XC2 sheet (2027-01-01): an ELEVATED vinyl ribbon on a stone viaduct deck over the cloud sea, a pastel road tint per genre, a paved plaza with a petal pattern, genre-coloured trees round the hall.
// Pure tables and plans (no three.js) so the sky miniature and the race scene share them and the tests can pin them.
import type { GenreId } from '../config';
import { COURSE, type Course } from './generate';
import { hash32 } from './generate';
import { posAt, wrapS } from './frame';

/** the road tint of every genre (soft, clearly different; the cream dashes and rim stay the same) */
export const ROAD_TINT: Record<GenreId, string> = { food: '#f0b48e', pet: '#efcf86', vent: '#b9b2d6', retire: '#a8ccb3', fan: '#eba3b6', game: '#9fc4e3', murmur: '#dccfb0', voiceplay: '#ab9ed2' };
/** the trees round the hall (pink blossom, evergreen, autumn orange, lilac ...): a crown colour pair + trunk */
export type TreeKind = 'blossom' | 'evergreen' | 'autumn' | 'lilac' | 'peach' | 'meadow' | 'sky' | 'cream';
export const TREE_OF: Record<GenreId, TreeKind> = { food: 'peach', pet: 'autumn', vent: 'lilac', retire: 'evergreen', fan: 'blossom', game: 'sky', murmur: 'cream', voiceplay: 'lilac' };
export const TREE_TINT: Record<TreeKind, { crown: string; crown2: string }> = { blossom: { crown: '#f4b6c6', crown2: '#f8d2dc' }, evergreen: { crown: '#6f9a72', crown2: '#8db58a' }, autumn: { crown: '#eeb04e', crown2: '#f3c874' }, lilac: { crown: '#b7a6de', crown2: '#cfc2ea' }, peach: { crown: '#f3b594', crown2: '#f7cdb5' }, meadow: { crown: '#9cc48a', crown2: '#b6d6a2' }, sky: { crown: '#9fc3e2', crown2: '#bcd8ee' }, cream: { crown: '#eadcb0', crown2: '#f3e9cb' } };
export const TRUNK = '#9a7350';
/** the stone of the viaduct (warm sandstone cream, a darker joint colour) */
export const STONE = { top: '#f0e2bf', side: '#ead9b2', arch: '#e6d3a8', pier: '#dcc79c', dark: '#b89d72' };
/** the genre hex the medallions and plates use stays in config (`genreOf`); the road uses the tint above */
export const roadTintOf = (g: GenreId | null | undefined): string => ROAD_TINT[g ?? 'food'] ?? ROAD_TINT.food;

/** the arches under the OUTER edge of the deck: one every `spacing` u (a span), each as (s, centre point, heading); the outer side is the side away from the plaza */
export type Arch = { s: number; x: number; z: number; h: number; y: number };
export function archPlan(c: Course, spacing = 16, sideOf?: 1 | -1): { side: 1 | -1; arches: Arch[] } {
  const side = (sideOf ?? -c.plaza.side) as 1 | -1, n = Math.max(6, Math.round(c.length / spacing)), sp = c.length / n, out: Arch[] = [];
  for (let i = 0; i < n; i++) { const s = wrapS(c, i * sp + sp / 2), p = posAt(c, s, side * (COURSE.wall + 0.05)); out.push({ s, x: p.x, z: p.z, h: p.h, y: p.y }); }
  return { side, arches: out };
}
/** the trees of the plaza: a ring between the hall (r 4.6) and the curb, a gap toward the access, deterministic per course; (x, z, size 0..1, colour pick 0|1) */
export type PlazaTree = { x: number; z: number; size: number; pick: 0 | 1; kind: 'round' | 'cone' };
export function treePlan(c: Course, count = 9): PlazaTree[] {
  const P = c.plaza, road = posAt(c, P.accessS, 0); let ux = P.cx - road.x, uz = P.cz - road.z; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L; const back = Math.atan2(-uz, -ux) + Math.PI; // the angle pointing AWAY from the road: the densest side
  const out: PlazaTree[] = []; let tries = 0, k = 0; const rmin = 5.6, rmax = Math.max(rmin + 0.5, P.r - 2.2);
  while (out.length < count && tries++ < count * 30) {
    const r = (hash32(`${c.seed}:t${tries}:r`) / 4294967296), a = (hash32(`${c.seed}:t${tries}:a`) / 4294967296) * Math.PI * 2, rad = rmin + r * (rmax - rmin), ang = a;
    const x = P.cx + Math.cos(ang) * rad, z = P.cz + Math.sin(ang) * rad, toRoad = Math.atan2(-uz, -ux);
    const da = Math.abs(Math.atan2(Math.sin(ang - toRoad), Math.cos(ang - toRoad))); if (da < 0.55) continue; // keep the way from the access to the hall free
    if (out.some((t) => Math.hypot(t.x - x, t.z - z) < 2.4)) continue; void back;
    out.push({ x, z, size: 0.7 + (hash32(`${c.seed}:t${tries}:s`) / 4294967296) * 0.5, pick: (k++ % 2) as 0 | 1, kind: hash32(`${c.seed}:t${tries}:k`) % 3 === 0 ? 'cone' : 'round' });
  }
  return out;
}
