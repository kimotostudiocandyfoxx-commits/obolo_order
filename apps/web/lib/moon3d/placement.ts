import type { ChatBand } from '@/lib/core/chat/types';
import { HOVER_Y, rng, type Friend } from '@/lib/meadow/world';
import { standInKitOf } from './friendSource';
import { DOME_CLEAR_MOON, anchorGap, type FScale } from './scale';

/**
 * Where the Moon plaza's friends stand: Jupiter's own rules (lib/meadow/world.ts addFriend: a little circle of radius 0.8-2.2 round an anchor, angular
 * speed 0.25-0.5 either way, hover height HOVER_Y + 0.6 + 0..0.5, inside the rim; anchors kept apart by lib/moon3d/scale.ts anchorGap: the two orbits plus two Moon figures, never under Jupiter's 3.2), with the anchor distance from the plaza
 * centre chosen by the chat band (the ORDER of who appears): near = most recent chat = closest to the player's start (south, like Jupiter's My Tree crowd),
 * mid next, far round the whole plaza. The glass dome (radius DOME_J) must never touch a friend: every anchor + circle is outside it.
 * Jupiter units (hero = 2.9).
 */
export const DOME_CLEAR = DOME_CLEAR_MOON;
/** distance bands from the centre, Jupiter units: the dome is 18 (6.2 avatar heights) so near starts just outside it + the circle */
export const BAND_D: Record<ChatBand, { d0: number; d1: number }> = { near: { d0: 22.3, d1: 25.5 }, mid: { d0: 26, d1: 29.5 }, far: { d0: 29.5, d1: 33.4 } };
/** the rim of the walkable plaza (lib/meadow/world.ts inside(): ~38 minus the margin) */
export const RIM = 34;

const hash = (s: string) => { let h = 2166136261 >>> 0; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h || 1; };

export function placeFriend(id: number, userId: string, band: ChatBand, taken: { ax: number; az: number; rad: number }[], domeR: number, sc?: Pick<FScale, 'anchorGap' | 'DOME_CLEAR'>): Friend {
  const gap = sc?.anchorGap ?? anchorGap, domeClear = sc?.DOME_CLEAR ?? DOME_CLEAR;
  const r = rng(hash(userId));
  const { d0, d1 } = BAND_D[band];
  const rad = 0.8 + r() * 1.4; // the host-0 rule of addFriend
  const dMin = Math.max(d0, domeR + rad + domeClear);
  let ax = 0, az = 0, best = -Infinity;
  for (let k = 0; k < 40; k++) {
    // near / mid: the south half like My Tree's crowd (a = pi (0.1..0.9), a quarter flipped north); far: all round
    const a = band === 'far' ? r() * Math.PI * 2 : Math.PI * (0.1 + r() * 0.8) + (r() < 0.25 ? Math.PI : 0);
    const d = dMin + r() * Math.max(0, d1 - d0);
    let cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const rr = Math.hypot(cx, cz);
    if (rr > RIM - rad) { cx *= (RIM - rad) / rr; cz *= (RIM - rad) / rr; }
    // keep friends apart: both orbits and both (bigger) Moon figures, never under addFriend's 3.2; the best of the tries if none is clear
    const clear = taken.reduce((m, o) => Math.min(m, Math.hypot(o.ax - cx, o.az - cz) - gap(o.rad, rad)), Infinity);
    if (clear > best) { best = clear; ax = cx; az = cz; }
    if (clear >= 0) break;
  }
  return { id, who: standInKitOf(userId), ax, az, rad, ph: r() * 6.28, w: (0.25 + r() * 0.25) * (r() < 0.5 ? -1 : 1), host: 0, taken: false, x: ax, z: az, y: HOVER_Y + 0.6 + r() * 0.5, pop: 0 };
}
