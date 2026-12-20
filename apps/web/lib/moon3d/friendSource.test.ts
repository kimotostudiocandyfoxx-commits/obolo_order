import { describe, expect, it } from 'vitest';
import { FACE_BOXES } from '@/lib/moonchat/faceBoxes';
import { FRIEND_SOURCE_DEFAULT, KIT_CHIBI, KIT_MEMBERS, effectiveSource, friendSourceFrom, heroSourceFrom, whoOf } from './friendSource';

describe('friend source switch', () => {
  it('defaults to the walking Moon friend', () => { expect(FRIEND_SOURCE_DEFAULT).toBe('moonWalk'); expect(friendSourceFrom(null)).toBe('moonWalk'); expect(friendSourceFrom('x')).toBe('moonWalk'); });
  it('parses the query', () => { expect(friendSourceFrom('moon')).toBe('moonKit'); expect(friendSourceFrom('jupiter')).toBe('jupiterKit'); expect(friendSourceFrom('standin')).toBe('standin'); });
  it('the Moon kit is used; it falls back to the Jupiter kit only when it is said to be missing', () => { expect(effectiveSource('moonKit')).toBe('moonKit'); expect(effectiveSource('moonKit', false)).toBe('jupiterKit'); expect(effectiveSource('jupiterKit')).toBe('jupiterKit'); });
  it('a friend always wears the same head, within the member list', () => { for (const id of ['f1', 'f22', 'abc']) { expect(whoOf(id)).toBe(whoOf(id)); expect(whoOf(id)).toBeLessThan(KIT_MEMBERS.length); } });
  it('the hero source defaults to the walking avatar; moonWalk friends are drawn with the Moon kit', () => { expect(heroSourceFrom(null)).toBe('moonBody'); expect(heroSourceFrom('avatar')).toBe('avatar'); expect(heroSourceFrom('moon')).toBe('moon'); expect(heroSourceFrom('moonBody')).toBe('moonBody'); expect(heroSourceFrom('x')).toBe('moonBody'); });
  it('?friends=moonWalk', () => { expect(friendSourceFrom('moonWalk')).toBe('moonWalk'); expect(effectiveSource('moonWalk')).toBe('moonWalk'); });
  it('every kit head has its own flat chibi that exists in the chat set (one friend = one face)', () => {
    const ids = KIT_MEMBERS.map((m) => KIT_CHIBI[m]);
    expect(new Set(ids).size).toBe(KIT_MEMBERS.length);
    for (const c of ids) expect(Object.keys(FACE_BOXES)).toContain(c);
  });
});
