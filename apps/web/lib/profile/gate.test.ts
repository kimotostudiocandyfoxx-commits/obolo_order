import { describe, expect, it } from 'vitest';
import { figureReadyOf } from './gate';
import { reduce, initialDraft, canAdvance, toInput, stepsFor, avatarKinds } from './flow';

const NOW = new Date('2026-12-22T12:00:00Z');
describe('confirm button gating: nothing waits for a figure unless a photo was taken', () => {
  it('(1) photo path closed + animal, (2) photo path closed + mask: no photo, never blocked (job / gen state irrelevant)', () => {
    for (const hasFigureApi of [false, true]) for (const jobState of [null, 'generating', 'failed'] as const) for (const genState of ['idle', 'generating', 'failed'] as const)
      expect(figureReadyOf({ hasFigureApi, photoTaken: false, jobState, genState })).toBe(true);
  });
  it('(3) photo + real job: ready only when the job says ready', () => {
    expect(figureReadyOf({ hasFigureApi: true, photoTaken: true, jobState: 'ready', genState: 'idle' })).toBe(true);
    expect(figureReadyOf({ hasFigureApi: true, photoTaken: true, jobState: 'generating', genState: 'ready' })).toBe(false);
    expect(figureReadyOf({ hasFigureApi: true, photoTaken: true, jobState: null, genState: 'idle' })).toBe(false);
  });
  it('(3b) photo + lab mock generator: ready when the mock is ready', () => {
    expect(figureReadyOf({ hasFigureApi: false, photoTaken: true, jobState: null, genState: 'ready' })).toBe(true);
    expect(figureReadyOf({ hasFigureApi: false, photoTaken: true, jobState: null, genState: 'generating' })).toBe(false);
  });
  it('(4) photo + failed job: blocked until a retry succeeds (retry only)', () => {
    expect(figureReadyOf({ hasFigureApi: true, photoTaken: true, jobState: 'failed', genState: 'idle' })).toBe(false);
    expect(figureReadyOf({ hasFigureApi: false, photoTaken: true, jobState: null, genState: 'failed' })).toBe(false);
  });
});

describe('the no-photo adult path completes without a photo', () => {
  const base = () => { let d = initialDraft(); const a = (x: Parameters<typeof reduce>[1]) => (d = reduce(d, x)); a({ t: 'name', v: 'テスト' }); a({ t: 'birth', year: 1995, month: 5 }); return { get d() { return d; }, a }; };
  it('photo path closed: the face step offers animal / mask only', () => { const { d } = base(); expect(avatarKinds(d, false, NOW)).toEqual(['animal', 'mask']); });
  it('animal: steps are name > birth > face > colour > confirm (no ears / photo step) and the input is an animal avatar', () => {
    const s = base(); s.a({ t: 'animal', id: 'fox' }); s.a({ t: 'colour', id: 'mint' });
    expect(stepsFor(s.d, NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
    const i = toInput(s.d, NOW);
    expect(i).toMatchObject({ avatar: { kind: 'animal', id: 'fox' }, memberColor: 'mint' });
    expect(i && 'faceConsent' in i).toBe(false);
  });
  it('mask: sent as a fullmask avatar', () => {
    const s = base(); s.a({ t: 'mask', id: 'oni' }); s.a({ t: 'colour', id: 'sky' });
    expect(toInput(s.d, NOW)).toMatchObject({ avatar: { kind: 'fullmask', id: 'oni' } });
    s.a({ t: 'next', now: NOW });
    expect(canAdvance({ ...s.d, step: 'confirm' }, NOW)).toBe(true);
  });
});
