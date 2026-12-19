import type { ContentProvider } from '@/lib/showtime/types';
import { jupiterMockProvider } from '@/lib/showtime/jupiterProvider';
import { currentPlanet } from './current';
import type { PlanetId } from './planets';

/**
 * The current planet's content provider (Showtime pools now; the meadow / oshi / island feeds join in P1-P4). Until a planet has its
 * own mock (lib/planet/mock/<id>.ts, all-planets plan P4) it borrows Jupiter's mock artworks under its own planet id. One object per
 * planet (stable identity for effects).
 */
const cache = new Map<PlanetId, ContentProvider>();
export function planetProvider(): ContentProvider {
  const id = currentPlanet().id;
  let p = cache.get(id);
  if (!p) cache.set(id, (p = id === 'jupiter' ? jupiterMockProvider : { ...jupiterMockProvider, planet: id }));
  return p;
}
