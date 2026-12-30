import { describe, expect, it } from 'vitest';
import { destRow, destinationById, destinations } from './destinations';
import type { SkyPlanet } from './planets';
const P = (id: string, released: boolean): SkyPlanet => ({ id: id as SkyPlanet['id'], nameJa: id, icon: `/${id}.webp`, sky: { az: 0, el: 0, size: 1 }, released, route: `/${id}` });
describe('rocket destinations', () => {
  it('today: Jupiter, Mercury and the Earth (not-ready planets are hidden; owner 2026-12-30: Mercury is a destination)', () => { expect(destinations().map((d) => d.id)).toEqual(['jupiter', 'mercury', 'earth']); });
  it('a planet appears by itself when it is released, in the data order, the Earth stays last', () => {
    expect(destinations([P('jupiter', true), P('mercury', false)]).map((d) => d.id)).toEqual(['jupiter', 'earth']);
    expect(destinations([P('jupiter', true), P('mercury', true)]).map((d) => d.id)).toEqual(['jupiter', 'mercury', 'earth']);
    expect(destinations([P('jupiter', false), P('mercury', false)]).map((d) => d.id)).toEqual(['earth']);
  });
  it('the Earth is the temple, without an icon file', () => { const e = destinationById('earth')!; expect(e.route).toBe('/temple'); expect(e.icon).toBeNull(); expect(e.kind).toBe('earth'); });
  it('from Jupiter: the Moon and the Earth (the planet you stand on is never offered); other released planets join in data order', () => {
    expect(destinations(undefined, 'jupiter').map((d) => d.id)).toEqual(['moon', 'mercury', 'earth']);
    expect(destinations(undefined, 'mercury').map((d) => d.id)).toEqual(['moon', 'jupiter', 'earth']);
    expect(destinations([P('jupiter', true), P('mercury', true)], 'jupiter').map((d) => d.id)).toEqual(['moon', 'mercury', 'earth']);
    expect(destinations([P('jupiter', true), P('mercury', true)], 'mercury').map((d) => d.id)).toEqual(['moon', 'jupiter', 'earth']);
  });
  it('the Earth lands in the start-flow hall (?arrive=1); the Moon is a destination from the planets only', () => {
    expect(destinationById('earth')!.arriveRoute).toBe('/temple/start?arrive=1'); expect(destinationById('moon')!.kind).toBe('moon');
    expect(destinations().some((d) => d.id === 'moon')).toBe(false);
  });
  it('lookup and the centre of the row', () => {
    expect(destinationById('mercury')?.route).toBe('/lab/planet/mercury'); expect(destinationById('saturn')).toBeNull();
    expect(destRow('earth').centre).toBe(2); expect(destRow('jupiter').centre).toBe(0); expect(destRow(null).centre).toBe(0); expect(destRow('zzz').centre).toBe(0);
  });
});
