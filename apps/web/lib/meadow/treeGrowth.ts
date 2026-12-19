import { growthStage } from '@/lib/planet/planets';

/**
 * Which growth stage the plaza's My Tree shows (owner 2026-12-19; art: components/meadow/myTreeGrowth.ts). Pure, no DOM.
 *  - own tree: the stage of the works displayed inside it (lib/planet/planets.ts growthStage: 1, 3, 6, 11, 20, 33, 55, 88);
 *  - a visited friend's tree (?visit=): its size would tell how many works the friend posted, so by default it shows a NEUTRAL mid stage;
 *    ?treesize=visit shows the friend's real stage (the owner decides later; default ?treesize=own = only your own tree shows its size);
 *  - lab: ?mytreestage=0..8 forces a stage, ?works=N drives it from a works count (the own tree, or a visited one with ?treesize=visit).
 */
export const NEUTRAL_STAGE = 4;
export type TreeSizeMode = 'own' | 'visit';
export function treeSizeMode(search: string): TreeSizeMode {
  return new URLSearchParams(search).get('treesize') === 'visit' ? 'visit' : 'own';
}
export function myTreeStage(o: { search: string; planet: string; visiting: boolean; worksInside: () => number }): number {
  const q = new URLSearchParams(o.search);
  const forced = q.get('mytreestage');
  if (forced != null && /^\d$/.test(forced)) return Math.min(8, Number(forced));
  if (o.visiting && treeSizeMode(o.search) === 'own') return NEUTRAL_STAGE;
  const w = q.get('works');
  const n = w != null && /^\d+$/.test(w) ? Number(w) : o.worksInside();
  return growthStage(o.planet, n);
}
