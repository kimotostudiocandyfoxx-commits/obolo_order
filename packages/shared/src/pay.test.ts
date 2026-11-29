import { describe, expect, it } from 'vitest';
import { isActiveMember, membershipEnded } from './membership';
import { addMonths, findOrderPass, isMinorPayer, orderNoticeOf, ORDER_PASSES, passMonthsDue, passSpan } from './pay';

describe('order passes (client 2026-11-29)', () => {
  it('¥88 a month: 88 / 176 / 264 / 528 / 1,056', () => {
    expect(ORDER_PASSES.map((p) => [p.months, p.priceJpy])).toEqual([
      [1, 88],
      [2, 176],
      [3, 264],
      [6, 528],
      [12, 1056],
    ]);
    expect(findOrderPass('pass6')?.months).toBe(6);
    expect(findOrderPass('pass4')).toBeUndefined();
  });

  it('addMonths keeps the day, or the month end', () => {
    expect(addMonths(new Date('2026-01-31T03:00:00Z'), 1).toISOString()).toBe('2026-02-28T03:00:00.000Z');
    expect(addMonths(new Date('2026-11-29T00:00:00Z'), 12).toISOString()).toBe('2027-11-29T00:00:00.000Z');
  });

  it('stacks onto the remaining pass time and onto an active subscription period end', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(passSpan(2, now).endsAt.toISOString()).toBe('2027-02-01T00:00:00.000Z');
    const until = new Date('2026-12-20T00:00:00Z');
    expect(passSpan(1, now, until)).toEqual({ startsAt: until, endsAt: new Date('2027-01-20T00:00:00Z') });
    const subEnd = new Date('2026-12-25T00:00:00Z');
    expect(passSpan(1, now, until, subEnd).startsAt).toEqual(subEnd);
    // an ended pass in the past does not move the start
    expect(passSpan(1, now, new Date('2026-11-01T00:00:00Z')).startsAt).toEqual(now);
  });

  it('the first month at purchase, the next on each month boundary', () => {
    const start = new Date('2026-12-01T00:00:00Z');
    expect(passMonthsDue(start, 3, new Date('2026-11-20T00:00:00Z'))).toBe(1);
    expect(passMonthsDue(start, 3, new Date('2026-12-31T23:59:59Z'))).toBe(1);
    expect(passMonthsDue(start, 3, new Date('2027-01-01T00:00:00Z'))).toBe(2);
    expect(passMonthsDue(start, 3, new Date('2027-05-01T00:00:00Z'))).toBe(3);
    expect(passMonthsDue(start, 1, new Date('2028-01-01T00:00:00Z'))).toBe(1);
  });

  it('a valid pass counts like an active subscription; after it the member is a 住人 again', () => {
    const at = '2026-11-01T00:00:00Z';
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 1000).toISOString();
    expect(isActiveMember({ orderedAt: at, subscriptionStatus: 'pass', orderUntil: future })).toBe(true);
    expect(isActiveMember({ orderedAt: at, subscriptionStatus: 'pass', orderUntil: past })).toBe(false);
    expect(membershipEnded({ orderedAt: at, subscriptionStatus: 'pass', orderUntil: past })).toBe(true);
    // a cancelled subscription with a pass still running
    expect(isActiveMember({ orderedAt: at, subscriptionStatus: 'canceled', orderUntil: future })).toBe(true);
  });

  it('notice: from 3 days before, and on the last day (Japan time)', () => {
    const until = new Date('2026-12-10T03:00:00Z'); // 12:00 JST on the 10th
    expect(orderNoticeOf(until, new Date('2026-12-06T03:00:00Z'))).toBeNull();
    expect(orderNoticeOf(until, new Date('2026-12-07T01:00:00Z'))).toBe('soon');
    expect(orderNoticeOf(until, new Date('2026-12-09T20:00:00Z'))).toBe('today');
    expect(orderNoticeOf(until, new Date('2026-12-10T04:00:00Z'))).toBeNull();
  });

  it('under 18 by birth year', () => {
    const now = new Date('2026-11-29T00:00:00Z');
    expect(isMinorPayer(2009, now)).toBe(true);
    expect(isMinorPayer(2008, now)).toBe(false);
    expect(isMinorPayer(null, now)).toBe(true);
  });
});
