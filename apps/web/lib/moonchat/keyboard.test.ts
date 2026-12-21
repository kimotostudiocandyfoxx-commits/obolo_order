import { describe, expect, it } from 'vitest';
import { visibleWindow } from './keyboard';

describe('visible window above the on-screen keyboard', () => {
  it('no keyboard / no visualViewport: the whole layout viewport', () => {
    expect(visibleWindow(844, { height: 844, offsetTop: 0 })).toEqual({ top: 0, bottom: 0 });
    expect(visibleWindow(844, null)).toEqual({ top: 0, bottom: 0 });
  });
  it('a browser bar (small change) is not a keyboard', () => {
    expect(visibleWindow(844, { height: 790, offsetTop: 0 })).toEqual({ top: 0, bottom: 0 });
  });
  it('visual viewport shrinks, page does not scroll: the bottom is lifted by the keyboard height', () => {
    expect(visibleWindow(844, { height: 520, offsetTop: 0 })).toEqual({ top: 0, bottom: 324 });
  });
  it('iOS scrolls the visual viewport down: the window starts at offsetTop and nothing is left to lift', () => {
    expect(visibleWindow(844, { height: 520, offsetTop: 324 })).toEqual({ top: 324, bottom: 0 });
    expect(visibleWindow(844, { height: 520, offsetTop: 100 })).toEqual({ top: 100, bottom: 224 });
  });
});

import { duoLayout } from './duo';
import { carRowH, STRIP_H } from './stripSel';
describe('short screen above an open keyboard', () => {
  it('the bubble keeps its room: it ends below the top of the screen and above the figures', () => {
    const g = duoLayout({ w: 360, h: 340, bottomUi: 134 });
    expect(g.bubbleBottom - g.bubbleMaxH).toBeGreaterThanOrEqual(-20);
    expect(g.figH).toBeGreaterThanOrEqual(55.9);
  });
  it('a normal phone is unchanged (figure at least 120)', () => {
    expect(duoLayout({ w: 390, h: 844, bottomUi: 300 }).figH).toBeGreaterThanOrEqual(120);
  });
  it('the carousel row is lower on a short screen', () => {
    expect(carRowH(340)).toBeLessThan(STRIP_H);
    expect(carRowH(508)).toBe(STRIP_H);
  });
});
