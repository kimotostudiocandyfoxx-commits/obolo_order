import { ARRIVE_JUPITER_KEY } from '@/lib/moon3d/arrival';
import { registryOf } from '@/lib/planet/registry';

/**
 * The Moon's rocket on a planet of another size: Jupiter's landing and departure (components/meadow/rocketLanding.ts, rocketDeparture.ts) are played inside a group that is scaled and moved, so they need no copy. Pure numbers here.
 *   k      = how tall the animal stands on this planet / on Jupiter (2.7)
 *   site   = where the rocket stands in this planet's world: free ground in front of MY place, left of the path; Jupiter's own spot is the default
 */
export const JUPITER_SITE = { x: -6.5, z: 14 } as const, JUPITER_FIG_H = 2.7;
export type RocketFrame = { k: number; dx: number; dz: number };
export const rocketFrame = (figH: number, site: { x: number; z: number }): RocketFrame => { const k = figH / JUPITER_FIG_H; return { k, dx: site.x - JUPITER_SITE.x * k, dz: site.z - JUPITER_SITE.z * k }; };
export const toWorld = (f: RocketFrame, x: number, z: number) => ({ x: x * f.k + f.dx, z: z * f.k + f.dz });
export const toLocal = (f: RocketFrame, x: number, z: number) => ({ x: (x - f.dx) / f.k, z: (z - f.dz) / f.k });
/** the note the sender leaves for a planet's landing (Jupiter's key is older and stays) */
export const landingKey = (planet: string): string => (planet === 'jupiter' ? ARRIVE_JUPITER_KEY : `${planet}.arrival`);
/** does the rocket land there? (lib/planet/registry.ts rocket.landing: set it when the planet's scene plays the landing). Only then a sender leaves the note */
export const landsByRocket = (planet: string): boolean => registryOf(planet)?.rocket.landing ?? false;
