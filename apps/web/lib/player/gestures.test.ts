import { describe, expect, it } from 'vitest';
import { bookTextStep, BOOK_TEXT_SIZES, DoubleTap, DOUBLE_TAP_MS, isSwipeDown, isSwipeUp, sideOf, strokeOf } from './gestures';

describe('the shared gestures (client 2026-12-06)', () => {
  it('a small move is a tap', () => {
    expect(strokeOf(3, 4, 844)).toBe('tap');
  });
  it('down closes, up opens the sheet, sideways steps', () => {
    expect(strokeOf(10, 200, 844)).toBe('down');
    expect(strokeOf(-5, -200, 844)).toBe('up');
    expect(strokeOf(-120, 10, 844)).toBe('next');
    expect(strokeOf(120, -10, 844)).toBe('prev');
  });
  it('a diagonal or short move is nothing', () => {
    expect(strokeOf(70, 70, 844)).toBeNull();
    expect(strokeOf(0, 40, 844)).toBeNull();
    expect(isSwipeDown(150, 120, 844)).toBe(false);
    expect(isSwipeUp(0, -40, 844)).toBe(false);
    expect(sideOf(40, 0)).toBeNull();
  });
  it('a double tap is two taps close in time and place; a third starts again', () => {
    const d = new DoubleTap();
    expect(d.tap(0, 100, 100)).toBe(false);
    expect(d.tap(DOUBLE_TAP_MS - 20, 110, 105)).toBe(true);
    expect(d.tap(DOUBLE_TAP_MS, 110, 105)).toBe(false);
    expect(d.tap(DOUBLE_TAP_MS * 3, 110, 105)).toBe(false);
    expect(d.tap(DOUBLE_TAP_MS * 3 + 50, 300, 105)).toBe(false);
  });
  it('the book letters step bigger / smaller and stop at the ends', () => {
    expect(bookTextStep(1, 'out')).toBe(2);
    expect(bookTextStep(0, 'in')).toBe(0);
    expect(bookTextStep(BOOK_TEXT_SIZES.length - 1, 'out')).toBe(BOOK_TEXT_SIZES.length - 1);
  });
});
