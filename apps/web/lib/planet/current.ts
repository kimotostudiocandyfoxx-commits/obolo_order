import { planetOf, type PlanetConfig, type PlanetId } from './planets';

/**
 * The planet the lab is showing now. A page sets it once before its scenes mount (app/lab/planet/[id]); every scene and helper reads it
 * at init (three.js builds, canvas painters, React components alike), so nothing in the template folders says 'jupiter'. Default:
 * Jupiter (/lab/trip-jupiter and every page that never sets it look exactly as before).
 */
let current: PlanetConfig = planetOf('jupiter');

export function setCurrentPlanet(id: PlanetId | string | null | undefined): PlanetConfig {
  current = planetOf(id);
  return current;
}
export const currentPlanet = (): PlanetConfig => current;
/** the current planet's frame theme id (components/frame/themes.ts) */
export const planetTheme = (): string => current.theme;
/** the current planet's Bati / member form for createPlanetMini */
export const riderForm = () => current.rider.form;
/** the planet has its exploration scene on: its config, or in the lab `?explore=1` (Mercury's sea trip, design/spec/sea-explore.md) */
export const exploreOn = (): boolean =>
  current.world.explore !== false || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('explore') === '1');
/** the exploration scene's style and island identities (Jupiter: the cloud sky and its 4 categories) */
export const skyOf = () => current.world.sky ?? { style: 'clouds' as const, islands: ['ramen', 'kpop', 'game', 'cat'] };
