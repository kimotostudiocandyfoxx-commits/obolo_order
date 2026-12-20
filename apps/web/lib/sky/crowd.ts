/**
 * How many figures stand round each tree of a sky island (owner 12/19: "3 or 4: 4 where it holds, 3 on heavy spots"). Deterministic per
 * island (decided once when the scene is built: no flicker, no counting frames), from the planet's measured island cost:
 *   peak(n) = base + perFig * n  (the worst spot: beside a ring tree, two trees' figures inside the draw radius + the centre's edge)
 *   n = max when peak(max) fits the headroom line (HEADROOM of the scene budget), else min
 * A tree shows min(n, its eligible posts <= 88 h): 0 only when it has none (it sleeps: 'ねむっている', by design). Pure, tested.
 * Lab: ?treecrowd=N forces N (0..6).
 */
import { TREE_CROWD, type PlanetConfig } from '../planet/planets';

/** the island scene's budget (a meadow scene: the plaza's phone budget, scripts/planet-check.mjs) and the headroom line */
export const ISLAND_BUDGET_TRIS = 65000;
export const HEADROOM = 0.85;
/** measured island costs per world style (scripts: scratchpad probe, 2026-12-19, phone 390x844, the worst island beside a ring tree) */
export const ISLAND_COST: Record<'meadow' | 'reef' | 'dome', { base: number; perFig: number }> = {
  // Jupiter ゲームの島: 0 per tree 47.1k / 3: 53.8k / 4: 54.3k (42 draws): 4 fits
  meadow: { base: 47100, perFig: 1800 },
  // Mercury ボカロの島: 0 per tree 51.1k / 3: 62.1k / 4: 65.0k (37 draws): at the budget, so 3
  reef: { base: 51100, perFig: 3500 },
  // Venus: no exploration scene yet (world.explore false), so unmeasured: the reef's cost, the safe side
  dome: { base: 51100, perFig: 3500 },
};

export const treeCrowdOf = (p: Pick<PlanetConfig, 'treeCrowd'>) => p.treeCrowd ?? TREE_CROWD;

export function islandPeak(style: 'meadow' | 'reef' | 'dome', n: number): number {
  const c = ISLAND_COST[style];
  return c.base + c.perFig * n;
}

/** figures per tree on this planet's islands */
export function treeTarget(p: Pick<PlanetConfig, 'treeCrowd'> & { world: { style?: 'meadow' | 'reef' | 'dome' } }, search = typeof window !== 'undefined' ? window.location.search : ''): number {
  const q = new URLSearchParams(search).get('treecrowd');
  if (q != null && /^\d$/.test(q)) return Math.min(6, Number(q));
  const c = treeCrowdOf(p);
  return islandPeak(p.world.style ?? 'meadow', c.max) <= ISLAND_BUDGET_TRIS * HEADROOM ? c.max : c.min;
}
