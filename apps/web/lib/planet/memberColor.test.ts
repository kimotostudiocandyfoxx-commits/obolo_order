import { describe, expect, it } from 'vitest';
import { MEMBER_COLORS, MEMBER_COLOR_IDS, hexToHsl, hslToHex, memberColorFromSearch, memberColorOf, treeTintOf, TREE_GREEN } from './memberColor';

describe('member colour (owner 12/19)', () => {
  it('has the 8 soft colours', () => {
    expect(MEMBER_COLOR_IDS.map((id) => MEMBER_COLORS[id].nameJa)).toEqual(['さくら', 'コーラル', 'たまご', 'わかば', 'ミント', 'そら', 'ふじ', 'すな']);
  });
  it('assigns a stable default from the user id', () => {
    expect(memberColorOf('mio')).toBe(memberColorOf('mio'));
    const seen = new Set(Array.from({ length: 200 }, (_, i) => memberColorOf(`u${i}`)));
    expect(seen.size).toBe(8);
  });
  it('reads the lab override', () => {
    expect(memberColorFromSearch('?mcolor=sora')).toBe('sora');
    expect(memberColorFromSearch('?mcolor=red')).toBeNull();
  });
  it('tints the tree at the painted green brightness, わかば = the green itself', () => {
    expect(treeTintOf('wakaba')).toBe(TREE_GREEN);
    const luma = (h: string) => { const n = parseInt(h.slice(1), 16); return 0.3 * ((n >> 16) & 255) / 255 + 0.55 * ((n >> 8) & 255) / 255 + 0.15 * (n & 255) / 255; };
    for (const id of MEMBER_COLOR_IDS) expect(Math.abs(luma(treeTintOf(id)) - luma(TREE_GREEN))).toBeLessThan(0.16);
    expect(hslToHex(hexToHsl('#8FB8E8')).toLowerCase()).toBe('#8fb8e8');
  });
});
