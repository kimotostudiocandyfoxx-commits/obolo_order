import type { HomePlanet } from '@obolo/shared';

/**
 * Client 2026-12-04 (M-R412): the home's ▶ — the show that brings the works out one after another — only where each work
 * is short enough to enjoy in a row: Saturn (the kororins' lines), Jupiter (the arts' showtime) and Uranus (the goods,
 * one after another, like a show). Mercury plays its songs in its own player (one tapped, then the next by itself),
 * Mars in each maker's theater, and Venus, Pluto and Neptune open one work at a time: no ▶ there.
 */
export const PLAY_SHOW_PLANETS: ReadonlySet<HomePlanet> = new Set<HomePlanet>(['saturn', 'jupiter', 'uranus']);
export const hasPlayShow = (planet: HomePlanet): boolean => PLAY_SHOW_PLANETS.has(planet);
