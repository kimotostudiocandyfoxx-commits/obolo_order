import { describe, expect, it } from 'vitest';
import { HOME_PLANETS } from './planetHomeConfig';
import { PLANET_HOMES_ON_BY_DEFAULT, planetHomeIsNew } from './planetHomesSwitch';

describe('client 2026-11-29: the new homes on every planet, from one list in the code (web and API alike)', () => {
  it('the list: all eight planets', () => {
    expect([...PLANET_HOMES_ON_BY_DEFAULT]).toEqual([...HOME_PLANETS]);
    expect([...PLANET_HOMES_ON_BY_DEFAULT]).toEqual(['saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus']);
  });

  it('nothing set: every planet shows the new home', () => {
    for (const p of HOME_PLANETS) expect(planetHomeIsNew(p, {}), p).toBe(true);
    for (const v of [undefined, null, '', 'old']) for (const p of HOME_PLANETS) expect(planetHomeIsNew(p, { all: v, only: v, except: v }), p).toBe(true);
  });

  it('the variables still work as documented: _OLD takes one back (whatever else says), _NEW and all=new change nothing more', () => {
    expect(HOME_PLANETS.filter((p) => !planetHomeIsNew(p, { except: 'saturn, Jupiter' }))).toEqual(['saturn', 'jupiter']);
    expect(planetHomeIsNew('pluto', { except: 'pluto' })).toBe(false);
    expect(planetHomeIsNew('pluto', { all: 'new', except: 'Pluto' })).toBe(false);
    // named in both lists: the screen of before (the careful side)
    expect(planetHomeIsNew('venus', { only: 'venus', except: 'venus' })).toBe(false);
    expect(HOME_PLANETS.filter((p) => planetHomeIsNew(p, { all: 'new' }))).toEqual([...HOME_PLANETS]);
    expect(HOME_PLANETS.filter((p) => planetHomeIsNew(p, { only: 'saturn' }))).toEqual([...HOME_PLANETS]);
  });
});
