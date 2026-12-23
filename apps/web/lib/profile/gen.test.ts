import { describe, expect, it, vi } from 'vitest';
import { ABSORB_MS, DEEP_MS, GEN_IDLE, genKey, genReduce, mockGenerator, waitPhase } from './gen';

describe('generation wait state machine', () => {
  const k = genKey('blob:a', 'cat') as string;
  it('idle > generating > ready', () => {
    let s = genReduce(GEN_IDLE, { t: 'start', now: 10, key: k });
    expect(s).toMatchObject({ state: 'generating', startedAt: 10, attempt: 1, key: k });
    s = genReduce(s, { t: 'ok' });
    expect(s.state).toBe('ready');
  });
  it('the same photo + ears does not restart; other ears do', () => {
    const run = genReduce(GEN_IDLE, { t: 'start', now: 1, key: k });
    expect(genReduce(run, { t: 'start', now: 99, key: k })).toBe(run);
    const r2 = genReduce(run, { t: 'start', now: 99, key: genKey('blob:a', 'dog') as string });
    expect(r2).toMatchObject({ state: 'generating', startedAt: 99, attempt: 2 });
    const ready = genReduce(run, { t: 'ok' });
    expect(genReduce(ready, { t: 'start', now: 5, key: k })).toBe(ready);
  });
  it('failed > retry restarts the clock; ok / fail outside a wait are ignored', () => {
    const run = genReduce(GEN_IDLE, { t: 'start', now: 1, key: k });
    const f = genReduce(run, { t: 'fail' });
    expect(f.state).toBe('failed');
    expect(genReduce(f, { t: 'ok' }).state).toBe('failed');
    expect(genReduce(f, { t: 'retry', now: 50 })).toMatchObject({ state: 'generating', startedAt: 50, attempt: 2 });
    expect(genReduce(GEN_IDLE, { t: 'fail' })).toBe(GEN_IDLE);
    expect(genReduce(run, { t: 'retry', now: 5 })).toBe(run);
  });
  it('no photo = no key; reset goes idle', () => {
    expect(genKey(null, 'cat')).toBeNull();
    expect(genReduce(genReduce(GEN_IDLE, { t: 'start', now: 1, key: k }), { t: 'reset' })).toBe(GEN_IDLE);
  });
  it('wait phases: absorb, loop, then a subtle extra change after 40 s', () => {
    expect(waitPhase(0)).toBe('absorb');
    expect(waitPhase(ABSORB_MS)).toBe('loop');
    expect(waitPhase(DEEP_MS - 1)).toBe('loop');
    expect(waitPhase(DEEP_MS)).toBe('deep');
    expect(waitPhase(100000)).toBe('deep');
  });
  it('mock generator: fast / fail-once / abort', async () => {
    vi.useFakeTimers();
    const fast = mockGenerator('fast');
    const p = fast({ photoUrl: 'x', ears: null }, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toEqual({ ok: true });
    const fl = mockGenerator('fail');
    const p1 = fl({ photoUrl: 'x', ears: null }, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await p1).toEqual({ ok: false, code: 'upstream' });
    const p2 = fl({ photoUrl: 'x', ears: null }, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p2).toEqual({ ok: true });
    const ac = new AbortController();
    const p3 = mockGenerator('slow')({ photoUrl: 'x', ears: null }, ac.signal);
    const caught = p3.catch((e) => e.name);
    ac.abort();
    expect(await caught).toBe('AbortError');
    vi.useRealTimers();
  });
});
