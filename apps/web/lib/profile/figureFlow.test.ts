import { describe, expect, it } from 'vitest';
import { FAIL_TEXT, JOB_DEADLINE_MS, MAX_POLL_ERRORS, decidePoll, failKindOf, figureAllowsConfirm, figureFreezesNav, figurePhaseOf, keyForAttempt, resumeDraftOf, shouldResume, showsFailure, usesFigure } from './figureFlow';
import { avatarKinds, canGoBack, initialDraft, reduce, stepsFor, toInput, type Draft } from './flow';
import { GEN_IDLE, genReduce } from './gen';
import { createMockFigureApi } from './mockFigureApi';
import type { FigureRes, FigureStatus } from './figureClient';

const NOW = new Date('2026-12-22T12:00:00Z');
const job = (state: FigureStatus['state'], errorCode: string | null = null): FigureStatus => ({ state, jobId: 'j', figureUrl: null, figureThumbUrl: null, figureVersion: null, errorCode, remainingToday: 2 });
const ok = (j: FigureStatus): FigureRes => ({ ok: true, value: j });
const net: FigureRes = { ok: false, error: { code: 'UPSTREAM_UNAVAILABLE', status: 0 } };

function adultPhoto(step: Draft['step'] = 'colour'): Draft {
  let d = initialDraft();
  const a = (x: Parameters<typeof reduce>[1]) => (d = reduce(d, x));
  a({ t: 'name', v: 'テスト' }); a({ t: 'birth', year: 1995, month: 5 }); a({ t: 'photoMode' }); a({ t: 'photoTaken', taken: true }); a({ t: 'ears', id: 'cat' }); a({ t: 'colour', id: 'mint' });
  return { ...d, step };
}

describe('figure phase and the gates', () => {
  it('no photo avatar = never in the way, whatever the job says (animal / mask are separate explicit choices)', () => {
    for (const state of [null, 'idle', 'generating', 'failed', 'ready'] as const) expect(figureAllowsConfirm(figurePhaseOf({ usesFigure: false, state }))).toBe(true);
  });
  it('a photo avatar: only a READY job lets the member on; idle (not started / lost), pending and failed all stop', () => {
    expect(figurePhaseOf({ usesFigure: true, state: 'ready' })).toBe('ready');
    expect(figurePhaseOf({ usesFigure: true, state: 'generating' })).toBe('pending');
    expect(figurePhaseOf({ usesFigure: true, state: 'failed' })).toBe('failed');
    expect(figurePhaseOf({ usesFigure: true, state: null })).toBe('idle');
    expect(figurePhaseOf({ usesFigure: true, state: 'captured' })).toBe('idle');
    for (const p of ['idle', 'pending', 'failed'] as const) expect(figureAllowsConfirm(p)).toBe(false);
    expect(figureAllowsConfirm('ready')).toBe(true);
  });
  it('REGRESSION (owner iPad report): a photo avatar with no picture in memory is NOT treated as "no photo" (the old gate let confirm through)', () => {
    const d = adultPhoto();
    expect(usesFigure(d)).toBe(true); // by the draft, not by whether the object URL is still alive
    expect(figureAllowsConfirm(figurePhaseOf({ usesFigure: usesFigure(d), state: null }))).toBe(false);
  });
  it('the colour step cannot be left while the figure is not ready, whatever is pressed (the reducer refuses)', () => {
    const d = adultPhoto('colour');
    for (const p of ['idle', 'pending', 'failed'] as const) expect(reduce(d, { t: 'next', now: NOW, figureOk: figureAllowsConfirm(p) }).step).toBe('colour');
    expect(reduce(d, { t: 'next', now: NOW, figureOk: true }).step).toBe('confirm');
    expect(reduce(d, { t: 'next', now: NOW }).step).toBe('confirm'); // no figure involved (default)
  });
  it('the failure screen replaces colour / confirm only; pending and failed freeze the navigation', () => {
    expect(showsFailure('failed', 'colour')).toBe(true);
    expect(showsFailure('idle', 'confirm')).toBe(true);
    expect(showsFailure('failed', 'ears')).toBe(false);
    expect(showsFailure('pending', 'colour')).toBe(false);
    expect(showsFailure('ready', 'colour')).toBe(false);
    expect(figureFreezesNav('pending') && figureFreezesNav('failed')).toBe(true);
    expect(figureFreezesNav('ready') || figureFreezesNav('none') || figureFreezesNav('idle')).toBe(false);
  });
  it('once the generation started: no way back to the photo / animal; before it back is free', () => {
    const d = adultPhoto('colour');
    expect(canGoBack(d, true, NOW)).toBe(false);
    expect(reduce(d, { t: 'back', locked: true }).step).toBe('colour');
    expect(canGoBack({ ...d, step: 'ears' }, false, NOW)).toBe(true);
    expect(canGoBack({ ...d, step: 'confirm' }, true, NOW)).toBe(true); // confirm > colour stays free (only reachable with a ready figure)
  });
  it('toFace (retry with the picture gone) starts again at the photo with nothing taken; non-photo drafts are unchanged', () => {
    const d = reduce(adultPhoto('colour'), { t: 'toFace' });
    expect(d.step).toBe('face');
    expect(d.face).toMatchObject({ kind: 'photo', taken: false });
    const animal = reduce(reduce(initialDraft(), { t: 'name', v: 'テスト' }), { t: 'animal', id: 'fox' });
    expect(reduce(animal, { t: 'toFace' })).toBe(animal);
  });
});

describe('the no-photo adult path still completes without a photo (explicit fallback, not an accidental state)', () => {
  const base = () => { let d = initialDraft(); const a = (x: Parameters<typeof reduce>[1]) => (d = reduce(d, x)); a({ t: 'name', v: 'テスト' }); a({ t: 'birth', year: 1995, month: 5 }); return { get d() { return d; }, a }; };
  it('photo path closed: the face step offers animal / mask only', () => { expect(avatarKinds(base().d, false, NOW)).toEqual(['animal', 'mask']); });
  it('animal: name > birth > face > colour > confirm, nothing waits for a figure', () => {
    const s = base(); s.a({ t: 'animal', id: 'fox' }); s.a({ t: 'colour', id: 'mint' });
    expect(stepsFor(s.d, NOW)).toEqual(['name', 'birth', 'face', 'colour', 'confirm']);
    expect(toInput(s.d, NOW)).toMatchObject({ avatar: { kind: 'animal', id: 'fox' } });
    expect(figureAllowsConfirm(figurePhaseOf({ usesFigure: usesFigure(s.d), state: null }))).toBe(true);
  });
  it('mask: sent as a fullmask avatar', () => { const s = base(); s.a({ t: 'mask', id: 'oni' }); s.a({ t: 'colour', id: 'sky' }); expect(toInput(s.d, NOW)).toMatchObject({ avatar: { kind: 'fullmask', id: 'oni' } }); });
});

describe('failure words by cause group', () => {
  it('photo unusable -> the photo sentence; everything else -> the plain one', () => {
    for (const c of ['bad_photo', 'photo', 'empty', 'bad_type', 'too_large']) expect(failKindOf(c)).toBe('photo');
    for (const c of ['upstream', 'quality', 'timeout', 'budget', 'internal', 'profile', 'unauthenticated', 'UPSTREAM_UNAVAILABLE', 'daily_limit', '', null, undefined]) expect(failKindOf(c)).toBe('other');
    expect(FAIL_TEXT.photo).toBe('しゃしんが うまく よめなかったよ');
    expect(FAIL_TEXT.other).toBe('うまく つくれなかったよ');
  });
});

describe('polling decisions', () => {
  it('keeps waiting while generating, shows ready / failed as they come', () => {
    expect(decidePoll({ res: ok(job('generating')), errors: 2, elapsedMs: 5000 })).toMatchObject({ kind: 'update' });
    expect(decidePoll({ res: ok(job('ready')), errors: 0, elapsedMs: 5000 })).toMatchObject({ kind: 'update', job: { state: 'ready' } });
    expect(decidePoll({ res: ok(job('failed', 'bad_photo')), errors: 0, elapsedMs: 1000 })).toMatchObject({ kind: 'update', job: { state: 'failed', errorCode: 'bad_photo' } });
  });
  it('a job still generating past the deadline = timeout failure screen', () => {
    expect(decidePoll({ res: ok(job('generating')), errors: 0, elapsedMs: JOB_DEADLINE_MS - 1 })).toMatchObject({ kind: 'update' });
    expect(decidePoll({ res: ok(job('generating')), errors: 0, elapsedMs: JOB_DEADLINE_MS })).toEqual({ kind: 'fail', code: 'timeout' });
  });
  it('the core lost the job (idle, no figure) = failure', () => { expect(decidePoll({ res: ok(job('idle')), errors: 0, elapsedMs: 100 })).toEqual({ kind: 'fail', code: 'internal' }); });
  it('a flaky connection is tolerated, a dead one ends in a failure screen (never an endless shell)', () => {
    let errors = 0; let last = decidePoll({ res: net, errors, elapsedMs: 1000 });
    for (let i = 1; i < MAX_POLL_ERRORS - 1; i++) { expect(last).toEqual({ kind: 'wait', errors: i }); errors = i; last = decidePoll({ res: net, errors, elapsedMs: 1000 + i }); }
    expect(decidePoll({ res: net, errors: MAX_POLL_ERRORS - 1, elapsedMs: 9000 })).toEqual({ kind: 'fail', code: 'upstream' });
    expect(decidePoll({ res: net, errors: 0, elapsedMs: JOB_DEADLINE_MS })).toEqual({ kind: 'fail', code: 'timeout' });
    expect(decidePoll({ res: { ok: false, error: { code: 'UNAUTHENTICATED', status: 401 } }, errors: 0, elapsedMs: 100 })).toEqual({ kind: 'fail', code: 'unauthenticated' });
  });
});

describe('idempotency key per attempt', () => {
  let n = 0; const fresh = () => `fresh-${++n}`;
  it('first attempt and every retry after an ANSWER get a fresh key (the core replays a repeated key with the old failed job)', () => {
    expect(keyForAttempt(null, true, fresh)).toBe('fresh-1');
    expect(keyForAttempt('fresh-1', true, fresh)).toBe('fresh-2');
  });
  it('only a request that got no answer at all may be repeated with the same key (no double job, no double bill)', () => {
    expect(keyForAttempt('abc', false, fresh)).toBe('abc');
  });
});

describe('the mock figure job behaves like the core (the lab + e2e double)', () => {
  const mk = (mode: Parameters<typeof createMockFigureApi>[0] extends infer O ? (O extends { mode?: infer M } ? M : never) : never, t: { v: number }) => createMockFigureApi({ mode, ms: 1000, now: () => t.v, storage: null });
  it('a repeated key returns the old job and starts nothing; a fresh key starts a new one (fail then retry succeeds)', async () => {
    const t = { v: 0 }; const api = mk('fail', t); const blob = new Blob(['x']);
    expect((await api.start(blob, { idempotencyKey: 'k1' }))).toMatchObject({ ok: true, value: { state: 'generating' } });
    t.v = 1500;
    expect((await api.status())).toMatchObject({ ok: true, value: { state: 'failed', errorCode: 'upstream' } });
    expect((await api.start(blob, { idempotencyKey: 'k1' }))).toMatchObject({ ok: true, value: { state: 'failed' } }); // same key: the old failed job comes back
    expect(api.starts.map((s) => s.started)).toEqual([true, false]);
    expect((await api.start(blob, { idempotencyKey: 'k2' }))).toMatchObject({ ok: true, value: { state: 'generating' } }); // fresh key: a NEW job
    t.v = 3000;
    expect((await api.status())).toMatchObject({ ok: true, value: { state: 'ready' } });
  });
  it('one job at a time: a start while one runs = 409 job_running; failphoto reports bad_photo', async () => {
    const t = { v: 0 }; const api = mk('failphoto', t); const blob = new Blob(['x']);
    await api.start(blob, { idempotencyKey: 'a1' });
    expect(await api.start(blob, { idempotencyKey: 'a2' })).toEqual({ ok: false, error: { code: 'STATE_CONFLICT', reason: 'job_running', status: 409 } });
    t.v = 2000;
    expect(await api.status()).toMatchObject({ ok: true, value: { state: 'failed', errorCode: 'bad_photo' } });
  });
});

describe('mock generator state machine keeps the failure code', () => {
  it('fail carries its code; retry clears it; default code is upstream', () => {
    const run = genReduce(GEN_IDLE, { t: 'start', now: 1, key: 'k' });
    const f = genReduce(run, { t: 'fail', code: 'bad_photo' });
    expect(f).toMatchObject({ state: 'failed', errorCode: 'bad_photo' });
    expect(genReduce(genReduce(f, { t: 'retry', now: 2 }), { t: 'fail' }).errorCode).toBe('upstream');
    expect(genReduce(f, { t: 'retry', now: 2 }).errorCode).toBeNull();
  });
});

describe('reload resume', () => {
  const prof = { displayName: 'ゆうき', memberColor: 'mint', robeStyle: 'full', avatar: { kind: 'face' }, glassesId: 'round', glassesWear: 'eyes' as const, earsId: 'cat', figureUrl: null };
  it('a running job resumes the waiting screen; a failed one with no figure resumes the failure screen; ready / existing figure / other avatars do not', () => {
    expect(shouldResume(prof, job('generating'))).toBe(true);
    expect(shouldResume(prof, job('failed', 'upstream'))).toBe(true);
    expect(shouldResume(prof, job('ready'))).toBe(false);
    expect(shouldResume(prof, job('idle'))).toBe(false);
    expect(shouldResume({ ...prof, figureUrl: '/f.webp' }, job('failed'))).toBe(false);
    expect(shouldResume({ ...prof, avatar: { kind: 'animal' } }, job('generating'))).toBe(false);
  });
  it('the resumed draft lands on the colour step with the saved choices, and the figure is still needed', () => {
    const d = resumeDraftOf(prof, { year: 1990, month: 4 });
    expect(d).toMatchObject({ step: 'colour', name: 'ゆうき', ears: 'cat', colour: 'mint', robe: 'full', birthYear: 1990, face: { kind: 'photo', taken: true, consent: true } });
    expect(usesFigure({ face: d.face ?? null })).toBe(true);
    expect(resumeDraftOf(prof, null).birthYear).toBeUndefined();
  });
});

// ---- stage 6A: mana answers of the photo route ----
describe('mana answers (stage 6A)', () => {
  it('402 MANA_SHORT (code or reason) is its own kind, not the plain failure', async () => {
    const { failKindOf, FAIL_TEXT, ALREADY_MADE } = await import('./figureFlow');
    expect(failKindOf('MANA_SHORT')).toBe('short');
    expect(failKindOf('avatar_max_not_covered')).toBe('short');
    expect(FAIL_TEXT.short).toBe('マナが たりないよ');
    expect(failKindOf('upstream')).toBe('other');
    expect(failKindOf('bad_photo')).toBe('photo');
    expect(ALREADY_MADE).toBe('avatar_already_made');
  });
});
