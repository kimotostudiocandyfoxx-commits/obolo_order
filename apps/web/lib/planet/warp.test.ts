import { describe, expect, it } from 'vitest';
import { PLANETS, PLANET_IDS } from './planets';
import { WARP_ORDER, carouselAt, confirmCentre, destKind, dragIndex, openPlanets, preloadFor, snapAfterDrag, stepCarousel, tapItem, warpNext, warpUrl, warping, type WarpState } from './warp';
import { HUD_RIGHT, MIN_D, discTapR, skyDiscSpot } from './skyDisc';
import { tokensFor } from '../screen/screenClass';

describe('the planet carousel', () => {
  it('lists the Moon at one end and all 8 planets once', () => {
    expect(WARP_ORDER[0]).toBe('moon');
    expect(WARP_ORDER).toHaveLength(9);
    expect(new Set(WARP_ORDER.slice(1))).toEqual(new Set(PLANET_IDS));
  });
  it('only Jupiter and Mercury are open now; the flag is per planet data', () => {
    expect(openPlanets().sort()).toEqual(['jupiter', 'mercury']);
    for (const id of PLANET_IDS) expect(typeof PLANETS[id].available).toBe('boolean');
  });
  it('opens centred on the planet you are on', () => {
    expect(WARP_ORDER[carouselAt('jupiter').index]).toBe('jupiter');
    expect(WARP_ORDER[carouselAt('mercury').index]).toBe('mercury');
  });
  it('steps one at a time and stops at both ends (no wrap)', () => {
    let c = carouselAt('mercury');
    c = stepCarousel(c, -1);
    expect(WARP_ORDER[c.index]).toBe('moon');
    expect(stepCarousel(c, -1).index).toBe(0);
    c = { index: WARP_ORDER.length - 1 };
    expect(stepCarousel(c, 5).index).toBe(WARP_ORDER.length - 1);
  });
  it('snaps a slide to a whole item, a flick carries further, rubber band past the ends', () => {
    const j = carouselAt('jupiter').index;
    expect(snapAfterDrag(j, -90, 88, 0)).toBe(j + 1); // dragged left one pitch: the next planet
    expect(snapAfterDrag(j, -30, 88, 0)).toBe(j); // not far enough
    expect(snapAfterDrag(j, -30, 88, -0.8)).toBeGreaterThan(j); // a quick flick
    expect(snapAfterDrag(0, 400, 88, 2)).toBe(0);
    expect(dragIndex(0, 88, 88)).toBeCloseTo(-0.3);
  });
  it('classifies destinations and confirms only open planets that are not here', () => {
    expect(destKind('jupiter', 'jupiter')).toBe('here');
    expect(destKind('mercury', 'jupiter')).toBe('open');
    expect(destKind('saturn', 'jupiter')).toBe('locked');
    expect(destKind('moon', 'jupiter')).toBe('moon');
    expect(confirmCentre(carouselAt('mercury'), 'jupiter')).toEqual({ kind: 'warp', to: 'mercury' });
    expect(confirmCentre(carouselAt('jupiter'), 'jupiter')).toEqual({ kind: 'close' });
    expect(confirmCentre(carouselAt('saturn'), 'jupiter')).toEqual({ kind: 'none' });
    expect(confirmCentre({ index: 0 }, 'jupiter')).toEqual({ kind: 'moon' });
  });
  it('a side item tapped slides to the centre without choosing it', () => {
    const c = tapItem(carouselAt('jupiter'), WARP_ORDER.indexOf('mercury'));
    expect(WARP_ORDER[c.index]).toBe('mercury');
  });
  it('preloads only an open planet that is not here', () => {
    expect(preloadFor(carouselAt('mercury'), 'jupiter')).toBe('mercury');
    expect(preloadFor(carouselAt('jupiter'), 'jupiter')).toBeNull();
    expect(preloadFor(carouselAt('saturn'), 'jupiter')).toBeNull();
    expect(preloadFor({ index: 0 }, 'jupiter')).toBeNull();
  });
});

describe('the warp state machine', () => {
  it('runs idle -> picking -> cover -> swap -> reveal -> idle', () => {
    let w: WarpState = { s: 'idle' };
    w = warpNext(w, { e: 'open' });
    expect(w.s).toBe('picking');
    w = warpNext(w, { e: 'go', to: 'mercury', here: 'jupiter', t: 0 });
    expect(w).toMatchObject({ s: 'cover', to: 'mercury' });
    expect(warping(w)).toBe(true);
    w = warpNext(w, { e: 'covered', t: 520 });
    expect(w.s).toBe('swap');
    w = warpNext(w, { e: 'ready', t: 900 });
    expect(w).toMatchObject({ s: 'reveal', tSwap: 520, tReady: 900 });
    w = warpNext(w, { e: 'done', t: 1320 });
    expect(w.s).toBe('idle');
  });
  it('ignores what is out of order: no double warp, no reopen mid-warp, no warp to here / locked', () => {
    const p: WarpState = { s: 'picking' };
    expect(warpNext(p, { e: 'go', to: 'jupiter', here: 'jupiter', t: 0 })).toBe(p);
    expect(warpNext(p, { e: 'go', to: 'saturn', here: 'jupiter', t: 0 })).toBe(p);
    const c = warpNext(p, { e: 'go', to: 'mercury', here: 'jupiter', t: 0 });
    expect(warpNext(c, { e: 'go', to: 'mercury', here: 'jupiter', t: 1 })).toBe(c);
    expect(warpNext(c, { e: 'open' })).toBe(c);
    expect(warpNext(c, { e: 'close' })).toBe(c);
    expect(warpNext({ s: 'idle' }, { e: 'covered', t: 0 })).toEqual({ s: 'idle' });
    expect(warpNext(p, { e: 'close' })).toEqual({ s: 'idle' });
  });
  it('a wipe that gives up waiting (2.6 s) still ends the warp', () => {
    const s: WarpState = { s: 'swap', to: 'mercury', t0: 0, tSwap: 500 };
    expect(warpNext(s, { e: 'done', t: 3500 }).s).toBe('idle');
  });
  it('arrives at the planet plaza URL, dropping start spots and visits but keeping lab flags', () => {
    expect(warpUrl('mercury', '?start=sky&visit=friend1&plaza=mio&tree=ramen&debug=1&hint=off')).toBe('/lab/planet/mercury?debug=1&hint=off');
    expect(warpUrl('jupiter', '?world=meadow')).toBe('/lab/planet/jupiter');
  });
});

describe('the sky planet spot (owner 12/19: a bit right, moderate height, thumb reach)', () => {
  const spec = { u: 0.7, v: 0.16, size: 0.17 };
  const hudClear = (s: { x: number; y: number; d: number }, w: number, k: number) => !(s.x + s.d / 2 > w - HUD_RIGHT.w * k && s.y - s.d / 2 < 10 + HUD_RIGHT.h * k);
  for (const [name, w, h, hz] of [['phone', 390, 844, 250], ['phone-s', 360, 640, 200], ['phone-land', 844, 390, 170], ['tablet', 820, 1180, 350], ['tablet-land', 1180, 820, 300], ['square', 800, 800, 280], ['desktop', 1440, 900, 330], ['tv', 1920, 1080, 400]] as const) {
    it(`${name}: right of centre, above the horizon, clear of the HUD, big enough to tap`, () => {
      const t = tokensFor(w, h), s = skyDiscSpot(t, spec, hz);
      expect(s.x).toBeGreaterThan(w / 2);
      expect(s.y + s.d / 2).toBeLessThanOrEqual(hz + s.d * 0.3 + 0.5);
      expect(s.y - s.d / 2).toBeGreaterThan(0);
      expect(s.d).toBeGreaterThanOrEqual(MIN_D);
      expect(discTapR(s.d) * 2).toBeGreaterThanOrEqual(56);
      expect(hudClear(s, w, t.uiScale)).toBe(true);
    });
  }
});
