// The explore SKY field (SATURN-EXPLORE-DESIGN 3.2): an endless deterministic field of floating record courses, one per 80 u chunk (probability 0.85), shown at sky scale 0.32 (the camera is close: courses must be dense enough to see several). Pure (no three.js).
// The 21 identities = 7 PUBLIC genres x 3 shapes (ぐち has NO public course: it lives on a friend's course only). A Latin-style rule picks the identity from the chunk so neighbouring chunks never repeat it and two copies of one identity are >= 2.2 chunks apart
// (MIN_SAME); the chunk at the origin (where the flight starts / lands) is empty (HOME_CLEAR). Only the nearest `cap` (9) courses are alive at once.
import { hash32 } from '../course/generate';
import type { GenreId } from '../config';

export const SKY = { chunk: 80, scale: 0.32, courseP: 0.85, range: 150, cap: 9, jitter: 14, flyY: 14, seaY: -10, courseY: 0 } as const;
/** the 7 public genre courses, in the fixed genre order (never sorted by anything else) */
export const PUBLIC_GENRES: readonly GenreId[] = ['food', 'pet', 'retire', 'fan', 'game', 'murmur', 'voiceplay'];
export type SkyCourse = { /** stable key `cx,cz` */ key: string; cx: number; cz: number; x: number; z: number; yaw: number; tilt: number; genre: GenreId; variant: 0 | 1 | 2; id: string };
const rnd = (cx: number, cz: number, salt: string) => hash32(`${cx},${cz},${salt}`) / 4294967296;
export const identityIndex = (cx: number, cz: number) => (((cx * 5 + cz * 8) % 21) + 21) % 21;
export const identityOf = (idx: number): { genre: GenreId; variant: 0 | 1 | 2 } => ({ genre: PUBLIC_GENRES[idx % 7], variant: (Math.floor(idx / 7) % 3) as 0 | 1 | 2 });
/** the courses of the genres a member loves (推し) appear about twice as often: a stable, deterministic swap of the course's genre (never a marking of popularity) */
export function withOshi(c: SkyCourse | null, oshi: readonly GenreId[] | undefined): SkyCourse | null {
  if (!c || !oshi?.length) return c; const mine = oshi.filter((g) => PUBLIC_GENRES.includes(g)); if (!mine.length || mine.includes(c.genre)) return c; if (rnd(c.cx, c.cz, 'o') >= 0.17) return c;
  const genre = mine[Math.floor(rnd(c.cx, c.cz, 'g') * mine.length) % mine.length]; return { ...c, genre, id: `${genre}:${c.variant}@${c.key}` };
}
/** the course of a chunk, or null (an empty chunk; the origin chunk is always empty) */
export function chunkCourse(cx: number, cz: number): SkyCourse | null {
  if (cx === 0 && cz === 0) return null; if (rnd(cx, cz, 'p') >= SKY.courseP) return null;
  const { genre, variant } = identityOf(identityIndex(cx, cz)); const key = `${cx},${cz}`;
  return { key, cx, cz, x: cx * SKY.chunk + (rnd(cx, cz, 'x') - 0.5) * 2 * SKY.jitter, z: cz * SKY.chunk + (rnd(cx, cz, 'z') - 0.5) * 2 * SKY.jitter, yaw: rnd(cx, cz, 'y') * Math.PI * 2, tilt: (rnd(cx, cz, 't') - 0.5) * 0.16, genre, variant, id: `${genre}:${variant}@${key}` };
}
/** the chunk coordinates of a course id (`genre:variant@cx,cz`), for reopening the sky at the course you left */
export function parseCourseId(id: string): { cx: number; cz: number } | null { const m = /@(-?\d+),(-?\d+)$/.exec(id); return m ? { cx: +m[1], cz: +m[2] } : null; }
/** the courses within `range` of a point, nearest first, at most `cap` (the live cap) */
export function coursesNear(x: number, z: number, range: number = SKY.range, cap: number = SKY.cap, oshi?: readonly GenreId[]): SkyCourse[] {
  const r = Math.ceil(range / SKY.chunk) + 1, ccx = Math.round(x / SKY.chunk), ccz = Math.round(z / SKY.chunk), out: { c: SkyCourse; d: number }[] = [];
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const c = withOshi(chunkCourse(ccx + i, ccz + j), oshi); if (!c) continue; const d = Math.hypot(c.x - x, c.z - z); if (d <= range) out.push({ c, d }); }
  return out.sort((a, b) => a.d - b.d).slice(0, cap).map((o) => o.c);
}
/** the nearest course of a genre (any shape), searched ring by ring outward; the field is deterministic so every genre is reachable on a first visit */
export function nearestOfGenre(x: number, z: number, genre: GenreId, maxRings = 14, oshi?: readonly GenreId[]): SkyCourse | null {
  const ccx = Math.round(x / SKY.chunk), ccz = Math.round(z / SKY.chunk); let best = null as { c: SkyCourse; d: number } | null;
  for (let ring = 0; ring <= maxRings; ring++) {
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const c = withOshi(chunkCourse(ccx + i, ccz + j), oshi); if (!c || c.genre !== genre) continue; const d = Math.hypot(c.x - x, c.z - z); if (!best || d < best.d) best = { c, d }; }
    if (best && best.d <= (ring + 0) * SKY.chunk) break; // nothing nearer can be in a farther ring
  }
  return best?.c ?? null;
}
/** is the flier close enough to a course to show the 降りる chip: within 34 u of its middle (courses are ~35-40 u across at sky scale) */
export const DESCEND_RANGE = 34;
export const canDescend = (c: SkyCourse, x: number, z: number) => Math.hypot(c.x - x, c.z - z) <= DESCEND_RANGE;
/** the sky scale of a course as it comes into range: it grows in over the last 30 u of the range (a quiet rise) */
export const rangeScale = (dist: number, range: number = SKY.range) => { const k = Math.max(0, Math.min(1, (range - dist) / 30)); return k * k * (3 - 2 * k); };
