import { describe, expect, it } from 'vitest';
import { DAY6_BEFORE, DAY6_NEW_HOME } from '../onboarding/day6';
import { D6_MIKIE_MARS, D6_MIKIE_MOON, MIKIE_MV_STEP, MIKIE_OSHI_NOTE } from '../onboarding/newHomeScenes';
import { speakerName } from '../onboarding/script';
import { KIMORIN_STAR_FLAG, kimorinName, kimorinStarOf, kimorinStarOfMe } from './kimorinStar';

describe('M-R351: KIMORIN gets his star from MIKIE⭐︎DRILL on day 6', () => {
  it('M-R471: plain 「KIMORIN」 for the whole first trip, 「KIMORIN⭐︎」 once it is over (done or Obolo Order)', () => {
    expect(kimorinStarOf(3)).toBe(false);
    expect(kimorinStarOf(6, { [`d6.${KIMORIN_STAR_FLAG}`]: 'true' })).toBe(false);
    expect(kimorinStarOf(7)).toBe(false);
    expect(kimorinStarOf(11)).toBe(false);
    expect(kimorinStarOf(12)).toBe(true);
    expect(kimorinStarOf(8, {}, true)).toBe(true);
    expect(kimorinStarOfMe({ journeyDay: 9, story: {} })).toBe(false);
    expect(kimorinStarOfMe({ journeyDay: 11, story: {}, orderedAt: '2026-12-10T00:00:00Z' })).toBe(true);
    expect(kimorinStarOfMe(null)).toBe(false);
    expect(kimorinName(false)).toBe('KIMORIN');
    expect(kimorinName(true)).toBe('KIMORIN⭐︎');
    expect(speakerName('KIMORIN', { name: 'x', inviter: '', kimorinStar: false })).toBe('KIMORIN');
    expect(speakerName('KIMORIN', { name: 'x', inviter: '', kimorinStar: true })).toBe('KIMORIN⭐︎');
  });

  it('the caption sets the flag; both versions of day 6 play the Moon scene and, after ヒポキン’s oshi screen, her MV and her oshi screen', () => {
    const cap = D6_MIKIE_MOON.findIndex((s) => s.t === 'caption' && s.text === 'KIMORINが、KIMORIN⭐︎になった');
    expect(D6_MIKIE_MOON[cap + 1]).toEqual({ t: 'set', key: KIMORIN_STAR_FLAG, value: 'true' });
    expect(D6_MIKIE_MARS).toContainEqual(MIKIE_MV_STEP);
    expect(D6_MIKIE_MARS[D6_MIKIE_MARS.length - 1]).toEqual({ t: 'notice', text: MIKIE_OSHI_NOTE });
    // the day of before: the Moon scene before the rocket
    {
      const day = DAY6_BEFORE;
      const go = day.findIndex((s) => s.t === 'action' && s.label === 'ロケットで火星へ');
      const set = day.findIndex((s) => s.t === 'set' && s.key === KIMORIN_STAR_FLAG);
      expect(set).toBeGreaterThan(0);
      expect(set).toBeLessThan(go);
    }
  });

  it('M-R471 (story plan WP3): Mars no longer names him — no MV on the town screens, no star caption or flags on day 6', () => {
    const day = DAY6_NEW_HOME;
    expect(day.some((s) => s.t === 'song')).toBe(false);
    expect(day.some((s) => s.t === 'caption' && s.text === 'KIMORINが、KIMORIN⭐︎になった')).toBe(false);
    expect(day.some((s) => s.t === 'set' && (s.key === KIMORIN_STAR_FLAG || s.key === 'f_d07_kimorin_star'))).toBe(false);
    expect(day.some((s) => s.t === 'say' && s.who === 'MIKIE⭐︎DRILL')).toBe(false);
    expect(day.some((s) => s.t === 'notice' && s.text === MIKIE_OSHI_NOTE)).toBe(false);
  });
});
