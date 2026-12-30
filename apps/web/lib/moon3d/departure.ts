import { departurePlanetIds } from '@/lib/planet/registry';
import { doorDir, enterGeo, type RocketPlace } from './rocket';

/**
 * Where the departing rocket appears (owner 2026-12-29): the member stands at `hero`; the rocket rises out of the floor so that its back door's stand spot is `walk` units AWAY from them in the direction the door faces
 * away from (door toward the camera: the rocket is ahead of the hero, the hero walks up to its door). Pure, tested; the planet's own rules (an island's rim) clamp the result.
 */
export const DEPART_WALK = 4.6;
export function departSite(hero: { x: number; z: number }, like: RocketPlace, yaw: number, walk = DEPART_WALK): { x: number; z: number } {
  const g = enterGeo(like, yaw, 0.3, []), d = doorDir(yaw), off = { x: g.stand.x - like.x, z: g.stand.z - like.z };
  const stand = { x: hero.x - d.x * walk, z: hero.z - d.z * walk };
  return { x: stand.x - off.x, z: stand.z - off.z };
}

/** the sky planet's tap opens the ROCKET destination card instead of the planet carousel (owner 2026-12-29): on Jupiter, unless ?rocketdepart=0. Other planets' skies follow when their landing exists (data: add the id here). */
export const ROCKET_DEPART_PLANETS: readonly string[] = departurePlanetIds(); // the registry's rocket.departure flag (Jupiter today)
export const rocketDepartOn = (planetId: string, search: string): boolean => ROCKET_DEPART_PLANETS.includes(planetId) && new URLSearchParams(search).get('rocketdepart') !== '0';
