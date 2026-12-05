import { describe, expect, it } from 'vitest';
import { GACHA_PALETTE } from './lookGacha';
import { RECORD_COLOURS } from './planetHome';
import { autoRecordColour, nearestRecordColour, recordColourOfHex } from './recordColour';

const ids = RECORD_COLOURS.map((c) => c.id) as string[];

describe('client 2026-12-05: the Saturn record colour is decided automatically', () => {
  it('a hex maps to the nearest record colour; dark or grey is black', () => {
    expect(recordColourOfHex('#ff6fc0')).toBe('pink');
    expect(recordColourOfHex('#3fe0b8')).toBe('mint');
    expect(recordColourOfHex('#4aa8ff')).toBe('sky');
    expect(recordColourOfHex('#ffc040')).toBe('gold');
    expect(recordColourOfHex('#9b7bff')).toBe('lavender');
    expect(recordColourOfHex('#111111')).toBe('black');
    expect(recordColourOfHex('#888888')).toBe('black');
  });
  it('every day-2 palette colour gives a record colour; おまかせ (no hex) falls back to the id', () => {
    for (const c of GACHA_PALETTE) expect(ids).toContain(autoRecordColour({ colour: c.id, id: 'u1' }));
  });
  it('without a colour: the look hue, then a stable hash (never black)', () => {
    expect(autoRecordColour({ hue: 150, id: 'x' })).toBe(nearestRecordColour(150));
    const a = autoRecordColour({ id: 'member-42' });
    expect(a).toBe(autoRecordColour({ id: 'member-42' }));
    expect(a).not.toBe('black');
    expect(autoRecordColour({ colour: 'not-a-colour', id: 'member-42' })).toBe(a);
  });
});
