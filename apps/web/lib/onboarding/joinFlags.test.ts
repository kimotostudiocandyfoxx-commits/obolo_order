import { describe, expect, it } from 'vitest';
import { canJoinEarly, joinFlags } from './joinFlags';

describe('M-R274: becoming Obolo Order early', () => {
  const me = (journeyDay: number, done: boolean, orderedAt: string | null = null) => ({ journeyDay, journeyCompletedAt: done ? '2026-11-24T00:00:00Z' : null, orderedAt });
  it('the settings offer it from the end of day 6 (M-R354: Mars night, OBOLON’s talk) to the day before the Eclipse (10 since M-R341), never to a member', () => {
    expect(canJoinEarly(me(3, true))).toBe(false);
    expect(canJoinEarly(me(4, true))).toBe(false);
    expect(canJoinEarly(me(6, false))).toBe(false);
    expect(canJoinEarly(me(6, true))).toBe(true);
    expect(canJoinEarly(me(7, true))).toBe(true);
    expect(canJoinEarly(me(8, false))).toBe(true);
    expect(canJoinEarly(me(10, true))).toBe(true);
    expect(canJoinEarly(me(11, false))).toBe(false);
    expect(canJoinEarly(me(12, false))).toBe(false);
    expect(canJoinEarly(me(7, false, '2026-11-20T00:00:00Z'))).toBe(false);
  });
  it('the Eclipse day still knows who paid early (from the settings; an old day-3 choice too)', () => {
    expect(joinFlags({ 'sys.f_join_early_now': 'early' })).toMatchObject({ f_join_early: 'true' });
    expect(joinFlags({ 'd3.f_join_early_now': 'early' })).toMatchObject({ f_join_early: 'true' });
    expect(joinFlags({})).toEqual({});
    // M-R416: KIMORIN no longer walks out of SYS-S002, so an old walk-out answer brings no 「母に言いましたが」 line
    expect(joinFlags({ 'sys.f_ej_first_now': 'true' })).toEqual({});
  });
});
