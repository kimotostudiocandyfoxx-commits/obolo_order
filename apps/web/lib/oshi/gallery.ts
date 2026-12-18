/**
 * Inside an oshi tree: the tree's curated gallery (design/spec/oshi-tree-gallery.md). Pure; tested in gallery.test.ts.
 * Roles (client 2026-12-18): the butterflies round the tree outside = COLLECT (the newest posts, younger than 88 h); the inside = ENJOY:
 * the tree's best 88 posts, on floors by popularity (the top floor holds the best ranks). Read-only: no edit, pin or move.
 *
 * WHICH 88 (client decision 2026-12-18): the posts kept to Bluena most (all time), ties by the newer post, then the id (`byKeeps`). The
 * choice stays a pluggable `Selector` so a later rule (a time window, seasons ...) is one function.
 * No rank numbers are shown (client): the best works simply live on the top floor.
 */
export const GALLERY_MAX = 88;
export const PER_TIER = 11;
export const FRESH_H = 88;
export const HOUR = 3600_000;

export type OshiPost = { id: string; title: string; image: string; authorName: string; createdAt: number; /** how many viewers kept it to Bluena (all time) */ keeps: number };
/** picks and orders the gallery (index 0 = rank 1) */
export type Selector = (posts: readonly OshiPost[], n: number, now: number) => OshiPost[];

/** THE rule: most kept to Bluena (all time), ties by the newer post, then id */
export const byKeeps: Selector = (posts, n) =>
  posts.slice().sort((a, b) => b.keeps - a.keeps || b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1)).slice(0, n);

export type Tier = { /** floor index: 0 = the bottom (entrance) floor */ floor: number; /** ranks on this floor (1-based, inclusive) */ from: number; to: number; name: string; posts: OshiPost[] };

/**
 * the floors by popularity: ranks 1..11 on the TOP floor, the next 11 one floor down ... the lowest ranks on the entrance floor.
 * Returns the floors bottom-up (index 0 = the entrance floor), as the room engine stacks them.
 */
export function tiersOf(best: readonly OshiPost[]): Tier[] {
  const n = Math.min(best.length, GALLERY_MAX);
  const count = Math.ceil(n / PER_TIER);
  const out: Tier[] = [];
  for (let t = 0; t < count; t++) {
    const from = t * PER_TIER + 1, to = Math.min(n, (t + 1) * PER_TIER);
    out.push({ floor: count - 1 - t, from, to, name: from === to ? `${from}位` : `${from}〜${to}位`, posts: best.slice(from - 1, to) });
  }
  return out.sort((a, b) => a.floor - b.floor);
}

/** the gallery of a tree: select, then tier */
export function galleryOf(posts: readonly OshiPost[], now: number, select: Selector = byKeeps): Tier[] {
  return tiersOf(select(posts, GALLERY_MAX, now));
}

/** the butterflies: posts younger than 88 h, newest first (they also flutter inside, a few at a time) */
export const freshOf = (posts: readonly OshiPost[], now: number, max = 6) =>
  posts.filter((p) => now - p.createdAt < FRESH_H * HOUR).sort((a, b) => b.createdAt - a.createdAt).slice(0, max);

/** the floor the room rises to on entering: the TOP floor (the best). The room opens at the entrance floor (0) and rises there. */
export const startFloor = (tiers: readonly Tier[]) => Math.max(0, tiers.length - 1);
/** leaving from any floor: a long upward pull (a share of the screen height) goes out by the door at once */
export const LONG_EXIT = 0.5;
export const isLongExit = (dyPx: number, screenH: number) => -dyPx >= screenH * LONG_EXIT;
