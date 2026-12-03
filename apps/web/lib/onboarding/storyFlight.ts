import type { WorkScope } from '@obolo/shared';
import { firstCards, publishStoryBook, publishStoryGame, type StoryFlyApi } from './storyFirst';
import { publishStoryGoods, type StoryGoodsApi } from './storyGoods';

/**
 * Client 2026-12-03 (「ブック、ゲーム、グッズの1つ目は本当に飛びません…作ってほしい」): days 8–10's first book, game and
 * goods (made on the after-joining screens, { t: 'l2', fly: 'planet' }) fly to their planet for real, as days 4–7's
 * first works do — from what the screen handed back in its answers:
 *   m-story-write  story_title + story_book_id (the real book the server wrote, POST /moon/story-first/book) → flyBook
 *   m-game-play    game_title + game_cards → the real game (POST /moon/story-first/game) → flyGame
 *   m-goods        goods_shape + goods_art_url → the real goods item (POST /moon/goods) → flyGoods
 * Returns the answers to keep (the id it became, `<kind>_sent`), or {} when nothing was made / it could not fly.
 */
export type FlyWhat = 'm-story-write' | 'm-game-play' | 'm-goods';
export const FLY_WHATS: readonly string[] = ['m-story-write', 'm-game-play', 'm-goods'];

export async function flyStoryFirst(what: FlyWhat, a: Record<string, string>, api: StoryFlyApi & StoryGoodsApi, scope: WorkScope = 'planet'): Promise<Record<string, string>> {
  if (what === 'm-story-write') {
    if (!a.story_title || !a.story_book_id) return {};
    const r = await publishStoryBook(api, a.story_book_id, scope);
    return r.at === 'planet' ? { story_sent: r.id } : {};
  }
  if (what === 'm-game-play') {
    const cards = firstCards((a.game_cards ?? '').split('|'));
    if (!a.game_title || !cards.length) return {};
    const r = await publishStoryGame(api, { title: a.game_title, cards }, a.game_sent || null, scope);
    return r.at === 'planet' ? { game_sent: r.id } : {};
  }
  if (!a.goods_shape || !a.goods_art_url) return {};
  const r = await publishStoryGoods(api, a.goods_shape, a.goods_art_url, a.goods_sent || null, scope);
  return r.at === 'shop' ? { goods_sent: r.id } : {};
}
