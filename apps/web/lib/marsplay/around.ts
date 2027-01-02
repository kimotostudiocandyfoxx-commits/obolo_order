import type { MarsFilm } from './types';

/** friends' and oshi's films of the last 88 hours play on the floating arc of picture screens above My Theatre (goal painting marsR4). Pure placement: 4 screens, newest films nearest to the pole; when there are more films every screen moves on to another one in turn */
export const SCREENS = [{ a: -0.33, h: 2.45 }, { a: 0.33, h: 2.45 }, { a: -0.98, h: 2.3 }, { a: 0.98, h: 2.3 }] as const;
export const ARC = { r: 7.3, y: 9.9, z: -4.6, /** seconds a film stays on a screen */ stay: 9 } as const;
/** the same small gold frames over an oshi theatre: an arc above its roof, never in front of the theatre or its door */
export const OSHI_ARC = { x: [-1, 1, -2.95, 2.95], y: [7.35, 7.35, 6.95, 6.95], h: 1.02, z: -0.6 } as const;
export function placeOver(films: readonly MarsFilm[], site: { cx: number; cz: number }, t: number, reduced = false, k = 1): Floating[] { return films.slice(0, OSHI_ARC.x.length).map((film, slot) => ({ film, slot, h: OSHI_ARC.h * k, x: site.cx + OSHI_ARC.x[slot], y: OSHI_ARC.y[slot] + (reduced ? 0 : Math.sin(t * 0.8 + slot * 1.4) * 0.1), z: site.cz + OSHI_ARC.z, yaw: -OSHI_ARC.x[slot] * 0.06 })); }
/** where the cart stops to meet a film: on the ground in front of the theatre it hangs over */
export const meetSpot = (film: { x: number }, site: { cx: number; cz: number } | null): { x: number; z: number } => (site ? { x: site.cx + Math.max(-2, Math.min(2, (film.x - site.cx) * 0.6)), z: site.cz + 6.3 } : { x: Math.max(-5, Math.min(5, film.x * 0.7)), z: 10.4 });
export const aroundCapacity = (): number => 16;
export type Floating = { film: MarsFilm; slot: number; x: number; y: number; z: number; yaw: number; h: number };
export const screenAt = (slot: number, t: number, reduced = false): Omit<Floating, 'film'> => { const s = SCREENS[slot]; return { slot, h: s.h, x: Math.sin(s.a) * ARC.r, z: ARC.z + (1 - Math.cos(s.a)) * ARC.r * 0.9, y: ARC.y - (1 - Math.cos(s.a)) * 0.5 + (reduced ? 0 : Math.sin(t * 0.7 + slot * 1.3) * 0.12), yaw: -s.a * 0.6 }; };
export function placeAround(films: readonly MarsFilm[], t: number, cap: number, reduced = false): Floating[] {
  const list = films.slice(0, Math.min(cap, aroundCapacity())), n = Math.min(SCREENS.length, list.length), groups = Math.max(1, Math.ceil(list.length / SCREENS.length));
  return Array.from({ length: n }, (_, slot) => { const g = reduced ? 0 : Math.floor((t + slot * 1.1) / ARC.stay) % groups, i = g * SCREENS.length + slot; return { film: list[i < list.length ? i : slot], ...screenAt(slot, t, reduced) }; });
}
