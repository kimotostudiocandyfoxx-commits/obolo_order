import { describe, expect, it } from 'vitest';
import { SWIPE, isLeaveSwipe, initialSwipe, progress, pullPx, rubberOf, stepSwipe, type SwipeEvent, type SwipeState } from './swipeLeave';

const run = (evs: SwipeEvent[], s0 = initialSwipe()) => { let s = s0, left = false; const states: SwipeState[] = []; for (const e of evs) { const r = stepSwipe(s, e); s = r.s; left = left || r.leave; states.push(s); } return { s, left, states }; };
const down = (o: Partial<Extract<SwipeEvent, { t: 'down' }>> = {}): SwipeEvent => ({ t: 'down', id: 1, x: 200, y: 400, now: 0, enabled: true, allowUp: true, allowDown: true, viewW: 390, ...o });
const mv = (x: number, y: number, now: number, enabled = true): SwipeEvent => ({ t: 'move', id: 1, x, y, now, enabled });
const up = (now = 500): SwipeEvent => ({ t: 'up', id: 1, now });

describe('swipe-to-leave: thresholds', () => {
  it('96 px on a phone, 120 px on an iPad', () => { expect(pullPx(390)).toBe(96); expect(pullPx(759)).toBe(96); expect(pullPx(760)).toBe(120); expect(pullPx(1180)).toBe(120); });
  it('a slow vertical pull of at least 96 px (phone) and release leaves; 95 px does not', () => {
    expect(run([down(), mv(200, 380, 100), mv(202, 330, 300), mv(203, 303, 500), up()]).left).toBe(true); // 97 px up
    expect(run([down(), mv(200, 380, 100), mv(202, 330, 300), mv(203, 306, 500), up()]).left).toBe(false); // 94 px
    expect(run([down({ viewW: 1180 }), mv(200, 340, 300), mv(200, 304, 600), up(700)]).left).toBe(false); // 96 px is not enough on an iPad (120)
    expect(run([down({ viewW: 1180 }), mv(200, 340, 300), mv(200, 270, 600), mv(200, 278, 700), up(800)]).left).toBe(true); // 122 px
  });
  it('mostly vertical only: |dy| >= 2 x |dx| at release', () => {
    expect(run([down(), mv(200, 350, 300), mv(260, 290, 600), up(700)]).left).toBe(false); // dx 60, dy 110: ratio 1.8
    expect(run([down(), mv(200, 350, 300), mv(250, 290, 600), up(700)]).left).toBe(true); // dx 50, dy 110: ratio 2.2
  });
  it('a horizontal-ish start is rejected for the whole press (a friend switch / row slide never leaves)', () => {
    const r = run([down(), mv(260, 395, 100), mv(262, 250, 400), mv(262, 200, 500), up()]);
    expect(r.left).toBe(false);
  });
  it('a flick faster than 0.6 px/ms leaves at once once the distance is reached, a slow one only on release', () => {
    const r = run([down(), mv(200, 340, 40), mv(200, 290, 80), mv(200, 240, 120)]);
    expect(r.left).toBe(true);
    const slow = run([down(), mv(200, 340, 400), mv(200, 290, 900), mv(200, 280, 1400)]);
    expect(slow.left).toBe(false); expect(slow.s.phase).toBe('pulling');
  });
});
describe('swipe-to-leave: direction, cancel, disabled', () => {
  it('only an allowed direction pulls (the dome: down past the bottom row = the finger moves UP; nothing past a middle row)', () => {
    const atBottom = { allowUp: true, allowDown: false };
    expect(run([down(atBottom), mv(200, 330, 300), mv(200, 290, 600), up(700)]).left).toBe(true);
    expect(run([down(atBottom), mv(200, 470, 300), mv(200, 520, 600), up(700)]).left).toBe(false); // the other way
    expect(run([down({ allowUp: false, allowDown: false }), mv(200, 330, 300), mv(200, 290, 600), up(700)]).left).toBe(false); // a middle row
  });
  it('a finger that comes back below the distance cancels; turning back across the start also does', () => {
    expect(run([down(), mv(200, 320, 300), mv(200, 280, 600), mv(200, 340, 900), up(1000)]).left).toBe(false);
    const r = run([down(), mv(200, 320, 300), mv(200, 420, 600), mv(200, 480, 900), up(1000)]);
    expect(r.left).toBe(false); expect(rubberOf(r.states[2])).toBe(0);
  });
  it('disabled: not at the start, and switching off mid-gesture drops it (a mic take, a sheet, a keyboard, the preview, a camera move)', () => {
    expect(run([down({ enabled: false }), mv(200, 320, 300), mv(200, 280, 600), up(700)]).left).toBe(false);
    expect(run([down(), mv(200, 320, 300), mv(200, 270, 500, false), mv(200, 250, 600), up(700)]).left).toBe(false);
  });
  it('pointercancel and a second pointer\'s events do nothing / drop the press', () => {
    expect(run([down(), mv(200, 300, 300), { t: 'cancel', id: 1 }, up(700)]).left).toBe(false);
    const r = run([down(), { t: 'move', id: 2, x: 200, y: 100, now: 300, enabled: true }, { t: 'up', id: 2, now: 400 }]);
    expect(r.s.phase).toBe('tracking'); expect(r.left).toBe(false);
  });
  it('a new press starts fresh', () => { const r = run([down(), mv(200, 300, 300), down({ x: 50, y: 50, now: 900 })]); expect(r.s).toMatchObject({ phase: 'tracking', y0: 50, dy: 0 }); });
});
describe('swipe-to-leave: feedback', () => {
  it('the rubber band is soft, signed like the drag and never over 40 px; progress reaches 1 at the distance', () => {
    const r = run([down(), mv(200, 340, 300), mv(200, 300, 600), mv(200, 100, 900)]);
    const offs = r.states.map(rubberOf);
    expect(offs[0]).toBe(0); expect(offs[1]).toBeLessThan(0); expect(Math.min(...offs)).toBeGreaterThanOrEqual(-SWIPE.rubberMax);
    expect(Math.abs(offs[3])).toBeGreaterThan(Math.abs(offs[2]));
    expect(progress(r.states[1])).toBeGreaterThan(0.5); expect(progress(r.states[1])).toBeLessThan(1); expect(progress(r.states[3])).toBe(1);
    const down2 = run([down(), mv(200, 440, 300), mv(200, 500, 600)]);
    expect(rubberOf(down2.s)).toBeGreaterThan(0);
  });
  it('no feedback until the pull is decided (a tap or a tiny move)', () => { const r = run([down(), mv(201, 396, 100)]); expect(rubberOf(r.s)).toBe(0); expect(progress(r.s)).toBe(0); });
});

describe('isLeaveSwipe (the summon picker: a vertical swipe anywhere)', () => {
  it('needs the distance and a mostly vertical stroke, either direction; a horizontal swipe (friend switch) never leaves', () => {
    expect(isLeaveSwipe(10, -120, 300, 390)).toBe(true); expect(isLeaveSwipe(-10, 110, 300, 390)).toBe(true);
    expect(isLeaveSwipe(10, -90, 300, 390)).toBe(false); expect(isLeaveSwipe(120, -30, 300, 390)).toBe(false); expect(isLeaveSwipe(70, -110, 300, 390)).toBe(false);
    expect(isLeaveSwipe(10, -110, 300, 1180)).toBe(false); expect(isLeaveSwipe(10, -130, 300, 1180)).toBe(true);
  });
});
