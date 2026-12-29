import { describe, expect, it } from 'vitest';
import { destRow, destinationById, destinations } from './destinations';
import type { SkyPlanet } from './planets';
const P = (id: string, released: boolean): SkyPlanet => ({ id: id as SkyPlanet['id'], nameJa: id, icon: `/${id}.webp`, sky: { az: 0, el: 0, size: 1 }, released, route: `/${id}` });
describe('rocket destinations', () => {
  it('today: Jupiter and the Earth (not-ready planets are hidden)', () => { expect(destinations().map((d) => d.id)).toEqual(['jupiter', 'earth']); });
  it('a planet appears by itself when it is released, in the data order, the Earth stays last', () => {
    expect(destinations([P('jupiter', true), P('mercury', false)]).map((d) => d.id)).toEqual(['jupiter', 'earth']);
    expect(destinations([P('jupiter', true), P('mercury', true)]).map((d) => d.id)).toEqual(['jupiter', 'mercury', 'earth']);
    expect(destinations([P('jupiter', false), P('mercury', false)]).map((d) => d.id)).toEqual(['earth']);
  });
  it('the Earth is the temple, without an icon file', () => { const e = destinationById('earth')!; expect(e.route).toBe('/temple'); expect(e.icon).toBeNull(); expect(e.kind).toBe('earth'); });
  it('lookup and the centre of the row', () => {
    expect(destinationById('mercury')).toBeNull();
    expect(destRow('earth').centre).toBe(1); expect(destRow('jupiter').centre).toBe(0); expect(destRow(null).centre).toBe(0); expect(destRow('zzz').centre).toBe(0);
  });
});
