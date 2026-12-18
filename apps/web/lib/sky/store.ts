/**
 * Local mock storage of the sky exploration (the server keeps the same shapes later): the home ring (= the pushed list of
 * lib/trip3d/categoryTrees, so the home meadow shows it), the visited islands, the followed (推す) sub-concepts.
 */
import { loadPushed, savePushed } from '../trip3d/categoryTrees';
import { eightPushed } from '../meadow/world';
import type { RingTree } from './ring';

const VISITED = 'sky-visited-v1';
const FOLLOWED = 'sky-followed-v1';
const read = (k: string): string[] => {
  try {
    const a = JSON.parse(localStorage.getItem(k) ?? '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const write = (k: string, v: string[]) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private window */
  }
};

/** the ring as the home meadow shows it: the stored list, or (first time) the 8 default trees the meadow shows, stored as they are */
export function loadRing(): RingTree[] {
  const p = loadPushed() as RingTree[];
  return p.length ? p : (eightPushed([]) as RingTree[]);
}
export const saveRing = (r: RingTree[]) => savePushed(r);

export const loadVisited = () => new Set(read(VISITED));
export function markVisited(id: string) {
  const v = read(VISITED);
  if (!v.includes(id)) write(VISITED, [...v, id]);
}
export const loadFollowed = () => new Set(read(FOLLOWED));
export function setFollowed(key: string, on: boolean) {
  const v = read(FOLLOWED).filter((k) => k !== key);
  write(FOLLOWED, on ? [...v, key] : v);
}
