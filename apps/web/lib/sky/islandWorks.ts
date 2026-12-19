/**
 * ONE work per island figure (owner 12/19: the art above a head, the card opened on tap and the round / 8 shape must always agree).
 * The island's post (lib/sky/island.ts `posts`, from the planet's shared feed, lib/planet/feeds.ts) is the only source: the idle frame
 * (components/meadow/idleFrames3d.ts), the tap card (MeadowTapCard `workOf`), Showtime at a seat (lib/showtime/source.ts itemsFromPosts)
 * and the Bluena inbox (the post id) all read it; nothing in the sky rolls its own picture or price. Pure, tested (islandWorks.test.ts).
 */
import { isForSale } from '../work/sale';
import type { Post } from './posts';
import { cardPriceOf } from '../meadow/cutinWork';

export type IslandWork = { id: string; src: string; title: string; name: string; /** 8 = for sale, null = a normal work */ price: number | null };
/** the idle frames' atlas: up to `cells` distinct pictures; a friend's cell = its picture's index, + cells when its work is for sale (null = no frame) */
export type IdleWorks = { srcs: string[]; cellOf: (id: number) => number | null };

/** the work a figure carries (by friend id) */
export const islandWorkOf = (posts: ReadonlyMap<number, Post>) => (id: number): IslandWork | null => {
  const p = posts.get(id);
  return p ? { id: p.id, src: p.src, title: p.title, name: p.name, price: p.price ?? null } : null;
};

/** the idle atlas for an island: its pictures (the first `cells` distinct of `srcs`, every post the island can show, shown or waiting);
 *  a figure's cell from its own work, looked up when asked (figures that step in later are covered); a picture that did not fit = no
 *  frame (never a wrong one) */
export function idleWorksOf(srcs: readonly string[], workOf: (id: number) => { src: string; price?: number | null } | null, cells = 12): IdleWorks {
  const atlas = [...new Set(srcs)].slice(0, cells);
  return {
    srcs: atlas,
    cellOf: (id) => {
      const w = workOf(id);
      const k = w ? atlas.indexOf(w.src) : -1;
      return k < 0 ? null : k + (isForSale(w!.price ?? null) ? cells : 0);
    },
  };
}

/**
 * The agreement check (unit test + conformance `sky.samework`): on every island of a planet's sky, for every figure, the idle frame's
 * picture and shape equal the tap card's, and the seat's Showtime item carries the same picture and price. Returns the mismatches
 * (empty = all agree) and how many figures / for-sale works it sampled.
 */
export function sameWorkMismatches(
  islands: readonly { id: string }[],
  build: (islandId: string) => { posts: ReadonlyMap<number, Post>; srcs: readonly string[]; friends: readonly { id: number; who: number }[]; showItems: (ids: number[]) => { image: string; price?: number | null }[] },
): { bad: string[]; figures: number; sale: number } {
  const bad: string[] = [];
  let figures = 0, sale = 0;
  for (const isl of islands) {
    const sc = build(isl.id);
    const card = islandWorkOf(sc.posts);
    const ids = sc.friends.map((f) => f.id);
    const idle = idleWorksOf(sc.srcs, card);
    const shows = sc.showItems(ids);
    ids.forEach((id, i) => {
      const c = card(id), cell = idle.cellOf(id), who = sc.friends[i].who;
      if (!c) return void bad.push(`${isl.id}#${id}: no work`);
      figures++;
      // the card's shape by the card's own rule (components/meadow/cutin/MeadowTapCard.tsx)
      const cardSale = isForSale(cardPriceOf(c, id, who));
      if (cardSale) sale++;
      if (cell == null) return void bad.push(`${isl.id}#${id}: no idle frame`);
      const n = idle.srcs.length ? 12 : 1;
      if (idle.srcs[cell % n] !== c.src) bad.push(`${isl.id}#${id}: idle art ${idle.srcs[cell % n]} != card ${c.src}`);
      if (cell >= n !== cardSale) bad.push(`${isl.id}#${id}: idle ${cell >= n ? '8' : 'round'} != card ${cardSale ? '8' : 'round'}`);
      const s = shows[i];
      if (!s || s.image !== c.src || (s.price ?? null) !== c.price) bad.push(`${isl.id}#${id}: Showtime item differs`);
    });
  }
  return { bad, figures, sale };
}
