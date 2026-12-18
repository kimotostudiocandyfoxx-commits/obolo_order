import { describe, expect, it } from 'vitest';
import { sofaGeometry, triCount } from './sofaModel';

describe('the placeholder sofa', () => {
  it('stays under 3k triangles, one merged painted geometry', () => {
    const g = sofaGeometry(true);
    expect(triCount(g)).toBeLessThanOrEqual(3000);
    expect(g.attributes.color).toBeTruthy();
    expect(triCount(sofaGeometry(false))).toBeLessThan(triCount(g));
  });
});
