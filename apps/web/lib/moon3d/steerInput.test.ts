import { describe, expect, it } from 'vitest';
import { STEER_WATCHDOG, initialSteer, stepSteer, type SteerEvent, type SteerState } from './steerInput';

/** a tiny simulator: the hero keeps going while `active` (what moonWorld does with inp.hold); `run` plays events and ticks and says whether it is still going */
const play = (evs: SteerEvent[], s0: SteerState = initialSteer()) => evs.reduce((s, e) => stepSteer(s, e), s0);
const tickTo = (s: SteerState, from: number, to: number, touches: number | null, buttons: number | null = null, step = 16) => { for (let t = from; t <= to; t += step) s = stepSteer(s, { t: 'tick', now: t, touches, buttons }); return s; };
const down = (id: number, now: number, type: 'touch' | 'mouse' = 'touch'): SteerEvent => ({ t: 'down', id, type, x: 100, y: 100, now });

describe('steering input: the hero always stops (owner 12/21: it ran in a straight line forever)', () => {
  it('a normal press: down -> moves -> up', () => {
    let s = play([down(1, 0), { t: 'move', id: 1, x: 120, y: 80, now: 50 }]);
    expect(s.active).toBe(true);
    s = stepSteer(s, { t: 'up', id: 1, now: 100 });
    expect(s.active).toBe(false);
  });
  it('a LOST pointerup (iPad): the watchdog releases it once the browser reports no touches', () => {
    let s = play([down(1, 0), { t: 'move', id: 1, x: 150, y: 60, now: 100 }]);
    s = tickTo(s, 116, 480, 0); // 380 ms after the last event: not yet
    expect(s.active).toBe(true);
    s = tickTo(s, 496, 520, 0);
    expect(s.active).toBe(false); expect(s.reason).toContain('no touches'); expect(s.forced).toBe(1);
  });
  it('a finger held still (no pointermove) is NOT released while the touch list confirms it, but a lost one with stale touch info is released at the hard limit', () => {
    let s = play([down(1, 0)]);
    s = tickTo(s, 16, 2900, 1); expect(s.active).toBe(true);
    s = tickTo(s, 2916, 3100, 1); expect(s.active).toBe(true); // confirmed by the touch list
    let u = play([down(1, 0)]);
    u = tickTo(u, 16, STEER_WATCHDOG.hardMs + 50, null); // no touch events at all: cannot confirm
    expect(u.active).toBe(false); expect(u.reason).toContain('timeout');
  });
  it('pointercancel / lost capture of the steering pointer releases at once; another pointer\'s does not', () => {
    const s = play([down(1, 0)]);
    expect(stepSteer(s, { t: 'cancel', id: 2, now: 10 }).active).toBe(true);
    expect(stepSteer(s, { t: 'cancel', id: 1, now: 10 }).active).toBe(false);
    expect(stepSteer(s, { t: 'cancel', now: 10 }).active).toBe(false);
  });
  it('a SECOND finger replaces the first (the newest steers), and the first finger\'s up / move are ignored', () => {
    let s = play([down(1, 0), down(2, 200)]);
    expect(s).toMatchObject({ active: true, id: 2, reason: 'replaced' });
    s = stepSteer(s, { t: 'up', id: 1, now: 300 }); expect(s.active).toBe(true); // the first finger lifting does not stop the second
    s = stepSteer(s, { t: 'move', id: 1, x: 9, y: 9, now: 310 }); expect(s.x).toBe(100);
    s = stepSteer(s, { t: 'up', id: 2, now: 400 }); expect(s.active).toBe(false);
  });
  it('a stale press never blocks the next one: a new pointerdown always starts a fresh press', () => {
    let s = play([down(1, 0)]); // its up was lost
    s = stepSteer(s, down(7, 5000)); // a later touch
    expect(s).toMatchObject({ active: true, id: 7, t0: 5000 });
    s = stepSteer(s, { t: 'up', id: 7, now: 5100 }); expect(s.active).toBe(false);
  });
  it('blur / visibilitychange / pagehide / contextmenu / an overlay opening (reset) release it and count', () => {
    for (const reason of ['blur', 'visibilitychange', 'pagehide', 'contextmenu', 'overlay', 'phase']) {
      const s = stepSteer(play([down(3, 0)]), { t: 'reset', reason, now: 10 });
      expect(s.active).toBe(false); expect(s.reason).toBe(reason); expect(s.forced).toBe(1);
    }
    expect(stepSteer(initialSteer(), { t: 'reset', reason: 'blur', now: 1 }).forced).toBe(0); // nothing was held: nothing forced
  });
  it('a mouse press whose button is no longer down (released outside the window) is released by the watchdog', () => {
    let s = play([down(1, 0, 'mouse')]);
    s = tickTo(s, 16, 700, null, 0);
    expect(s.active).toBe(false); expect(s.reason).toContain('no buttons');
    let m = play([down(1, 0, 'mouse')]);
    m = tickTo(m, 16, 2000, null, 1); expect(m.active).toBe(true); // still held
  });
  it('whatever happens, a press with no events for the hard limit ends (fuzz over random loss patterns)', () => {
    let seed = 1;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let n = 0; n < 300; n++) {
      let s = initialSteer(), now = 0;
      for (let i = 0; i < 20; i++) {
        const k = r();
        if (k < 0.3) s = stepSteer(s, down(1 + Math.floor(r() * 3), now));
        else if (k < 0.5) s = stepSteer(s, { t: 'move', id: 1 + Math.floor(r() * 3), x: r() * 300, y: r() * 300, now });
        else if (k < 0.6) { /* the up is lost */ }
        else if (k < 0.7) s = stepSteer(s, { t: 'up', id: 1 + Math.floor(r() * 3), now });
        now += 50 + r() * 200;
      }
      s = tickTo(s, now, now + STEER_WATCHDOG.hardMs + 100, null, null);
      expect(s.active).toBe(false);
    }
  });
});
