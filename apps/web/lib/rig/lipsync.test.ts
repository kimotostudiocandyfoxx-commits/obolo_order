import { describe, expect, it } from 'vitest';
import { morae, mouthAt, track, audioDriver } from './lipsync';

describe('lip sync', () => {
  it('reads kana into vowels, closes for m/b/p, っ and phrase ends', () => {
    const m = morae('ばんごはん、おいしい。');
    expect(m.map((x) => x.v)).toEqual(['a', 'u', 'o', 'a', 'u', 'm', 'o', 'i', 'i', 'i', 'm']);
    expect(m[0].closeFirst).toBe(true);
    expect(morae('きゃっ').map((x) => x.v)).toEqual(['a', 'm']);
    expect(morae('みんなまで')[1].v).toBe('u');
    expect(morae('さんぽ')[1].v).toBe('m');
  });

  it('never goes faster than 8 morae a second and ends closed then at rest', () => {
    const tr = track('ありがとうございますほんとうにうれしいです', 1.0);
    const sounding = tr.keys.filter((k) => !['m', 'rest'].includes(k.v));
    expect(sounding.length / tr.dur).toBeLessThanOrEqual(8.5);
    expect(tr.keys.at(-1)!.v).toBe('rest');
    expect(tr.keys.at(-2)!.v).toBe('m');
  });

  it('starts each shape a little before its sound and blends neighbours', () => {
    const tr = track('あお', 0.5, { seed: 1 });
    expect(tr.keys[0].t).toBe(0);
    const mid = mouthAt(tr, tr.keys[1].t + 0.03);
    expect(mid.a).toBe('a');
    expect(mid.b).toBe('o');
    expect(mid.k).toBeGreaterThan(0);
    expect(mid.k).toBeLessThan(1);
  });

  it('reports phrase starts for nods', () => {
    const tr = track('こんにちは。きょうも、がんばろう！', 2.4);
    expect(tr.phrases.length).toBeGreaterThanOrEqual(3);
  });

  it('audio fallback holds a shape at least 90 ms', () => {
    const d = audioDriver();
    const a = d(0, 0.5, 0.5);
    const b = d(0.05, 0.1, 0.9);
    expect(b.b).toBe(a.b);
    expect(d(0.2, 0.1, 0.9).b).toBe('i');
  });
});
