/**
 * client 2026-12-08 — VARIETY: every effect family (mood backdrops, arm swaps, gag faces, cut-in bands, text effects,
 * bubble shapes, sounds) has several variants, picked by a weighted shuffle that avoids the last few used in that family
 * (kept on this device), with rare "jackpot" variants (about 5%) for delight. `jitter` varies numbers procedurally so even
 * the same asset feels different each time.
 */
export type Variant<T> = { id: string; value: T; weight?: number; /** rare (picked about 5% of the time) */ jackpot?: boolean };

const KEY = 'obolo.fx.recent';
const mem: Record<string, string[]> = {};

function recentOf(family: string): string[] {
  if (mem[family]) return mem[family];
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string[]>;
    mem[family] = Array.isArray(all[family]) ? all[family] : [];
  } catch {
    mem[family] = [];
  }
  return mem[family];
}
function remember(family: string, id: string, keep: number) {
  mem[family] = [id, ...recentOf(family).filter((x) => x !== id)].slice(0, Math.max(keep, 1));
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string[]>;
    all[family] = mem[family];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* private mode: this visit only */
  }
}

/**
 * Pick one (pure when `recent` and `rand` are given — the tests): the jackpots only when the roll says so, never one of
 * the `avoid` last used (unless nothing else is left), weighted.
 */
export function choose<T>(variants: readonly Variant<T>[], recent: readonly string[], avoid: number, rand: () => number): Variant<T> | null {
  if (!variants.length) return null;
  const jackpot = rand() < 0.05;
  let pool = variants.filter((v) => !!v.jackpot === jackpot);
  if (!pool.length) pool = variants.filter((v) => !v.jackpot);
  if (!pool.length) pool = [...variants];
  const fresh = pool.filter((v) => !recent.slice(0, avoid).includes(v.id));
  const from = fresh.length ? fresh : pool;
  const total = from.reduce((s, v) => s + (v.weight ?? 1), 0);
  let roll = rand() * total;
  for (const v of from) {
    roll -= v.weight ?? 1;
    if (roll <= 0) return v;
  }
  return from[from.length - 1];
}

/** pick from a family, remembering it (the last `avoid` are not picked again soon) */
export function pickVariant<T>(family: string, variants: readonly Variant<T>[], avoid = 3, rand: () => number = Math.random): T | null {
  const v = choose(variants, recentOf(family), Math.min(avoid, Math.max(0, variants.filter((x) => !x.jackpot).length - 1)), rand);
  if (!v) return null;
  remember(family, v.id, avoid);
  return v.value;
}

/** a number varied by ±spread (a fraction): colours' hue, particle counts, angles, timings */
export const jitter = (base: number, spread = 0.15, rand: () => number = Math.random) => base * (1 + (rand() * 2 - 1) * spread);
