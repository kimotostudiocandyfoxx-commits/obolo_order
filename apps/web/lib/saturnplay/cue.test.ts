import { describe, expect, it } from 'vitest';
import { CUES, cue, cueLength } from './cue';
describe('Saturn cue sounds', () => {
  it('every cue is short, soft and well formed', () => { for (const k of Object.keys(CUES) as (keyof typeof CUES)[]) { expect(cueLength(k)).toBeLessThan(2); for (const [f, s, len, g] of CUES[k]) { expect(f).toBeGreaterThan(50); expect(f).toBeLessThan(2000); expect(s).toBeGreaterThanOrEqual(0); expect(len).toBeGreaterThan(0.1); expect(g).toBeLessThanOrEqual(0.12); } } });
  it('is a silent no-op without a window (node)', () => { expect(() => cue('takeoff')).not.toThrow(); });
});
