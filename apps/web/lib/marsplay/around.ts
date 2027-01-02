import type { MarsFilm } from './types';

/** friends' and oshi's films of the last 88 hours play on the floating arc of picture screens above My Theatre (goal painting marsR4). Pure placement: 5 screens, newest film in the middle; when there are more films every screen moves on to another one in turn */
export const SCREENS = [{ a: 0, h: 2.5 }, { a: -0.52, h: 2.35 }, { a: 0.52, h: 2.35 }, { a: -1, h: 2 }, { a: 1, h: 2 }] as const;
export const ARC = { r: 7.4, y: 10.1, z: -4.6, /** seconds a film stays on a screen */ stay: 9 } as const;
export const aroundCapacity = (): number => 15;
export type Floating = { film: MarsFilm; slot: number; x: number; y: number; z: number; yaw: number; h: number };
export const screenAt = (slot: number, t: number, reduced = false): Omit<Floating, 'film'> => { const s = SCREENS[slot]; return { slot, h: s.h, x: Math.sin(s.a) * ARC.r, z: ARC.z + (1 - Math.cos(s.a)) * ARC.r * 0.9, y: ARC.y - (1 - Math.cos(s.a)) * 0.5 + (reduced ? 0 : Math.sin(t * 0.7 + slot * 1.3) * 0.12), yaw: -s.a * 0.55 }; };
export function placeAround(films: readonly MarsFilm[], t: number, cap: number, reduced = false): Floating[] {
  const list = films.slice(0, Math.min(cap, aroundCapacity())), n = Math.min(SCREENS.length, list.length), groups = Math.max(1, Math.ceil(list.length / SCREENS.length));
  return Array.from({ length: n }, (_, slot) => { const g = reduced ? 0 : Math.floor((t + slot * 1.1) / ARC.stay) % groups, i = g * SCREENS.length + slot; return { film: list[i < list.length ? i : slot], ...screenAt(slot, t, reduced) }; });
}
