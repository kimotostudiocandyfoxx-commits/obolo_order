import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MARS_SHOW_PIC } from './marsShow';
import { SURF, VENUS_SHOW_PIC, ribbonsIn } from './venusShow';

// quality pass 2026-12-08 (Saturn, Mars, Venus rides): the ride's vehicle is the home's, painted from behind
const pub = (u: string) => join(__dirname, '../../public', u);

describe('quality pass A1 — the rides', () => {
  it('ships the home vehicles from behind, the race gate and roadside, the Venus beacons', () => {
    for (const u of [
      '/planets/saturn/race/kart-back.webp',
      '/planets/saturn/race/gate.webp',
      ...['a', 'b', 'c', 'd'].map((k) => `/planets/saturn/race/side-${k}.webp`),
      MARS_SHOW_PIC.ufoBack,
      VENUS_SHOW_PIC.board,
      VENUS_SHOW_PIC.boardOld,
      ...VENUS_SHOW_PIC.beacons,
    ])
      expect(existsSync(pub(u)), u).toBe(true);
  });

  it("Venus: a station's beacon is seen beyond the ribbons' own reach", () => {
    expect(SURF.beaconBeyond).toBeGreaterThan(20);
    const near = ribbonsIn(1, SURF.far, 4);
    const withBeacons = ribbonsIn(1, SURF.far + SURF.beaconBeyond, 4);
    expect(withBeacons.length).toBeGreaterThan(near.length);
    // the same ribbons, in the same places, only more of them
    expect(withBeacons.slice(0, near.length)).toEqual(near);
  });
});
