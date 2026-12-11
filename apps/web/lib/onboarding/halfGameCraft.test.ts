import { describe, expect, it } from 'vitest';
import { HALF_STORIES } from './half';
import { HALF_S008, HALF_S009 } from './halfGameCraft';
import type { Step } from './script';

const labels = (s: Step[]) => new Set(s.filter((x): x is Extract<Step, { t: 'label' }> => x.t === 'label').map((x) => x.id));

describe('半月編 H5: HALF-S008 (game) / HALF-S009 (craft)', () => {
  it('registered for the half story', () => {
    expect(HALF_STORIES['HALF-S008']).toBe(HALF_S008);
    expect(HALF_STORIES['HALF-S009']).toBe(HALF_S009);
  });

  it.each([
    ['HALF-S008', HALF_S008, 'game', '7'],
    ['HALF-S009', HALF_S009, 'craft', '8'],
  ] as const)('%s: 〔使う〕〔やめる〕 with M-R401, the silver circle, the work made once, f_half', (_id, steps, what, n) => {
    const use = steps.find((s) => s.t === 'choice' && s.options.some((o) => o.label === '使う'));
    expect(use && use.t === 'choice' && use.options.map((o) => o.label)).toEqual(['使う', 'やめる']);
    expect(use && use.t === 'choice' && use.options[0].short).toBeTruthy();
    expect(steps.find((s) => s.t === 'cast')).toMatchObject({ tone: 'silver', magic: what });
    expect(steps.filter((s) => s.t === 'halfwork')).toHaveLength(1);
    expect(steps).toContainEqual({ t: 'set', key: 'f_half', value: n });
    // every jump lands on a label of the scene
    const ls = labels(steps);
    for (const s of steps) {
      if (s.t === 'choice') s.options.forEach((o) => [o.goto, o.short].filter(Boolean).forEach((g) => expect(ls.has(g!)).toBe(true)));
      if (s.t === 'branch') [...Object.values(s.cases), s.otherwise].forEach((g) => expect(ls.has(g)).toBe(true));
      if (s.t === 'pause') expect(ls.has(s.resume)).toBe(true);
    }
  });

  it('M-R502: no free / trial words, and no remake', () => {
    const text = JSON.stringify([HALF_S008, HALF_S009]);
    expect(text).not.toMatch(/マナは使いません|お試し|作り直/);
  });
});
