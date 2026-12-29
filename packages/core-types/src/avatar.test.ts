import { describe, expect, it } from 'vitest';
import { AVATAR_LOOK_IDS, MEMBER_COLOR_IDS } from './index';
import { AVATAR_SPEC_ANIMAL_IDS, AvatarSpec, avatarSpecKey, avatarSpecOf } from './avatar';
import { ANIMAL_IDS } from './profile';

describe('AvatarSpec', () => {
  it('every spec animal is also a core avatar animal id', () => { for (const a of AVATAR_SPEC_ANIMAL_IDS) expect((ANIMAL_IDS as readonly string[]).includes(a)).toBe(true); });
  it('8 animals x 8 colours x 3 looks all parse and have distinct keys', () => {
    const keys = new Set<string>();
    for (const animal of AVATAR_SPEC_ANIMAL_IDS) for (const colour of MEMBER_COLOR_IDS) for (const look of AVATAR_LOOK_IDS) {
      const s = avatarSpecOf({ animal, colour, look })!; expect(AvatarSpec.safeParse(s).success).toBe(true); keys.add(avatarSpecKey(s));
    }
    expect(keys.size).toBe(8 * 8 * 3);
  });
  it('defaults: unknown look = normal, bad robe dropped, unknown animal / colour = null, fox is not choosable', () => {
    expect(avatarSpecOf({ animal: 'cat', colour: 'sky', look: 'weird', robe: 'BAD ID' })).toEqual({ v: 1, kind: 'animal', animal: 'cat', colour: 'sky', look: 'normal' });
    expect(avatarSpecOf({ animal: 'fox', colour: 'sky' })).toBeNull(); expect(avatarSpecOf({ animal: 'cat', colour: 'red' })).toBeNull();
  });
  it('key is stable and covers robe and kazari (so a later kazari never serves a stale picture)', () => {
    const base = avatarSpecOf({ animal: 'dog', colour: 'mint', look: 'soft' })!;
    expect(avatarSpecKey(base)).toBe('v1|dog|mint|soft|-|-');
    expect(avatarSpecKey({ ...base, robe: 'ombre' })).toBe('v1|dog|mint|soft|ombre|-');
    expect(avatarSpecKey({ ...base, kazari: { item: 'bob', colour: 'brown' } })).toBe('v1|dog|mint|soft|-|bob.brown');
    expect(avatarSpecKey({ ...base, kazari: null })).toBe(avatarSpecKey(base));
  });
  it('strict: kazari is optional, extra fields are refused', () => {
    const b = avatarSpecOf({ animal: 'dog', colour: 'mint' })!;
    expect(AvatarSpec.safeParse({ ...b, kazari: null }).success).toBe(true); expect(AvatarSpec.safeParse({ ...b, x: 1 }).success).toBe(false);
  });
});
