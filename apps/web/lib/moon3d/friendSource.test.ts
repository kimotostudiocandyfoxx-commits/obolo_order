import { describe, expect, it } from 'vitest';
import { FRIEND_SOURCE_DEFAULT, KIT_MEMBERS, effectiveSource, friendSourceFrom, heroSourceFrom, whoOf } from './friendSource';

describe('friend source switch', () => {
  it('defaults to the Moon kit', () => { expect(FRIEND_SOURCE_DEFAULT).toBe('moonKit'); expect(friendSourceFrom(null)).toBe('moonKit'); expect(friendSourceFrom('x')).toBe('moonKit'); });
  it('parses the query', () => { expect(friendSourceFrom('moon')).toBe('moonKit'); expect(friendSourceFrom('jupiter')).toBe('jupiterKit'); expect(friendSourceFrom('standin')).toBe('standin'); });
  it('the Moon kit is used; it falls back to the Jupiter kit only when it is said to be missing', () => { expect(effectiveSource('moonKit')).toBe('moonKit'); expect(effectiveSource('moonKit', false)).toBe('jupiterKit'); expect(effectiveSource('jupiterKit')).toBe('jupiterKit'); });
  it('a friend always wears the same head, within the member list', () => { for (const id of ['f1', 'f22', 'abc']) { expect(whoOf(id)).toBe(whoOf(id)); expect(whoOf(id)).toBeLessThan(KIT_MEMBERS.length); } });
  it('the hero source defaults to the walking avatar; moonWalk friends are drawn with the Moon kit', () => { expect(heroSourceFrom(null)).toBe('avatar'); expect(heroSourceFrom('avatar')).toBe('avatar'); expect(heroSourceFrom('moon')).toBe('moon'); expect(heroSourceFrom('moonBody')).toBe('moonBody'); expect(heroSourceFrom('x')).toBe('avatar'); });
  it('?friends=moonWalk', () => { expect(friendSourceFrom('moonWalk')).toBe('moonWalk'); expect(effectiveSource('moonWalk')).toBe('moonKit'); });
});
