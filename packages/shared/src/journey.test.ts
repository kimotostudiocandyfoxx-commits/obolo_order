import { describe, expect, it } from 'vitest';
import { JOURNEY, JOURNEY_DONE, JOURNEY_LAST_DAY, JOURNEY_PAYMENT, journeyMeta, journeyWaitSkippable, nextJourneyDay, NO_SKIP_INTO_DAYS, planetIsOpen, planetOpenDay } from './journey';

describe('journey (eleven days, story M-R341)', () => {
  it('days 1..10 visit Earth, the Moon, Saturn, Jupiter, Mercury, Mars, Venus, Pluto, Neptune, Uranus; day 11 is the Sun', () => {
    expect(JOURNEY.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(JOURNEY.map((d) => d.planet)).toEqual(['earth', 'moon', 'saturn', 'jupiter', 'mercury', 'mars', 'venus', 'pluto', 'neptune', 'uranus']);
    expect(JOURNEY_LAST_DAY).toBe(10);
    expect(JOURNEY_PAYMENT).toBe(11);
    expect(JOURNEY_DONE).toBe(12);
    expect(journeyMeta(3)?.guides).toContain('たこ焼きシスター');
    expect(journeyMeta(8)?.title).toContain('早送り');
    expect(journeyMeta(9)?.guides).toContain('オニモンク');
    expect(journeyMeta(10)?.guides).toContain('MONBAN');
  });
  it('decision C (M-R460): after day 8 (the fast-forward) comes the Sun day; 9 and 10 are not played on the first trip', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(nextJourneyDay)).toEqual([2, 3, 4, 5, 6, 7, 8, 11, 11, 11, 12]);
  });
  it('the outer planets open together on day 8, the fast-forward through them (decision C), an Obolo Order or not', () => {
    expect([planetOpenDay('pluto'), planetOpenDay('neptune'), planetOpenDay('uranus')]).toEqual([8, 8, 8]);
    expect(planetOpenDay('venus')).toBeUndefined();
    expect(planetIsOpen('pluto', 7)).toBe(false);
    expect(planetIsOpen('pluto', 8)).toBe(true);
    expect(planetIsOpen('neptune', 8)).toBe(true);
    expect(planetIsOpen('uranus', 8)).toBe(true);
    // everyone whose journey is done (the accounts of before too) has all three
    for (const p of ['pluto', 'neptune', 'uranus']) expect(planetIsOpen(p, JOURNEY_DONE)).toBe(true);
    expect(planetIsOpen('saturn', 1)).toBe(true);
    expect(planetIsOpen('uranus', null)).toBe(true);
  });
});

describe('the wait between days (client 2026-11-28)', () => {
  it('M-R423: every wait can be skipped (before: not at the end of days 3 and 6)', () => {
    expect(NO_SKIP_INTO_DAYS).toEqual([]);
    const skippable = Array.from({ length: JOURNEY_PAYMENT }, (_, i) => i + 1).filter(journeyWaitSkippable);
    expect(skippable).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(journeyWaitSkippable(JOURNEY_DONE)).toBe(false);
    expect(journeyWaitSkippable(0)).toBe(false);
  });
});


describe('client 2026-12-03: the first trip (never refused for lack of mana)', () => {
  it('from day 1 until Obolo Order or the Sun day finished', async () => {
    const { onFirstTrip } = await import('./journey');
    const { decideCharge } = await import('./makeConfirm');
    expect(onFirstTrip({ orderedAt: null, journeyDay: 4 })).toBe(true);
    expect(onFirstTrip({ orderedAt: null, journeyDay: 11 })).toBe(true);
    expect(onFirstTrip({ orderedAt: null, journeyDay: 12 })).toBe(false);
    expect(onFirstTrip({ orderedAt: '2026-12-03T00:00:00Z', journeyDay: 6 })).toBe(false);
    expect(onFirstTrip(null)).toBe(false);
    expect(decideCharge({ kind: 'song', required: false, balance: 0, applied: false, price: 5, defer: true })).toEqual({ do: 'charge', amount: 5, short: true });
    expect(decideCharge({ kind: 'song', required: false, balance: 0, applied: false, price: 5 })).toEqual({ error: 'NO_MANA' });
  });
});
