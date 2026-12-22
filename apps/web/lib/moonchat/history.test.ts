import { describe, expect, it } from 'vitest';
import { HIST, arbitrate, backToLatest, closedHist, distFromNewest, dragScrollTop, inertiaStep, mayFollowNewest, onHistDrag, onHistNewLine, onHistScroll, onHistWheel } from './history';

const M = (scrollTop: number) => ({ scrollTop, scrollHeight: 1000, clientHeight: 300 });
describe('history scroll state', () => {
  it('the newest line is distance 0; scrolled back it grows', () => { expect(distFromNewest(M(700))).toBe(0); expect(distFromNewest(M(400))).toBe(300); });
  it('opens when scrolled back past the threshold, closes only at the newest line', () => {
    let s = closedHist();
    s = onHistScroll(s, M(690)); expect(s.open).toBe(false); // 10 px back: still live
    s = onHistScroll(s, M(600)); expect(s.open).toBe(true);
    s = onHistScroll(s, M(500)); expect(s.open).toBe(true); // still back in time
    s = onHistScroll(s, M(698)); expect(s.open).toBe(false); // 2 px short of the newest line: closed
  });
  it('closes within closePx of the newest line and clears the marker', () => {
    let s = onHistNewLine({ open: true, unseen: 0, away: true }, 3);
    expect(s.unseen).toBe(3);
    s = onHistScroll(s, M(700 - HIST.closePx)); expect(s).toEqual(closedHist());
  });
  it('a drag down opens it, a drag up while closed does not; the wheel up opens it', () => {
    expect(onHistDrag(closedHist(), 30).open).toBe(true);
    expect(onHistDrag(closedHist(), -30).open).toBe(false);
    expect(onHistDrag(closedHist(), 3).open).toBe(false);
    expect(onHistWheel(closedHist(), -40).open).toBe(true);
    expect(onHistWheel(closedHist(), 40).open).toBe(false);
  });
  it('new lines never move the scroll while it is open, and only count when it is open', () => {
    expect(mayFollowNewest(closedHist())).toBe(true);
    expect(mayFollowNewest({ open: true, unseen: 0, away: true })).toBe(false);
    expect(onHistNewLine(closedHist())).toEqual(closedHist());
    expect(onHistNewLine({ open: true, unseen: 1, away: true })).toEqual({ open: true, unseen: 2, away: true });
    expect(backToLatest()).toEqual(closedHist());
  });
  it('leave versus scroll: a drag in the history area or while it is open scrolls and never leaves; from the scene it still leaves', () => {
    expect(arbitrate('history', false)).toBe('scroll');
    expect(arbitrate('history', true)).toBe('scroll');
    expect(arbitrate('scene', true)).toBe('scroll');
    expect(arbitrate('scene', false)).toBe('leave');
  });
  it('pulling past the top of the history does nothing (clamped, never leaves)', () => {
    const m = M(50);
    expect(dragScrollTop(m, 500)).toBe(0);
    expect(dragScrollTop(m, 500)).toBe(0); // again: still 0
    expect(dragScrollTop(M(690), -500)).toBe(700); // and at the newest end it stops at the end
    expect(dragScrollTop(M(300), 100)).toBe(200);
  });
  it('momentum slows down smoothly and stops, in the finger direction', () => {
    let v = 1.5, total = 0, steps = 0;
    while (v !== 0 && steps < 2000) { const r = inertiaStep(v, 16); expect(Math.sign(r.dy)).toBe(1); total += r.dy; v = r.v; steps++; }
    expect(v).toBe(0); expect(steps).toBeLessThan(2000); expect(total).toBeGreaterThan(100);
    expect(inertiaStep(-1, 16).dy).toBeLessThan(0);
    expect(inertiaStep(0, 16)).toEqual({ dy: 0, v: 0 });
  });
  it('REGRESSION (real iPad touch): opening by a drag starts at the newest line; the scroll to the bottom that follows must not close it again', () => {
    let s = onHistDrag(closedHist(), 30); expect(s.open).toBe(true); expect(s.away).toBe(false);
    s = onHistScroll(s, M(700)); expect(s.open).toBe(true); // the programmatic scroll to the bottom: still open
    s = onHistScroll(s, M(700)); expect(s.open).toBe(true);
    s = onHistScroll(s, M(550)); expect(s).toMatchObject({ open: true, away: true }); // the finger took it back in time
    s = onHistScroll(s, M(699)); expect(s.open).toBe(false); // and back at the newest line it closes
  });
  it('REGRESSION: every older plate is reachable: scrolling back in steps goes all the way to the oldest (distance grows monotonically, never closes on the way)', () => {
    let s = onHistDrag(closedHist(), 30);
    const total = 2400, ch = 392;
    for (let top = total - ch; top >= 0; top -= 120) { s = onHistScroll(s, { scrollTop: top, scrollHeight: total, clientHeight: ch }); expect(s.open).toBe(true); }
    expect(distFromNewest({ scrollTop: 0, scrollHeight: total, clientHeight: ch })).toBe(total - ch);
  });
});
