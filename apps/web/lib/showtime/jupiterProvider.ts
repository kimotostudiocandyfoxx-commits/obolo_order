import { mockPriceOf } from '@/lib/work/sale';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { TITLES } from '@/lib/trip3d/works';
import { titleForImage } from '@/lib/trip3d/artTitles';
import { HOUR_MS } from './queue';
import type { ContentProvider, ProviderCtx, ShowItem, ShowPools } from './types';
import { castCover } from '@/lib/planet/covers';

/**
 * Jupiter's Showtime content, the lab mock (the server-backed provider returns the same pools): artworks.
 *   dachi    the friends flying round My Tree (ctx.dachi; the meadow passes its own) and their recent posts
 *   oshi     new posts in the viewer's pushed categories (ctx.pushed)
 *   oshiTree the butterflies gathered at the 8 oshi trees (ctx.treeFlyers): one post each, the same work the meadow shows when tapped
 * Every pool also carries a few posts that must NOT play (older than 88 h, or the viewer's own), so the filter is exercised end to end.
 */
const CASTS = ['croco', 'ebi', 'freezy', 'hatg', 'kaiser', 'longg', 'monban', 'onimonk', 'sapon', 'shari', 'bossg', 'kimorin'];
export const artOf = (n: number) => castCover(CASTS[((n % CASTS.length) + CASTS.length) % CASTS.length], Math.floor(n / CASTS.length));
/** the title of the picture artOf(n) (lib/trip3d/artTitles: titles match the pictures) */
export const titleOf = (n: number) => titleForImage(artOf(n), TITLES[((n % TITLES.length) + TITLES.length) % TITLES.length]);
/** the lab's default ダチ (the names the meadow's friends wear); ミオ and ソラ have a garden to visit (?visit=friend1 | friend2) */
export const LAB_DACHI = [
  { id: 'd-mio', name: 'ミオ', seed: 1, garden: 'friend1' },
  { id: 'd-sora', name: 'ソラ', seed: 2, garden: 'friend2' },
  { id: 'd-haru', name: 'ハル', seed: 3 },
  { id: 'd-mina', name: 'ミナ', seed: 4 },
  { id: 'd-yuki', name: 'ユキ', seed: 5 },
  { id: 'd-riku', name: 'リク', seed: 6 },
];
/** every ダチ has a plaza to fly to (lib/planet/plazas.ts; ミオ / ソラ keep their old keys) */
export const GARDEN_OF: Record<string, string> = { ミオ: 'friend1', ソラ: 'friend2', ハル: 'haru', ミナ: 'mina', ユキ: 'yuki', リク: 'riku' };
const OSHI_NAMES = ['ナギ', 'コハル', 'ツムギ', 'レン', 'アオイ', 'ヒナタ', 'カイ', 'ルカ', 'シオン', 'ミツキ'];
const TREE_NAMES = ['ほたる', 'こむぎ', 'ゆず', 'もも', 'すず', 'まめ', 'くるみ', 'あんず', 'さくら', 'のの', 'ひより', 'つばき'];
/** a name for the n-th oshi-tree butterfly (lab) */
export const flyerName = (i: number) => TREE_NAMES[((i % TREE_NAMES.length) + TREE_NAMES.length) % TREE_NAMES.length];
/** hours ago of each dachi's posts: the last two are past 88 h (they live inside the trees now) */
const DACHI_H = [0.5, 7, 26, 61, 92, 140];

export const SELF_ID = 'me';

function item(p: Omit<ShowItem, 'kind'>): ShowItem {
  return { kind: 'art', ...p };
}

export function jupiterMockPools(ctx: ProviderCtx): ShowPools {
  const now = ctx.now;
  const dachiList = ctx.dachi?.length ? ctx.dachi : LAB_DACHI;
  const dachi: ShowItem[] = [];
  dachiList.forEach((d, i) => {
    const hs = DACHI_H.slice(i % 2, i % 2 + 4 + (i % 3 === 0 ? 1 : 0));
    hs.forEach((h, k) => {
      // the first post is the work the meadow shows for this friend (same picture as its tap card)
      const n = k === 0 ? d.seed : d.seed * 7 + k * 3;
      dachi.push(item({ id: `jd-${d.id}-${k}`, authorId: d.id, authorName: d.name, title: titleOf(n), image: artOf(n), createdAt: now - (h + i * 1.3) * HOUR_MS, source: 'dachi', price: mockPriceOf(n), gardenKey: GARDEN_OF[d.name] }));
    });
  });
  // the viewer's own new posts also fly round My Tree: never shown
  dachi.push(item({ id: 'jd-me-0', authorId: SELF_ID, authorName: 'わたし', title: titleOf(3), image: artOf(3), createdAt: now - 2 * HOUR_MS, source: 'dachi' }));

  const oshi: ShowItem[] = [];
  const cats = ctx.pushed.map((id) => CATEGORIES.find((c) => c.id === id)).filter((c): c is (typeof CATEGORIES)[number] => !!c);
  cats.forEach((c, ci) => {
    for (let k = 0; k < 2; k++) {
      const n = ci * 5 + k * 11 + 2;
      const who = OSHI_NAMES[(ci * 3 + k) % OSHI_NAMES.length];
      oshi.push(item({ id: `jo-${c.id}-${k}`, authorId: `o-${who}`, authorName: who, title: `${titleOf(n)}`, image: artOf(n), createdAt: now - (1 + ci * 4.5 + k * 13) * HOUR_MS, source: 'oshi', price: mockPriceOf(n), category: c.id }));
    }
  });
  if (cats.length) oshi.push(item({ id: 'jo-old', authorId: 'o-old', authorName: OSHI_NAMES[9], title: titleOf(9), image: artOf(9), createdAt: now - 120 * HOUR_MS, source: 'oshi' }));

  const flyers = ctx.treeFlyers ?? [];
  const oshiTree: ShowItem[] = flyers.map((f, i) =>
    item({ id: `jt-${f.id}`, authorId: `t-${f.id}`, authorName: f.name, title: titleOf(f.seed), image: artOf(f.seed), createdAt: now - (0.8 + ((i * 7) % 80)) * HOUR_MS, source: 'oshiTree', category: f.category }),
  );
  return { dachi, oshi, oshiTree };
}

/** the lab's oshi-tree flyers when no meadow is passed in: 3 per pushed tree */
export function labTreeFlyers(pushed: string[]): NonNullable<ProviderCtx['treeFlyers']> {
  const out: NonNullable<ProviderCtx['treeFlyers']> = [];
  pushed.slice(0, 8).forEach((c, i) => {
    for (let k = 0; k < 3; k++) out.push({ id: `${c}-${k}`, name: TREE_NAMES[(i * 3 + k) % TREE_NAMES.length], seed: i * 3 + k + 40, category: c });
  });
  return out;
}

export const jupiterMockProvider: ContentProvider = {
  planet: 'jupiter',
  load: async (ctx) => jupiterMockPools(ctx),
};
