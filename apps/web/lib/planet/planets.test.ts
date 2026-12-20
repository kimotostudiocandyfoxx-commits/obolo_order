import { describe, expect, it } from 'vitest';
import { FRIEND_KITS, PLANETS, PLANET_IDS, SONG_SAMPLE, growthStage, planetOf } from './planets';
import { currentPlanet, setCurrentPlanet } from './current';

describe('PlanetKit config (the owner table 2026-12-19)', () => {
  it('has all 8 planets with the table names and the template counts', () => {
    expect(PLANET_IDS).toHaveLength(8);
    const names = Object.fromEntries(PLANET_IDS.map((id) => [id, [PLANETS[id].kindJa, PLANETS[id].home.name, PLANETS[id].home.oshiName]]));
    expect(names).toEqual({
      jupiter: ['絵', 'マイツリー', '推しツリー'],
      saturn: ['声', 'マイレコード', '推しレコード'],
      mercury: ['曲', 'マイアイランド', '推しアイランド'],
      venus: ['ラジオ', 'マイドーム', '推しドーム'],
      pluto: ['本', 'マイ図書館', '推し図書館'],
      mars: ['映像', 'マイシアター', '推しシアター'],
      uranus: ['3Dデータ', 'マイアトリエ', '推しアトリエ'],
      neptune: ['ゲーム', 'マイシェル', '推しシェル'],
    });
    for (const id of PLANET_IDS) {
      expect(PLANETS[id].id).toBe(id);
      expect(PLANETS[id].caps).toEqual({ display: 88, oshi: 8, perOshi: 88, freshHours: 88 });
      expect(PLANETS[id].rider.form).toBe(id);
    }
  });
  it('Jupiter is the template (its own art, no tints); Mercury has its reef, Venus its cloud-terrace dome; the others borrow it with a placeholder look', () => {
    expect(PLANETS.jupiter.world).toMatchObject({ groundTint: null, discTint: null, placeholder: false });
    expect(PLANETS.jupiter.world.style ?? 'meadow').toBe('meadow');
    expect(PLANETS.mercury.world).toMatchObject({ placeholder: false, style: 'reef', groundTexDir: '/lab/planet/mercury/tex/' });
    expect(PLANETS.pluto.world).toMatchObject({ placeholder: false, style: 'library', wake: 'snow', groundTexDir: '/lab/planet/pluto/tex/' });
    expect(PLANETS.saturn.world).toMatchObject({ placeholder: false, style: 'dunes', groundTexDir: '/lab/planet/saturn/tex/' });
    expect(PLANETS.venus.world).toMatchObject({ placeholder: false, style: 'dome', wake: 'cloud', explore: false, groundTexDir: '/lab/planet/venus/tex/' });
    for (const id of PLANET_IDS.filter((x) => x !== 'jupiter' && x !== 'mercury' && x !== 'pluto' && x !== 'saturn' && x !== 'venus')) expect(PLANETS[id].world.placeholder).toBe(true);
  });
  it('every planet names a simplified friend kit (Jupiter winged, Mercury jelly, Venus cloudseat, the rest borrow winged until theirs is made)', () => {
    for (const id of PLANET_IDS) expect(FRIEND_KITS).toContain(PLANETS[id].rider.friendKit);
    expect(PLANETS.jupiter.rider.friendKit).toBe('winged');
    expect(PLANETS.mercury.rider).toMatchObject({ friendKit: 'jelly', heroKeep: true });
    expect(PLANETS.pluto.rider.friendKit).toBe('crescent');
    expect(PLANETS.saturn.rider.friendKit).toBe('ring');
    expect(PLANETS.venus.rider).toMatchObject({ friendKit: 'cloudseat', heroKeep: true });
    expect(PLANETS.jupiter.rider.heroKeep).toBeFalsy();
  });
  it('falls back to Jupiter for anything unknown, and the current planet defaults to Jupiter', () => {
    expect(planetOf('comet').id).toBe('jupiter');
    expect(planetOf(null).id).toBe('jupiter');
    expect(currentPlanet().id).toBe('jupiter');
    expect(setCurrentPlanet('mars').id).toBe('mars');
    expect(currentPlanet().theme).toBe('mars');
    setCurrentPlanet('nope');
    expect(currentPlanet().id).toBe('jupiter');
  });

  it('grows the My-○○ in 8 stages at 1, 3, 6, 11, 20, 33, 55, 88 works on every planet (owner 2026-12-19)', () => {
    for (const id of PLANET_IDS) expect(PLANETS[id].growth).toEqual({ stages: 8, thresholds: [1, 3, 6, 11, 20, 33, 55, 88] });
    expect([0, 1, 2, 3, 5, 6, 10, 11, 19, 20, 32, 33, 54, 55, 87, 88, 200].map((n) => growthStage('jupiter', n))).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
    expect(growthStage('mercury', 20)).toBe(5);
    expect(growthStage('nope', 3)).toBe(2);
  });
  it('Mercury samples songs as the owner decided (tap card 3 s, for-sale teaser 5 s, the whole song only in rooms / Moon / Showtime)', () => {
    expect(PLANETS.mercury.sample).toEqual({ tapSec: 3, saleSec: 5, showSec: 15, fullIn: ['room', 'oshiRoom', 'moon'] });
    expect(SONG_SAMPLE.tapSec).toBe(3);
    expect(PLANETS.jupiter.sample).toBeUndefined();
    expect(PLANETS.mercury.oshiWords).toHaveLength(8);
  });
  it('maps the 8 member colours to the 8 planets, one each (owner 12/19)', () => {
    expect(Object.fromEntries(PLANET_IDS.map((id) => [id, PLANETS[id].planetColor]))).toEqual({
      jupiter: 'wakaba', saturn: 'tamago', mercury: 'mint', venus: 'coral', pluto: 'fuji', mars: 'sakura', uranus: 'sky', neptune: 'ruri',
    });
    expect(new Set(PLANET_IDS.map((id) => PLANETS[id].planetColor)).size).toBe(8);
  });
});
