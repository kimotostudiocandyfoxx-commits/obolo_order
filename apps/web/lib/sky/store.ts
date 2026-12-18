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

/**
 * the ring the sky flow works with: the stored pushed list. First run: empty (the meadow still shows its placeholder trees round My Tree
 * until real ones are planted), so 持ち帰る plants into a free slot; `?ringdemo=full` stores the meadow's 8 placeholder trees to try the
 * swap picker.
 */
export function loadRing(search = typeof window !== 'undefined' ? window.location.search : ''): RingTree[] {
  const p = loadPushed() as RingTree[];
  if (!p.length && new URLSearchParams(search).get('ringdemo') === 'full') {
    const demo = eightPushed([]) as RingTree[];
    savePushed(demo);
    return demo;
  }
  return p;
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

const HINTS = 'sky-hints-v1';
/** one-time gentle hints: has this one been shown? (marks it shown) */
export function firstTime(key: string): boolean {
  const v = read(HINTS);
  if (v.includes(key)) return false;
  write(HINTS, [...v, key]);
  return true;
}

/** the user's field seed (the endless island field is the same for them every time; later from the server) */
export function userSeed(): number {
  try {
    const v = Number(localStorage.getItem('sky-seed-v1'));
    if (Number.isFinite(v) && v > 0) return v;
    const s = 1 + Math.floor(Math.random() * 2147483646);
    localStorage.setItem('sky-seed-v1', String(s));
    return s;
  } catch {
    return 1;
  }
}
export type Discovered = { id: string; identity: string; x: number; z: number };
const DISC = 'sky-discovered-v1';
/** islands you have flown near (the sky map shows these + home), newest last, capped */
export function loadDiscovered(): Discovered[] {
  try {
    const a = JSON.parse(localStorage.getItem(DISC) ?? '[]');
    return Array.isArray(a) ? a.filter((d) => d && typeof d.id === 'string' && Number.isFinite(d.x) && Number.isFinite(d.z)) : [];
  } catch {
    return [];
  }
}
export function addDiscovered(list: Discovered[]): Discovered[] {
  const cur = loadDiscovered();
  const have = new Set(cur.map((d) => d.id));
  const add = list.filter((d) => !have.has(d.id));
  if (!add.length) return cur;
  const next = [...cur, ...add].slice(-300);
  try {
    localStorage.setItem(DISC, JSON.stringify(next));
  } catch {
    /* private window */
  }
  return next;
}
