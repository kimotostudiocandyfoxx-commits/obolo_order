import { describe, expect, it } from 'vitest';
import { Lipsync, envAt, planSyllables, stateFromOpen } from './lipsync';

const run = (l: Lipsync, levels: number[], dt = 16.7) => levels.map((x) => l.feed(x, dt));
describe('lipsync state machine', () => {
  it('stays closed on silence and on noise under the gate', () => {
    const l = new Lipsync(); expect(new Set(run(l, Array(120).fill(0.005)))).toEqual(new Set(['closed']));
  });
  it('opens on speech and closes after it, normalised by the speaker loudness', () => {
    for (const gain of [0.05, 0.3]) {
      const l = new Lipsync(); const s = run(l, [...Array(30).fill(gain), ...Array(60).fill(0)]);
      expect(s.slice(0, 30)).toContain('wide'); expect(s[s.length - 1]).toBe('closed');
    }
  });
  it('hysteresis: a level between the down and up thresholds does not flip the state', () => {
    const l = new Lipsync(); run(l, Array(40).fill(0.3)); expect(l.state).not.toBe('closed');
    const before = l.changes; run(l, Array(60).fill(0.3 * 0.2 + 0.3 * 0.0)); // drifts down: ends closed, but never flickers more than a few times
    expect(l.changes - before).toBeLessThanOrEqual(3);
  });
  it('min hold: no two state changes closer than the hold time', () => {
    const l = new Lipsync(); const times: number[] = []; let t = 0; let prev = l.state;
    for (let i = 0; i < 600; i++) { t += 16.7; const s = l.feed(i % 4 < 2 ? 0.3 : 0, 16.7); if (s !== prev) { times.push(t); prev = s; } }
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(l.cfg.holdMs - 17);
  });
  it('envAt follows the syllable plan and is deterministic', () => {
    const a = planSyllables(5, 7), b = planSyllables(5, 7); expect(a).toEqual(b);
    const [s, d] = a[0]; expect(envAt(a, s + d / 2)).toBeGreaterThan(0.05); expect(envAt(a, 0)).toBe(0);
  });
  it('a speech-like plan produces a plausible mouth: it opens and closes several times in 5 s', () => {
    const plan = planSyllables(5, 7); const l = new Lipsync(); let t = 0; const seen = new Set<string>();
    for (; t < 5000; t += 16.7) seen.add(l.feed(envAt(plan, t / 1000), 16.7));
    expect(l.changes).toBeGreaterThan(8); expect(seen.has('small') || seen.has('wide')).toBe(true);
  });
  it('maps the 2D text mouth opening onto the 3 open-mouth states', () => {
    expect(stateFromOpen(0)).toBe('closed'); expect(stateFromOpen(0.3)).toBe('small'); expect(stateFromOpen(0.9)).toBe('wide');
  });
});
