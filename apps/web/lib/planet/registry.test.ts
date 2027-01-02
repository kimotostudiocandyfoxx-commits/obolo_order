import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGISTRY, REGISTRY_IDS, corePlanetIds, departurePlanetIds, landingPlanetIds, registryOf, rocketListed, sceneLive, skyPlanetIds } from './registry';
import { PLANETS, PLANET_IDS } from './planets';
import { CORE_PLANETS } from '@/lib/core/corePlazaProvider';
import { PLANETS as SKY, releasedPlanets } from '@/lib/moon3d/planets';
import { destinations } from '@/lib/moon3d/destinations';
import { ROCKET_DEPART_PLANETS } from '@/lib/moon3d/departure';
import { PLANET_SLOTS } from '@/lib/moon3d/planetFurniture';
import { SCENE_BATI } from '@/lib/follower/placement';
import { saturnPlayOn } from '@/lib/saturnplay/flag';
import { VISIT_PLANETS } from '@/lib/planet/visitLink';
import { resolveArea } from '@/lib/core/newWorldAreas';
import { PLANET_HOMES_ON_BY_DEFAULT } from '@/lib/planetHomes';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), '../..', rel), 'utf8');
const listOf = (src: string, name: string) => { const m = src.match(new RegExp(`${name}[^=]*=\\s*\\[([^\\]]*)\\]`)); return (m?.[1] ?? '').split(',').map((s) => s.replace(/['"\s]/g, '')).filter(Boolean); };

describe('planet registry', () => {
  it('is the one list of planet ids: registry == PLANET_IDS (web) == PLANET_IDS (core-types)', () => {
    expect([...REGISTRY_IDS].sort()).toEqual([...PLANET_IDS].sort());
    const T = read('packages/core-types/src/planets.ts');
    expect(listOf(T, 'export const PLANET_IDS').sort()).toEqual([...PLANET_IDS].sort());
  });
  it('available == PLANETS[].available, and only Jupiter and Mercury are available today', () => {
    for (const id of PLANET_IDS) expect(PLANETS[id].available).toBe(REGISTRY[id].available);
    expect(PLANET_IDS.filter((i) => REGISTRY[i].available).sort()).toEqual(['jupiter', 'mercury']);
  });
  it('the core mirrors: releasedPlanets == server released, FLAGGED_PLANETS == server flagged, the core flag name', () => {
    const T = read('packages/core-types/src/planets.ts');
    expect(listOf(T, 'export const releasedPlanets').sort()).toEqual(REGISTRY_IDS.filter((i) => REGISTRY[i].server === 'released').sort());
    expect(listOf(T, 'export const FLAGGED_PLANETS').sort()).toEqual(REGISTRY_IDS.filter((i) => REGISTRY[i].server === 'flagged').sort());
    const O = read('apps/core/src/planets/open.ts');
    for (const id of REGISTRY_IDS.filter((i) => REGISTRY[i].server === 'flagged')) expect(O).toContain(`${id}: cfg.${id.toUpperCase()}_ENABLED`);
  });
  it('CORE_PLANETS and the visit list are the registry\'s coreProvider planets', () => {
    expect([...CORE_PLANETS]).toEqual(corePlanetIds());
    expect([...VISIT_PLANETS]).toEqual(corePlanetIds());
  });
  it('the sky list and the rocket destinations derive from it: Jupiter, Mercury, Earth (owner 2026-12-30)', () => {
    expect(SKY.map((p) => p.id)).toEqual(skyPlanetIds());
    expect(releasedPlanets().map((p) => p.id)).toEqual(['jupiter', 'mercury']);
    expect(destinations().map((d) => d.id)).toEqual(['jupiter', 'mercury', 'earth']);
    expect(destinations(undefined, 'jupiter').map((d) => d.id)).toEqual(['moon', 'mercury', 'earth']);
    expect(destinations(undefined, 'mercury').map((d) => d.id)).toEqual(['moon', 'jupiter', 'earth']);
  });
  it('Mercury: a destination whatever the cutover area says; the area only decides the production route; its target is the 3D reef lab page', () => {
    expect(rocketListed('mercury')).toBe(true);
    expect(rocketListed('mercury', () => false)).toBe(true);
    expect(SKY.find((p) => p.id === 'mercury')!.route).toBe('/lab/planet/mercury');
    expect(REGISTRY.mercury.entry).toEqual({ route: '/mercury', area: 'mercuryReef' });
    expect(sceneLive('mercury')).toBe(false); // /mercury is still the old world
    expect(rocketListed('saturn', () => true)).toBe(false); // no sky entry, never a destination yet
    expect(rocketListed('venus', () => true)).toBe(false);
    expect(rocketListed('pluto', () => true)).toBe(false); // closed: no sky entry, never a destination yet
    expect(rocketListed('neptune', () => true)).toBe(false); // closed: no sky entry, never a destination yet
  });
  it('rocket flags: departure list from the registry (Jupiter + Mercury); landing: Jupiter (MeadowCanvas), Venus, Uranus and Neptune (their own scenes)', () => {
    expect([...ROCKET_DEPART_PLANETS]).toEqual(departurePlanetIds());
    expect(departurePlanetIds()).toEqual(['jupiter', 'mercury']);
    expect(landingPlanetIds()).toEqual(['jupiter', 'venus', 'pluto', 'uranus', 'neptune']); // Venus plays the landing in its own scene (components/venus, shared rocket.ts)
  });
  it('furniture slot and follower scene agree with their own modules', () => {
    for (const id of PLANET_IDS) {
      const e = REGISTRY[id];
      expect(e.furnitureSlot === 'none').toBe(!PLANET_SLOTS[id]);
      expect(e.furnitureSlot === 'provisional').toBe(!!PLANET_SLOTS[id]?.provisional);
      if (e.followers.scene) expect(Object.keys(SCENE_BATI)).toContain(e.followers.scene);
      expect((e.followers.mode as string) === 'none').toBe(e.followers.scene === null);
    }
  });
  it('Saturn\'s own web flag equals its cutover area by default and under the same env switch', () => {
    expect(saturnPlayOn({ search: '', env: undefined, store: null })).toBe(resolveArea('saturnScene'));
    expect(saturnPlayOn({ search: '', env: '1', store: null })).toBe(true);
  });
  it('the old new-home switch still lists every planet (it retires with the oldScreensRetired area)', () => {
    expect([...PLANET_HOMES_ON_BY_DEFAULT].sort()).toEqual([...PLANET_IDS].sort());
  });
  it('sceneLive follows the entry area (all off today)', () => {
    for (const id of PLANET_IDS) expect(sceneLive(id)).toBe(false);
    expect(sceneLive('jupiter', (a) => a === 'jupiterMeadow')).toBe(true);
    expect(registryOf('zzz')).toBeNull();
  });
});
