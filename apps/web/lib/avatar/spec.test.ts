import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { ROBE_IDS } from '@/lib/profile/robePattern';
import { LOOK_IDS } from '@/lib/profile/looksOverlay';
import { avatarSpecKey, avatarSpecOf } from './spec';
// the core's copy (pure TS + zod, no build needed: pulled from source)
import { AVATAR_SPEC_ANIMAL_IDS, AvatarSpec as CoreSpec, avatarSpecKey as coreKey, avatarSpecOf as coreOf } from '../../../../packages/core-types/src/avatar';

describe('web AvatarSpec == core-types AvatarSpec (pin)', () => {
  it('same animal / colour / look ids', () => { expect([...AVATAR_SPEC_ANIMAL_IDS].sort()).toEqual([...PROFILE_ANIMAL_IDS].sort()); expect(LOOK_IDS.length).toBe(3); });
  it('8 x 8 x 3 (+ robe, + kazari): web spec == core spec, web key == core key, core accepts it', () => {
    let n = 0;
    for (const animal of PROFILE_ANIMAL_IDS) for (const colour of MEMBER_COLOR_IDS) for (const look of LOOK_IDS) for (const extra of [{}, { robe: 'ombre' }, { kazari: { item: 'bob', colour: 'brown' } }]) {
      const w = avatarSpecOf({ animal, colour, look, ...extra })!, c = coreOf({ animal, colour, look, ...extra })!;
      expect(w).toEqual(c); expect(avatarSpecKey(w)).toBe(coreKey(c)); expect(CoreSpec.safeParse(w).success).toBe(true); n++;
    }
    expect(n).toBe(8 * 8 * 3 * 3);
  });
  it('loose input: unknown look = normal, bad robe dropped, unknown animal / colour / fox = null', () => {
    expect(avatarSpecOf({ animal: 'cat', colour: 'sky', look: 'weird', robe: 'BAD ID' })).toEqual({ v: 1, kind: 'animal', animal: 'cat', colour: 'sky', look: 'normal' });
    expect(avatarSpecOf({ animal: 'fox', colour: 'sky' })).toBeNull(); expect(avatarSpecOf({ animal: 'cat', colour: 'red' })).toBeNull(); expect(avatarSpecOf({})).toBeNull();
  });
  it('key covers robe and kazari', () => {
    const b = avatarSpecOf({ animal: 'dog', colour: 'mint', look: 'soft' })!;
    expect(avatarSpecKey(b)).toBe('v1|dog|mint|soft|-|-'); expect(avatarSpecKey({ ...b, robe: 'ombre' })).not.toBe(avatarSpecKey(b)); expect(avatarSpecKey({ ...b, kazari: { item: 'bob', colour: 'x' } })).not.toBe(avatarSpecKey(b));
  });
  it('every robe pattern id of the fitting room is accepted by both copies (the five ids are the migration 0022 CHECK list)', () => {
    expect([...ROBE_IDS]).toEqual(['classic', 'whitish', 'ombre', 'deep', 'midnight']);
    for (const robe of ROBE_IDS) { const a = avatarSpecOf({ animal: 'wolf', colour: 'ruri', look: 'bold', robe })!, c = coreOf({ animal: 'wolf', colour: 'ruri', look: 'bold', robe })!; expect(a.robe).toBe(robe); expect(CoreSpec.parse(c)).toEqual(c); expect(avatarSpecKey(a)).toBe(coreKey(c)); }
  });
});
