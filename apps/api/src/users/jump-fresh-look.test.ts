import { describe, expect, it } from 'vitest';
import { FIRST_LOOK_KEYS } from './users.service';

/**
 * Client playtest 2026-11-30: a jump back to day 1 or 2 (the tester's 〔N日目〕, the operator's /lab) kept the look
 * confirmed in the earlier run, so day 2's look-making answered 「この姿は、もう決まっています」 / LOOK_LOCKED instead of
 * running. The jump forgets these story values; nothing else.
 */
describe('a jump to day 1–2 forgets the first journey’s look', () => {
  it('the confirmation, its mana, the rounds of steps and the day-2 look answer', () => {
    for (const k of ['look.confirmed', 'look.confirmed.mana', 'steps.self', 'steps.bati', 'd2.look']) expect(FIRST_LOOK_KEYS.test(k), k).toBe(true);
  });
  it('keeps the rest (the birth year, consent, the look pictures, other days)', () => {
    for (const k of ['birthYear', 'consent.media', 'look.standee', 'look.icon', 'look.history', 'd3.look', 'd1.choice1', 'talk.me']) expect(FIRST_LOOK_KEYS.test(k), k).toBe(false);
  });
});
