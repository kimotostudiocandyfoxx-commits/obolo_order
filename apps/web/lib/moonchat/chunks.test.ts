import { describe, expect, it } from 'vitest';
import { charTimes, chunkText, scheduleEnd } from './chunks';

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

describe('charTimes', () => {
  it('characters appear in order; a later chunk starts after the earlier ones', () => {
    const c = chunkText('ありがとう。でも、驚いたよ。ほんとにきれいだったから、いっしょに見にいこうよ。ぜったい気に入ると思う！', 20);
    const t = charTimes(c);
    const n = [...c.join('')].length;
    let prev = -1;
    for (let i = 0; i < n; i++) { expect(t(i)).toBeGreaterThanOrEqual(prev); prev = t(i); }
    expect(t(0)).toBe(0);
    expect(t([...c[0]].length)).toBeGreaterThan(t([...c[0]].length - 1));
    expect(scheduleEnd(c)).toBeGreaterThan(t(n - 1));
    expect(charTimes([])(5)).toBe(0);
  });
});
