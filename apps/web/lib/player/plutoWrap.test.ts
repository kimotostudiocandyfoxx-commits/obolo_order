import { describe, expect, it } from 'vitest';
import { WRAP, phraseFitFont, phraseWrap, wrappedAt } from './plutoShow';

/** the lines a page could show: every break chance taken (the worst case for 行頭の読点) */
const pieces = (t: string) => t.split(/[​\n]/).filter(Boolean);

describe('phraseWrap (冥王星の本のページ: 読点が行頭にこない)', () => {
  it('never leaves a comma or a full stop at the start of a piece', () => {
    for (const t of ['KIMORINは、なんでもせいこうするはつめいかです。', 'MIKIEのむすこは、まいにちへんなものをつくっていた。', 'ぼくは、ほんとうに、すごいとおもったよ！']) {
      const w = phraseWrap(t);
      expect(w.replaceAll(WRAP, '')).toBe(t);
      for (const p of pieces(w)) expect(p).not.toMatch(/^[、。！？]/);
    }
  });
  it('keeps a title word whole (だい｜はつめい was seen)', () => {
    const w = phraseWrap('KIMORINのだいはつめい');
    expect(pieces(w)).not.toContain('はつめい');
  });
  it('keeps newlines', () => {
    expect(phraseWrap('いちぎょうめ\nにぎょうめ').split('\n')).toHaveLength(2);
  });
  it('maps the typed count into the wrapped text', () => {
    const t = 'KIMORINは、なんでも';
    const w = phraseWrap(t);
    expect(w.slice(0, wrappedAt(w, 3)).replaceAll(WRAP, '')).toBe('KIM');
    expect(w.slice(0, wrappedAt(w, t.length)).replaceAll(WRAP, '')).toBe(t);
    expect(wrappedAt(w, 0)).toBe(0);
  });
  it('never leaves a one-letter piece (まいに｜ち)', () => {
    for (const p of pieces(phraseWrap('MIKIEのむすこは、まいにちへんなものをつくっていたわ。'))) expect([...p.trim()].length).toBeGreaterThan(1);
  });
  it('sizes the page so the longest phrase fits one line', () => {
    const fs = phraseFitFont('KIMORINは、なんでもせいこうするはつめいかです。', 96);
    // 「KIMORINは、」 is about 6.2 em
    expect(fs * 6.2).toBeLessThanOrEqual(96 + fs);
    expect(phraseFitFont('あ', 96, 10)).toBe(96);
    expect(phraseFitFont('KIMORINKIMORINKIMORINは', 40, 10)).toBe(10);
  });
});
