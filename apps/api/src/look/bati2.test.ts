import { describe, expect, it } from 'vitest';
import { bati2AcStyle, bati2CardName, bati2Plans, bati2Prompt, bati2PromptAc, bati2Style } from './bati2';

describe('H1 {bati2}: the four forms', () => {
  it('four per season, fixed ids', () => {
    expect(bati2Plans('winter').map((p) => p.id)).toEqual(['winter-1', 'winter-2', 'winter-3', 'winter-4']);
    expect(bati2Plans('summer')).toHaveLength(4);
  });
  it('the prompt names the animal, keeps the reference to style only, and the key colour', () => {
    const p = bati2Prompt('ねこ', 'winter', bati2Plans('winter')[0], 'pure chroma-key green (#00FF00)');
    expect(p).toContain('"ねこ"');
    expect(p).toContain('ONLY for style');
    expect(p).toContain('3 to 4 heads');
    expect(p).toContain('#00FF00');
  });
  it('a card name', () => expect(bati2CardName('ねこ', bati2Plans('summer')[0])).toBe('ひだまりのねこ'));
  it('the style sheets are there', async () => {
    for (const s of ['winter', 'summer'] as const) expect((await bati2Style(s)).data.length).toBeGreaterThan(10_000);
  });
});

describe('client 2026-12-11: {bati2} in the AC world touch (behind BATI_LOOK)', () => {
  it('the same animal, season, form and key colour; the painterly touch; references for style only', () => {
    const p = bati2PromptAc('ねこ', 'summer', bati2Plans('summer')[2], 'pure chroma-key green (#00FF00)');
    expect(p).toContain('"ねこ"');
    expect(p).toContain(bati2Plans('summer')[2].look);
    expect(p).toContain('3 to 4 heads');
    expect(p).toContain('brush strokes');
    expect(p).toContain('ONLY for the painting style');
    expect(p).toContain('#00FF00');
    expect(p).not.toContain('anime-style mascot');
  });
  it('the three AC references are there', async () => {
    const r = await bati2AcStyle();
    expect(r).toHaveLength(3);
    for (const x of r) expect(x.data.length).toBeGreaterThan(10_000);
  });
});

describe('client 2026-12-11 (the voice audit): each AC form carries its own vibe', () => {
  it('the four forms of a season are painted with four different airs', () => {
    for (const s of ['winter', 'summer'] as const) {
      const ps = bati2Plans(s).map((p) => bati2PromptAc('ねこ', s, p, 'green'));
      expect(new Set(ps.map((p) => p.match(/Personality and expression: ([^;]+);/)?.[1])).size).toBe(4);
    }
  });
});
