import { currentPlanet } from './current';

/**
 * PlanetKit: which of a cast member's lab pictures stands for their work on the current planet (lab mocks only; production: the work's
 * own cover). Jupiter (art) = art.webp, exactly as before; Mercury (songs) = a record jacket (jacket-2 / jacket-3, every cast member has
 * both), shown in the record label of the winged vinyl frame. Other planets keep art.webp until their own covers are wired.
 */
export function castCover(key: string, n = 0): string {
  const file = currentPlanet().kind === 'song' ? ((((n % 2) + 2) % 2) ? 'jacket-3' : 'jacket-2') : 'art';
  return `/planets/cast/${key}/${file}.webp`;
}
/** true on a planet whose lab pictures are record jackets */
export const coversAreJackets = () => currentPlanet().kind === 'song';
