import { describe, expect, it } from 'vitest';
import { discEffectOf, discParticles } from './vinyl';

describe('the island record: themed motes (client 2026-12-05)', () => {
  it('picks the motes by ship', () => {
    expect(discEffectOf('11')).toBe('petals');
    expect(discEffectOf('02')).toBe('snow');
    expect(discEffectOf('22')).toBe('embers');
    expect(discEffectOf('16')).toBe('confetti');
    expect(discEffectOf('18')).toBe('sparkles');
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
