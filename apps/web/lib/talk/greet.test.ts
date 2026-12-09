import { CHARACTER_MINI, MINI_ANIMALS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { fallbackSpec, GREET_AFTER_MS, GREET_MAX, greetPeople, shouldGreet } from './greet';

describe('the group 「やぁ」 (client 2026-12-09)', () => {
  it('greets the first time and after a while away, not on a quick return', () => {
    expect(shouldGreet(null, 1000)).toBe(true);
    expect(shouldGreet(0, GREET_AFTER_MS)).toBe(true);
    expect(shouldGreet(1000, 1000 + 60_000)).toBe(false);
    expect(shouldGreet(Number.NaN, 5)).toBe(true);
  });

  it('never you; characters in their own voice; a line voice for a member; the last speakers first, at most four', () => {
    const spec = { animal: 'risu' as const, pitch: 'high' as const, seed: 7 };
    const members = [
      { id: 'me1', me: true },
      { id: 'a' },
      { id: 'kimorin', character: 'kimorin' },
      { id: 'b' },
      { id: 'c' },
      { id: 'd' },
    ];
    const lines = [{ senderId: 'a', mini: spec }, { character: 'kimorin' }, { senderId: 'd' }];
    const got = greetPeople(members, lines);
    expect(got.map((g) => g.id)).toEqual(['d', 'kimorin', 'a', 'b']);
    expect(got).toHaveLength(GREET_MAX);
    expect(got.find((g) => g.id === 'kimorin')!.spec).toEqual(CHARACTER_MINI.kimorin);
    expect(got.find((g) => g.id === 'a')!.spec).toEqual(spec);
    expect(got.find((g) => g.id === 'b')!.spec).toEqual(fallbackSpec('b'));
  });

  it('a member with no line keeps the same voice every time', () => {
    expect(fallbackSpec('x1')).toEqual(fallbackSpec('x1'));
    expect(MINI_ANIMALS).toContain(fallbackSpec('x1').animal);
  });
});
