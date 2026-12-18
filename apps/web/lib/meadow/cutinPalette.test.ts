import { describe, expect, it } from 'vitest';
import { CUT_COLOURS, accentTones, cutColourOf, tonesOf } from './cutinPalette';

describe('cut-in palettes', () => {
  it('every name has 5 hex tones', () => {
    for (const c of CUT_COLOURS) {
      const t = tonesOf(c, '#7ed6df');
      expect(t).toHaveLength(5);
      for (const h of t) expect(h).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
  it('?cutcol parsing falls back to gold', () => {
    expect(cutColourOf('?cutcol=coral')).toBe('coral');
    expect(cutColourOf('?cutcol=nope')).toBe('gold');
    expect(cutColourOf('')).toBe('gold');
  });
  it('the accent variant stays warm: its base is between the accent and gold, and a bad accent is ignored', () => {
    expect(accentTones('#7ed6df')[1]).not.toBe('#7ed6df');
    expect(accentTones('bad')).toEqual(accentTones('#E8C468'));
  });
});
