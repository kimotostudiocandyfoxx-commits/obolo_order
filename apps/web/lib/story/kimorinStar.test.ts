import { describe, expect, it } from 'vitest';
import { DAY6_BEFORE, DAY6_NEW_HOME } from '../onboarding/day6';
import { D6_MIKIE_MARS, D6_MIKIE_MOON, MIKIE_MV_STEP, MIKIE_OSHI_NOTE } from '../onboarding/newHomeScenes';
import { speakerName } from '../onboarding/script';
import { KIMORIN_STAR_FLAG, kimorinName, kimorinStarOf, kimorinStarOfMe } from './kimorinStar';

describe('M-R351: KIMORIN gets his star from MIKIE⭐︎DRILL on day 6', () => {
  it('「KIMORIN」 before the caption, 「KIMORIN⭐︎」 from it (the saved flag, or a later day)', () => {
    expect(kimorinStarOf(3)).toBe(false);
    expect(kimorinStarOf(6)).toBe(false);
    expect(kimorinStarOf(6, { [`d6.${KIMORIN_STAR_FLAG}`]: 'true' })).toBe(true);
    expect(kimorinStarOf(7)).toBe(true);
    expect(kimorinStarOfMe({ journeyDay: 5, story: {} })).toBe(false);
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
    for (const day of [DAY6_BEFORE, DAY6_NEW_HOME]) {
      const go = day.findIndex((s) => s.t === 'action' && s.label === 'ロケットで火星へ');
      const set = day.findIndex((s) => s.t === 'set' && s.key === KIMORIN_STAR_FLAG);
      expect(set).toBeGreaterThan(0);
      expect(set).toBeLessThan(go);
      expect(day.filter((s) => s.t === 'song')).toHaveLength(1);
      expect(day.filter((s) => s.t === 'notice' && s.text === MIKIE_OSHI_NOTE)).toHaveLength(1);
    }
  });
});
