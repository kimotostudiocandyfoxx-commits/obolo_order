import { describe, expect, it } from 'vitest';
import { JUMP_MIN_PX, PLANETS, jumpModeFrom, jumpToast, pickSky, pickerRow, planetById, releasedPlanets, skyDrift, skyScore, skyTapAllowed, withSky } from './planets';
import { tap, idle } from './tapLogic';

const J = { id: 'jupiter', x: 300, y: 120, rPx: 60, vis: true };
describe('planets list', () => {
  it('Jupiter and Mercury are released (Mercury: the 3D reef lab route), Earth is not a destination', () => {
    expect(releasedPlanets().map((p) => p.id)).toEqual(['jupiter', 'mercury']);
    expect(planetById('jupiter')?.route).toBe('/jupiter');
    expect(PLANETS.some((p) => (p.id as string) === 'earth')).toBe(false);
  });
  it('picker row centres the tapped planet', () => { expect(pickerRow('jupiter')).toMatchObject({ centre: 0 }); expect(pickerRow('zzz').row).toHaveLength(2); });
});
describe('jump mode', () => {
  it('real navigation only with ?jump=1', () => { expect(jumpModeFrom('1')).toBe('real'); expect(jumpModeFrom('0')).toBe('trial'); expect(jumpModeFrom(null)).toBe('trial'); });
  it('trial toast', () => expect(jumpToast(PLANETS[0])).toBe('ジュピターへ(ためし)'));
});
describe('sky hit-test', () => {
  it('hits inside the radius, misses outside, never off screen', () => {
    expect(pickSky(310, 130, [J])).toBe('jupiter');
    expect(pickSky(300 + 61, 120, [J])).toBeNull();
    expect(pickSky(300, 120, [{ ...J, vis: false }])).toBeNull();
  });
  it('a small planet still has a 64 px target', () => {
    const s = { ...J, rPx: 10 };
    expect(skyScore(300 + JUMP_MIN_PX / 2 - 1, 120, s)).toBeLessThan(1);
    expect(skyScore(300 + JUMP_MIN_PX / 2 + 1, 120, s)).toBeGreaterThan(1);
  });
  it('friends, Bati, Bluena, pad and sofa win over the sky; ground / none give way', () => {
    for (const k of ['friend', 'bati', 'bluena', 'pad', 'sofa']) expect(withSky({ kind: k }, 'jupiter').kind).toBe(k);
    expect(withSky({ kind: 'ground' }, 'jupiter')).toEqual({ kind: 'planet', id: 'jupiter' });
    expect(withSky({ kind: 'none' }, null).kind).toBe('none');
  });
});
describe('state gating', () => {
  const ok = { phase: 'plaza' as const, chat: false, padOpen: false, pickerOpen: false };
  it('only on the plaza with nothing open', () => {
    expect(skyTapAllowed(ok)).toBe(true);
    expect(skyTapAllowed({ ...ok, phase: 'seated' })).toBe(false);
    expect(skyTapAllowed({ ...ok, chat: true })).toBe(false);
    expect(skyTapAllowed({ ...ok, padOpen: true })).toBe(false);
    expect(skyTapAllowed({ ...ok, pickerOpen: true })).toBe(false);
  });
  it('a planet tap changes no tap-logic state (no dash, no chat)', () => {
    const r = tap(idle, { kind: 'planet', id: 'jupiter' }, 'plaza', null, 0);
    expect(r.effect).toEqual({ type: 'openPlanet', id: 'jupiter' });
    expect(r.state).toBe(idle);
    expect(tap(idle, { kind: 'planet', id: 'jupiter' }, 'seated', null, 0).effect.type).toBe('none');
    expect(tap({ last: null, chat: { kind: 'bati' } }, { kind: 'planet', id: 'jupiter' }, 'plaza', null, 0).effect.type).toBe('none');
  });
  it('drift is static when reduced', () => { expect(skyDrift(50, true)).toEqual({ az: 0, el: 0 }); expect(Math.abs(skyDrift(30, false).az)).toBeLessThan(0.02); });
});
