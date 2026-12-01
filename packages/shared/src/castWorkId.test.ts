import { describe, expect, it } from 'vitest';
import { CastSaveBody, isCastWorkId } from './storyFirst';

describe('cast work ids that may be ☆-saved (client 2026-12-01: the Sushimon’s further Saturn lines too)', () => {
  it('takes a cast member’s work on a planet, and a Sushimon’s numbered Saturn line', () => {
    expect(isCastWorkId('cast-sapon-saturn')).toBe(true);
    expect(isCastWorkId('cast-sapon-saturn-2')).toBe(true);
    expect(isCastWorkId('cast-kani-saturn-6')).toBe(true);
    expect(isCastWorkId('cast-sapon-mercury')).toBe(true);
    expect(CastSaveBody.safeParse({ id: 'cast-ebi-saturn-3', on: true }).success).toBe(true);
  });
  it('refuses a number on another planet, out of range, or an unknown member', () => {
    expect(isCastWorkId('cast-sapon-mercury-2')).toBe(false);
    expect(isCastWorkId('cast-sapon-saturn-1')).toBe(false);
    expect(isCastWorkId('cast-sapon-saturn-10')).toBe(false);
    expect(isCastWorkId('cast-nobody-saturn-2')).toBe(false);
  });
});
