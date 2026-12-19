/**
 * Posts on an island (sky exploration phase 1): which tree a post's butterfly gathers round. Pure, tested (posts.test.ts).
 * A post goes to the sub-concept tree whose words match it best (its tags first, then its title); a post that matches none gathers at the
 * island's big centre tree. Each tree keeps its newest few (islands are discovery, so older posts are allowed here; no 88 h rule).
 */
import { HOUR, TITLES } from '../trip3d/works';
import type { Island } from './islands';
import { castCover } from '../planet/covers';
import { mockPriceOf } from '../work/sale';

export type Post = { id: string; title: string; src: string; tags: string[]; createdAt: number; /** the poster (mock member index) */ who: number; name: string; /** 8 = for sale (flat 8 yen), null = a normal work: the idle frame, the tap card and Showtime all read THIS (no re-roll) */ price?: number | null };
/** the centre tree's key in an assignment */
export const CENTRE = '_centre';

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

/** how well a post matches a sub-concept: 3 per tag equal to its id / word / keys, 1 per key found inside the title */
export function matchScore(p: Pick<Post, 'tags' | 'title'>, sub: { id: string; word: string; keys: string[] }): number {
  const words = new Set([sub.id, sub.word, ...sub.keys].map(norm));
  let s = 0;
  for (const t of p.tags) if (words.has(norm(t))) s += 3;
  const title = norm(p.title);
  for (const w of words) if (w.length >= 2 && title.includes(w)) s += 1;
  return s;
}

/** the tree a post belongs to on this island: the best-matching sub-concept (ties: the first in ring order), else the centre tree */
export function treeOf(p: Pick<Post, 'tags' | 'title'>, island: Pick<Island, 'subs'>): string {
  let best = CENTRE, bs = 0;
  for (const sub of island.subs) {
    const s = matchScore(p, sub);
    if (s > bs) (bs = s), (best = sub.id);
  }
  return best;
}

/** every tree's posts (newest first, at most `cap` per sub tree, `centreCap` at the centre); trees with none get [] (they sleep) */
export function assignPosts(posts: Post[], island: Pick<Island, 'subs'>, cap = 6, centreCap = 8): Map<string, Post[]> {
  const out = new Map<string, Post[]>([[CENTRE, []], ...island.subs.map((s) => [s.id, []] as [string, Post[]])]);
  const sorted = [...posts].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? -1 : 1));
  for (const p of sorted) {
    const k = treeOf(p, island);
    const list = out.get(k)!;
    if (list.length < (k === CENTRE ? centreCap : cap)) list.push(p);
  }
  return out;
}

const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
export const NAMES = ['ミオ', 'ソラ', 'ハル', 'リク', 'ユイ', 'アオ', 'ネネ', 'カイ'];
function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * mock posts for an island (seeded; the lab's stand-in for the server query). Per sub-concept 0-7 posts (the last sub of every island
 * has none, so one tree sleeps), tagged with one of the sub's words or only naming it in the title; plus a few posts with only the
 * island's own tag (they gather at the centre tree). Art = the cast's pictures, people = synthetic names.
 */
/** owner rulebook (2026-12-19): only posts at most 88 h old fly outside (butterflies); older ones live inside the tree galleries */
export const FRESH_H = 88;
export const isFresh = (p: Pick<Post, 'createdAt'>, now: number) => now - p.createdAt <= FRESH_H * HOUR;
export const freshOnly = <T extends Pick<Post, 'createdAt'>>(posts: readonly T[], now: number): T[] => posts.filter((p) => isFresh(p, now));

/** mock: an island's fresh posts (all within 88 h; the oshi gallery mock holds the older ones) */
export function mockIslandPosts(island: Island, now = Date.now()): Post[] {
  const r = rnd(hash(island.id));
  const out: Post[] = [];
  let n = 0;
  const add = (title: string, tags: string[], ageH: number) => {
    const who = Math.floor(r() * NAMES.length);
    // one cover per work (lib/planet/covers.ts: art on Jupiter, a record jacket on Mercury: one jacket set per island, so an island's
    // pictures fit the idle atlas's 12) and one sale state per work (lib/work/sale.ts)
    const k = hash(island.id) + n * 5;
    out.push({ id: `${island.id}-${n}`, title, tags, createdAt: now - ageH * HOUR, src: castCover(CASTS[k % CASTS.length], hash(island.id)), who, name: NAMES[who], price: mockPriceOf(k) });
    n++;
  };
  island.subs.forEach((sub, si) => {
    // the demo feed (owner 12/19, 3-4 figures per tree): every awake tree has at least 4 fresh posts (4..7, some waiting in line);
    // the last sub sleeps on purpose (no posts within 88 h: 'ねむっている')
    const k = si === island.subs.length - 1 ? 0 : 4 + Math.floor(r() * 4);
    for (let i = 0; i < k; i++) {
      const byTitle = i % 3 === 2;
      const key = sub.keys[i % sub.keys.length] ?? sub.word;
      const title = byTitle ? `${key}の${TITLES[(si * 3 + i) % TITLES.length]}` : TITLES[(si * 5 + i * 3) % TITLES.length];
      add(title, byTitle ? [island.word] : [i % 2 ? key : sub.word, island.word], 1 + Math.floor(r() * (FRESH_H - 2)));
    }
  });
  for (let i = 0; i < 5; i++) add(`${island.word}の${TITLES[(i * 7 + 3) % TITLES.length]}`, [island.word], 1 + Math.floor(r() * (FRESH_H - 2)));
  return out;
}
