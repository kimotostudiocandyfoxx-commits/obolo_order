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

import { CUTIN_D, fitBand } from './cutinLayout';
describe('the chosen layout (right, 160 px)', () => {
  const band2 = bandRect(screen, 60, CUTIN_D);
  const ctxAt = (cx: number, top: number): LayoutCtx => ({ screen, friend: { x: cx - 40, y: top, w: 80, h: 130 }, hud, band: band2, d: CUTIN_D });
  for (const [name, ctx] of [['centre', ctxAt(195, 420)], ['left', ctxAt(40, 420)], ['right', ctxAt(350, 420)], ['top-centre', ctxAt(230, 150)]] as const)
    it(`${name}: a little right of centre, on the band's top edge, clear of everything`, () => {
      const l = layoutCutin('right', ctx);
      const b = box(l);
      expect(l.thumb.d).toBe(CUTIN_D);
      expect(b.x).toBeGreaterThanOrEqual(band2.x + FACE_W);
      expect(b.x + b.w).toBeLessThanOrEqual(screen.w - 8);
      expect(b.y).toBeGreaterThanOrEqual(60);
      // a friend high up in the middle leaves no free spot for 160 px: the fallback (far corner) is used and flagged
      if (name === 'top-centre') expect(l.fallback).toBe(true);
      else expect(hit(b, ctx.friend)).toBe(false);
      expect(hit(b, thumbZone(screen))).toBe(false);
      expect(l.thumb.cy).toBeLessThan(band2.y);
      expect(b.y + b.h).toBeGreaterThan(band2.y);
      if (name !== 'top-centre') expect(Math.abs(l.thumb.cx - 195)).toBeLessThanOrEqual(40);
    });
  it('shortens the band for a friend that starts high', () => {
    const f = { x: 150, y: band2.y + 40, w: 80, h: 130 };
    expect(fitBand(band2, f).h).toBeLessThan(band2.h);
    expect(fitBand(band2, { ...f, y: 500 }).h).toBe(band2.h);
  });
});

import { friendBox } from './cutinLayout';
import { friendNameOf, workNo, workSrcOf, workTitleOf } from './cutinWork';
describe('anchor and content', () => {
  it('friendBox: from the head top down, centred on the circle', () => {
    const r = friendBox({ screenX: 100, screenY: 300, headTopY: 240 });
    expect(r.y).toBe(240);
    expect(r.x + r.w / 2).toBeCloseTo(100);
    expect(r.h).toBeGreaterThanOrEqual(60);
  });
  it('the title and picture follow the preview card numbering', () => {
    const n = workNo(3, 2);
    expect(n).toBe(17);
    expect(workTitleOf(n).length).toBeGreaterThan(0);
    expect(workSrcOf(n)).toMatch(/^\/planets\/cast\/.+\/art\.webp$/);
    expect(friendNameOf(-1)).toBeTruthy();
  });
});

import { wideBandRect } from './cutinLayout';
describe('centre layout (gold sweep, thumbnail in the middle)', () => {
  const wb = wideBandRect(screen);
  const ctxAt2 = (cx: number, top: number): LayoutCtx => ({ screen, friend: { x: cx - 40, y: top, w: 80, h: 130 }, hud, band: wb, d: CUTIN_D });
  it('the band is full width, near the top, off the thumb zone; the thumbnail top clears the HUD', () => {
    expect(wb.x).toBe(0);
    expect(wb.w).toBe(screen.w);
    expect(hit(wb, thumbZone(screen))).toBe(false);
    const l = layoutCutin('centre', ctxAt2(195, 520));
    expect(l.thumb.cy - CUTIN_D / 2).toBeGreaterThanOrEqual(60);
  });
  for (const [name, ctx] of [['centre', ctxAt2(195, 520)], ['left', ctxAt2(40, 420)], ['right', ctxAt2(350, 420)], ['high left', ctxAt2(40, 140)]] as const)
    it(`${name}: centred on the band, inside it vertically, clear of the bust, friend and thumb zone`, () => {
      const l = layoutCutin('centre', ctx);
      const b = box(l);
      expect(l.fallback).toBe(false);
      expect(b.x).toBeGreaterThanOrEqual(wb.x + FACE_W);
      expect(b.x + b.w).toBeLessThanOrEqual(screen.w);
      expect(hit(b, ctx.friend)).toBe(false);
      expect(hit(b, thumbZone(screen))).toBe(false);
      expect(l.thumb.cy).toBeGreaterThan(wb.y);
      expect(l.thumb.cy).toBeLessThan(wb.y + wb.h);
      expect(Math.abs(l.thumb.cx - screen.w / 2)).toBeLessThanOrEqual(CUTIN_D);
    });
  it('exactly centred when nothing is in the way', () => {
    expect(layoutCutin('centre', ctxAt2(195, 520)).thumb.cx).toBe(195);
  });
  it('a friend high at the centre: the thumbnail steps aside or is flagged, never off screen', () => {
    const l = layoutCutin('centre', ctxAt2(195, 150));
    const b = box(l);
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(screen.w);
  });
});

import { SWIPE_PX, cardRect, cutinMode } from './cutinLayout';
describe('tap card (pattern A)', () => {
  it('mode: card by default, gold with ?cutin=gold, off with ?cutin=off', () => {
    expect(cutinMode('?world=meadow')).toBe('card');
    expect(cutinMode('?cutin=gold')).toBe('gold');
    expect(cutinMode('?cutin=off')).toBe('off');
    expect(cutinMode('?cutin=0')).toBe('off');
  });
  it('the card is ~64% wide, around 52% down, and leaves the hero (73% down) free, on common phones', () => {
    for (const [w, h] of [[390, 844], [360, 740], [430, 932], [375, 667]]) {
      const c = cardRect({ w, h });
      expect(c.d).toBeGreaterThanOrEqual(Math.round(w * 0.6));
      expect(c.d).toBeLessThanOrEqual(Math.round(w * 0.66));
      expect(c.cx).toBe(w / 2);
      expect(c.cy - c.d / 2).toBeGreaterThan(70);
      expect(c.cy + c.d / 2 + 96).toBeLessThanOrEqual(h * 0.73 + 1);
    }
    { const r = cardRect({ w: 390, h: 844 }).cy / 844; expect(r).toBeGreaterThan(0.44); expect(r).toBeLessThanOrEqual(0.52); }
  });
  it('swipe threshold', () => expect(SWIPE_PX).toBe(40));
});
