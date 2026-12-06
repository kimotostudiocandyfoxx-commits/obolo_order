import { describe, expect, it } from 'vitest';
import { discEffectOf, discParticles } from './vinyl';

describe('the island record: themed motes (client 2026-12-05)', () => {
  it('picks the motes by ship', () => {
    expect(discEffectOf('g06-pink')).toBe('petals');
    expect(discEffectOf('g02-sky')).toBe('snow');
    expect(discEffectOf('g08-red')).toBe('embers');
    expect(discEffectOf('g09-white')).toBe('confetti');
    expect(discEffectOf('g03-black')).toBe('sparkles');
    expect(discEffectOf('99')).toBe('notes');
  });
  it('keeps them sparse and stable', () => {
    for (const k of ['petals', 'snow', 'embers', 'sparkles', 'confetti', 'bubbles', 'notes'] as const) {
      const a = discParticles(k, '#ff88cc');
      expect(a.length).toBeLessThanOrEqual(7);
      expect(discParticles(k, '#ff88cc')).toEqual(a);
      for (const m of a) {
        expect(m.x).toBeGreaterThanOrEqual(0);
        expect(m.x).toBeLessThanOrEqual(100);
        expect(m.size).toBeLessThan(0.1);
      }
    }
  });
});
