import { describe, expect, it } from 'vitest';
import { cockpitGeometry, sofaGeometry, triCount } from './sofaModel';

describe('the placeholder sofa (bean sofa #4)', () => {
  it('stays under 3k triangles, one merged painted geometry', () => {
    const g = sofaGeometry();
    expect(triCount(g)).toBeLessThanOrEqual(3000);
    expect(g.attributes.color).toBeTruthy();
    expect(g.attributes.uv).toBeUndefined();
  });
  it('the seated foreground is light and fits narrow and wide screens', () => {
    for (const a of [390 / 844, 1, 16 / 9]) expect(triCount(cockpitGeometry(a))).toBeLessThanOrEqual(3000);
  });
});

import { POUF_COLS, SOFA_VARIANTS, cockpitVariantGeometry, currentSofaGeometry, poufCockpit, sofaVariantGeometry, sofaVariantOf, poufColOf } from './sofaVariants';
describe('the meadow-style sofa designs (?sofa=a|b|c)', () => {
  it('each stays under 3k triangles (the ink hull doubles the draw, not the budget rule), its seated foreground too', () => {
    for (const v of SOFA_VARIANTS.filter((x) => x !== 'pouf')) {
      expect(triCount(sofaVariantGeometry(v as 'a'))).toBeLessThanOrEqual(3000);
      for (const a of [390 / 844, 820 / 1180, 16 / 9]) expect(triCount(cockpitVariantGeometry(v as 'a', a))).toBeLessThanOrEqual(3000);
    }
  });
  it('?sofa= picks the design, with a default', () => {
    expect(sofaVariantOf('?sofa=b')).toBe('b');
    expect(sofaVariantOf('?sofa=bean')).toBe('bean');
    expect(sofaVariantOf('')).toBe('a');
    expect(sofaVariantOf('?sofa=pouf')).toBe('pouf');
  });
  it('the pouf (default): under 3k triangles with its cushion, five colourways, the seated view light', () => {
    expect(triCount(currentSofaGeometry('pouf'))).toBeLessThanOrEqual(3000);
    expect(Object.keys(POUF_COLS)).toEqual(['a', 'b', 'c', 'd', 'e']);
    for (const c of ['a', 'b', 'c', 'd', 'e'] as const) expect(triCount(poufCockpit(c))).toBeLessThanOrEqual(3000);
    expect(poufColOf('?sofacol=d')).toBe('d');
    expect(poufColOf('?sofacol=z')).toBe('a');
  });
});
