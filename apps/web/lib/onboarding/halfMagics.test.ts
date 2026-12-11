import { describe, expect, it } from 'vitest';
import { HALF_STORIES } from './half';
import type { Step } from './script';

const of = (id: 'HALF-S003' | 'HALF-S005' | 'HALF-S007') => HALF_STORIES[id] as Step[];

describe('半月編 H2 scenes', () => {
  it.each([
    ['HALF-S003', 2],
    ['HALF-S005', 4],
    ['HALF-S007', 6],
  ] as const)('%s ends by learning its magic (%i)', (id, n) => {
    const steps = of(id);
    expect(steps.some((s) => s.t === 'halfmake' && s.what === 'learn' && s.n === n)).toBe(true);
    expect(steps[steps.length - 1]).toEqual({ t: 'end' });
  });
  it('every making goes through 〔使う〕〔やめる〕 (no free tutorial, M-R502) and no line offers a remake', () => {
    for (const id of ['HALF-S003', 'HALF-S005', 'HALF-S007'] as const) {
      const steps = of(id);
      const uses = steps.filter((s) => s.t === 'choice' && s.options.some((o) => o.label === '使う'));
      expect(uses.length).toBeGreaterThan(0);
      for (const u of uses) if (u.t === 'choice') expect(u.options.find((o) => o.label === '使う')?.short).toBeTruthy();
      expect(JSON.stringify(steps)).not.toMatch(/作り直|お試し/);
    }
  });
  it('the 中級 part of each making shines silver', () => {
    expect(of('HALF-S003').some((s) => s.t === 'cast' && s.tone === 'silver')).toBe(true);
    expect(of('HALF-S005').some((s) => s.t === 'cast' && s.tone === 'silver')).toBe(true);
    expect(of('HALF-S007').some((s) => s.t === 'cast' && s.tone === 'silver')).toBe(true);
  });
  it('every goto and label target exists', () => {
    for (const id of ['HALF-S003', 'HALF-S005', 'HALF-S007'] as const) {
      const steps = of(id);
      const labels = new Set(steps.flatMap((s) => (s.t === 'label' ? [s.id] : [])));
      for (const s of steps) {
        if (s.t === 'choice') for (const o of s.options) if (o.goto) expect(labels.has(o.goto)).toBe(true);
        if (s.t === 'choice') for (const o of s.options) if (o.short) expect(labels.has(o.short)).toBe(true);
        if (s.t === 'branch') for (const l of [...Object.values(s.cases), s.otherwise]) expect(labels.has(l)).toBe(true);
      }
    }
  });
});
