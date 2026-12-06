import { describe, expect, it } from 'vitest';
import { MARS_COLOURS, MARS_RIDER_KEY, MARS_ROOM_DESIGNS, marsColourOf, marsColourOfHsl, marsRiderRecordOf, marsRiderToMake, marsRiderViewOf, roomOfPerson } from './marsRider';

describe('client 2026-12-06: a member\'s Mars rider (GPT Sunburst), colour and theater room', () => {
  it('the 10 member colours are the day-2 palette without おまかせ', () => {
    expect(MARS_COLOURS).toEqual(['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'purple', 'pink', 'white', 'black']);
  });

  it('the colour is the day-2 pick; おまかせ → the one measured from the look; else stable per person', () => {
    expect(marsColourOf({ colour: 'pink', measured: 'blue', id: 'u1' })).toBe('pink');
    expect(marsColourOf({ colour: 'omakase', measured: 'blue', id: 'u1' })).toBe('blue');
    expect(marsColourOf({ colour: 'omakase', id: 'u1' })).toBe(marsColourOf({ id: 'u1' }));
    expect(MARS_COLOURS).toContain(marsColourOf({ id: 'u1' }));
    expect(marsColourOfHsl(120, 0.6, 0.5)).toBe('green');
    expect(marsColourOfHsl(0, 0, 0.9)).toBe('white');
    expect(marsColourOfHsl(30, 0.5, 0.1)).toBe('black');
  });

  it("the room is the person's colour in one of the 8 designs, fixed per person, spread across them", () => {
    expect(roomOfPerson('p1', 'red')).toBe(roomOfPerson('p1', 'red'));
    expect(roomOfPerson('p1', 'red').endsWith('-red')).toBe(true);
    expect(MARS_ROOM_DESIGNS).toContain(roomOfPerson('p1', 'red').split('-')[0]);
    expect(new Set(Array.from({ length: 200 }, (_, i) => roomOfPerson(`p${i}`, 'sky'))).size).toBe(8);
    expect(roomOfPerson('p1', 'blue', ['c'])).toBe('c-blue');
  });

  it('the painted rider is shown only for the look worn now and its own colour', () => {
    const look = 'https://x/look.png';
    const json = { [MARS_RIDER_KEY]: JSON.stringify({ of: look, colour: 'sky', url: 'https://x/rider.png' }) };
    expect(marsRiderViewOf('u1', look, json, 'sky')).toEqual({ colour: 'sky', url: 'https://x/rider.png' });
    // おまかせ: the colour measured when painted
    expect(marsRiderViewOf('u1', look, json, 'omakase')).toEqual({ colour: 'sky', url: 'https://x/rider.png' });
    // a new day-2 colour: the empty disc of it until repainted
    expect(marsRiderViewOf('u1', look, json, 'pink')).toEqual({ colour: 'pink', url: null });
    expect(marsRiderViewOf('u1', 'https://x/other.png', json, 'sky').url).toBeNull();
    expect(marsRiderViewOf('u1', look, null, 'red')).toEqual({ colour: 'red', url: null });
    expect(marsRiderRecordOf({ [MARS_RIDER_KEY]: 'not json' })).toBeNull();
    // a phase-2 UFO record (no colour) is not a rider
    expect(marsRiderRecordOf({ [MARS_RIDER_KEY]: JSON.stringify({ of: look, ufo: '01', url: 'u' }) })).toBeNull();
  });

  it('painted until done, failed, or out of tries; a new look or colour paints again', () => {
    expect(marsRiderToMake(null, 'L')).toBe(true);
    expect(marsRiderToMake({ of: 'L', colour: 'red', url: 'u' }, 'L', 'red')).toBe(false);
    expect(marsRiderToMake({ of: 'L', colour: 'red', failed: true }, 'L')).toBe(false);
    expect(marsRiderToMake({ of: 'L', colour: 'red', tries: 2 }, 'L')).toBe(false);
    expect(marsRiderToMake({ of: 'L', colour: 'red', tries: 1 }, 'L')).toBe(true);
    expect(marsRiderToMake({ of: 'old', colour: 'red', url: 'u' }, 'L')).toBe(true);
    expect(marsRiderToMake({ of: 'L', colour: 'red', url: 'u' }, 'L', 'blue')).toBe(true);
  });
});
