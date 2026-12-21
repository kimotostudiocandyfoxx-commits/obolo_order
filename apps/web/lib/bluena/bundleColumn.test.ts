import { describe, expect, it } from 'vitest';
import { colClose, colGestureStart, colIdle, colToggle, columnLayout, pointInRect, selectedIn, swipeLeaveAllowed, COLUMN } from './bundleColumn';

const B = { x: 0, y: 100, w: 390, h: 500 };
describe('bundle column: geometry', () => {
  it('opens to the RIGHT of the icon and hangs DOWN from its top when there is room', () => {
    const l = columnLayout({ anchor: { x: 20, y: 120, size: 80 }, count: 3, itemSize: 68, bounds: B });
    expect(l.side).toBe('right'); expect(l.dir).toBe('down'); expect(l.x).toBe(20 + 80 + COLUMN.notch); expect(l.y).toBeCloseTo(120 - COLUMN.pad / 2);
    expect(l.scrollable).toBe(false); expect(l.notchEdge).toBe('left'); expect(l.notchY).toBeGreaterThanOrEqual(16);
  });
  it('near the right edge it opens to the LEFT', () => {
    const l = columnLayout({ anchor: { x: 300, y: 120, size: 80 }, count: 3, itemSize: 68, bounds: B });
    expect(l.side).toBe('left'); expect(l.x + l.w).toBeLessThanOrEqual(300 - COLUMN.notch + 0.001); expect(l.notchEdge).toBe('right');
  });
  it('near the bottom it grows UP from the icon bottom, and never leaves the bounds', () => {
    const l = columnLayout({ anchor: { x: 20, y: 540, size: 80 }, count: 3, itemSize: 68, bounds: B });
    expect(l.dir).toBe('up'); expect(l.y).toBeGreaterThanOrEqual(B.y); expect(l.y + l.h).toBeLessThanOrEqual(B.y + B.h + 0.001);
  });
  it('a long column is at most 60% of the area and scrolls', () => {
    const l = columnLayout({ anchor: { x: 20, y: 120, size: 80 }, count: 12, itemSize: 68, bounds: B });
    expect(l.h).toBeCloseTo(B.h * 0.6); expect(l.scrollable).toBe(true); expect(l.contentH).toBeGreaterThan(l.h);
    expect(columnLayout({ anchor: { x: 20, y: 120, size: 80 }, count: 12, itemSize: 68, bounds: B, headerH: 40 }).contentH).toBeGreaterThan(l.contentH);
  });
  it('with no room on either side it still stays inside (clamped to the roomier side)', () => {
    const l = columnLayout({ anchor: { x: 50, y: 120, size: 80 }, count: 2, itemSize: 68, bounds: { x: 0, y: 100, w: 160, h: 500 } });
    expect(l.x).toBeGreaterThanOrEqual(0); expect(l.x + l.w).toBeLessThanOrEqual(160.001);
  });
});
describe('bundle column: state machine', () => {
  it('one at a time; the same icon again folds it back', () => {
    let s = colToggle(colIdle, 'a'); expect(s.open).toBe('a'); s = colToggle(s, 'b'); expect(s.open).toBe('b'); s = colToggle(s, 'b'); expect(s.open).toBeNull(); expect(colClose().open).toBeNull();
  });
  it('a gesture outside closes it and swallows the tap; inside (or when closed) nothing changes', () => {
    const open = colToggle(colIdle, 'a');
    expect(colGestureStart(open, false)).toEqual({ state: colIdle, swallowTap: true });
    expect(colGestureStart(open, true)).toEqual({ state: open, swallowTap: false });
    expect(colGestureStart(colIdle, false)).toEqual({ state: colIdle, swallowTap: false });
  });
  it('edge swipe leave is off while a column is open; selection counts; hit test', () => {
    expect(swipeLeaveAllowed(colIdle)).toBe(true); expect(swipeLeaveAllowed(colToggle(colIdle, 'a'))).toBe(false);
    expect(selectedIn(['m1', 'm2', 'm3'], 'b', ['m2', 'x'])).toEqual({ count: 1, whole: false }); expect(selectedIn(['m1'], 'b', ['b'])).toEqual({ count: 0, whole: true });
    expect(pointInRect({ x: 10, y: 10, w: 20, h: 20 }, 15, 15)).toBe(true); expect(pointInRect({ x: 10, y: 10, w: 20, h: 20 }, 31, 15)).toBe(false);
  });
});
