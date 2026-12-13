import { describe, expect, it } from 'vitest';
import { brushGlyphs, brushPhrases, BRUSH_SCALE } from './brushType';

const SENTENCES = [
  'おはよう、きのうの新曲きいた？',
  '今夜、みんなで火星の上映会いこうよ。月の広場で集合して、そのままムーフォーで飛んでいこう',
  'まかせて、ぜったい届けるから！',
  '「秘密結社」って、ほんとにあるの？',
  'ありがとう。本当にうれしかった',
];

describe('brush phrases (文節)', () => {
  it('give the line back, whole', () => {
    for (const s of SENTENCES) expect(brushPhrases(s).join('')).toBe(s);
  });
  it('never start a phrase with punctuation or a small kana, never end one with an opening bracket', () => {
    for (const s of SENTENCES)
      for (const p of brushPhrases(s)) {
        expect(p).not.toMatch(/^[、。！？」）っゃゅょー]/);
        expect(p).not.toMatch(/[「（]$/);
      }
  });
  it('keep okurigana and particles with their word', () => {
    const p = brushPhrases('月の広場で集合して、そのまま飛んでいこう');
    expect(p.some((x) => x.startsWith('で'))).toBe(false);
    expect(p.some((x) => x.startsWith('して'))).toBe(false);
    expect(p.some((x) => x.startsWith('んで'))).toBe(false);
  });
});

describe('brush glyph sizes (the アニメ order)', () => {
  it('kanji > katakana > hiragana', () => {
    expect(BRUSH_SCALE.han).toBeGreaterThan(BRUSH_SCALE.kata);
    expect(BRUSH_SCALE.kata).toBeGreaterThan(BRUSH_SCALE.hira);
    const g = brushGlyphs('新曲きいたムーフォー');
    expect(g.map((x) => x.text)).toEqual(['新曲', 'きいた', 'ムーフォー']);
    expect(g[0].scale).toBe(BRUSH_SCALE.han);
  });
  it('each run carries its kind (the per-kind ink weight: light on kanji and hiragana loops, more on open katakana)', () => {
    expect(brushGlyphs('魔法だネオン！').map((x) => x.kind)).toEqual(['han', 'hira', 'kata', 'bang']);
  });
});
