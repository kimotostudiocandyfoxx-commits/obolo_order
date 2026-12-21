import { describe, expect, it } from 'vitest';
import { SKY_PAL, hexRgb, skyDiscPx, skyEntrance, skyLayout, skyZoneHit, SKY_TOP, SKY_BOT, skyBotTop, skyIsWide, skyLookFrom, skySrcFrom, skyStyleFrom, SKY_VARIANTS } from './skyLook';

describe('skyEntrance', () => {
  it('starts hidden and slightly small, ends fully shown at scale 1', () => {
    const a = skyEntrance(0, false), b = skyEntrance(1, false);
    expect(a.fade).toBe(0); expect(a.scale).toBeCloseTo(0.92, 5); expect(a.rise).toBeGreaterThan(0);
    expect(b.fade).toBe(1); expect(b.scale).toBe(1); expect(b.rise).toBe(0);
  });
  it('never shrinks below 0.92 or exceeds 1, and only grows', () => {
    let prev = 0;
    for (let i = 0; i <= 50; i++) { const s = skyEntrance(i / 50, false).scale; expect(s).toBeGreaterThanOrEqual(0.92); expect(s).toBeLessThanOrEqual(1); expect(s).toBeGreaterThanOrEqual(prev); prev = s; }
  });
  it('reduced motion: no rise, no scale, just a fade', () => { const m = skyEntrance(0.5, true); expect(m.rise).toBe(0); expect(m.scale).toBe(1); expect(m.fade).toBe(0.5); });
});

describe('the planet stays a sphere', () => {
  const screens: [string, number, number][] = [['iphone 390', 390, 844], ['iphone 360', 360, 800], ['iphone 430', 430, 932], ['ipad portrait', 820, 1180], ['ipad landscape', 1180, 820]];
  for (const [name, W, H] of screens) {
    it(`${name}: width / height of the disc is ~1 at every entrance step and for the neighbours`, () => {
      for (const pos of ['top', 'bottom'] as const) {
      const L = skyLayout(W, H, pos);
      for (let i = 0; i <= 10; i++) {
        const e = skyEntrance(i / 10, false), r = L.R * e.scale, y = L.cy - e.rise * L.R;
        for (const off of [-1, 0, 1]) { const d = skyDiscPx(W, H, off * L.spacing, y, r); expect(d.w / d.h).toBeGreaterThan(0.93); expect(d.w / d.h).toBeLessThan(1.07); }
      }
      }
    });
  }
});

describe('palettes', () => {
  it('are valid hex colours', () => { for (const pal of Object.values(SKY_PAL)) for (const c of Object.values(pal)) expect(hexRgb(c).every((v) => v >= 0 && v <= 255 && !Number.isNaN(v))).toBe(true); });
});

describe('skyStyleFrom', () => { it('defaults to 1 and accepts 1..4 only', () => { expect(skyStyleFrom('')).toBe(1); expect(skyStyleFrom('?skystyle=3')).toBe(3); expect(skyStyleFrom('?skystyle=4')).toBe(4); expect(skyStyleFrom('?skystyle=9')).toBe(1); }); });

describe('skyLookFrom / skySrcFrom', () => {
  it('parses styles and the style-1 variants', () => {
    expect(skyLookFrom('?skystyle=1c')).toEqual({ style: 1, variant: 'c' });
    expect(skyLookFrom('?s1=e')).toEqual({ style: 1, variant: 'e' });
    expect(skyLookFrom('?skystyle=2a')).toEqual({ style: 2, variant: '' });
    expect(skyLookFrom('?skystyle=zz')).toEqual({ style: 1, variant: '' });
    expect(Object.keys(SKY_VARIANTS)).toHaveLength(6);
  });
  it('knows the image source flags', () => { expect(skySrcFrom('?skysrc=img')).toBe('img'); expect(skySrcFrom('?skysrc=imgbase')).toBe('imgbase'); expect(skySrcFrom('')).toBe('proc'); });
});

describe('top layout', () => {
  for (const [W, H] of [[390, 844], [360, 800], [430, 932], [820, 1180], [1180, 820]] as const) {
    it(`${W}x${H}: the whole planet is on screen, inside the swipe zone, and its neighbours peek in or sit clear`, () => {
      const L = skyLayout(W, H, 'top'), pxPerUnit = H / (2 * L.halfH), top = (L.halfH - (L.cy + L.R)) * pxPerUnit, bottom = (L.halfH - (L.cy - L.R)) * pxPerUnit;
      expect(top).toBeGreaterThan(0); expect(bottom).toBeLessThan(H * SKY_TOP.zoneBottom);
      expect(2 * L.R * pxPerUnit).toBeLessThanOrEqual(W * 0.85);
      const nearEdge = (L.spacing - L.R) * pxPerUnit; // the neighbour's near edge, from the centre line
      expect(nearEdge).toBeGreaterThan(L.R * pxPerUnit * 0.99); // never overlaps the planet
    });
  }
  it('the swipe zone: top band for the top layout, bottom band for the bottom one', () => { expect(skyZoneHit(100, 844, 'top')).toBe(true); expect(skyZoneHit(400, 844, 'top')).toBe(false); expect(skyZoneHit(800, 844, 'bottom')).toBe(true); expect(skyZoneHit(100, 844, 'bottom')).toBe(false); expect(skyZoneHit(300, 844, 'bottom')).toBe(false); });
});

describe('bottom layout (default)', () => {
  for (const [W, H] of [[390, 844], [360, 780], [430, 932], [820, 1180], [1180, 820]] as const) {
    it(`${W}x${H}: the planet's top edge is where skyBotTop says, it fits the width, the swipe zone covers it, neighbours never overlap it`, () => {
      const L = skyLayout(W, H, 'bottom'), k = H / (2 * L.halfH), topPx = (L.halfH - (L.cy + L.R)) * k;
      expect(topPx / H).toBeCloseTo(skyBotTop(W, H), 2);
      expect(topPx).toBeGreaterThanOrEqual(H * (skyIsWide(W, H) ? SKY_BOT.zoneTopWide : SKY_BOT.zoneTop));
      expect(2 * L.R * k).toBeLessThanOrEqual(W * 0.83);
      expect(L.spacing).toBeGreaterThanOrEqual(1.9 * L.R); // the neighbour (drawn a little smaller) touches at most
      if (W / H < 0.8) { const peek = W / 2 - (L.spacing - L.R * 0.94) * k; expect(peek).toBeGreaterThan(20); }
    });
  }
});
