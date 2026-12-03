import { describe, expect, it } from 'vitest';
import { subtitlePages, SUB_PAGE_CHARS } from './Subtitle';

describe('subtitle pages (client 2026-12-03: a line longer than two lines goes on with a tap)', () => {
  it('keeps a short line whole', () => {
    expect(subtitlePages('土星へ、ようこそ。')).toEqual(['土星へ、ようこそ。']);
  });
  it('cuts a long line after a sentence end, then a comma, every page fitting', () => {
    const line = 'なるほど、なんとなく分かってきました。それでは、私もコロリンを作ってみたいです。どうやったら、作れますか？';
    const pages = subtitlePages(line);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[0]).toBe('なるほど、なんとなく分かってきました。');
    expect(pages.join('')).toBe(line);
    for (const p of pages) expect([...p].length).toBeLessThanOrEqual(SUB_PAGE_CHARS + 4);
  });
  it('cuts at the limit when there is no mark to cut at', () => {
    const line = 'あ'.repeat(70);
    const pages = subtitlePages(line);
    expect(pages.join('')).toBe(line);
    expect(pages.every((p) => [...p].length <= SUB_PAGE_CHARS + 4)).toBe(true);
  });
});
