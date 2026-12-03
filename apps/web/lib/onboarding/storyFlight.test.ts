import { describe, expect, it, vi } from 'vitest';
import { flyStoryFirst } from './storyFlight';

const api = () => ({
  flyBook: vi.fn(async (id: string) => ({ id, flownAt: 'now' })),
  flyGame: vi.fn(async (id: string) => ({ id, flownAt: 'now' })),
  storyFirstGame: vi.fn(async () => ({ game: { id: 'g1' } })) as never,
  jupiterRoots: vi.fn(async () => [{ id: 'r1', kind: 'photo', url: 'https://x/a.png' }]) as never,
  makeGoods: vi.fn(async () => ({ id: 'goods1' })) as never,
  flyGoods: vi.fn(async (id: string) => ({ id, flownAt: 'now' })),
});

describe("days 8–10's first book / game / goods fly for real (client 2026-12-03)", () => {
  it('the book the server wrote flies to Pluto with planet scope', async () => {
    const a = api();
    expect(await flyStoryFirst('m-story-write', { story_title: 'たこ焼きの旅', story_book_id: 'b1' }, a)).toEqual({ story_sent: 'b1' });
    expect(a.flyBook).toHaveBeenCalledWith('b1', true, 'planet');
  });
  it('the game becomes a real game and flies to Neptune', async () => {
    const a = api();
    expect(await flyStoryFirst('m-game-play', { game_title: 'たこのゲーム', game_cards: 'たこ|海' }, a)).toEqual({ game_sent: 'g1' });
    expect(a.flyGame).toHaveBeenCalledWith('g1', true, 'planet');
  });
  it('the goods become a real item and fly to Uranus', async () => {
    const a = api();
    expect(await flyStoryFirst('m-goods', { goods_shape: 'sticker', goods_art_url: 'https://x/a.png' }, a)).toEqual({ goods_sent: 'goods1' });
    expect(a.flyGoods).toHaveBeenCalledWith('goods1', true, 'planet');
  });
  it('nothing made (or a book kept only on the device): nothing flies', async () => {
    const a = api();
    expect(await flyStoryFirst('m-story-write', { story_title: 'x' }, a)).toEqual({});
    expect(await flyStoryFirst('m-game-play', {}, a)).toEqual({});
    expect(await flyStoryFirst('m-goods', { goods_shape: 'sticker' }, a)).toEqual({});
    expect(a.flyBook).not.toHaveBeenCalled();
    expect(a.flyGame).not.toHaveBeenCalled();
    expect(a.flyGoods).not.toHaveBeenCalled();
  });
});
