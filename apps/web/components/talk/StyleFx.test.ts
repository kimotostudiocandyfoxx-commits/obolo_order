import { describe, expect, it } from 'vitest';
import { splitLyric } from './StyleFx';

const lines = (t: string, max: number) => splitLyric(t, max).map(([a, b]) => [...t].slice(a, b).join(''));

describe('splitLyric (client 2026-12-13: the framed words)', () => {
  it('never leaves a mark alone on its own line', () => {
    for (const max of [6, 8, 9, 10, 12]) for (const l of lines('えっ、それ本当に!? すごすぎる!', max)) expect(l.trim()).not.toMatch(/^[、。！!？?…]+$/);
  });
  it('breaks after 「!?」 rather than inside a word', () => {
    expect(lines('えっ、それ本当に!? すごすぎる!', 7)[0]).toBe('えっ、それ本当に!?');
  });
  it('keeps every character, in order', () => {
    const t = 'みんな、今日の新曲きいた？サビがほんとに良くて';
    expect(lines(t, 7).join('')).toBe(t);
  });
});
