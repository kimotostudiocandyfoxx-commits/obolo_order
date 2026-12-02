import { describe, expect, it } from 'vitest';
import { MAGICS, MAGIC_IDS, magicLearned, magicLearnedCaption, magicLearnedLine, magicOfKind, magicOfSpell, magicsLearned } from './magics';
import { SPELL_BOOK_KINDS } from './spellTools';

describe('magics (M-R387)', () => {
  it('ten magics, one per page, in the book order, each with its own mark and colour', () => {
    expect(MAGICS.map((m) => m.id)).toEqual([...MAGIC_IDS]);
    expect(new Set(MAGICS.map((m) => m.mark)).size).toBe(10);
    expect(new Set(MAGICS.map((m) => m.color)).size).toBe(10);
    expect(MAGICS.map((m) => m.name)).toEqual(['ペルソナ魔法', 'サーチ魔法', 'ボイス魔法', 'アート魔法', 'ソング魔法', 'ムービー魔法', 'ラジオ魔法', 'ブック魔法', 'ゲーム魔法', 'クラフト魔法']);
  });
  it('one per planet, on its day', () => {
    expect(MAGICS.map((m) => [m.planet, m.day])).toEqual([[null, 2], [null, 2], ['saturn', 3], ['jupiter', 4], ['mercury', 5], ['mars', 6], ['venus', 7], ['pluto', 8], ['neptune', 9], ['uranus', 10]]);
  });
  it('learned by the journey day (the day itself once told)', () => {
    expect(magicsLearned(1).length).toBe(0);
    expect(magicsLearned(2).map((m) => m.id)).toEqual(['persona', 'search']);
    expect(magicsLearned(3, false).map((m) => m.id)).toEqual(['persona', 'search']);
    expect(magicsLearned(3).map((m) => m.id)).toEqual(['persona', 'search', 'voice']);
    expect(magicLearned('craft', 10, false)).toBe(false);
    expect(magicLearned('craft', 11, false)).toBe(true);
    expect(magicsLearned(12).length).toBe(10);
    expect(magicsLearned(null).length).toBe(10);
  });
  it('every kind and every kept spell has its magic', () => {
    for (const k of ['look', 'bati', 'lookup', 'image', 'voice', 'art', 'song', 'video', 'radio', 'novel', 'game', 'goods']) expect(magicOfKind(k)).not.toBeNull();
    for (const k of SPELL_BOOK_KINDS) expect(magicOfSpell(k)).not.toBeNull();
    expect(magicOfKind('goods')?.name).toBe('クラフト魔法');
  });
  it('the learning words', () => {
    expect(magicLearnedLine('voice')).toBe('、、、{bati}が、『ボイス魔法』を、覚えた。');
    expect(magicLearnedCaption('art')).toBe('{bati}が『アート魔法』を覚えた');
  });
});
