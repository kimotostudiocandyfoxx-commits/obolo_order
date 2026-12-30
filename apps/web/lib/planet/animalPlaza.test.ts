import { describe, expect, it } from 'vitest';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { ANIMAL_PLAZA_DEFAULT, animalPlazaFormOf, animalPlazaOn, clearPlazaSpecs, mockFriendSpec, plazaSpecKey, plazaSpecOf, registerPlazaSpec } from './animalPlaza';

describe('animal plaza switch', () => {
  it('is OFF by default (kit figures stay until the owner\'s iPad check)', () => { expect(ANIMAL_PLAZA_DEFAULT).toBe(false); expect(animalPlazaOn('')).toBe(false); expect(animalPlazaOn('?x=1')).toBe(false); });
  it('?animalplaza=1 / 0 force it', () => { expect(animalPlazaOn('?animalplaza=1')).toBe(true); expect(animalPlazaOn('?animalplaza=0')).toBe(false); });
  it('does not collide with ?animal=<id> (the landing / departure spec)', () => { expect(animalPlazaOn('?animal=dog')).toBe(false); expect(animalPlazaOn('?animal=1')).toBe(false); });
  it('only Jupiter and Mercury have an animal mount', () => { expect(animalPlazaFormOf('jupiter')).toBe('jupiter'); expect(animalPlazaFormOf('mercury')).toBe('mercury'); expect(animalPlazaFormOf('saturn')).toBeNull(); expect(animalPlazaFormOf('venus')).toBeNull(); });
});
describe('friend specs', () => {
  it('the six mock cells are six distinct animals x colours, all valid', () => {
    const s = [0, 1, 2, 3, 4, 5].map(mockFriendSpec);
    expect(new Set(s.map((x) => x.animal)).size).toBe(6); expect(new Set(s.map((x) => x.colour)).size).toBe(6);
    for (const x of s) expect(PROFILE_ANIMAL_IDS).toContain(x.animal);
  });
  it('who and who + 6 are the same figure (cell = who % 6)', () => { expect(plazaSpecKey(2)).toBe(plazaSpecKey(8)); expect(plazaSpecKey(2)).not.toBe(plazaSpecKey(3)); expect(mockFriendSpec(-1)).toEqual(mockFriendSpec(5)); });
  it('a registered real spec wins over the mock and clears back', () => {
    const real = { v: 1 as const, kind: 'animal' as const, animal: 'koala' as const, colour: 'ruri' as const, look: 'bold' as const, robe: 'ombre' };
    registerPlazaSpec(3, real); expect(plazaSpecOf(3)).toEqual(real); expect(plazaSpecKey(3)).toBe('koala|ruri|bold|ombre');
    clearPlazaSpecs(); expect(plazaSpecOf(3)).toEqual(mockFriendSpec(3));
  });
});
import { aroundSpecOf, registerAround } from './animalPlaza';
describe('real members (core around DTO)', () => {
  const m = { userId: 'u1', displayName: 'Mio', memberColor: 'ruri', robeStyle: null, avatar: { kind: 'animal', id: 'cat' }, glassesId: null, glassesWear: null, earsId: null, avatarLook: 'bold', avatarRobe: 'deep', relation: 'friend', online: true } as never;
  it('an animal profile gives its spec (animal x colour x look x robe)', () => { const s = aroundSpecOf(m); expect(s).toMatchObject({ animal: 'cat', colour: 'ruri', look: 'bold', robe: 'deep' }); });
  it('registerAround feeds plazaSpecOf by the provider numbering', () => { clearPlazaSpecs(); registerAround([m], () => 9); expect(plazaSpecKey(9)).toBe('cat|ruri|bold|deep'); clearPlazaSpecs(); });
});
