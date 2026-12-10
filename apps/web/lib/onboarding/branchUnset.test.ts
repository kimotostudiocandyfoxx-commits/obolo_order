import { describe, expect, it } from 'vitest';
import { DAY10_OLD } from './outer';
import { branchTarget, labelIndex, type Step } from './script';
import { STORIES } from './stories';

/**
 * client 2026-12-03 (R43): on Uranus nothing went on after touching — the shop's branch on f_join (unset for anyone
 * not yet a member) went to label '' and the player threw 「unknown label」. Every branch, with its answer never given,
 * must land on a real label; '*' still takes any non-empty answer.
 */
describe('branches with an answer never given', () => {
  it('go to `otherwise`, a real label, on every day', () => {
    for (const day of Object.keys(STORIES)) {
      const steps = STORIES[Number(day)].steps;
      for (const s of steps) {
        if (s.t !== 'branch') continue;
        expect(branchTarget(s, ''), `day ${day} ${s.key}`).toBe(s.cases[''] ?? s.otherwise);
        expect(() => labelIndex(steps, branchTarget(s, '')), `day ${day} ${s.key}`).not.toThrow();
      }
    }
  });
  it("'*' takes a non-empty answer, a named case wins", () => {
    const b = { t: 'branch', key: 'k', cases: { '*': 'ok', none: 'n' }, otherwise: 'fail' } as const;
    expect(branchTarget(b, 'My book')).toBe('ok');
    expect(branchTarget(b, 'none')).toBe('n');
    expect(branchTarget(b, '')).toBe('fail');
  });
});

describe('Uranus home (M-URANUS-S002)', () => {
  // M-R460: the first trip's Uranus day of before (kept for reference; the trip now fast-forwards past it)
  const steps = DAY10_OLD;
  const pop = steps.findIndex((s) => s.t === 'homestage' && s.planet === 'uranus' && s.stage === 'pop');
  it('goes on after 4 touched, then the shop for a non-member, then pinch and land', () => {
    expect(steps[pop]).toMatchObject({ pops: 4 });
    const b = steps.slice(pop).find((s): s is Extract<Step, { t: 'branch' }> => s.t === 'branch' && s.key === 'f_join')!;
    const at = labelIndex(steps, branchTarget(b, ''));
    expect(steps[at]).toMatchObject({ t: 'label', id: 'm-uranus-locked' });
    const after = steps.slice(at);
    expect(after.findIndex((s) => s.t === 'homestage' && s.stage === 'pinch')).toBeLessThan(after.findIndex((s) => s.t === 'homestage' && s.stage === 'land'));
  });
});
