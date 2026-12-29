import { describe, expect, it } from 'vitest';
import { launch, launchBusy, launchIdle, type LaunchEvent, type LaunchState } from './furnitureLaunch';

const art = { id: 'w1', kind: 'art', mine: true };
const run = (s: LaunchState, ...es: LaunchEvent[]) => es.reduce((a, e) => ({ ...launch(a.state, e) }), { state: s, effect: { type: 'none' } as ReturnType<typeof launch>['effect'] });

describe('the happy path', () => {
  it('start -> walk -> arrived -> post -> fly -> flown -> done -> dismiss', () => {
    let r = launch(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art });
    expect(r.state.phase).toBe('walking'); expect(r.effect).toEqual({ type: 'walk', furniture: 'furn-jupiter' });
    r = launch(r.state, { t: 'arrived' });
    expect(r.state.phase).toBe('posting'); expect(r.effect).toEqual({ type: 'post', id: 'w1' });
    r = launch(r.state, { t: 'post', ok: true });
    expect(r.state.phase).toBe('flying'); expect(r.effect).toEqual({ type: 'fly', furniture: 'furn-jupiter', item: { id: 'w1', kind: 'art' } });
    r = launch(r.state, { t: 'flown' }); expect(r.state.phase).toBe('done'); expect(launchBusy(r.state)).toBe(false);
    r = launch(r.state, { t: 'dismiss' }); expect(r.state).toEqual(launchIdle);
  });
  it('Mercury takes a song', () => {
    expect(launch(launchIdle, { t: 'start', furniture: 'furn-mercury', item: { id: 's', kind: 'song', mine: true } }).state.phase).toBe('walking');
  });
});

describe('refused before any walking', () => {
  const err = (e: LaunchEvent) => launch(launchIdle, e).state;
  it('offline', () => expect(err({ t: 'start', furniture: 'furn-jupiter', item: art, online: false })).toMatchObject({ phase: 'error', err: 'NETWORK' }));
  it('kind not accepted by this piece (an art on the Mercury piece)', () => expect(err({ t: 'start', furniture: 'furn-mercury', item: art })).toMatchObject({ phase: 'error', err: 'NOT_FOUND' }));
  it('already flying / posted before (the 88 hour flight)', () => expect(err({ t: 'start', furniture: 'furn-jupiter', item: { ...art, posted: true } })).toMatchObject({ phase: 'error', err: 'ALREADY_POSTED' }));
  it('a collected item (not own)', () => expect(err({ t: 'start', furniture: 'furn-jupiter', item: { ...art, mine: false } })).toMatchObject({ phase: 'error', err: 'NOT_FOUND' }));
  it('a sleeping piece', () => expect(err({ t: 'start', furniture: 'furn-saturn', item: { id: 'v', kind: 'voice', mine: true } })).toMatchObject({ phase: 'error', err: 'PLANET_NOT_OPEN' }));
  it('an unknown piece', () => expect(err({ t: 'start', furniture: 'nope', item: art })).toMatchObject({ phase: 'error', err: 'NOT_FOUND' }));
});

describe('failures and interruptions', () => {
  it('the core says no after arriving: error, no fly effect', () => {
    const r = run(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art }, { t: 'arrived' }, { t: 'post', ok: false, code: 'ALREADY_POSTED' });
    expect(r.state).toMatchObject({ phase: 'error', err: 'ALREADY_POSTED' }); expect(r.effect.type).toBe('none');
  });
  it('an unknown core code is OTHER; offline during the post is NETWORK', () => {
    const base = run(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art }, { t: 'arrived' });
    expect(launch(base.state, { t: 'post', ok: false, code: 'weird' }).state.err).toBe('OTHER');
    expect(launch(base.state, { t: 'post', ok: false, code: 'NETWORK' }).state.err).toBe('NETWORK');
  });
  it('the member can cancel the walk (and stop effect), not the post', () => {
    const w = launch(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art });
    expect(launch(w.state, { t: 'cancel' })).toEqual({ state: launchIdle, effect: { type: 'stop' } });
    const p = launch(w.state, { t: 'arrived' });
    expect(launch(p.state, { t: 'cancel' }).state.phase).toBe('posting');
  });
  it('one launch at a time; stray events are ignored', () => {
    const w = launch(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art });
    expect(launch(w.state, { t: 'start', furniture: 'furn-mercury', item: { id: 's', kind: 'song', mine: true } }).state).toBe(w.state);
    expect(launch(launchIdle, { t: 'arrived' }).state).toBe(launchIdle);
    expect(launch(launchIdle, { t: 'post', ok: true }).state).toBe(launchIdle);
    expect(launch(w.state, { t: 'flown' }).state).toBe(w.state);
    expect(launch(w.state, { t: 'dismiss' }).state).toBe(w.state);
  });
  it('after an error a new launch can start', () => {
    const e = launch(launchIdle, { t: 'start', furniture: 'furn-jupiter', item: art, online: false });
    expect(launch(e.state, { t: 'start', furniture: 'furn-jupiter', item: art }).state.phase).toBe('walking');
  });
});
