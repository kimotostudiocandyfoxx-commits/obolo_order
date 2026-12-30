/**
 * The quiet 「たずねる」 button (owner 2026-12-30): a friend's list row and profile open THAT friend's plaza on Jupiter / Mercury, whether or not they have a work flying (the plaza list
 * `around` shows only members with a flying work, so the friends list is the way to reach everyone else). Pure and tiny: the target address and who gets the button.
 *   - the meadow is where a plaza visit exists (MeadowLab `?plaza=<userId>`, design/spec/visit-plaza.md). With the new world on (NEXT_PUBLIC_NEW_WORLD) /jupiter IS the meadow, so the address is
 *     `/jupiter?plaza=<id>`; with it off the meadow is gated (lib/moon3d/jupiterEntry.ts) and the same visit needs `?meadow=1` (the page's own documented switch), so the button still works.
 *   - the core answers 403 / 404 for a plaza that is closed to the viewer (blocked, closed, ダチのみ for a non-friend): the meadow then simply stays home with its calm note; a friend list only
 *     holds friends, so a friend is never refused.
 */
export const VISIT_PLANETS = ['jupiter', 'mercury'] as const;
export type VisitPlanet = (typeof VISIT_PLANETS)[number];
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** the address the button opens; null = no button */
export function friendVisitHref(userId: string | null | undefined, o: { planet?: string; newWorld: boolean } = { newWorld: false }): string | null {
  const planet = o.planet ?? 'jupiter';
  if (!userId || !ID.test(userId) || !(VISIT_PLANETS as readonly string[]).includes(planet)) return null;
  return `/${planet}?${o.newWorld ? '' : 'meadow=1&'}plaza=${encodeURIComponent(userId)}`;
}

/** who gets the button: someone else (never the viewer's own row), with a real id, on a planet that has plaza visits */
export function offersVisit(p: { id: string | null | undefined; mine?: boolean }, planet: string): boolean {
  return !p.mine && friendVisitHref(p.id, { planet, newWorld: true }) !== null;
}
