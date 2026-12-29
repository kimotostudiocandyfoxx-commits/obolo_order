import { PLANETS, releasedPlanets, type SkyPlanet } from './planets';

/**
 * WHERE THE MOON'S ROCKET GOES (owner 2026-12-29: "from the Moon to the planets by rocket; now Jupiter or Earth, the others as soon as they are ready"). DATA-DRIVEN: the released planets of
 * lib/moon3d/planets.ts (`released: true`; a not-ready planet is hidden) plus the Earth Temple, which is always there. Nothing here ranks or numbers them; the card shows them in this order, flat, minimal text.
 * The Earth has no painted icon (icon null: the card draws a plain disc); its route is the temple, which lands the rocket in its hall when the temple's arrival sequence is in.
 */
export type Destination = { id: string; nameJa: string; icon: string | null; route: string; kind: 'earth' | 'planet' };
export const EARTH_DEST: Destination = { id: 'earth', nameJa: 'ちきゅう', icon: null, route: '/temple', kind: 'earth' };
const ofPlanet = (p: SkyPlanet): Destination => ({ id: p.id, nameJa: p.nameJa, icon: p.icon, route: p.route, kind: 'planet' });
/** the planets in planets.ts order, then the Earth */
export const destinations = (list: readonly SkyPlanet[] = PLANETS): Destination[] => [...releasedPlanets(list).map(ofPlanet), EARTH_DEST];
export const destinationById = (id: string, list: readonly SkyPlanet[] = PLANETS): Destination | null => destinations(list).find((d) => d.id === id) ?? null;
/** the card's row: the destinations, `centre` = the one to show biggest (the tapped planet; the first when unknown) */
export const destRow = (preferred: string | null, list: readonly SkyPlanet[] = PLANETS): { row: Destination[]; centre: number } => {
  const row = destinations(list);
  return { row, centre: Math.max(0, row.findIndex((d) => d.id === preferred)) };
};
