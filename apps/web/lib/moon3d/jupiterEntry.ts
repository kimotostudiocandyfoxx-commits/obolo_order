import { ARRIVE_JUPITER_KEY } from './arrival';

/**
 * Does the real /jupiter show the 3D meadow (the plaza with My Tree, where the Moon's rocket LANDS and from which it DEPARTS) instead of the common planet home (NewPlanetScreen -> LivePlanetHome)? (owner 2026-12-29)
 * The common home has features the meadow does not (works / cast / goods / profile sections), so the switch is GATED: nothing changes for a visit unless one of these holds
 *   - the cutover flag NEXT_PUBLIC_NEW_WORLD=1 (lib/core/newWorld.ts: the same switch the Moon uses; the new world's Jupiter is the meadow),
 *   - ?meadow=1 (QA / the lab), `?meadow=0` forces the common home whatever else says,
 *   - the member just came by ROCKET from the Moon (the sessionStorage flag `jupiter.arrival`, left by the Moon's launch, fresh within 60 s): the landing has to play somewhere.
 */
export function jupiterMeadowOn(newWorld: boolean, search: string, store: { getItem(k: string): string | null } | null, now = Date.now()): boolean {
  const q = new URLSearchParams(search).get('meadow');
  if (q === '0') return false;
  if (q === '1' || newWorld) return true;
  try {
    const raw = store?.getItem(ARRIVE_JUPITER_KEY); if (!raw) return false;
    const f = JSON.parse(raw) as { at?: number }; return typeof f.at === 'number' && now - f.at <= 60_000 && now >= f.at - 5000;
  } catch { return false; }
}
