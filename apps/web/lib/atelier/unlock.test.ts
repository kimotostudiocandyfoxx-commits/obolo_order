import { JOURNEY_DONE, JOURNEY_PAYMENT } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { MAKE_TOLD } from '@/lib/onboarding/workshop';
import { kindToldToday } from './told';
import { daysUntil, isOpen, lockLine, openKinds, openLessons } from './unlock';

describe('atelier unlock by journey day (M-R210)', () => {
  it('day 2 opens the look, the dress-up, lookups and pictures; then one kind a day', () => {
    expect(openKinds(1)).toEqual([]);
    expect(openKinds(2)).toEqual(['look', 'bati', 'lookup', 'image']);
    expect(openKinds(3)).toContain('voice');
    expect(openKinds(4)).toContain('art');
    expect(openKinds(5)).toContain('song');
    expect(openKinds(6)).toContain('video');
    expect(openKinds(6)).not.toContain('radio');
    expect(openKinds(7)).toHaveLength(9);
    // M-R341: the outer planets' kinds open with their days — 8 本 (Pluto) · 9 ゲーム (Neptune) · 10 グッズ (Uranus)
    expect(openKinds(8).slice(-1)).toEqual(['novel']);
    expect(openKinds(9).slice(-2)).toEqual(['novel', 'game']);
    expect(openKinds(10).slice(-3)).toEqual(['novel', 'game', 'goods']);
    expect(openKinds(JOURNEY_PAYMENT)).toHaveLength(12);
  });
  it('opens everything after the journey', () => {
    expect(openKinds(JOURNEY_DONE)).toHaveLength(12);
    expect(openKinds(JOURNEY_DONE).slice(-3)).toEqual(['novel', 'game', 'goods']);
    expect(isOpen('goods', 7)).toBe(false);
    expect(isOpen('goods', 9)).toBe(false);
    expect(isOpen('game', 8)).toBe(false);
    expect(isOpen('game', JOURNEY_PAYMENT)).toBe(true);
    expect(daysUntil('novel', 7)).toBe(1);
    expect(daysUntil('goods', 7)).toBe(3);
    expect(isOpen('radio', JOURNEY_DONE)).toBe(true);
  });
  it('says how many days are left', () => {
    expect(daysUntil('radio', 3)).toBe(4);
    expect(lockLine('song', 3)).toBe('曲は、5日目から作れるようになるよ。');
    expect(lockLine('art', 2)).toBe('絵は、4日目から作れるようになるよ。');
    expect(lockLine('novel', 2)).toBe('本は、8日目から作れるようになるよ。');
    expect(lockLine('game', 2)).toBe('ゲームは、9日目から作れるようになるよ。');
    expect(lockLine('goods', 2)).toBe('グッズは、10日目から作れるようになるよ。');
    expect(lockLine('art', 2, 'kansai')).toBe('絵は、4日目から作れるようになるで。');
  });
  it('teaches each new thing once on the journey', () => {
    expect(openLessons(2)).toEqual(['basics']);
    expect(openLessons(4)).toEqual(['basics', 'voice', 'art']);
    expect(openLessons(JOURNEY_DONE)).toEqual([]);
  });
});

describe('SYS-S001 ⑥ (M-R349): the day’s new kind opens at OBOLON’s line in the Moon workshop', () => {
  it('today’s kind waits until told; the kinds of the days before stay open', () => {
    expect(isOpen('voice', 3, false)).toBe(false);
    expect(isOpen('voice', 3, true)).toBe(true);
    expect(isOpen('voice', 4, false)).toBe(true);
    expect(isOpen('art', 4, false)).toBe(false);
    expect(openKinds(4, false)).toContain('voice');
    expect(openKinds(4, false)).not.toContain('art');
    expect(daysUntil('art', 4, false)).toBe(1);
    expect(daysUntil('art', 4, true)).toBe(0);
    expect(daysUntil('song', 4, false)).toBe(1);
    expect(openLessons(4, false)).not.toContain('art');
    expect(openLessons(4, true)).toContain('art');
    expect(isOpen('goods', JOURNEY_DONE, false)).toBe(true);
  });
  it('told: the day’s saved progress (MAKE_TOLD), or the day already finished; outside days 3–10 always', () => {
    const me = (journeyDay: number, journeyCompletedAt: string | null = null) => ({ id: 'u', journeyDay, journeyCompletedAt });
    const saved = (v?: string) => () => (v ? { answers: { [MAKE_TOLD]: v } } : null);
    expect(kindToldToday(me(3), saved())).toBe(false);
    expect(kindToldToday(me(3), saved('true'))).toBe(true);
    expect(kindToldToday(me(10), saved())).toBe(false);
    expect(kindToldToday(me(5, '2026-11-29T00:00:00Z'), saved())).toBe(true);
    expect(kindToldToday(me(2), saved())).toBe(true);
    expect(kindToldToday(me(11), saved())).toBe(true);
    expect(kindToldToday(null)).toBe(true);
  });
});
