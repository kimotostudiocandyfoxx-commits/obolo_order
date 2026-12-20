/**
 * The works kept in Bluena during the trip, across scenes (home meadow, islands): one list, so the pouch count is the same everywhere
 * and survives the scene swaps (each scene's meadow state only knows its own keeps). Local mock (localStorage) until Bluena's server
 * store takes the same keys. Pure helpers + a tiny store (kept.test.ts).
 *
 * The one rule (audit #17): a keep is counted once per WORK. Its key is `<id space>:<work id>`: 'post' for real post ids (islands; the
 * same post kept again on another island visit counts once), 'showtime' for Showtime cards, `home-<visit>` for the home meadow's mock
 * friends (their mock works are new on every visit, so every visit's keeps are new works). The pouch count is a running total that
 * only ever goes up: the id list is capped (KEPT_MAX, oldest out) for the dedupe, the total is stored on its own.
 */
const KEY = 'sky-kept-v1';
const TOTAL_KEY = 'sky-kept-total-v1';
export const KEPT_MAX = 500;

/** merge newly kept ids of one scene into the list (no duplicates, newest last, capped) */
export function mergeKept(list: string[], scene: string, ids: readonly (number | string)[]): string[] {
  const have = new Set(list);
  const add = [...new Set(ids.map((id) => `${scene}:${id}`))].filter((k) => !have.has(k));
  if (!add.length) return list;
  return [...list, ...add].slice(-KEPT_MAX);
}

export function loadKept(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
/** the running total after `added` new keeps: never below the stored total or the list's own length (older data had no total) */
export function nextTotal(stored: number, listLen: number, added: number): number {
  return Math.max(Number.isFinite(stored) ? stored : 0, listLen) + Math.max(0, added);
}
/** record a scene's kept ids; returns the pouch count (it only ever goes up) */
export function syncKept(scene: string, ids: readonly (number | string)[]): number {
  const before = loadKept();
  const next = mergeKept(before, scene, ids);
  const have = new Set(before);
  const added = new Set(ids.map((id) => `${scene}:${id}`).filter((k) => !have.has(k))).size;
  try {
    const total = nextTotal(Number(localStorage.getItem(TOTAL_KEY) ?? 0), before.length, added);
    if (next !== before) (localStorage.setItem(KEY, JSON.stringify(next)), localStorage.setItem(TOTAL_KEY, String(total)));
    return total;
  } catch {
    /* private window: the count still shows this scene's keeps */
    return before.length + ids.length;
  }
}

/** a work thrown away in a sorting step (激推しモード): it leaves the list and the pouch count goes down by one (the one place a keep is undone: it is a NEW sort action, not a cancelled collect) */
export function dropKept(scene: string, id: number | string): number {
  const before = loadKept();
  const key = `${scene}:${id}`;
  if (!before.includes(key)) return nextTotal(0, before.length, 0);
  try {
    const total = Math.max(0, Math.max(Number(localStorage.getItem(TOTAL_KEY) ?? 0), before.length) - 1);
    localStorage.setItem(KEY, JSON.stringify(before.filter((k) => k !== key)));
    localStorage.setItem(TOTAL_KEY, String(total));
    return total;
  } catch {
    return Math.max(0, before.length - 1);
  }
}
