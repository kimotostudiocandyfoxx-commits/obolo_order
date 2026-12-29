import { PLANETS, releasedPlanets, type SkyPlanet } from './planets';

/**
 * WHERE THE MOON'S ROCKET GOES (owner 2026-12-29: "from the Moon to the planets by rocket; now Jupiter or Earth, the others as soon as they are ready"). DATA-DRIVEN: the released planets of
 * lib/moon3d/planets.ts (`released: true`; a not-ready planet is hidden) plus the Earth Temple, which is always there. Nothing here ranks or numbers them; the card shows them in this order, flat, minimal text.
 * The Earth has no painted icon (icon null: the card draws a plain disc); its route is the temple, which lands the rocket in its hall when the temple's arrival sequence is in.
 */
export type Destination = { id: string; nameJa: string; icon: string | null; route: string; /** where the rocket ARRIVES (the planet's own landing): the Earth's start-flow hall plays its arrival with ?arrive=1; absent = `route` */ arriveRoute?: string; kind: 'earth' | 'moon' | 'planet' };
export const EARTH_DEST: Destination = { id: 'earth', nameJa: 'ちきゅう', icon: null, route: '/temple', arriveRoute: '/temple/start?arrive=1', kind: 'earth' };
/** the Moon (only a destination from the other planets): the plaza route in the app, the lab plaza when the departure happens on a lab page */
export const MOON_DEST: Destination = { id: 'moon', nameJa: 'つき', icon: '/ui/planets/wc/moon-256.webp', route: '/enter', kind: 'moon' };
const ofPlanet = (p: SkyPlanet): Destination => ({ id: p.id, nameJa: p.nameJa, icon: p.icon, route: p.route, kind: 'planet' });
/**
 * The destinations from `here` (default: the Moon): the Moon first (when `here` is not the Moon), then the released planets in planets.ts order without `here`, then the Earth. The planet you stand on is never offered.
 */
export const destinations = (list: readonly SkyPlanet[] = PLANETS, here: string = 'moon'): Destination[] => [...(here === 'moon' ? [] : [MOON_DEST]), ...releasedPlanets(list).filter((p) => p.id !== here).map(ofPlanet), ...(here === 'earth' ? [] : [EARTH_DEST])];
export const destinationById = (id: string, list: readonly SkyPlanet[] = PLANETS): Destination | null => [MOON_DEST, ...destinations(list, 'x')].find((d) => d.id === id) ?? null;
/** the card's row: the destinations, `centre` = the one to show biggest (the tapped planet; the first when unknown) */
export const destRow = (preferred: string | null, list: readonly SkyPlanet[] = PLANETS, here: string = 'moon'): { row: Destination[]; centre: number } => {
  const row = destinations(list, here);
  return { row, centre: Math.max(0, row.findIndex((d) => d.id === preferred)) };
};
