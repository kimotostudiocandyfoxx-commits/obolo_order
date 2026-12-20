import { describe, expect, it } from 'vitest';
import { chunkText } from './chunks';

describe('chunkText', () => {
  it('keeps a short line whole', () => expect(chunkText('やったー！')).toEqual(['やったー！']));
  it('packs sentences up to the limit, joined it gives the text back', () => {
    const t = 'きょうね、月の魔法でお花がさいたの。ほんとにきれいだったから、あとでいっしょに見にいこうよ。ぜったい気に入ると思う！';
    const c = chunkText(t, 30);
    expect(c.length).toBeGreaterThan(1);
    c.forEach((x) => expect([...x].length).toBeLessThanOrEqual(30));
    expect(c.join('')).toBe(t);
  });
  it('cuts a run with no stop by length, and handles empty', () => {
    const c = chunkText('あ'.repeat(100), 44);
    expect(c.map((x) => [...x].length)).toEqual([44, 44, 12]);
    expect(chunkText('  ')).toEqual([]);
  });
});
