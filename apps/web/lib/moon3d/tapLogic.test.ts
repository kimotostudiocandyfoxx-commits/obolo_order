import { describe, expect, it } from 'vitest';
import { TAP } from './feel';
import { closeChat, idle, tap } from './tapLogic';

describe('tap logic (Jupiter rules, bubble instead of the card)', () => {
  it('the first tap on a friend flies to it; the second (card up) opens the chat', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza', null, 1000);
    expect(a.effect).toEqual({ type: 'dash', id: 'f1' });
    const b = tap(a.state, { kind: 'friend', id: 'f1' }, 'plaza', 'f1', 3000);
    expect(b.effect).toEqual({ type: 'openChat', who: { kind: 'friend', id: 'f1' } });
    expect(b.state.chat).toEqual({ kind: 'friend', id: 'f1' });
  });
  it('a double tap within 450 ms opens the chat even before the dash arrives', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza', null, 1000);
    expect(tap(a.state, { kind: 'friend', id: 'f1' }, 'plaza', null, 1000 + TAP.doubleMs - 10).effect.type).toBe('openChat');
    expect(tap(a.state, { kind: 'friend', id: 'f1' }, 'plaza', null, 1000 + TAP.doubleMs + 10).effect.type).toBe('dash');
  });
  it('another friend is a new dash, not a chat', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza', 'f1', 1000);
    const b = tap(closeChat(a.state), { kind: 'friend', id: 'f2' }, 'plaza', 'f1', 5000);
    expect(b.effect).toEqual({ type: 'dash', id: 'f2' });
  });
  it('the Bluena opens its history and leaves the tap state alone', () => { const r = tap(idle, { kind: 'bluena' }, 'plaza', null, 0); expect(r.effect).toEqual({ type: 'openBluena' }); expect(r.state).toBe(idle); });
  it('Bati opens the Bati chat at once', () => { expect(tap(idle, { kind: 'bati' }, 'plaza', null, 0).effect).toEqual({ type: 'openChat', who: { kind: 'bati' } }); });
  it('the ground closes the bubble (only when one is up)', () => {
    expect(tap(idle, { kind: 'ground', x: 0, z: 0 }, 'plaza', 'f1', 0).effect.type).toBe('clearPreview');
    expect(tap(idle, { kind: 'none' }, 'plaza', null, 0).effect.type).toBe('none');
  });
  it('the sofa sits in the plaza and stands up when lying', () => {
    expect(tap(idle, { kind: 'sofa' }, 'plaza', null, 0).effect.type).toBe('sit');
    expect(tap(idle, { kind: 'sofa' }, 'seated', null, 0).effect.type).toBe('stand');
  });
  it('friends are not tappable while lying, loading or leaving', () => {
    for (const ph of ['seated', 'seatedLoading', 'leaving'] as const) expect(tap(idle, { kind: 'friend', id: 'f1' }, ph, null, 0).effect.type).toBe('none');
  });
  it('with a chat open the plaza ignores taps; closing the chat makes friends tappable again', () => {
    const open = tap(idle, { kind: 'bati' }, 'plaza', null, 0).state;
    expect(tap(open, { kind: 'friend', id: 'f1' }, 'plaza', null, 10).effect.type).toBe('none');
    expect(tap(closeChat(open), { kind: 'friend', id: 'f1' }, 'plaza', null, 20).effect.type).toBe('dash');
  });
  it("the pointer numbers are Jupiter's", () => { expect(TAP).toEqual({ maxMs: 260, maxPx: 12, holdMs: 140, dead: 14, full: 110, pickPx: 46, doubleMs: 450 }); });
  it('no tap does anything during the chat flow phases (a chat cannot start twice, the sofa is closed)', () => {
    for (const phase of ['approachingChat', 'chat', 'leavingChat'] as const) {
      for (const t of [{ kind: 'friend', id: 'f1' }, { kind: 'bati' }, { kind: 'bluena' }, { kind: 'sofa' }, { kind: 'ground', x: 0, z: 0 }] as const) expect(tap(idle, t, phase, 'f1', 1000).effect).toEqual({ type: 'none' });
    }
  });
  it('a friend chat cannot start while seated or lying', () => {
    for (const phase of ['seatedLoading', 'seated', 'leaving'] as const) expect(tap(idle, { kind: 'friend', id: 'f1' }, phase, 'f1', 1000).effect.type).not.toBe('openChat');
  });
});

describe('furniture', () => {
  it('a tap on a piece opens it on the plaza only, and never starts a dash or a chat', () => {
    const r = tap(idle, { kind: 'furniture', id: 'furn-jupiter' }, 'plaza', null, 0);
    expect(r.effect).toEqual({ type: 'openFurniture', id: 'furn-jupiter' });
    expect(r.state).toBe(idle);
    expect(tap(idle, { kind: 'furniture', id: 'furn-jupiter' }, 'seated', null, 0).effect).toEqual({ type: 'none' });
    expect(tap({ ...idle, chat: { kind: 'bati' } }, { kind: 'furniture', id: 'furn-jupiter' }, 'plaza', null, 0).effect).toEqual({ type: 'none' });
  });
});
