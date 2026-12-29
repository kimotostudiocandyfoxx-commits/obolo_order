import { describe, expect, it } from 'vitest';
import { fromCore, toCore } from './coreAdapter';
import { memberLookOf } from '@/lib/core/memberLook';
import { avatarSpecKey } from '@/lib/avatar/spec';
import type { ProfileInput } from './flow';

const base: ProfileInput = { displayName: 'a', birth: { year: 1995, month: 5 }, memberColor: 'sky', robeStyle: 'full', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'bold', avatarRobe: 'midnight' };

describe('avatarRobe in the PUT body (migration 0022)', () => {
  it('is sent when the core knows robes and the pattern is not classic', () => {
    expect(toCore(base, true, true)).toMatchObject({ avatarLook: 'bold', avatarRobe: 'midnight' });
    expect('avatarRobe' in toCore({ ...base, avatarRobe: 'classic' }, true, true)).toBe(false); // classic = absent
    expect('avatarRobe' in toCore({ ...base, avatarRobe: undefined }, true, true)).toBe(false);
  });
  it('is never sent to an older core (its strict body would refuse the field)', () => {
    const b = toCore(base, true, false);
    expect('avatarRobe' in b).toBe(false);
    expect(b).toMatchObject({ avatarLook: 'bold' });
    expect('avatarLook' in toCore(base, false, false)).toBe(false);
  });
  it('fromCore: the core\'s value wins, else the device fallback for an animal, never for another avatar kind', () => {
    const d = { complete: true, avatar: { kind: 'animal', id: 'dog' } } as never;
    expect(fromCore(d, null, 'deep').avatarRobe).toBe('deep');
    expect(fromCore({ ...(d as object), avatarRobe: 'ombre' } as never, null, 'deep').avatarRobe).toBe('ombre');
    expect(fromCore({ complete: true, avatar: { kind: 'fullmask', id: 'x' } } as never, null, 'deep').avatarRobe).toBeNull();
  });
});

describe('memberLookOf takes the robe from the profile', () => {
  const p = { memberColor: 'sky', avatar: { kind: 'animal', id: 'dog' }, avatarLook: 'bold', avatarRobe: 'ombre' };
  it('avatarRobe -> spec.robe, and the key changes with it', () => {
    const a = memberLookOf('u1', p, true), b = memberLookOf('u1', { ...p, avatarRobe: null }, true);
    expect(a.tier).toBe('animal3d');
    expect(a.spec).toMatchObject({ animal: 'dog', colour: 'sky', look: 'bold', robe: 'ombre' });
    expect(b.spec?.robe).toBeUndefined();
    expect(a.key).not.toBe(b.key);
    expect(avatarSpecKey(a.spec!)).toContain('|ombre|');
  });
  it('an explicit robePattern (a lab / a caller that already knows) still wins', () => {
    expect(memberLookOf('u1', { ...p, robePattern: 'deep' }, true).spec?.robe).toBe('deep');
  });
});
