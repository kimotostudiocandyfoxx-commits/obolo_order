import { describe, expect, it } from 'vitest';
import { INSIDE_MIN_HIT, INSIDE_OUT, INSIDE_WORDS } from './insideUi';

describe('the way out inside every place (owner 2027-01-02)', () => {
  it('でる stands top left, clear of the notch, at least 44 px each way', () => { expect(INSIDE_WORDS).toEqual({ out: 'でる' }); expect(INSIDE_OUT.left).toBe(12); expect(INSIDE_OUT.top).toContain('safe-area-inset-top'); expect(INSIDE_OUT.height).toBeGreaterThanOrEqual(INSIDE_MIN_HIT); expect(INSIDE_OUT.minWidth).toBeGreaterThanOrEqual(INSIDE_MIN_HIT); });
});
