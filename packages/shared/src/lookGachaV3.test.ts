import { describe, expect, it } from 'vitest';
import { gachaArchetype, LookGachaBody } from './lookGacha';
import { GACHA_V3_PLANETS, gachaV3ArchetypesOf, isV3Archetype, LOOK_ANIMAL_IDS, LOOK_ANIMAL_KEY, LOOK_ANIMALS, lookAnimalOf, lookV3AnimalOf, LOOKS_V3, v3Parts } from './lookGachaV3';

describe('own-look gacha v3 (client 2026-12-08)', () => {
  it('8 looks on each of the 9 planets, no role names shown', () => {
    expect(LOOKS_V3).toHaveLength(8);
    expect(GACHA_V3_PLANETS).toHaveLength(9);
    for (const p of GACHA_V3_PLANETS) {
      expect(p.archetypes).toHaveLength(8);
      for (const a of p.archetypes) {
        expect(a.ja).toBe('');
        expect(a.desc).toBe('');
        expect(isV3Archetype(a.id)).toBe(true);
        expect(gachaArchetype(a.id)?.planet).toBe(p.id);
      }
    }
    expect(gachaV3ArchetypesOf('neptune')[0].id).toBe('neptune-v3-street');
    expect(v3Parts('neptune-v3-avant')?.look.vibe).toBe('soft avant-garde');
    expect(v3Parts('neptune-v2-witch')).toBeUndefined();
    expect(v3Parts('pluto-v3-knight')).toBeUndefined();
  });

  it('safe animals only (no antlers, wings or trunks), おまかせ picks one per look', () => {
    expect(LOOK_ANIMALS.map((a) => a.id)).not.toEqual(expect.arrayContaining(['deer', 'bird', 'elephant']));
    expect(LOOK_ANIMAL_IDS).toContain('omakase');
    expect(lookV3AnimalOf('rabbit', 3).id).toBe('rabbit');
    expect(lookV3AnimalOf('omakase', 0).id).toBe(LOOK_ANIMALS[0].id);
    expect(lookV3AnimalOf(undefined, LOOK_ANIMALS.length + 1).id).toBe(LOOK_ANIMALS[1].id);
  });

  it('the pull takes the animal and the body; the animal is kept on the account', () => {
    expect(LookGachaBody.parse({ colour: 'red', planet: 'mars', wish: 'x', animal: 'fox', body: 'tall' }).animal).toBe('fox');
    expect(() => LookGachaBody.parse({ colour: 'red', planet: 'mars', wish: 'x', animal: 'deer' })).toThrow();
    expect(() => LookGachaBody.parse({ colour: 'red', planet: 'mars', wish: 'x', body: 'chibi' })).toThrow();
    expect(lookAnimalOf({ [LOOK_ANIMAL_KEY]: 'panda' })).toBe('panda');
    expect(lookAnimalOf({ [LOOK_ANIMAL_KEY]: 'dragon' })).toBeUndefined();
    expect(lookAnimalOf(null)).toBeUndefined();
  });
});
