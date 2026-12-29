import { FLAGGED_PLANETS, type PlanetId } from '@obolo/core-types';
import type { CoreConfig } from '../config';

/**
 * The per-planet server gate. Jupiter and Mercury are released for good (core-types `releasedPlanets`); a FLAGGED planet opens only while its flag is on, default OFF.
 * Today the only flagged planet is Saturn (SATURN_ENABLED, SATURN-DESIGN D11). There are NO age tiers here: age gating is deferred until the app is complete (owner Q10).
 * The result is the list handed to core-types `isPlanetOpen(planet, extra)`.
 */
export function openPlanetsOf(cfg: Pick<CoreConfig, 'SATURN_ENABLED'>): PlanetId[] {
  const on: Record<string, boolean> = { saturn: cfg.SATURN_ENABLED };
  return FLAGGED_PLANETS.filter((p) => on[p]);
}
