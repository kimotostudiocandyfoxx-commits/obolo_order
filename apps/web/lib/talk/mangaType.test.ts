import { describe, expect, it } from 'vitest';
import { mangaRuns, moodShape } from './mangaType';

describe('manga typography (client 2026-12-08)', () => {
  it('kanji big, hiragana small, ！ big and tilted', () => {
    const r = mangaRuns('今日はね！', 'manga');
    expect(r.map((x) => x.text)).toEqual(['今日', 'はね', '！']);
    expect(r[0].scale).toBeGreaterThan(1.2);
    expect(r[1].scale).toBeLessThan(1);
    expect(r[2].tilt).toBeTruthy();
  });
  it('ふつう is gentler, and never below a readable size', () => {
    const strong = mangaRuns('最高だね', 'manga');
    const mild = mangaRuns('最高だね', 'mild');
    expect(mild[0].scale).toBeLessThan(strong[0].scale);
    for (const r of [...strong, ...mild]) expect(r.scale).toBeGreaterThanOrEqual(0.86);
  });
  it('words move by what they mean, two at most', () => {
    const r = mangaRuns('やった！すごい！大好き！最高！', 'manga');
    expect(r.filter((x) => x.fx).map((x) => x.fx)).toContain('bounce');
    expect(new Set(r.filter((x) => x.fx).map((x) => x.text)).size).toBeLessThanOrEqual(2);
    expect(mangaRuns('ゆるさん', 'manga').some((x) => x.fx === 'shake')).toBe(true);
    // ふつう: only the strongest words move
    expect(mangaRuns('ありがとう', 'mild').some((x) => x.fx)).toBe(false);
  });
  it('the shape by the mood', () => {
    expect(moodShape('awkward', 'mild')).toBe('wobble');
    expect(moodShape('moved', 'manga')).toBe('soft');
    expect(moodShape('surprise', 'manga')).toBe('burst');
    expect(moodShape('surprise', 'mild')).toBeNull();
  });
});
