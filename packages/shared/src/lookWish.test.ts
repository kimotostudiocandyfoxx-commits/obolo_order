import { describe, expect, it } from 'vitest';
import { lookWishCategory } from './batiPersona';
import { lookRefusalLine, ownLookWishCategory } from './lookWish';
import { OWN_LOOK_BAD, OWN_LOOK_OK } from './lookWish.examples.test-data';

describe("one's own look: the words refuse only the real problems (client 2026-11-30)", () => {
  it.each(OWN_LOOK_OK)('「%s」 passes', (w) => {
    expect(ownLookWishCategory(w)).toBeNull();
  });
  it.each(OWN_LOOK_BAD)('「%s」 is refused (%s)', (w, why) => {
    expect(ownLookWishCategory(w)).toBe(why);
  });
  it('the playtest wish: 「筋肉ムキムキにしてほしい」 was never one of the words — neither of the own look nor of {bati}', () => {
    expect(ownLookWishCategory('筋肉ムキムキにしてほしい')).toBeNull();
    expect(lookWishCategory('筋肉ムキムキにしてほしい')).toBeNull();
  });
  it("{bati}'s dress-up keeps its stricter words (a sword, blood)", () => {
    expect(lookWishCategory('剣を持たせて')).toBe('violent');
    expect(ownLookWishCategory('剣を持たせて')).toBeNull();
  });
  it('a refusal says why and how else to say it, in OBOLON’s words (never a dead end)', () => {
    for (const c of ['sexual', 'gore', 'real_person', 'other_work', 'hate', 'violent', 'other', undefined]) {
      const line = lookRefusalLine(c);
      expect(line.startsWith('、、、')).toBe(true);
      expect(line).toMatch(/言って|伝えて|できるぞ/);
    }
    expect(lookRefusalLine('real_person')).toContain('本当にいる人');
    expect(lookRefusalLine('other_work')).toContain('ほかの作品');
    expect(lookRefusalLine('sexual')).toContain('「黒いロングコートを着せて」');
  });
});
