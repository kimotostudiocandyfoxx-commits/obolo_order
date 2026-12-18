/**
 * The works kept in Bluena during the trip, across scenes (home meadow, islands): one list, so the pouch count is the same everywhere
 * and survives the scene swaps (each scene's meadow state only knows its own keeps). Local mock (localStorage) until Bluena's server
 * store takes the same keys. Pure helpers + a tiny store (kept.test.ts).
 */
const KEY = 'sky-kept-v1';
export const KEPT_MAX = 500;

/** merge newly kept ids of one scene into the list (no duplicates, newest last, capped) */
export function mergeKept(list: string[], scene: string, ids: readonly (number | string)[]): string[] {
  const have = new Set(list);
  const add = ids.map((id) => `${scene}:${id}`).filter((k) => !have.has(k));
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
/** record a scene's kept ids; returns the total count */
export function syncKept(scene: string, ids: readonly (number | string)[]): number {
  const before = loadKept();
  const next = mergeKept(before, scene, ids);
  if (next !== before)
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* private window: the count still shows this scene's keeps */
      return before.length + ids.length;
    }
  return next.length;
}
