import { describe, expect, it } from 'vitest';
import { floorStart, beatHop, floorMotion } from './saturn';
import { BGM_LEVELS, BGM_LOOPS } from '@/lib/onboarding/media';
import {
  cuesFor,
  duckOf,
  DUCK_LONG,
  DUCK_VOICE,
  FEST_SCALE,
  festNotes,
  gridOf,
  JUPITER_ART_POP_MS,
  homeMusicOf,
  levelsOf,
  loopPos,
  MASTER_LEVEL,
  MUSIC_TRACK,
  musicOf,
  pickFestBpm,
  SATURN_LAND_MS,
  SOUND_PLANETS,
  thumpLevel,
  TRACK_BEATS,
  trackBeatAt,
  trackGain,
  workSoundOf,
  type SoundEvent,
} from './sound';

const sfx = (p: Parameters<typeof cuesFor>[0], e: SoundEvent) => cuesFor(p, e).map((c) => (c.at ? `${c.sfx}@${c.at}` : c.sfx));

describe('which event plays what (the prototype’s call sites)', () => {
  it('a tap on the home (M-R337, each scene its own): Saturn pops, Jupiter’s wings then the scroll’s pop, Mercury splashes, Mars a projector, Venus a radio tuning, Uranus the shop’s bell, Pluto a book opening, Neptune bubbles', () => {
    expect(sfx('saturn', 'tap')).toEqual(['pop']);
    expect(sfx('jupiter', 'tap')).toEqual(['flutter', `pop@${JUPITER_ART_POP_MS}`]);
    expect(sfx('mercury', 'tap')).toEqual(['splash']);
    expect(sfx('mars', 'tap')).toEqual(['projector']);
    expect(sfx('venus', 'tap')).toEqual(['tuning']);
    expect(sfx('uranus', 'tap')).toEqual(['bell']);
    expect(sfx('pluto', 'tap')).toEqual(['bookOpen']);
    expect(sfx('neptune', 'tap')).toEqual(['bubble']);
    // no planet falls back to the one chime for everything
    for (const p of SOUND_PLANETS) expect(sfx(p, 'tap')).not.toContain('chime');
  });
  it('▶: you jump out with a pop (Saturn: on landing), the view turns with a whoosh on every planet', () => {
    expect(sfx('saturn', 'playDance')).toEqual([`pop@${SATURN_LAND_MS}`]);
    expect(sfx('mercury', 'playDance')).toEqual(['pop']);
    for (const p of SOUND_PLANETS) expect(sfx(p, 'playTurn')).toEqual(['whoosh']);
  });
  it('▶ visitors: Jupiter and the five ring as each comes; Jupiter pops as the scroll opens, Mercury splashes at the pier, the five their own scene', () => {
    expect(sfx('jupiter', 'playVisit')).toEqual(['chime']);
    expect(sfx('venus', 'playVisit')).toEqual(['chime']);
    expect(sfx('mercury', 'playVisit')).toEqual([]);
    expect(sfx('jupiter', 'playOpen')).toEqual(['pop']);
    expect(sfx('mercury', 'playOpen')).toEqual(['splash']);
    expect(sfx('neptune', 'playOpen')).toEqual(['bubble']);
    expect(sfx('mars', 'playOpen')).toEqual(['projector']);
    expect(sfx('pluto', 'playOpen')).toEqual(['bookOpen']);
    expect(sfx('saturn', 'groovePop')).toEqual(['pop']);
    expect(sfx('jupiter', 'groovePop')).toEqual([]);
  });
  it('the profile whooshes open; its works: Saturn / Jupiter pop, the five their own scene', () => {
    for (const p of SOUND_PLANETS) expect(sfx(p, 'profile')).toEqual(['whoosh']);
    expect(sfx('saturn', 'profileWork')).toEqual(['pop']);
    expect(sfx('jupiter', 'profileWork')).toEqual(['pop']);
    expect(sfx('neptune', 'profileWork')).toEqual(['bubble']);
    expect(sfx('uranus', 'profileWork')).toEqual(['bell']);
    expect(sfx('mercury', 'profileWork')).toEqual([]);
  });
  it('the sky: whooshes for moving about, a splash at the shore, the work’s own sound, a chime for what is kept', () => {
    for (const e of ['skyOpen', 'skyLand', 'skyTrip', 'skyTripBack', 'skyShore'] as const) expect(sfx('mercury', e)).toEqual(['whoosh']);
    expect(sfx('jupiter', 'skyArrive')).toEqual(['splash']);
    expect(sfx('mercury', 'skyShow')).toEqual(['splash']);
    expect(sfx('saturn', 'skyShow')).toEqual(['splash', 'pop']);
    expect(sfx('jupiter', 'skyShow')).toEqual(['splash', 'chime']);
    expect(sfx('neptune', 'skyShow')).toEqual(['splash', 'chip']);
    expect(sfx('saturn', 'skyKeep')).toEqual(['chime']);
    // M-R337: ♡ is two gentle notes, not the chime
    for (const p of SOUND_PLANETS) expect(sfx(p, 'skyOshi')).toEqual(['heart']);
    // 07: the five skies follow the same rules (Neptune's work also bleeps)
    for (const p of ['mars', 'venus', 'uranus', 'pluto', 'neptune'] as const) {
      for (const e of ['skyOpen', 'skyLand', 'skyTrip', 'skyTripBack', 'skyShore'] as const) expect(sfx(p, e)).toEqual(['whoosh']);
      expect(sfx(p, 'skyArrive')).toEqual(['splash']);
      expect(sfx(p, 'skyShow')[0]).toBe('splash');
      expect(sfx(p, 'skyKeep')).toEqual(['chime']);
    }
  });
  it('a planet without the new home has no sounds', () => {
    expect(cuesFor('earth' as never, 'tap')).toEqual([]);
  });
});

describe('▶ music', () => {
  it('Saturn has the club, Jupiter the festival, the others none', () => {
    expect(musicOf('saturn')).toBe('club');
    expect(musicOf('jupiter')).toBe('festival');
    expect(musicOf('mercury')).toBeNull();
    expect(musicOf('neptune')).toBeNull();
  });
  it('Saturn’s music is the client’s (2026-11-30): its home "Neon Diner", the cypher on ▶; the others have no home music', () => {
    expect(homeMusicOf('saturn')).toBe('saturn-home');
    expect(MUSIC_TRACK.club).toBe('saturn-cypher');
    expect(MUSIC_TRACK.festival).toBeUndefined();
    for (const p of SOUND_PLANETS.filter((x) => x !== 'saturn')) expect(homeMusicOf(p)).toBeNull();
    for (const t of ['saturn-home', 'saturn-cypher']) {
      expect(BGM_LEVELS[t]).toBeGreaterThan(0);
      expect(BGM_LOOPS[t]).toBeTruthy();
    }
  });
  it('a file track is as loud as in the story (level × the mixer’s 0.8) and dips under a voice to ≥ 10 dB under it', () => {
    expect(trackGain(1) * MASTER_LEVEL).toBeCloseTo(0.8);
    // −11.8 dB under a voice (the cypher’s loud parts −15.3 LUFS → −27.1, the voices about −16)
    expect(20 * Math.log10(trackGain(1) * MASTER_LEVEL * DUCK_VOICE)).toBeLessThan(-11);
  });
  it('the cypher’s hop grid: every other beat of 171.7 BPM from 0.23 s, on through its loop', () => {
    const g = TRACK_BEATS['saturn-cypher'];
    const hop = (60 / 171.7) * 2;
    expect(trackBeatAt(0.1, g)).toBeNull();
    expect(trackBeatAt(0.231, g)).toBe(0);
    expect(trackBeatAt(0.23 + hop * 3 + 0.01, g)).toBe(3);
    const lp = BGM_LOOPS['saturn-cypher'];
    // the loop is a whole number of hops (80 bars): the count just after the jump is the one just before + 0…1
    const before = trackBeatAt(lp[1] - 0.001, g, lp)!;
    const after = trackBeatAt(lp[1] + 0.001, g, lp)!;
    expect(after - before).toBeGreaterThanOrEqual(0);
    expect(after - before).toBeLessThanOrEqual(1);
    expect(Math.abs((lp[1] - lp[0]) / hop - Math.round((lp[1] - lp[0]) / hop))).toBeLessThan(0.1);
    // and it keeps rising over passes
    expect(trackBeatAt(lp[1] + (lp[1] - lp[0]) * 2 + 1, g, lp)!).toBeGreaterThan(after);
  });
  it('a looping file’s position: straight on until its loop end, then inside the loop', () => {
    expect(loopPos(-1, 100)).toBe(0);
    expect(loopPos(30, 100, [20, 80])).toBe(30);
    expect(loopPos(85, 100, [20, 80])).toBe(25);
    expect(loopPos(145, 100, [20, 80])).toBe(25);
    expect(loopPos(130, 100)).toBe(30);
  });
  it('the festival: taiko on 1 and 3, the shaker between, the melody on the beats (up a step every other 4 bars)', () => {
    expect(festNotes(0).map((n) => n.kind)).toEqual(['taiko', 'pluck', 'pluck']);
    expect(festNotes(0)[0]).toEqual({ kind: 'taiko', v: 0.9 });
    expect(festNotes(4)[0]).toEqual({ kind: 'taiko', v: 0.5 });
    expect(festNotes(3)).toEqual([{ kind: 'shaker', v: 0.12 }]);
    expect(festNotes(2)).toEqual([{ kind: 'pluck', f: FEST_SCALE[2], v: 0.16 }]);
    expect(festNotes(34)).toEqual([{ kind: 'pluck', f: FEST_SCALE[3], v: 0.16 }]);
    expect(festNotes(0)[2]).toEqual({ kind: 'pluck', f: FEST_SCALE[0] / 2, v: 0.12 });
  });
  it('the festival’s grid and its random tempo', () => {
    expect(gridOf(120)).toEqual({ spb: 0.5, step: 0.25 });
    expect(pickFestBpm(0.5)).toBe(96);
  });
});

describe('the works are always clearly heard', () => {
  it('the music dips under a voice and goes quiet under a song / MV / radio', () => {
    expect(duckOf([])).toBe(1);
    expect(duckOf(['voice'])).toBe(DUCK_VOICE);
    expect(duckOf(['voice', 'long'])).toBe(DUCK_LONG);
    expect(DUCK_LONG).toBe(0);
  });
  it('a video, a loop or anything over 20 s is a long work; a short clip is a voice', () => {
    expect(workSoundOf({ video: true, loop: false, duration: 3 })).toBe('long');
    expect(workSoundOf({ video: false, loop: true, duration: NaN })).toBe('long');
    expect(workSoundOf({ video: false, loop: false, duration: 95 })).toBe('long');
    expect(workSoundOf({ video: false, loop: false, duration: 2.4 })).toBe('voice');
    expect(workSoundOf({ video: false, loop: false, duration: NaN })).toBe('voice');
  });
  it('the fireworks are softer while a song plays', () => {
    expect(thumpLevel(true)).toBeLessThan(thumpLevel(false));
  });
});

describe('the device’s settings', () => {
  it('the talk’s mute silences everything; the story mixer scales the effects and the music', () => {
    expect(levelsOf('1', null)).toEqual({ sfx: 0, music: 0 });
    expect(levelsOf(null, null)).toEqual({ sfx: 1, music: 1 });
    expect(levelsOf('0', JSON.stringify({ bgm: 0.4, se: 0 }))).toEqual({ sfx: 0, music: 0.5 });
    expect(levelsOf(null, '{broken')).toEqual({ sfx: 1, music: 1 });
  });
});

describe('Saturn: the kororins hop on the beat', () => {
  it('every other one on the floor hops on a beat; one in the air does not', () => {
    const a = { ...floorStart(0, 844), h: 0 };
    const b = { ...floorStart(1, 844), h: 0 };
    expect(beatHop(a, 0, 3, 4)).toBe(true);
    expect(a.vh).toBeGreaterThan(300);
    expect(beatHop(b, 1, 3, 4)).toBe(false);
    expect(b.vh).toBe(0);
    expect(beatHop(b, 1, 3, 5)).toBe(true);
    const up = { ...floorStart(2, 844), h: 40 };
    expect(beatHop(up, 2, 3, 4)).toBe(false);
  });
  it('the floor motion takes the beat', () => {
    expect(typeof floorMotion.beat).toBe('function');
  });
});
