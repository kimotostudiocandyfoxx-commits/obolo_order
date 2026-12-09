import { describe, expect, it } from 'vitest';
import { COHOST_COOLDOWN, COHOST_LINES, cohostStart, cohostStep, deckOrder, onAirClock, pickLine } from './cohost';

const run = (steps: { dt: number; speaking: boolean; fader: number }[], seed = 3) => {
  let s = cohostStart();
  const said: { t: number; line: string }[] = [];
  steps.forEach((x, i) => {
    const r = cohostStep(s, x.dt, x.speaking, x.fader, seed + i);
    s = r.state;
    if (r.say) said.push({ t: s.t, line: r.say });
  });
  return said;
};
const secs = (n: number, speaking: boolean, fader = 0) => Array.from({ length: n * 4 }, () => ({ dt: 0.25, speaking, fader }));

describe('the DJ booth co-host', () => {
  it('cheers after a talk segment ends, not while you talk', () => {
    const said = run([...secs(10, true), ...secs(5, false)]);
    expect(said).toHaveLength(1);
    expect(COHOST_LINES.cheer).toContain(said[0].line);
    expect(said[0].t).toBeGreaterThanOrEqual(13);
  });
  it('cheers when the crossfader crosses to the other deck', () => {
    const said = run([...secs(9, false, 0), ...secs(2, false, 1)]);
    expect(said).toHaveLength(1);
  });
  it('never cheers twice within the cooldown, never the same line twice in a row', () => {
    const steps = Array.from({ length: 12 }, (_, k) => secs(4, false, k % 2)).flat();
    const said = run(steps);
    for (let i = 1; i < said.length; i++) {
      expect(said[i].t - said[i - 1].t).toBeGreaterThanOrEqual(COHOST_COOLDOWN);
      expect(said[i].line).not.toBe(said[i - 1].line);
    }
  });
  it('stays quiet in the first seconds', () => {
    expect(run([...secs(1, false, 0), ...secs(1, false, 1)])).toHaveLength(0);
  });
  it('picks a line without repeating the last', () => {
    expect(pickLine(['a', 'b'], 0, 0).line).toBe('b');
    expect(pickLine([], 1).index).toBe(-1);
  });
  it('the ON AIR clock and the deck order', () => {
    expect(onAirClock(75.9)).toBe('1:15');
    const order = deckOrder([
      { id: 's', from: 'sample' as const },
      { id: 'x', from: 'mine' as const, allowRadio: false },
      { id: 'k', from: 'saved' as const },
      { id: 'm', from: 'mine' as const },
    ]);
    expect(order.map((o) => o.id)).toEqual(['m', 'k', 's']);
  });
});
