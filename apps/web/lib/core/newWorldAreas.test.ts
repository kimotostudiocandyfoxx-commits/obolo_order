import { describe, expect, it } from 'vitest';
import { NEW_WORLD_AREAS, NEW_WORLD_AREA_IDS, newWorldArea, parseAreaList, resolveArea, type AreaId } from './newWorldAreas';

/** the areas and their defaults, written out: adding an area without adding it HERE (and giving it a default and a flip condition) fails this test */
const EXPECTED: Record<AreaId, { default: boolean; followsMaster: boolean }> = {
  moonEntry: { default: false, followsMaster: true },
  templeEntry: { default: false, followsMaster: true },
  rocketJourneys: { default: false, followsMaster: true },
  jupiterMeadow: { default: false, followsMaster: true },
  mercuryReef: { default: false, followsMaster: false },
  saturnScene: { default: false, followsMaster: false },
  saturnExplore: { default: false, followsMaster: false },
  venusHall: { default: false, followsMaster: false },
  plutoLibrary: { default: false, followsMaster: false },
  neptuneBubble: { default: false, followsMaster: false },
  uranusBalloon: { default: false, followsMaster: false },
  marsTheatre: { default: false, followsMaster: false },
  friendsChat3d: { default: false, followsMaster: true },
  oldScreensRetired: { default: false, followsMaster: false },
};
describe('new-world areas', () => {
  it('lists exactly the expected areas, each with a default, the master rule and a documented flip condition', () => {
    expect([...NEW_WORLD_AREA_IDS].sort()).toEqual(Object.keys(EXPECTED).sort());
    for (const id of NEW_WORLD_AREA_IDS) {
      const d = NEW_WORLD_AREAS[id];
      expect({ default: d.default, followsMaster: d.followsMaster }).toEqual(EXPECTED[id]);
      expect(typeof d.default).toBe('boolean');
      expect(d.flip.length).toBeGreaterThan(20); expect(d.what.length).toBeGreaterThan(10);
    }
  });
  it('with nothing set every area is off (today\'s behaviour)', () => { for (const id of NEW_WORLD_AREA_IDS) { expect(resolveArea(id)).toBe(false); expect(newWorldArea(id)).toBe(false); } });
  it('the master turns on the areas that follow it, not the others', () => {
    for (const id of NEW_WORLD_AREA_IDS) expect(resolveArea(id, { master: true })).toBe(EXPECTED[id].followsMaster);
  });
  it('the list flips one area; "-name" turns it off even under the master; unknown names are ignored', () => {
    expect(resolveArea('mercuryReef', { list: 'mercuryReef' })).toBe(true);
    expect(resolveArea('jupiterMeadow', { list: 'mercuryReef' })).toBe(false);
    expect(resolveArea('jupiterMeadow', { list: '-jupiterMeadow', master: true })).toBe(false);
    expect(resolveArea('saturnScene', { list: ' saturnScene , nope ,-' })).toBe(true);
    expect(parseAreaList('a,-b,jupiterMeadow,-moonEntry')).toEqual({ jupiterMeadow: true, moonEntry: false });
    expect(parseAreaList(undefined)).toEqual({});
  });
});
