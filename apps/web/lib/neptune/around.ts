import { MY_SITE } from './config';
import type { NeptuneGame } from './types';

/**
 * The plaza of My Neptune: friends' and oshi's games posted within the last 88 hours (they FLY) drift round My Bubble as pearl capsules holding a tiny cartridge. Two rings, slowly orbiting, the newest on the inner ring. Capped by the tier. Pure.
 */
export const AROUND = { rings: [{ r: 9.5, n: 5, h: 4.2, speed: 0.05 }, { r: 13, n: 7, h: 5.4, speed: -0.035 }] as const, bob: 0.4 } as const;
export const aroundCapacity = (): number => AROUND.rings.reduce((a, r) => a + r.n, 0);
/** which of the 8 painted game objects a game shows as its cover: by its id, so neighbours in a fan differ */
export const coverCell = (g: { id: string }): number => { let h = 7; for (let i = 0; i < g.id.length; i++) h = (h * 31 + g.id.charCodeAt(i)) >>> 0; return h % 8; };
export type Floating = { game: NeptuneGame; x: number; y: number; z: number; yaw: number };
/** positions at time t for up to `cap` games (newest first = inner ring first); `reduced` = no orbit, no bob */
export function placeAround(games: readonly NeptuneGame[], t: number, cap: number, reduced = false): Floating[] {
  const out: Floating[] = []; let i = 0;
  for (const ring of AROUND.rings) for (let k = 0; k < ring.n && i < Math.min(cap, games.length); k++, i++) {
    const a0 = ((k / ring.n) * Math.PI * 2 + (reduced ? 0 : t * ring.speed) + (ring === AROUND.rings[1] ? 0.4 : 0)) % (Math.PI * 2), a = 0.7 + ((a0 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * (Math.PI * 2 - 1.4); // never in front of the door (a = 0 is +z)
    out.push({ game: games[i], x: MY_SITE.cx + Math.sin(a) * ring.r, z: MY_SITE.cz + Math.cos(a) * ring.r, y: ring.h + (reduced ? 0 : Math.sin(t * 0.9 + i) * AROUND.bob), yaw: a + Math.PI / 2 });
  }
  return out;
}
