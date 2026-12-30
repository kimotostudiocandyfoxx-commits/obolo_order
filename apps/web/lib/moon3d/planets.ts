import type { Phase } from './stateMachine';
import { REGISTRY, rocketListed, skyPlanetIds, type SkyPlanetId } from '@/lib/planet/registry';
import { newWorldArea, type AreaId } from '@/lib/core/newWorldAreas';

/**
 * Planet jump from the Moon plaza: planets hang in the plaza's background sky; tapping one opens a compact picker (the planet icons in a row,
 * the tapped one centred, "いく" and a back). Pure data + rules (tested); the 3D sprite lives in moonWorld.ts, the picker in PlanetJump.tsx.
 *   `PLANETS` is the list: add Mercury and the others here (released: false stays out of the sky until the owner unlocks it).
 *   `sky` is where the painted planet hangs, relative to the plaza camera's fixed view direction (az: radians to the left of straight ahead, el: metres relative to the
 *   camera's horizontal at the 300-unit sky distance, as the old Earth was placed): the plaza camera never turns, so the planet stays in the upper area of the first view.
 *   Earth is not a destination and is no longer painted (owner 12/20).
 * Real navigation: `route` is the production page (app/jupiter); the lab's warp lives at /lab/planet/<id> (lib/planet/warp.ts warpUrl). The lab default is
 * event + toast only ("ためし"); the page leaves only with ?jump=1 and only from the picker's button.
 */
export type PlanetId = SkyPlanetId;
export type SkyPlanet = {
  id: PlanetId;
  nameJa: string;
  /** the watercolour planet icon (public/ui/planets/wc, the warp carousel's art) */
  icon: string;
  /** where and how big it hangs (see above; size = plane width in sky units) */
  sky: { az: number; el: number; size: number };
  released: boolean;
  route: string;
};
/**
 * The sky list is DERIVED from the planet registry (lib/planet/registry.ts): the planets with a `sky` entry, `released` = the registry's rocket rule (`rocketListed`: available, in the sky, and its destination
 * rule holds; Mercury only while the `mercuryReef` cutover area is on, so today the list is Jupiter only, as before). `areaOn` is injectable for tests.
 */
export const buildSkyPlanets = (areaOn: (a: AreaId) => boolean = newWorldArea): SkyPlanet[] =>
  skyPlanetIds().map((id) => { const s = REGISTRY[id].sky!; return { id: id as PlanetId, nameJa: s.nameJa, icon: s.icon, sky: { az: s.az, el: s.el, size: s.size }, released: rocketListed(id, areaOn), route: s.route }; });
export const PLANETS: readonly SkyPlanet[] = buildSkyPlanets();
export const releasedPlanets = (list: readonly SkyPlanet[] = PLANETS): SkyPlanet[] => list.filter((p) => p.released);
export const planetById = (id: string, list: readonly SkyPlanet[] = PLANETS): SkyPlanet | null => list.find((p) => p.id === id) ?? null;

/** iPad: the tap target is at least this many px across (so the radius is half) */
export const JUMP_MIN_PX = 64;

/** 'real' (?jump=1) navigates from the picker's button; anything else (default, ?jump=0) is the trial: only the 'planetJump' event + a toast */
export type JumpMode = 'trial' | 'real';
export const jumpModeFrom = (v: string | null | undefined): JumpMode => (v === '1' ? 'real' : 'trial');
export const jumpToast = (p: SkyPlanet): string => `${p.nameJa}へ(ためし)`;

/** the tap score of a sky planet: distance / allowed distance (< 1 hits); allowed = at least half of JUMP_MIN_PX. Infinity when it is not on screen */
export function skyScore(sx: number, sy: number, p: { x: number; y: number; rPx: number; vis: boolean }): number {
  if (!p.vis) return Infinity;
  return Math.hypot(p.x - sx, p.y - sy) / Math.max(JUMP_MIN_PX / 2, p.rPx);
}
/** the nearest sky planet hit (score < 1), or null */
export function pickSky(sx: number, sy: number, list: readonly { id: string; x: number; y: number; rPx: number; vis: boolean }[]): string | null {
  let best: string | null = null, bs = 1;
  for (const p of list) { const s = skyScore(sx, sy, p); if (s < bs) { bs = s; best = p.id; } }
  return best;
}
/**
 * Hit-test priority: a friend, Bati, the Bluena, the summon pad and the sofa all win over the sky (they are in front of it); the sky only gets a press where
 * nothing else was hit. `other` = what the world's pick found without the sky.
 */
export function withSky<T extends { kind: string }>(other: T, sky: string | null): T | { kind: 'planet'; id: string } {
  return other.kind === 'none' || other.kind === 'ground' ? (sky ? { kind: 'planet', id: sky } : other) : other;
}
/** the sky answers only on the plaza, with no chat, no open pad and no open picker (seated / chat / approach / transitions: disabled) */
export function skyTapAllowed(s: { phase: Phase; chat: boolean; padOpen: boolean; pickerOpen: boolean }): boolean {
  return s.phase === 'plaza' && !s.chat && !s.padOpen && !s.pickerOpen;
}
/** a slow drift of the painted planet (radians of azimuth, metres of elevation) at time t seconds; 0 when reduced / light */
export function skyDrift(t: number, still: boolean): { az: number; el: number } {
  if (still) return { az: 0, el: 0 };
  return { az: Math.sin(t * 0.05) * 0.012, el: Math.sin(t * 0.037 + 1) * 1.2 };
}
/** the picker's row: the released planets in list order; `centre` = the tapped one's index (drawn biggest, in the middle of the screen) */
export function pickerRow(tapped: string, list: readonly SkyPlanet[] = PLANETS): { row: SkyPlanet[]; centre: number } {
  const row = releasedPlanets(list);
  return { row, centre: Math.max(0, row.findIndex((p) => p.id === tapped)) };
}
