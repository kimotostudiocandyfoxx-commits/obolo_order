import { describe, expect, it } from 'vitest';
import { groundLayout } from './layout';
import { OWN_MAX, atNewest, displayOrder, newestScrollTop, parseOrder } from './timeline';

describe('grounded layout', () => {
  it('iPad: the feet stand on a floor line in the lower third, the text is in the upper part to the right, above the composer', () => {
    const g = groundLayout({ w: 1180, h: 820, bottomUi: 270 });
    expect(g.floorY).toBeGreaterThan(820 * 0.66);
    expect(g.figTop + g.figH).toBeCloseTo(g.floorY);
    expect(g.text.top).toBeLessThan(60);
    expect(g.text.left).toBeGreaterThan(g.figLeft + g.figW * 0.85);
    expect(g.text.top + g.text.height).toBeLessThanOrEqual(820 * 0.46);
    expect(g.text.top + g.text.height).toBeLessThanOrEqual(820 - 270);
  });
  it('phone: the text is above the head and the figure stands above the composer', () => {
    const g = groundLayout({ w: 390, h: 844, bottomUi: 270 });
    expect(g.text.top + g.text.height).toBeLessThanOrEqual(g.figTop);
    expect(g.floorY).toBeLessThan(844 - 270);
    expect(g.figLeft + g.figW / 2).toBeCloseTo(195);
  });
  it('small phone (320x568) still fits', () => {
    const g = groundLayout({ w: 320, h: 568, bottomUi: 230 });
    expect(g.text.height).toBeGreaterThanOrEqual(80);
    expect(g.floorY).toBeLessThan(568 - 230 + 40);
  });
  it('the 3D friend feet (projected) anchor the figure: its bottom centre is exactly there', () => {
    const g = groundLayout({ w: 1180, h: 820, bottomUi: 270, feet: { x: 0.5, y: 0.7 } });
    expect(g.floorY).toBeCloseTo(574);
    expect(g.figLeft + g.figW / 2).toBeCloseTo(590);
    expect(g.figTop + g.figH).toBeCloseTo(574);
  });
});

describe('timeline', () => {
  it('chronological like an ordinary chat by default (oldest at the top, newest at the bottom); `top` (newest first) is a hidden experiment', () => {
    expect(displayOrder([1, 2, 3], 'bottom')).toEqual([1, 2, 3]);
    expect(displayOrder([1, 2, 3], 'top')).toEqual([3, 2, 1]);
    expect(parseOrder(undefined)).toBe('bottom');
    expect(parseOrder('bottom')).toBe('bottom');
    expect(parseOrder('zzz')).toBe('bottom');
    expect(parseOrder('top')).toBe('top');
  });
  it('your own lines keep to 70 % of the area', () => {
    expect(OWN_MAX).toBe(0.7);
  });
  it('pinned to the newest edge: the top for `top`, the bottom for `bottom`', () => {
    const m = { scrollTop: 0, clientHeight: 400, scrollHeight: 1200 };
    expect(atNewest(m, 'top')).toBe(true);
    expect(atNewest({ ...m, scrollTop: 300 }, 'top')).toBe(false);
    expect(atNewest({ ...m, scrollTop: 800 }, 'bottom')).toBe(true);
    expect(atNewest({ ...m, scrollTop: 100 }, 'bottom')).toBe(false);
    expect(newestScrollTop(m, 'top')).toBe(0);
    expect(newestScrollTop(m, 'bottom')).toBe(800);
    expect(newestScrollTop({ clientHeight: 400, scrollHeight: 300 }, 'bottom')).toBe(0);
  });
});
