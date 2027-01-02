import { describe, expect, it } from 'vitest';
import { INSIDE_LIST, INSIDE_MAIN, INSIDE_MIN_HIT, INSIDE_OUT, INSIDE_WORDS } from './insideUi';

describe('common controls inside every place (owner 2027-01-02)', () => {
  it('でる top left and いちらん top right mirror each other', () => { expect(INSIDE_WORDS).toEqual({ out: 'でる', list: 'いちらん' }); expect(INSIDE_OUT.left).toBe(INSIDE_LIST.right); const { left: _l, ...a } = INSIDE_OUT, { right: _r, ...b } = INSIDE_LIST; expect(a).toEqual(b); expect(INSIDE_OUT.top).toContain('safe-area-inset-top'); });
  it('every button is at least 44 px each way', () => { for (const s of [INSIDE_OUT, INSIDE_LIST, INSIDE_MAIN]) { expect(s.height).toBeGreaterThanOrEqual(INSIDE_MIN_HIT); expect(s.minWidth).toBeGreaterThanOrEqual(INSIDE_MIN_HIT); } });
});
