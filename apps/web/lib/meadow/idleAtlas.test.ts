import { describe, expect, it } from 'vitest';
import { atlasRowGL, atlasRowTop } from '@/components/meadow/idleFrames3d';

// The idle atlas canvas is drawn from the top (row 0 = cells 0-3: the first normal works) and uploaded flipY, so GL's v = 0 is the canvas BOTTOM:
// the shader must read row (ROWS - 1 - rowFromTop). Rows 0-2 hold the 12 normal works, rows 3-5 the 12 for-sale teasers.
describe('idle atlas rows (R132: friends showed another cell)', () => {
  it('flips the row for the flipY texture', () => {
    expect(atlasRowTop(0)).toBe(0);
    expect(atlasRowGL(0)).toBe(5); // the top canvas row is the LAST row in GL
    expect(atlasRowGL(1)).toBe(5);
    expect(atlasRowGL(4)).toBe(4);
    expect(atlasRowGL(11)).toBe(3);
    expect(atlasRowGL(12)).toBe(2); // the first for-sale cell sits in the 4th canvas row
    expect(atlasRowGL(23)).toBe(0);
  });
  it('is a bijection over the 24 cells', () => {
    const seen = new Set<number>();
    for (let c = 0; c < 24; c++) seen.add(atlasRowGL(c) * 4 + (c % 4));
    expect(seen.size).toBe(24);
  });
});
