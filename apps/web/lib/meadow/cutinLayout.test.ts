import { describe, expect, it } from 'vitest';
import { FACE_W, bandRect, createCutinGuard, cutinEnabled, hit, layoutCutin, LAYOUT_KINDS, thumbZone, type LayoutCtx } from './cutinLayout';

const screen = { w: 390, h: 844 };
const hud = [{ x: 0, y: 0, w: 390, h: 60 }];
const band = bandRect(screen);
const at = (cx: number, top: number): LayoutCtx => ({ screen, friend: { x: cx - 30, y: top, w: 60, h: 110 }, hud, band });
const box = (l: ReturnType<typeof layoutCutin>) => ({ x: l.thumb.cx - l.thumb.d / 2, y: l.thumb.cy - l.thumb.d / 2, w: l.thumb.d, h: l.thumb.d });

describe('cutin layout', () => {
  it('keeps the band at the top, clear of the thumb zone', () => {
    expect(band.y).toBeGreaterThan(100);
    expect(hit(band, thumbZone(screen))).toBe(false);
  });
  for (const kind of LAYOUT_KINDS)
    for (const [name, ctx] of [['centre', at(195, 420)], ['left edge', at(30, 420)], ['right edge', at(360, 420)], ['top', at(195, 150)]] as const) {
      it(`${kind} / ${name}: inside the screen, off the friend, the HUD and the thumb zone`, () => {
        const l = layoutCutin(kind, ctx);
        const b = box(l);
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.x + b.w).toBeLessThanOrEqual(screen.w);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(hit(b, ctx.friend)).toBe(false);
        expect(hit(b, hud[0])).toBe(false);
        expect(hit(b, thumbZone(screen))).toBe(false);
        // not over the cut-in's face bust-up at the band's left end
        expect(b.x).toBeGreaterThanOrEqual(band.x + FACE_W);
        // it sits on the band's top edge (overlaps it a little)
        expect(b.y).toBeLessThan(band.y);
        expect(l.thumb.cy).toBeLessThan(band.y);
        expect(b.y + b.h).toBeGreaterThan(band.y);
      });
    }
  it('dodges a friend right under the preferred spot', () => {
    const ctx = at(195, 130);
    expect(layoutCutin('follow', ctx).thumb.cx).not.toBe(195);
  });
});

describe('guard', () => {
  it('ignores taps during an active cut-in, then allows again', () => {
    const g = createCutinGuard({ ms: 2000, cooldownMs: 200 });
    expect(g.tryStart(1000)).toBe(true);
    expect(g.tryStart(1500)).toBe(false);
    expect(g.tryStart(3100)).toBe(false);
    expect(g.tryStart(3300)).toBe(true);
  });
  it('?cutin=off', () => {
    expect(cutinEnabled('?world=meadow')).toBe(true);
    expect(cutinEnabled('?cutin=off')).toBe(false);
    expect(cutinEnabled('?a=1&cutin=0')).toBe(false);
    expect(cutinEnabled('?cutin=on')).toBe(true);
  });
});
