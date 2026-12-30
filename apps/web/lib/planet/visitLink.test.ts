import { describe, expect, it } from 'vitest';
import { friendVisitHref, offersVisit } from './visitLink';

const ID = '38305864-7bee-545e-a0e6-7b34cc4bbfba';
describe('たずねる (friend visit button)', () => {
  it('new world: the meadow IS /jupiter, so the address is just ?plaza=; world off: the meadow switch rides along so the visit still works', () => {
    expect(friendVisitHref(ID, { newWorld: true })).toBe(`/jupiter?plaza=${ID}`);
    expect(friendVisitHref(ID, { newWorld: false })).toBe(`/jupiter?meadow=1&plaza=${ID}`);
    expect(friendVisitHref(ID, { planet: 'mercury', newWorld: true })).toBe(`/mercury?plaza=${ID}`);
  });
  it('no button without a real id or on a planet without plaza visits; the viewer\'s own row never gets one', () => {
    for (const bad of [null, undefined, '', 'friend1', 'x'.repeat(36)]) expect(friendVisitHref(bad as string, { newWorld: true }), String(bad)).toBeNull();
    expect(friendVisitHref(ID, { planet: 'saturn', newWorld: true })).toBeNull();
    expect(offersVisit({ id: ID }, 'jupiter')).toBe(true);
    expect(offersVisit({ id: ID, mine: true }, 'jupiter')).toBe(false);
    expect(offersVisit({ id: ID }, 'mars')).toBe(false);
    expect(offersVisit({ id: null }, 'jupiter')).toBe(false);
  });
  it('visible whether or not the friend has a flying work (the rule does not look at works at all)', () => {
    expect(friendVisitHref(ID, { newWorld: true })).not.toBeNull();
  });
});
