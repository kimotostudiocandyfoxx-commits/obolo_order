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
