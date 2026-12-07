/**
 * Client 2026-12-07 (金星のショー): who can open a planet's ショー from elsewhere on the page. The planet home registers
 * its opener while it is up (it holds the people the show needs); マイラジオ局 (MyPlaceButton → Place → VenusRadio) shows
 * its 〔ショー〕 pill only while there is one to call.
 */
const openers = new Map<string, () => void>();

/** register the planet's opener; returns the unregister */
export function registerShowOpener(planet: string, open: () => void): () => void {
  openers.set(planet, open);
  return () => {
    if (openers.get(planet) === open) openers.delete(planet);
  };
}

/** the planet's opener, else null (no home with a show is up) */
export const showOpener = (planet: string): (() => void) | null => openers.get(planet) ?? null;
