import { describe, expect, it } from 'vitest';
import { ownFigureOrLook } from './people';

describe('client 2026-11-29: a member without planet figures still has a figure on their live homes', () => {
  const look = { lookChibi: 'https://x/chibi.png', lookStandee: 'https://x/standee.png' };

  it('the painted figure first', () => {
    expect(ownFigureOrLook({ ...look, planetFigures: { jupiter: 'https://x/f-jupiter.png' } as never }, 'jupiter')).toBe('https://x/f-jupiter.png');
  });

  it('none painted: the chibi of the look, else the look standing (not on Saturn or Mercury)', () => {
    for (const p of ['jupiter', 'mars', 'venus', 'pluto', 'neptune', 'uranus'] as const) {
      expect(ownFigureOrLook(look, p), p).toBe('https://x/chibi.png');
      expect(ownFigureOrLook({ lookStandee: 'https://x/standee.png' }, p), p).toBe('https://x/standee.png');
    }
    expect(ownFigureOrLook(look, 'saturn')).toBeNull();
    expect(ownFigureOrLook(look, 'mercury')).toBeNull();
    expect(ownFigureOrLook(null, 'pluto')).toBeNull();
    expect(ownFigureOrLook({}, 'pluto')).toBeNull();
  });
});
