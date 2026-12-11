import { describe, expect, it } from 'vitest';
import { animalOf, BATI2_VOICE, halfBirthDue, HalfBati2Body } from './halfMoon';

describe('H1 {bati2}: the animal as said (HALF-S001)', () => {
  it.each([
    ['ねこ', 'ねこ'],
    ['えっと、おおかみ！', 'おおかみ'],
    ['ペンギンかな', 'ペンギン'],
    ['好きな動物は、りゅうです', 'りゅう'],
    ['うさぎが好き', 'うさぎ'],
    ['シロクマ', 'シロクマ'],
  ])('%s → %s', (said, animal) => expect(animalOf(said)).toBe(animal));
  it('never empty', () => expect(animalOf('えっと')).toBe('えっと'));
});

describe('H1: when the birth plays', () => {
  const at = new Date(2026, 11, 10, 22, 0);
  it('not on the day of joining', () => expect(halfBirthDue({ ordered: true, orderedAt: at, born: false }, new Date(2026, 11, 10, 23, 59))).toBe(false));
  it('the next day', () => expect(halfBirthDue({ ordered: true, orderedAt: at, born: false }, new Date(2026, 11, 11, 0, 1))).toBe(true));
  it('never again once born, never for a non-member', () => {
    expect(halfBirthDue({ ordered: true, orderedAt: at, born: true }, new Date(2026, 11, 12))).toBe(false);
    expect(halfBirthDue({ ordered: false, orderedAt: at, born: false }, new Date(2026, 11, 12))).toBe(false);
  });
});

describe('H1: the body and the voice pick', () => {
  it('the egg and a short animal', () => {
    expect(HalfBati2Body.safeParse({ egg: 'winter', animal: 'ねこ' }).success).toBe(true);
    expect(HalfBati2Body.safeParse({ egg: 'moon', animal: 'ねこ' }).success).toBe(false);
    expect(HalfBati2Body.safeParse({ egg: 'summer', animal: '' }).success).toBe(false);
  });
  it('no voice is guessed before the client picks', () => expect(BATI2_VOICE).toEqual({ winter: null, summer: null }));
});
