import { describe, expect, it } from 'vitest';
import { INITIAL, showStep, ticking, type ShowEvent, type ShowState } from './machine';
import { fxOf, showFlags } from './flags';
import { pruneSeen } from './seen';

const run = (evs: ShowEvent['type'][] | ShowEvent[], s: ShowState = INITIAL) =>
  (evs as (ShowEvent | ShowEvent['type'])[]).reduce<ShowState>((a, e) => showStep(a, typeof e === 'string' ? ({ type: e } as ShowEvent) : e), s);

describe('the Showtime state machine', () => {
  it('idle -> entering -> playing -> paused -> playing -> exiting -> idle', () => {
    expect(run(['START']).phase).toBe('entering');
    expect(run(['START', 'ENTERED']).phase).toBe('playing');
    expect(run(['START', 'ENTERED', 'PAUSE']).phase).toBe('paused');
    expect(run(['START', 'ENTERED', 'PAUSE', 'RESUME']).phase).toBe('playing');
    expect(run(['START', 'ENTERED', 'EXIT']).phase).toBe('exiting');
    expect(run(['START', 'ENTERED', 'EXIT', 'EXITED'])).toEqual(INITIAL);
  });
  it('ignores events that do not fit the phase', () => {
    expect(run(['ENTERED'])).toEqual(INITIAL);
    expect(run(['PAUSE'])).toEqual(INITIAL);
    expect(run(['OPEN_CARD'])).toEqual(INITIAL);
    expect(run(['START', 'OPEN_CARD']).phase).toBe('entering');
    expect(run(['START', 'ENTERED', 'EXIT', 'PAUSE']).phase).toBe('exiting');
    expect(run(['START', 'START']).phase).toBe('entering');
  });
  it('the card pauses the clock and goes back to where it was', () => {
    const s = run(['START', 'ENTERED', 'OPEN_CARD']);
    expect(s.phase).toBe('card');
    expect(ticking(s)).toBe(false);
    expect(run(['CLOSE_CARD'], s).phase).toBe('playing');
    expect(run(['START', 'ENTERED', 'PAUSE', 'OPEN_CARD', 'CLOSE_CARD']).phase).toBe('paused');
  });
  it('a hidden tab pauses; coming back resumes only if the viewer had not paused', () => {
    const hid = (r: 'PAUSE' | 'RESUME'): ShowEvent => ({ type: r, reason: 'hidden' });
    expect(run([{ type: 'START' }, { type: 'ENTERED' }, hid('PAUSE')]).phase).toBe('paused');
    expect(run([{ type: 'START' }, { type: 'ENTERED' }, hid('PAUSE'), hid('RESUME')]).phase).toBe('playing');
    expect(run([{ type: 'START' }, { type: 'ENTERED' }, { type: 'PAUSE' }, hid('PAUSE'), hid('RESUME')]).phase).toBe('paused');
    // hidden while sitting down: it starts paused
    expect(run([{ type: 'START' }, hid('PAUSE'), { type: 'ENTERED' }]).phase).toBe('paused');
    // hidden while the card is open: closing it stays paused until the tab is back
    expect(run([{ type: 'START' }, { type: 'ENTERED' }, { type: 'OPEN_CARD' }, hid('PAUSE'), { type: 'CLOSE_CARD' }]).phase).toBe('paused');
  });
  it('toggle flips the viewer\'s pause', () => {
    expect(run(['START', 'ENTERED', 'TOGGLE']).phase).toBe('paused');
    expect(run(['START', 'ENTERED', 'TOGGLE', 'TOGGLE']).phase).toBe('playing');
  });
  it('only "playing" ticks', () => {
    expect(ticking(run(['START', 'ENTERED']))).toBe(true);
    for (const s of [INITIAL, run(['START']), run(['START', 'ENTERED', 'PAUSE']), run(['START', 'ENTERED', 'EXIT'])]) expect(ticking(s)).toBe(false);
  });
});

describe('flags', () => {
  it('defaults', () => {
    const f = showFlags('');
    expect(f).toMatchObject({ enabled: true, start: false, itemMs: 5000, fx: null, bgm: false, breakMin: null, sofaGlb: null });
  });
  it('switches', () => {
    expect(showFlags('?showtime=off').enabled).toBe(false);
    expect(showFlags('?start=showtime&showfast=1')).toMatchObject({ start: true, itemMs: 1200, bumperMs: 800 });
    expect(showFlags('?showms=4000').itemMs).toBe(4000);
    expect(showFlags('?showms=99').itemMs).toBe(5000);
    expect(showFlags('?showfx=brush').fx).toBe('brush');
    expect(showFlags('?showfx=nope').fx).toBeNull();
    expect(showFlags('?showbreak=1').breakMin).toBe(60);
    expect(showFlags('?showbreak=1&showbreakmin=0.1').breakMin).toBe(0.1);
    expect(showFlags('?showbgm=1').bgm).toBe(true);
    expect(showFlags('?sofaglb=/lab/sofa.glb').sofaGlb).toBe('/lab/sofa.glb');
    expect(showFlags('?sofaglb=https://x.y/a.glb').sofaGlb).toBeNull();
    expect(showFlags('?sofaglb=/a/../b.glb').sofaGlb).toBeNull();
  });
  it('the entrances rotate through the three styles', () => {
    expect([0, 1, 2, 3].map((n) => fxOf(n, null))).toEqual(['petals', 'butterfly', 'brush', 'petals']);
    expect(fxOf(5, 'brush')).toBe('brush');
  });
});

describe('seen', () => {
  it('drops entries past the window and keeps the newest', () => {
    const now = 1_000_000_000_000;
    const m = pruneSeen({ a: now - 1000, b: now - 200 * 3600_000, c: now - 5 }, now);
    expect(Object.keys(m).sort()).toEqual(['a', 'c']);
  });
});
