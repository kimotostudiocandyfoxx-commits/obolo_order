import { describe, expect, it } from 'vitest';
import { HOUR, OLD_AFTER_HOURS, ago, freshWorks, isOld, mockMembers, oldWorks } from './works';
import { homeHostCheck } from './worksCheck';

describe('works life: the 88-hour rule', () => {
  const now = 1_800_000_000_000;
  const m = mockMembers(now);
  it('splits works at 88 hours: younger fly outside, older hang inside (newest first)', () => {
    for (const mem of Object.values(m)) {
      expect(freshWorks(mem, now).length + oldWorks(mem, now).length).toBe(mem.works.length);
      for (const w of freshWorks(mem, now)) expect(now - w.createdAt).toBeLessThan(OLD_AFTER_HOURS * HOUR);
      for (const w of oldWorks(mem, now)) expect(isOld(w, now)).toBe(true);
      const o = oldWorks(mem, now);
      for (let i = 1; i < o.length; i++) expect(o[i - 1].createdAt).toBeGreaterThanOrEqual(o[i].createdAt);
    }
    expect(oldWorks(m.me, now).length).toBeGreaterThan(12); // pages in the gallery
    expect(freshWorks(m.me, now).length).toBeGreaterThan(0);
  });
  it('captions the age in plain Japanese', () => {
    expect(ago(now - 5 * HOUR, now)).toBe('5時間前');
    expect(ago(now - 72 * HOUR, now)).toBe('3日前');
    expect(ago(now - 24 * 90 * HOUR, now)).toBe('3か月前');
  });
  it('a visited friend keeps their own ring (public flag) and their fresh works become the butterflies', () => {
    expect(m.friend1.ringPublic).toBe(true);
    expect(m.friend2.ringPublic).toBe(false);
    expect(homeHostCheck(m.friend1, now)).toBeGreaterThan(0);
  });
});
