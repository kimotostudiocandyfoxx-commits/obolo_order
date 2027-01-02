import { ARRIVE_VIEW, MY_HALL, type Hall } from './config';
import { isFresh } from '@/lib/planet/plaza/rules';
import type { RadioOrb } from './types';

/**
 * THE RECORD COOKIES that float outside (the programmes younger than 88 h, the butterflies of Venus): a few round My Hall at all times, a few round the favourite's hall the rider is at, and the coming ones in the sky while the visitor lies in Showtime.
 * Pure places and a stable seating: a cookie that is kept leaves its own place, the others do not jump, the next one from the feed takes the free place.
 */
export const COOKIES = { max: 8, size: 2.1, oshiSize: 2.4, skySize: 1.9 } as const;
/** round My Hall: [x, height above the cloud plain, z]; the first five are in the start picture (beside the steps, over the booth, high behind it), none in front of the tower's door */
export const MY_COOKIES: readonly (readonly [number, number, number])[] = [[-4.3, 4.6, 15.2], [4.5, 5.3, 15.0], [-6.2, 11.4, 1.0], [-0.8, 11.6, -4.0], [8.6, 7.6, 8.2], [-15.5, 6.0, -3.0], [15.5, 6.6, -4.0], [2.0, 9.0, -16.0]];
/** round a favourite's hall, in its own frame (+z = toward My Hall): two columns at its sides; x = 0, in front of its door, stays empty */
export const OSHI_COOKIES: readonly (readonly [number, number, number])[] = [[-7.5, 4.4, -3], [7.5, 4.9, -3], [-10.8, 6.6, -5], [10.8, 7.0, -5], [-8.2, 8.7, -7], [8.2, 9.1, -7], [-12.6, 3.4, 0], [12.6, 3.8, 0]];
/** the sky over the lying visitor: [x right, y up, z ahead] from the eye; the middle stays free for the programme that plays */
export const SKY_COOKIES: readonly (readonly [number, number, number])[] = [[-3.1, 16.3, 9.7], [3.3, 16.7, 9.1], [-2.0, 17.6, 7.0], [2.3, 17.9, 6.5], [-3.2, 9.6, 16.4], [3.4, 9.0, 16.7], [-1.1, 7.4, 17.5], [2.7, 6.3, 17.9]];

/** the world place of cookie `slot` of a hall */
export function cookieAt(h: Hall, slot: number): { x: number; y: number; z: number } {
  if (h.kind === 'my') { const [x, y, z] = MY_COOKIES[slot % COOKIES.max]; return { x, y, z }; }
  const [lx, y, lz] = OSHI_COOKIES[slot % COOKIES.max], a = Math.atan2(-h.cx, -h.cz); return { x: h.cx + Math.cos(a) * lx + Math.sin(a) * lz, y, z: h.cz - Math.sin(a) * lx + Math.cos(a) * lz };
}
/** the gentle bob of a cookie (none with reduced motion) */
export const cookieBob = (slot: number, t: number, reduced: boolean): number => (reduced ? 0 : 0.42 * Math.sin(t * 1.25 + slot * 1.1));
/** where the rider goes to reach a cookie of My Hall: the ground beside the platform below it */
export function underCookie(slot: number): { x: number; z: number } { const [x, , z] = MY_COOKIES[slot % COOKIES.max], l = Math.hypot(x, z) || 1, r = Math.max(l, MY_HALL.R + 2.4); return { x: (x / l) * r, z: (z / l) * r + 1 }; }

/** the seats of the cookies round one hall: a fixed number of places, filled from the feed */
export type Seats = { at: (RadioOrb | null)[]; queue: RadioOrb[] };
export const createSeats = (n: number = COOKIES.max): Seats => ({ at: Array.from({ length: n }, () => null), queue: [] });
/** new programmes from the feed: only fresh ones, each once; free places fill up */
export function seatMore(s: Seats, more: readonly RadioOrb[], now: number): void { const have = new Set([...s.at, ...s.queue].map((o) => o?.workId)); for (const o of more) if (isFresh(o.postedAt, now) && !have.has(o.workId)) { have.add(o.workId); s.queue.push(o); } if (s.at.every((o) => !o) || s.at.filter((o) => !o).length >= EMPTY_MAX) fill(s); }
/** a programme was kept: its cookie leaves and the place stays empty (the sky gets emptier as on Jupiter); only when `EMPTY_MAX` places are free the next ones come */
export const EMPTY_MAX = 3;
export function seatTaken(s: Seats, id: string): void { const q = s.queue.findIndex((o) => o.workId === id); if (q >= 0) s.queue.splice(q, 1); const i = s.at.findIndex((o) => o?.workId === id); if (i < 0) return; s.at[i] = null; if (s.at.filter((o) => !o).length >= EMPTY_MAX) fill(s); }
function fill(s: Seats): void { for (let i = 0; i < s.at.length; i++) if (!s.at[i]) s.at[i] = s.queue.shift() ?? null; }
/** everything fresh round one hall (what its seat plays) */
export const seated = (s: Seats): RadioOrb[] => [...s.at.filter((o): o is RadioOrb => !!o), ...s.queue];
/** is the rider at this hall (the whole hall is in the picture, its cookies open at once)? */
export const atHall = (h: Hall, x: number, z: number): boolean => Math.hypot(x - h.cx, z - h.cz) < ARRIVE_VIEW;

/** the thing nearest to a screen point (px) within its radius (at least `min`) */
export function pickScreen(points: readonly { id: string; x: number; y: number; r: number }[], sx: number, sy: number, min = 34): string | null {
  let best: string | null = null, bs = 1; for (const p of points) { const s = Math.hypot(p.x - sx, p.y - sy) / Math.max(min, p.r); if (s < bs) { bs = s; best = p.id; } } return best;
}
