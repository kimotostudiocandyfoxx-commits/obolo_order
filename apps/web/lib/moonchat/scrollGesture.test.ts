import { describe, expect, it } from 'vitest';
import { MOVE_PX, followsNewest, isScrollMove, isTap, mayLeave, onNewLines } from './scrollGesture';

describe('scrollGesture', () => {
  it('movement over 8px is a scroll, not a tap', () => {
    expect(MOVE_PX).toBe(8);
    expect(isTap({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(true);
    expect(isScrollMove({ x: 0, y: 0 }, { x: 0, y: 9 })).toBe(true);
    expect(isScrollMove({ x: 0, y: 0 }, { x: 6, y: 6 })).toBe(true);
    expect(isTap({ x: 0, y: 0 }, { x: 0, y: 8 })).toBe(true);
  });
  it('leaves only from the back button or Escape', () => {
    expect(mayLeave('back-button')).toBe(true);
    expect(mayLeave('escape')).toBe(true);
    for (const s of ['swipe', 'drag', 'tap-text', 'tap-figure', 'tap-background'] as const) expect(mayLeave(s)).toBe(false);
  });
  it('follows the newest edge only near the bottom', () => {
    expect(followsNewest({ scrollTop: 976, clientHeight: 200, scrollHeight: 1200 })).toBe(true);
    expect(followsNewest({ scrollTop: 500, clientHeight: 200, scrollHeight: 1200 })).toBe(false);
  });
  it('keeps the position and counts new lines while scrolled up', () => {
    expect(onNewLines(false, 2)).toEqual({ follow: false, unseenAdd: 2 });
    expect(onNewLines(true, 2)).toEqual({ follow: true, unseenAdd: 0 });
  });
});
