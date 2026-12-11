import { describe, expect, it } from 'vitest';
import { SWITCH_ORDER } from '@/lib/planetTemplate/layout';
import { planetAfterSwipe } from './TopBar';

describe('client 2026-12-11: no top bar — the side edges move between planets', () => {
  it('right edge → the next planet, left edge → the one before, round the ends', () => {
    const [a, b] = SWITCH_ORDER;
    const last = SWITCH_ORDER[SWITCH_ORDER.length - 1];
    expect(planetAfterSwipe(a, 'right')).toBe(b);
    expect(planetAfterSwipe(b, 'left')).toBe(a);
    expect(planetAfterSwipe(a, 'left')).toBe(last);
    expect(planetAfterSwipe(last, 'right')).toBe(a);
  });
});
