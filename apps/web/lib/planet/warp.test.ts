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

import { arcLayout, arcPoint, arcSize, arcItemAt } from './warp';
describe('the carousel arc (owner 12/19: a gentle rainbow, centre biggest and highest)', () => {
  for (const [name, w, h] of [['phone-s', 360, 640], ['phone', 390, 844], ['phone-land', 844, 390], ['tablet', 820, 1180], ['tablet-land', 1180, 820], ['square', 800, 800], ['desktop', 1440, 900], ['tv', 1920, 1080]] as const) {
    it(`${name}: tap sizes, crest highest, clear of the HUD and the sky planet, on screen`, () => {
      const t = tokensFor(w, h), a = arcLayout({ w, h, tapMin: t.tapMin, uiScale: t.uiScale, tv: t.cls === 'tv' });
      const disc = skyDiscSpot(t, { u: 0.7, v: 0.16, size: 0.17 }, h * 0.3);
      expect(a.big).toBeGreaterThanOrEqual(t.cls === 'tv' ? 100 : 78);
      for (let d = -3; d <= 3; d++) {
        const p = arcPoint(a, d), s = arcSize(a, d);
        expect(s).toBeGreaterThanOrEqual(t.cls === 'tv' ? 72 : 56);
        if (d) expect(p.y).toBeGreaterThan(arcPoint(a, 0).y);
        if (d) expect(s).toBeLessThan(arcSize(a, 0));
        // clear of the sky planet and the top HUD (pouch / map column end ~ 200 px x uiScale)
        expect(Math.hypot(p.x - disc.x, p.y - disc.y)).toBeGreaterThan(s / 2 + disc.d / 2);
        expect(p.y - s / 2).toBeGreaterThan(10 + HUD_RIGHT.h * t.uiScale * (p.x + s / 2 > w - HUD_RIGHT.w * t.uiScale ? 1 : 0));
        expect(p.y + s / 2).toBeLessThan(h);
        // neighbours do not overlap
        const q = arcPoint(a, d + 1);
        expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan((s + arcSize(a, d + 1)) / 2 - 2);
      }
      expect(arcItemAt(a, 4, 9, arcPoint(a, 0).x, arcPoint(a, 0).y)).toBe(4);
      expect(arcItemAt(a, 4, 9, arcPoint(a, 1).x, arcPoint(a, 1).y)).toBe(5);
    });
  }
});

import { currentHost, setCurrentHost, visitPlanet } from './warp';
import { mockPlazaProvider, type PlazaProvider } from './plazas';
describe('warping as a guest (owner 12/19: the same host, on the chosen planet)', () => {
  it('at home: lands in your own マイ＜惑星名＞', () => {
    expect(visitPlanet(null, 'mercury', mockPlazaProvider)).toEqual({ kind: 'go', host: null, banner: 'マイマーキュリー' });
    expect(warpUrl('mercury', '?debug=1')).toBe('/lab/planet/mercury?debug=1');
  });
  it("in ミオ's Jupiter plaza: warping to Mercury lands in ミオ's Mercury plaza (?plaza kept, banner ＜名前＞の＜惑星名＞)", () => {
    setCurrentHost('mio');
    expect(currentHost()).toBe('mio');
    const l = visitPlanet(currentHost(), 'mercury', mockPlazaProvider);
    expect(l).toEqual({ kind: 'go', host: 'mio', banner: 'ミオのマーキュリー' });
    expect(warpUrl('mercury', '?plaza=mio&start=sky&hint=off', 'mio')).toBe('/lab/planet/mercury?hint=off&plaza=mio');
    setCurrentHost(null);
  });
  it('a host with ダチのみ on that planet (viewer not ダチ): a calm note, no warp', () => {
    const p: PlazaProvider = { ...mockPlazaProvider, get: (id, planet) => { const u = mockPlazaProvider.get(id, planet); return u && planet === 'mercury' ? { ...u, friendsOnly: true, dachi: false } : u; } };
    const l = visitPlanet('haru', 'mercury', p);
    expect(l.kind).toBe('friendsOnly');
    expect(l.kind === 'friendsOnly' && l.note).toContain('ダチだけ');
  });
  it('a host the provider does not know falls back to your own plaza', () => {
    const none: PlazaProvider = { ...mockPlazaProvider, get: () => null };
    expect(visitPlanet('nobody', 'jupiter', none)).toEqual({ kind: 'go', host: null, banner: 'マイジュピター' });
  });
});
