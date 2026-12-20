import { describe, expect, it } from 'vitest';
import { FRIEND_SOURCE_DEFAULT, KIT_MEMBERS, effectiveSource, friendSourceFrom, whoOf } from './friendSource';

describe('friend source switch', () => {
  it('defaults to the Jupiter kit', () => { expect(FRIEND_SOURCE_DEFAULT).toBe('jupiterKit'); expect(friendSourceFrom(null)).toBe('jupiterKit'); expect(friendSourceFrom('x')).toBe('jupiterKit'); });
  it('parses the query', () => { expect(friendSourceFrom('moon')).toBe('moonKit'); expect(friendSourceFrom('standin')).toBe('standin'); expect(friendSourceFrom('jupiter')).toBe('jupiterKit'); });
  it('the Moon kit falls back to the Jupiter kit until it exists', () => { expect(effectiveSource('moonKit')).toBe('jupiterKit'); expect(effectiveSource('moonKit', true)).toBe('moonKit'); expect(effectiveSource('standin')).toBe('standin'); });
  it('a friend always wears the same head, within the member list', () => { for (const id of ['f1', 'f22', 'abc']) { expect(whoOf(id)).toBe(whoOf(id)); expect(whoOf(id)).toBeLessThan(KIT_MEMBERS.length); } });
});
