import { describe, expect, it } from 'vitest';
import { planSpeech, shownAt, speechLevel } from './speech';
describe('speech plan', () => {
  const p = planSpeech('きょうは、いい 天気だね。');
  it('shows chars in order, all at the end, instantly when asked', () => { expect(shownAt(p, 0)).toBe(0); expect(shownAt(p, p.seconds)).toBe(p.chars.length); expect(shownAt(p, 0, true)).toBe(p.chars.length); for (let i = 1; i < p.at.length; i++) expect(p.at[i]).toBeGreaterThanOrEqual(p.at[i - 1]); });
  it('mouth level is in 0..1, silent at the start and after the end, and moves in between', () => {
    let max = 0; let changes = 0; let prev = 0; for (let t = 0; t < p.seconds; t += 0.016) { const v = speechLevel(p, t); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); max = Math.max(max, v); if ((v > 0.2) !== (prev > 0.2)) changes++; prev = v; }
    expect(max).toBeGreaterThan(0.5); expect(changes).toBeGreaterThan(8); expect(speechLevel(p, 0)).toBe(0); expect(speechLevel(p, p.seconds + 1)).toBe(0);
  });
});
