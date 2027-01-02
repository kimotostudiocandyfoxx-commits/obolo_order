import type { MarsFilm } from './types';

/** friends' and oshi's films of the last 88 hours play on the floating arc of picture screens above My Theatre (goal painting marsR4). Pure placement: 4 screens, newest films nearest to the pole; when there are more films every screen moves on to another one in turn */
export const SCREENS = [{ a: -0.33, h: 2.9 }, { a: 0.33, h: 2.9 }, { a: -0.98, h: 2.7 }, { a: 0.98, h: 2.7 }] as const;
export const ARC = { r: 8.6, y: 10.2, z: -4.6, /** seconds a film stays on a screen */ stay: 9 } as const;
/** the same small gold frames over an oshi theatre: an arc above its roof, never in front of the theatre or its door */
export const OSHI_ARC = { x: [-1.35, 1.35, -3.5, 3.5], y: [7.95, 7.95, 7.25, 7.25], h: 1.45, z: -0.6 } as const;
export function placeOver(films: readonly MarsFilm[], site: { cx: number; cz: number }, t: number, reduced = false, k = 1): Floating[] { return films.slice(0, OSHI_ARC.x.length).map((film, slot) => ({ film, slot, h: OSHI_ARC.h * k, x: site.cx + OSHI_ARC.x[slot], y: OSHI_ARC.y[slot] + (reduced ? 0 : Math.sin(t * 0.8 + slot * 1.4) * 0.1), z: site.cz + OSHI_ARC.z, yaw: -OSHI_ARC.x[slot] * 0.06 })); }
export const aroundCapacity = (): number => 16;
export type Floating = { film: MarsFilm; slot: number; x: number; y: number; z: number; yaw: number; h: number };
export const screenAt = (slot: number, t: number, reduced = false): Omit<Floating, 'film'> => { const s = SCREENS[slot]; return { slot, h: s.h, x: Math.sin(s.a) * ARC.r, z: ARC.z + (1 - Math.cos(s.a)) * ARC.r * 0.9, y: ARC.y - (1 - Math.cos(s.a)) * 0.5 + (reduced ? 0 : Math.sin(t * 0.7 + slot * 1.3) * 0.12), yaw: -s.a * 0.6 }; };
export function placeAround(films: readonly MarsFilm[], t: number, cap: number, reduced = false): Floating[] {
  const list = films.slice(0, Math.min(cap, aroundCapacity())), n = Math.min(SCREENS.length, list.length), groups = Math.max(1, Math.ceil(list.length / SCREENS.length));
  return Array.from({ length: n }, (_, slot) => { const g = reduced ? 0 : Math.floor((t + slot * 1.1) / ARC.stay) % groups, i = g * SCREENS.length + slot; return { film: list[i < list.length ? i : slot], ...screenAt(slot, t, reduced) }; });
}
