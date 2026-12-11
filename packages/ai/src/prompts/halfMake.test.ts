import { describe, expect, it } from 'vitest';
import { halfArtPrompt, halfMangaFallback, readHalfManga } from './halfMake';

describe('半月編 H2 prompts', () => {
  it('the art names the place and the angle, and never asks for words', () => {
    const p = halfArtPrompt('夜の遊園地', 'low', true);
    expect(p).toContain('夜の遊園地');
    expect(p).toMatch(/low-angle/);
    expect(p).toMatch(/reference image 2/);
    expect(p).toMatch(/No text/);
  });
  it('reads the manga plan safely, and falls back to the member’s words', () => {
    const plan = readHalfManga('{"pages":[{"scene":"two friends at a gate","caption":"はじまり","bubbles":[{"who":"me","text":"いくよ！"},{"who":"x","text":"うん"}],"sfx":"ドン"}]}', 4);
    expect(plan).toEqual([{ scene: 'two friends at a gate', caption: 'はじまり', bubbles: [{ who: 'me', text: 'いくよ！' }, { who: 'other', text: 'うん' }], sfx: 'ドン' }]);
    expect(readHalfManga('not json', 4)).toBeNull();
    expect(halfMangaFallback('after', '海に行った', 3)).toHaveLength(3);
  });
});
