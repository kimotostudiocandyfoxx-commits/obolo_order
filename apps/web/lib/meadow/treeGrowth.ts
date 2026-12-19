import { growthStage } from '@/lib/planet/planets';

/**
 * Which growth stage a plaza's My-○○ shows (owner 2026-12-19; art: components/meadow/myTreeGrowth.ts, Mercury: reefWorld). Pure, no DOM.
 * ONE source of truth: `stageOf(worksCount)` = the planet's thresholds (1, 3, 6, 11, 20, 33, 55, 88; 0 = the sprout) over the works
 * displayed inside the My-○○ (all its rings, capped at 88). Used for the own plaza, a VISITED plaza (owner 12/19: a visited tree shows the
 * host's real stage, matching the works inside it), the Showtime stage's home tree and the interior's decoration.
 *  - lab: ?mytreestage=0..8 forces a stage, ?works=N drives it from a count, ?treesize=neutral shows the old neutral mid stage for a visit.
 */
export const NEUTRAL_STAGE = 4;
/** the display cap of a My-○○ (R-DATA-06) */
export const DISPLAY_CAP = 88;
export const stageOf = (worksCount: number, planet = 'jupiter') => growthStage(planet, Math.max(0, Math.min(DISPLAY_CAP, Math.floor(worksCount) || 0)));
export type TreeSizeMode = 'real' | 'neutral';
/** a visited tree: its real stage (default, owner 12/19) or the old neutral mid stage (?treesize=neutral) */
export function treeSizeMode(search: string): TreeSizeMode {
  return new URLSearchParams(search).get('treesize') === 'neutral' ? 'neutral' : 'real';
}
export function myTreeStage(o: { search: string; planet: string; visiting: boolean; worksInside: () => number }): number {
  const q = new URLSearchParams(o.search);
  const forced = q.get('mytreestage');
  if (forced != null && /^\d$/.test(forced)) return Math.min(8, Number(forced));
  if (o.visiting && treeSizeMode(o.search) === 'neutral') return NEUTRAL_STAGE;
  const w = q.get('works');
  const n = w != null && /^\d+$/.test(w) ? Number(w) : o.worksInside();
  return stageOf(n, o.planet);
}
