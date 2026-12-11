import { HALF_SEED_CARDS, HALF_SEED_COLORS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { HALF_S002, HALF_S004, HALF_S006, HALF_SEED_CARD_LINES } from './halfSounds';

describe('半月編 H3/H4 scenes', () => {
  it('the seed cards on the step are the cards the screen reads', () => {
    expect(HALF_SEED_CARD_LINES.map((l) => (l as { text: string }).text)).toEqual(HALF_SEED_COLORS.flatMap((c) => [...HALF_SEED_CARDS[c]]));
  });
  it('voice and song: 〔使う〕〔やめる〕, the silver circle, made once, learned at the end; the radio: no circle, no mana', () => {
    for (const [steps, n] of [[HALF_S002, 1], [HALF_S004, 3]] as const) {
      expect(steps.some((s) => s.t === 'choice' && s.options.map((o) => o.label).join() === '使う,やめる')).toBe(true);
      expect(steps.some((s) => s.t === 'cast' && s.tone === 'silver')).toBe(true);
      expect(steps.filter((s) => s.t === 'halfmake' && s.what === 'learn').map((s) => (s as { n?: number }).n)).toEqual([n]);
    }
    expect(HALF_S006.some((s) => s.t === 'cast')).toBe(false);
    expect(HALF_S006.some((s) => s.t === 'choice')).toBe(false);
    expect(HALF_S006.filter((s) => s.t === 'halfmake' && s.what === 'learn').map((s) => (s as { n?: number }).n)).toEqual([5]);
  });
  it('no free words anywhere (M-R502)', () => {
    expect(JSON.stringify([HALF_S002, HALF_S004, HALF_S006])).not.toMatch(/お試し|マナは使いません|マナを使わない/);
  });
});
