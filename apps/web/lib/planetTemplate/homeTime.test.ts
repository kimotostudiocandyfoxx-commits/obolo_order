import { describe, expect, it } from 'vitest';
import { realTimeOfDay } from '@/lib/bati/showBati';
import { BANDS, HOME_NATIVE, hasBand, homeBand, objectLight, pinnedBand, setBackgroundAt } from './homeTime';
import TOD from '../../public/planets/home-set/tod.json';

const at = (h: number) => new Date(2026, 11, 8, h, 30);

describe('the homes follow the real time (step 4)', () => {
  it('bands by the local hour: 朝 5–10 · 昼 10–16 · 夕 16–19 · 夜 19–5', () => {
    expect([4, 5, 9, 10, 15, 16, 18, 19, 23, 0].map((h) => realTimeOfDay(at(h)))).toEqual([
      'night', 'morning', 'morning', 'day', 'day', 'evening', 'evening', 'night', 'night', 'night',
    ]);
  });

  it("Bati's choice wins over the real time for the visit", () => {
    expect(homeBand('day', null)).toBe('day');
    expect(homeBand('day', 'night')).toBe('night');
  });

  it('a home shows its own painting in its own band, and the relit plate where one is painted', () => {
    for (const planet of Object.keys(HOME_NATIVE) as (keyof typeof HOME_NATIVE)[]) {
      const own = HOME_NATIVE[planet];
      expect(setBackgroundAt(planet, 'p', own)).toBe(`/planets/home-set/${planet}-p.webp`);
      expect(hasBand(planet, 'p', own)).toBe(true);
      for (const band of BANDS) {
        const painted = ((TOD as Record<string, Record<string, string[]>>)[planet]?.p ?? []).includes(band);
        if (band !== own) expect(setBackgroundAt(planet, 'p', band)).toBe(painted ? `/planets/home-set/tod/${planet}-p-${band}.webp` : `/planets/home-set/${planet}-p.webp`);
      }
    }
  });

  it('the cut-outs are relit only away from their own band, and nights stay lit (no heavy darkening)', () => {
    expect(objectLight('mercury', 'night')).toBeNull();
    const n = objectLight('saturn', 'night')!;
    expect(n.blend).toBe('multiply');
    expect(n.alpha).toBeLessThan(0.5);
    expect(objectLight('mars', 'day')!.filter).toMatch(/brightness\(1\.1/);
  });

  it('a band can be pinned from the address for checking', () => {
    expect(pinnedBand('?tod=night')).toBe('night');
    expect(pinnedBand('?x=1&tod=morning')).toBe('morning');
    expect(pinnedBand('?tod=noon')).toBeNull();
    expect(pinnedBand('')).toBeNull();
  });
});
