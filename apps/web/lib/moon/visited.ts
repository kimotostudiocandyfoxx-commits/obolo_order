import { HOME_PLANETS, JOURNEY, JOURNEY_DONE, type HomePlanet } from '@obolo/shared';

/**
 * M-R366 (story 094b8a43): the planets the Moon home's selector offers — the ones visited on the first journey so far,
 * in the order they were visited: Saturn from day 3 (its story reaches it), one more each day after. On day `day` the
 * day's own planet is there too (it is visited that day); the journey done: all of them.
 */
export function visitedPlanets(journeyDay: number): HomePlanet[] {
  if (journeyDay >= JOURNEY_DONE) return [...HOME_PLANETS];
  const out: HomePlanet[] = [];
  for (const d of JOURNEY) {
    if (d.day > journeyDay) break;
    const p = d.planet as string;
    if ((HOME_PLANETS as readonly string[]).includes(p) && !out.includes(p as HomePlanet)) out.push(p as HomePlanet);
  }
  return out;
}
