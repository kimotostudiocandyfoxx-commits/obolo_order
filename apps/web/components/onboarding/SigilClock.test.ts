import { describe, expect, it } from 'vitest';
import { clockText, waitProgress } from './SigilClock';
import { quietWaitDay, waitLabel } from './NewPlanetClock';

/** client 2026-12-11: the waits between chapters are a quiet seal, not a screen */
describe('the quiet wait', () => {
  it('is the seal from day 2 on, never on day 1, a straight-on day or after the journey', () => {
    const at = '2026-12-11T00:00:00Z';
    expect(quietWaitDay(1, at)).toBe(false);
    for (const d of [2, 3, 4, 5, 6, 7, 11]) expect(quietWaitDay(d, at), `day ${d}`).toBe(true);
    for (const d of [8, 9, 10]) expect(quietWaitDay(d, at), `day ${d}`).toBe(false);
    expect(quietWaitDay(12, at)).toBe(false);
    expect(quietWaitDay(3, null)).toBe(false);
  });
  it('fills the moon as the wait goes', () => {
    expect(waitProgress(1000, 1000, 0)).toBe(0);
    expect(waitProgress(1000, 1000, 500)).toBe(0.5);
    expect(waitProgress(1000, 1000, 2000)).toBe(1);
  });
  it('words', () => {
    expect(clockText(24 * 3600_000)).toBe('24:00:00');
    expect(waitLabel(3)).toBe('新しい惑星まで');
  });
});
