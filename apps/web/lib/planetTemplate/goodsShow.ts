import type { HomeWork } from '@obolo/shared';
import type { HomePerson } from './people';

/**
 * Client 2026-12-04 (M-R412): Uranus's ▶ is a goods show — the goods come forward from the shop's shelf one at a time,
 * turning, with their name and maker (and the price when the item carries one), a few seconds each, then the next.
 * A tap stops the show and opens that item.
 */
export const GOODS_SHOW_MS = 3400;

export interface GoodsShowItem {
  person: HomePerson;
  work: HomeWork;
}

/** what the show brings out, in the order the visitors come around: each person's goods, newest first, each once */
export function goodsShowItems(people: readonly HomePerson[]): GoodsShowItem[] {
  const seen = new Set<string>();
  const out: GoodsShowItem[] = [];
  for (const person of people) {
    if (person.rel === 'own') continue;
    for (const work of person.works) {
      if (seen.has(work.id)) continue;
      seen.add(work.id);
      out.push({ person, work });
    }
  }
  return out;
}

/** a goods item's price as words, when the item carries one (none of the cast's do; members' come with the shop) */
export function goodsPriceText(w: HomeWork): string | null {
  const p = (w as HomeWork & { priceJpy?: number | null }).priceJpy;
  return typeof p === 'number' && p > 0 ? `¥${p.toLocaleString('ja-JP')}` : null;
}
