import { describe, expect, it } from 'vitest';
import { canInvite } from './inviteGift';

describe('canInvite (M-R355: from the day after the Eclipse)', () => {
  const order = { orderedAt: '2026-11-20T00:00:00Z', subscriptionStatus: 'active' };
  const now = new Date('2026-11-29T12:00:00Z');

  it('closed on the journey, the Sun day included; open on the next day for an Obolo Order', () => {
    for (const d of [1, 5, 10, 11]) expect(canInvite({ ...order, journeyDay: d }, now)).toBe(false);
    expect(canInvite({ ...order, journeyDay: 12 }, now)).toBe(true);
  });

  it('residents and ended members: closed by default, open only when widened', () => {
    expect(canInvite({ orderedAt: null, journeyDay: 12 }, now)).toBe(false);
    expect(canInvite({ ...order, subscriptionStatus: 'canceled', journeyDay: 12 }, now)).toBe(false);
    expect(canInvite({ orderedAt: null, journeyDay: 12 }, now, 'residents')).toBe(true);
    expect(canInvite({ orderedAt: null, journeyDay: 11 }, now, 'residents')).toBe(false);
  });

  it('an Eclipse taken after the journey: from sys.invite_from on', () => {
    const story = { 'sys.invite_from': '2026-11-30T00:00:00Z' };
    expect(canInvite({ ...order, journeyDay: 12, story }, now)).toBe(false);
    expect(canInvite({ ...order, journeyDay: 12, story }, new Date('2026-11-30T00:00:01Z'))).toBe(true);
  });

  it('nobody', () => expect(canInvite(null)).toBe(false));
});
