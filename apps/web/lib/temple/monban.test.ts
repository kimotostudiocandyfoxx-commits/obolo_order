import { describe, expect, it } from 'vitest';
import { MONBAN_LINES, greetedOnce } from './monban';

describe('MONBAN', () => {
  it('has 3 short soft lines, no emoji, no "AI" wording', () => {
    expect(MONBAN_LINES).toHaveLength(3);
    for (const l of MONBAN_LINES) {
      expect(l.length).toBeGreaterThan(5);
      expect(l.length).toBeLessThanOrEqual(40);
      expect(l).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(l).not.toMatch(/\bAI\b/i);
    }
  });
  it('greets once per browser session, never throws', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    expect(greetedOnce(store)).toBe(false);
    expect(greetedOnce(store)).toBe(true);
    expect(greetedOnce(null)).toBe(true);
    expect(greetedOnce({ getItem: () => { throw new Error('blocked'); }, setItem: () => undefined })).toBe(true);
  });
});
