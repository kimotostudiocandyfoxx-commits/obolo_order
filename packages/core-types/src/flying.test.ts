import { describe, expect, it } from 'vitest';
import { FLY_MS, flyUntil, isFlying } from './flying';
import { ageBandOf } from './age';
import { growthStage, kindsOfPlanet, planetOfKind, isReleasedPlanet, WORK_KINDS } from './planets';
import { MARKET_FEE_BPS, splitMarketFee } from './fee';

const T0 = Date.parse('2026-12-20T00:00:00Z');
describe('88 h life', () => {
  it('87:59 flying, 88:00 not', () => {
    expect(isFlying(T0, T0 + FLY_MS - 60_000)).toBe(true);
    expect(isFlying(T0, T0 + FLY_MS - 1)).toBe(true);
    expect(isFlying(T0, T0 + FLY_MS)).toBe(false);
    expect(isFlying(null, T0)).toBe(false);
  });
  it('flyUntil', () => expect(flyUntil(T0).getTime()).toBe(T0 + 88 * 3600_000));
});
describe('planets', () => {
  it('every kind has one planet; only jupiter and mercury released', () => {
    for (const k of WORK_KINDS) expect(planetOfKind[k]).toBeTruthy();
    expect(kindsOfPlanet('jupiter')).toEqual(['art']);
    expect(kindsOfPlanet('mercury')).toEqual(['song']);
    expect(['jupiter', 'mercury'].every(isReleasedPlanet)).toBe(true);
    expect(isReleasedPlanet('saturn')).toBe(false);
  });
  it('growth stage thresholds', () => {
    expect([0, 1, 2, 3, 5, 6, 10, 11, 19, 20, 32, 33, 54, 55, 87, 88, 200].map(growthStage)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
  });
});
describe('fee and age', () => {
  it('8 yen -> 0.64 / 7.36', () => {
    expect(MARKET_FEE_BPS).toBe(800);
    expect(splitMarketFee(8)).toEqual({ feeHundredths: 64, sellerHundredths: 736 });
  });
  it('age band uses the lower possible age', () => {
    const now = new Date('2026-12-20T00:00:00Z');
    expect(ageBandOf(null, now)).toBeNull();
    expect(ageBandOf(2012, now)).toBe('u15');
    expect(ageBandOf(2011, now)).toBe('u15'); // 14 or 15
    expect(ageBandOf(2010, now)).toBe('15-17');
    expect(ageBandOf(2008, now)).toBe('15-17');
    expect(ageBandOf(2007, now)).toBe('18+');
  });
});
