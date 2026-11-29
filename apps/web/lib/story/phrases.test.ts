import { describe, expect, it } from 'vitest';
import { phraseBreaks } from './phrases';

describe('phrase breaks (client 2026-11-29: bubbles broke inside words)', () => {
  it('breaks only between phrases, never inside a word', () => {
    const t = '天才発明家、KIMORINです。';
    const b = phraseBreaks(t);
    const chars = [...t];
    // no break inside 「発明家」 or 「です」
    const at = (s: string) => chars.join('').indexOf(s);
    expect(b.has(at('発明家') + 0)).toBe(false);
    expect(b.has(at('発明家') + 1)).toBe(false);
    expect(b.has(at('です'))).toBe(false);
    expect(b.has(chars.length - 1)).toBe(true);
  });
  it('counts code points across lines', () => {
    const b = phraseBreaks('宇宙へ。\nようこそ。');
    expect(b.has(3)).toBe(true); // end of the first line
    expect(Math.max(...b)).toBe([...'宇宙へ。\nようこそ。'].length - 1);
  });
});
