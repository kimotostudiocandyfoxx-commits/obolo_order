import { describe, expect, it } from 'vitest';
import { PLANETS } from '@/lib/planet/planets';
import { showtimeThemeOf } from './theme';

describe('showtimeThemeOf', () => {
  it('Jupiter keeps the meadow and the cloud seats', () => {
    expect(showtimeThemeOf(PLANETS.jupiter)).toEqual({ background: 'meadow', seat: 'cloud', tint: null, rider: { form: 'jupiter', friendKit: 'winged' } });
  });
  it('Mercury gets the reef, shell seats and its jelly rider', () => {
    const t = showtimeThemeOf(PLANETS.mercury);
    expect(t.background).toBe('reef');
    expect(t.seat).toBe('shell');
    expect(t.rider).toEqual({ form: 'mercury', friendKit: 'jelly' });
  });
  it('a placeholder planet borrows the meadow with its ground tint', () => {
    const t = showtimeThemeOf(PLANETS.mars);
    expect(t.background).toBe('meadow');
    expect(t.tint).toBe(PLANETS.mars.world.groundTint);
  });
  it('the config hook wins over the world style', () => {
    expect(showtimeThemeOf({ ...PLANETS.mercury, showtime: { background: 'meadow', seat: 'cloud' } })).toMatchObject({ background: 'meadow', seat: 'cloud' });
  });
});
