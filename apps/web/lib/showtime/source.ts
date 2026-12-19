import { eligible } from './queue';
import type { ShowItem, ShowPools } from './types';

/**
 * WHAT a Showtime sitting plays (client 2026-12-19):
 *   mix    the My Tree sofa: ダチ -> 推し -> 推しの木, mixed (queue.ts)
 *   tree   a seat at an oshi tree (the plaza's 8 and the islands' trees): ONLY that tree's posts <= 88 h, not mixed, no bumpers.
 *          `items` = the tree's own posts when the scene has them (an island's sub tree); else the provider's posts of `category`
 *   inbox  (hook, later) the Moon's Bluena inbox
 * Pure; source.test.ts.
 */
export type ShowSourceSpec =
  | { kind: 'mix' }
  | { kind: 'tree'; id: string; word: string; category?: string; items?: ShowItem[] }
  | { kind: 'inbox' };

const EMPTY: ShowPools = { dachi: [], oshi: [], oshiTree: [] };

/** the pools a sitting plays from (a tree: all its posts in one pool) */
export function poolsFor(spec: ShowSourceSpec, pools: ShowPools): ShowPools {
  if (spec.kind === 'mix') return pools;
  if (spec.kind === 'inbox') return EMPTY; // hook: the Moon's inbox provider plugs in here
  const items = spec.items ?? (spec.category ? [...pools.oshiTree, ...pools.oshi].filter((i) => i.category === spec.category) : []);
  const seen = new Set<string>();
  return { ...EMPTY, oshiTree: items.filter((i) => !seen.has(i.id) && (seen.add(i.id), true)).map((i) => ({ ...i, source: 'oshiTree' })) };
}

/** does this sitting have anything to play now (<= 88 h, not the viewer's own)? (false: the calm empty state instead of sitting down) */
export function hasFresh(spec: ShowSourceSpec, pools: ShowPools, now: number, selfId: string): boolean {
  const e = eligible(poolsFor(spec, pools), now, selfId);
  return e.dachi.length + e.oshi.length + e.oshiTree.length > 0;
}

/** an island sub tree's posts as Showtime items */
export function itemsFromPosts(posts: { id: string; title: string; src: string; createdAt: number; who: number; name: string; price?: number | null }[], category?: string): ShowItem[] {
  return posts.map((p) => ({ id: `isl-${p.id}`, authorId: `m${p.who}`, authorName: p.name, title: p.title, image: p.src, createdAt: p.createdAt, kind: 'art', source: 'oshiTree', category, price: p.price ?? null }));
}
