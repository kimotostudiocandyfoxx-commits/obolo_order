import { describe, expect, it } from 'vitest';
import { continueSeed, foodSeed, seedCards, unsure } from './bookSeed';
import { firstCards } from './storyFirst';

describe('day 8 picture book seed (M-R405 「A＋B」)', () => {
  it('A: the food and how it was become the seed and the cards', () => {
    const r = foodSeed('たこ焼き', 'お祭りで、おばあちゃんと熱々を食べた');
    expect(r.story_seed).toContain('食べ物：たこ焼き');
    expect(r.story_seed).toContain('そのとき：お祭りで、おばあちゃんと熱々を食べた');
    const cards = r.story_cards.split('|');
    expect(cards[0]).toBe('たこ焼き');
    expect(cards).toContain('食べ物のお話');
    expect(firstCards(cards).length).toBeGreaterThan(0);
  });

  it('「わかんない」 (or nothing) still makes a gentle food story', () => {
    expect(unsure('わかんない')).toBe(true);
    expect(unsure(' わかんない！ ')).toBe(true);
    expect(unsure('')).toBe(true);
    expect(unsure('カレー')).toBe(false);
    const r = foodSeed('わかんない', 'わからない');
    expect(r.story_seed).toContain('おにぎり');
    expect(r.story_cards.split('|').length).toBeGreaterThan(2);
    // one answer known is enough
    expect(foodSeed('ピーマン', 'わかんない').story_seed).toBe('食べ物：ピーマン。この話から、やさしくて楽しい、短い絵本に。');
  });

  it('B: any earlier work is the seed of its next story, its link kept', () => {
    const r = continueSeed({ key: 'm:abc', kind: 'song', title: '', text: '' }, '曲');
    expect(r.story_seed).toContain('『曲』');
    expect(r.story_from_work).toBe('m:abc');
    const k = continueSeed({ key: 's:1', kind: 'kororin', title: '', text: '月でダンスした' }, 'つぶやき');
    expect(k.story_seed).toContain('月でダンスした');
    expect(k.story_cards.split('|')).toContain('つづきのお話');
  });

  it('the seed stays within the server limit; cards are short and unique', () => {
    expect(foodSeed('あ'.repeat(300), 'い'.repeat(300)).story_seed.length).toBeLessThanOrEqual(400);
    const c = seedCards('ラーメン、ラーメン、とても熱くておいしかった長い長い長い一日の思い出', ['短い絵本']);
    expect(new Set(c).size).toBe(c.length);
    expect(c.every((x) => x.length <= 16)).toBe(true);
  });
});
