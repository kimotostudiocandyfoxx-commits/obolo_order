import { describe, expect, it } from 'vitest';
import { INK_PALETTES, inkSet, memberShare, mixHex } from './inkPalette';

describe('home ink palettes (client 2026-12-13: the planet first, the member a little)', () => {
  it('mixes two colours', () => {
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(mixHex('#ff0000', '#0000ff', 0)).toBe('#ff0000');
    expect(mixHex('nope', '#0000ff', 0.5)).toBe('nope');
  });
  it('a member adds one hint, never their colour alone', () => {
    const set = inkSet('moon', '#ff7ab6');
    expect(set).toHaveLength(INK_PALETTES.moon.length + 1);
    expect(set).not.toContain('#ff7ab6');
    expect(memberShare(set, 'moon')).toBeLessThan(0.2);
    expect(inkSet('moon')).toEqual([...INK_PALETTES.moon]);
  });
  it('the Moon is silver, violet and moonlight blue with a touch of gold', () => {
    expect(INK_PALETTES.moon).toEqual(expect.arrayContaining(['#c9b8ff', '#9fb8ff', '#f1d58e']));
    expect(Object.keys(INK_PALETTES)).toHaveLength(9);
  });
});
