import { describe, expect, it } from 'vitest';
import { joinFlags } from './joinFlags';

describe('M-R274: becoming Obolo Order early (gone with SYS-S002, M-R433: only the flags of those who did stay)', () => {
  it('the Eclipse day still knows who paid early (from the settings; an old day-3 choice too)', () => {
    expect(joinFlags({ 'sys.f_join_early_now': 'early' })).toMatchObject({ f_join_early: 'true' });
    expect(joinFlags({ 'd3.f_join_early_now': 'early' })).toMatchObject({ f_join_early: 'true' });
    expect(joinFlags({})).toEqual({});
    // M-R416: KIMORIN no longer walks out of SYS-S002, so an old walk-out answer brings no 「母に言いましたが」 line
    expect(joinFlags({ 'sys.f_ej_first_now': 'true' })).toEqual({});
  });
});
