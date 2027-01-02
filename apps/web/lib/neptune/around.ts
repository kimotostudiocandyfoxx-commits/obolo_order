import { MY_SITE } from './config';
import type { NeptuneGame } from './types';

/**
 * The plaza of My Neptune: friends' and oshi's games posted within the last 88 hours (they FLY) drift round My Bubble as pearl capsules holding a tiny cartridge. Two rings, slowly orbiting, the newest on the inner ring. Capped by the tier. Pure.
 */
export const AROUND = { rings: [{ r: 6.4, n: 6, h: 6, speed: 0.03 }, { r: 10.5, n: 4, h: 8, speed: -0.025 }] as const, bob: 0.4 } as const;
export const aroundCapacity = (): number => AROUND.rings.reduce((a, r) => a + r.n, 0);
/** which of the 8 painted game objects a game shows as its cover: by its id, so neighbours in a fan differ */
export const coverCell = (g: { id: string }): number => { let h = 7; for (let i = 0; i < g.id.length; i++) h = (h * 31 + g.id.charCodeAt(i)) >>> 0; return h % 8; };
/** the shells hang at clearly different heights in the open water (some level with the roof, some above it) */
const HEIGHTS = [0, 3.2, -1, 6, 1.6, 8.2] as const;
export type Floating = { game: NeptuneGame; x: number; y: number; z: number; yaw: number };
/** positions at time t for up to `cap` games (newest first = inner ring first); `reduced` = no orbit, no bob */
export function placeAround(games: readonly NeptuneGame[], t: number, cap: number, reduced = false): Floating[] {
  return placeRing(games, t, cap, reduced, MY_SITE.cx, MY_SITE.cz, 0, AROUND.rings);
}
/** the games of an OSHI building (within 88 h) float round that building in a small ring, never in front of its door (the door faces My Bubble) */
export const OSHI_AROUND = { rings: [{ r: 6.6, n: 3, h: 5, speed: 0.04 }] as const };
export function placeAroundSite(games: readonly NeptuneGame[], t: number, cap: number, reduced: boolean, site: { cx: number; cz: number }): Floating[] {
  return placeRing(games, t, cap, reduced, site.cx, site.cz, Math.atan2(-site.cx, -site.cz), OSHI_AROUND.rings);
}
function placeRing(games: readonly NeptuneGame[], t: number, cap: number, reduced: boolean, cx: number, cz: number, doorA: number, rings: readonly { r: number; n: number; h: number; speed: number }[]): Floating[] {
  const gap = doorA === 0 ? 0.7 : 1.2; /* an oshi building's door side is the camera side when docked: the shells stay beside and above it */
  const out: Floating[] = []; let i = 0;
  for (const ring of rings) for (let k = 0; k < ring.n && i < Math.min(cap, games.length); k++, i++) {
    const a0 = ((k / ring.n) * Math.PI * 2 + (reduced ? 0 : t * ring.speed) + (ring === rings[1] ? 0.4 : 0)) % (Math.PI * 2), a = doorA + gap + ((a0 + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * (Math.PI * 2 - 2 * gap); // never in front of the door (a = doorA)
    out.push({ game: games[i], x: cx + Math.sin(a) * ring.r, z: cz + Math.cos(a) * ring.r, y: ring.h + HEIGHTS[i % HEIGHTS.length] + (reduced ? 0 : Math.sin(t * 0.9 + i * 1.3) * AROUND.bob), yaw: a + Math.PI / 2 });
  }
  return out;
}
