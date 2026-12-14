import { describe, expect, it } from 'vitest';
import { toMorae, vowelOf } from './kana';
import { plan } from './synth';

describe('voice bank kana', () => {
  it('splits yōon, stops, long vowels and punctuation', () => {
    const m = toMorae('きゃっと、ラーメン？');
    expect(m.map((x) => (x.k === 'm' ? x.m : x.k))).toEqual(['きゃ', 'stop', 'と', 'pause', 'ら', 'long', 'め', 'ん', 'pause']);
    expect(m[m.length - 1]).toMatchObject({ k: 'pause', end: 'question' });
  });
  it('gives vowels', () => {
    expect(vowelOf('しょ')).toBe('o');
    expect(vowelOf('ん')).toBe('n');
    expect(vowelOf('ぴゃ')).toBe('a');
  });
  it('stands in for kanji so the rhythm stays', () => {
    const m = toMorae('今日');
    expect(m.filter((x) => x.k === 'm' && x.guess).length).toBe(4);
  });
  it('plans in order, rising at a question, no faster than ~15 morae a second', () => {
    const units = Object.fromEntries(['あ', 'い', 'う', 'え', 'お', 'ほ', 'ん', 'と', 'に'].map((k) => [k, [{ s: 0, d: 0.15, src: 'c' as const }]]));
    const p = plan({ units }, 'ほんとに？', 'clear', 3);
    const ms = p.events.filter((e) => e.unit);
    for (let i = 1; i < ms.length; i++) expect(ms[i].t).toBeGreaterThan(ms[i - 1].t);
    expect(ms[ms.length - 1].rate).toBeGreaterThan(ms[0].rate);
    expect((ms[ms.length - 1].t - ms[0].t) / (ms.length - 1)).toBeGreaterThan(1 / 15);
  });
});
