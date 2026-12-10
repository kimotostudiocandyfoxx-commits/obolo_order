import { describe, expect, it } from 'vitest';
import { DAY9_OLD } from './outer';
import { LAP2_STEPS } from './lap2';

/** M-R405 (client 2026-12-03): Neptune without 『ナガレを越えて』 and without the sky — three games touched, then the Moon */
describe('day 9, Neptune home (M-R405)', () => {
  // M-R460: the first trip's Neptune day of before (kept for reference; the trip now fast-forwards past it)
  const d = DAY9_OLD;
  const scene = d.findIndex((s) => s.t === 'scene' && s.id === 'M-NEPTUNE-S002');
  const next = d.findIndex((s, k) => k > scene && s.t === 'scene');
  const part = d.slice(scene, next);
  it('no trial, no pinch / landing, no trial or sky flags anywhere on the day', () => {
    expect(d.some((s) => s.t === 'l2' && (s.what as string) === 'm-nagare')).toBe(false);
    expect(part.some((s) => s.t === 'homestage' && (s.stage === 'pinch' || s.stage === 'land'))).toBe(false);
    expect(d.some((s) => s.t === 'set' && (s.key === 'f_m_neptune_trial' || s.key === 'f_m_neptune_sky'))).toBe(false);
  });
  it('オニモンク becomes an oshi, three games are touched (f_m_neptune_touched), then KIMORIN⭐︎ sends them to the Moon', () => {
    const oshi = part.findIndex((s) => s.t === 'caption' && s.text === 'オニモンクが、推しになった');
    const pop = part.findIndex((s) => s.t === 'homestage' && s.stage === 'pop');
    expect(oshi).toBeGreaterThan(-1);
    expect(part[pop]).toMatchObject({ t: 'homestage', planet: 'neptune', stage: 'pop', pops: 3 });
    expect(pop).toBeGreaterThan(oshi);
    expect(part[pop + 1]).toMatchObject({ t: 'set', key: 'f_m_neptune_touched' });
    expect(part.find((s, k) => k > pop && s.t === 'say')).toMatchObject({ who: 'KIMORIN', text: '……遊ぶより、作る側のほうが、きっと、勝てますね。' });
  });
});

/** M-R406 (client 2026-12-03): lap 2's Neptune (L2-NEPTUNE-S002) — no 『ナガレを越えて』 trial, three games touched on the shell houses */
describe('lap 2, Neptune (M-R406)', () => {
  const d = LAP2_STEPS.flat();
  it('no trial screen, no trial flags', () => {
    expect(d.some((s) => s.t === 'l2' && (s.what as string) === 'm-nagare')).toBe(false);
    expect(d.some((s) => s.t === 'set' && /neptune_(trial|play|pick)/.test(s.key))).toBe(false);
    expect(d.some((s) => s.t === 'choice' && s.key === 'neptune_pick')).toBe(false);
  });
  it('three games touched (f_l2_neptune_touched), then KIMORIN「……館ごとに、遊びが、違うのですね。」', () => {
    const pop = d.findIndex((s) => s.t === 'homestage' && s.planet === 'neptune' && s.stage === 'pop');
    expect(d[pop]).toMatchObject({ pops: 3 });
    expect(d[pop + 1]).toMatchObject({ t: 'set', key: 'f_l2_neptune_touched', value: 'true' });
    expect(d.find((s, k) => k > pop && s.t === 'say')).toMatchObject({ who: 'KIMORIN', text: '……館ごとに、遊びが、違うのですね。' });
  });
});
