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

import { SOFA_VARIANTS, cockpitVariantGeometry, sofaVariantGeometry, sofaVariantOf } from './sofaVariants';
describe('the meadow-style sofa designs (?sofa=a|b|c)', () => {
  it('each stays under 3k triangles (the ink hull doubles the draw, not the budget rule), its seated foreground too', () => {
    for (const v of SOFA_VARIANTS) {
      expect(triCount(sofaVariantGeometry(v as 'a'))).toBeLessThanOrEqual(3000);
      for (const a of [390 / 844, 820 / 1180, 16 / 9]) expect(triCount(cockpitVariantGeometry(v as 'a', a))).toBeLessThanOrEqual(3000);
    }
  });
  it('?sofa= picks the design, with a default', () => {
    expect(sofaVariantOf('?sofa=b')).toBe('b');
    expect(sofaVariantOf('?sofa=bean')).toBe('bean');
    expect(['a', 'b', 'c']).toContain(sofaVariantOf(''));
  });
});
