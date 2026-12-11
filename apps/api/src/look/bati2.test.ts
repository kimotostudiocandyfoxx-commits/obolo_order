import { describe, expect, it } from 'vitest';
import { bati2CardName, bati2Plans, bati2Prompt, bati2Style } from './bati2';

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
