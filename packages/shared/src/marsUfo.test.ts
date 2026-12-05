import { describe, expect, it } from 'vitest';
import { MARS_ROOMS, MARS_UFO_CATALOG, MARS_UFO_KEY, marsUfoRecordOf, marsUfoToMake, marsUfoViewOf, roomOfPerson, ufoOfLook } from './marsUfo';

describe('client 2026-12-05: a member\'s Mars UFO and theater room', () => {
  it('the UFO is one of the sixteen, fixed per member and look; a new look may change it', () => {
    const a = ufoOfLook('u1', 'https://x/look.png');
    expect(MARS_UFO_CATALOG).toContain(a);
    expect(ufoOfLook('u1', 'https://x/look.png')).toBe(a);
    const seen = new Set(Array.from({ length: 200 }, (_, i) => ufoOfLook(`u${i}`, 'L')));
    expect(seen.size).toBeGreaterThan(10);
  });

  it('the room is one of the painted rooms, fixed per person, spread across them', () => {
    expect(roomOfPerson('p1')).toBe(roomOfPerson('p1'));
    expect(MARS_ROOMS).toContain(roomOfPerson('p1'));
    expect(new Set(Array.from({ length: 200 }, (_, i) => roomOfPerson(`p${i}`))).size).toBeGreaterThan(12);
    expect(roomOfPerson('p1', ['03'])).toBe('03');
  });

  it('the painted UFO is shown only for the look worn now and its own catalog UFO', () => {
    const look = 'https://x/look.png';
    const ufo = ufoOfLook('u1', look);
    const json = { [MARS_UFO_KEY]: JSON.stringify({ of: look, ufo, url: 'https://x/ufo.png' }) };
    expect(marsUfoViewOf('u1', look, json)).toEqual({ ufo, url: 'https://x/ufo.png' });
    expect(marsUfoViewOf('u1', 'https://x/other.png', json).url).toBeNull();
    expect(marsUfoViewOf('u1', look, null)).toEqual({ ufo, url: null });
    expect(marsUfoRecordOf({ [MARS_UFO_KEY]: 'not json' })).toBeNull();
  });

  it('painted until done, failed, or out of tries', () => {
    expect(marsUfoToMake(null, 'L')).toBe(true);
    expect(marsUfoToMake({ of: 'L', ufo: '01', url: 'u' }, 'L')).toBe(false);
    expect(marsUfoToMake({ of: 'L', ufo: '01', failed: true }, 'L')).toBe(false);
    expect(marsUfoToMake({ of: 'L', ufo: '01', tries: 2 }, 'L')).toBe(false);
    expect(marsUfoToMake({ of: 'L', ufo: '01', tries: 1 }, 'L')).toBe(true);
    expect(marsUfoToMake({ of: 'old', ufo: '01', url: 'u' }, 'L')).toBe(true);
  });
});
