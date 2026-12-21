import { describe, expect, it } from 'vitest';
import { domeWanted, ease, inChat, initial, interactive, othersHidden, reduce } from './stateMachine';

describe('plaza state machine', () => {
  it('goes plaza -> seatedLoading -> seated -> leaving -> plaza', () => {
    let s = initial();
    expect(s.phase).toBe('plaza');
    s = reduce(s, { type: 'sit' }); expect(s.phase).toBe('seatedLoading');
    s = reduce(s, { type: 'settled' }); expect(s.phase).toBe('seated'); expect(domeWanted(s)).toBe(true);
    s = reduce(s, { type: 'stand' }); expect(s.phase).toBe('leaving'); expect(domeWanted(s)).toBe(false);
    s = reduce(s, { type: 'domeDown' }); expect(s.phase).toBe('plaza'); expect(interactive(s)).toBe(true);
  });
  it('ignores events that do not fit the phase', () => {
    const p = initial();
    expect(reduce(p, { type: 'settled' })).toBe(p);
    expect(reduce(p, { type: 'stand' })).toBe(p);
    expect(reduce(p, { type: 'domeDown' })).toBe(p);
    const l = reduce(p, { type: 'sit' });
    expect(reduce(l, { type: 'sit' })).toBe(l);
    expect(reduce(l, { type: 'domeDown' })).toBe(l);
    expect(interactive(l)).toBe(false);
  });
  it('can stand up before the dome came up', () => {
    const s = reduce(reduce(initial(), { type: 'sit', slot: 1 }), { type: 'stand' });
    expect(s.phase).toBe('leaving');
    expect(s.slot).toBe(1);
  });
  it('?dome=1 starts seated', () => { expect(initial(true).phase).toBe('seated'); });
  it('ease is smooth, monotonic and zero-speed at both ends', () => {
    expect(ease(0)).toBe(0); expect(ease(1)).toBe(1); expect(ease(-1)).toBe(0); expect(ease(2)).toBe(1);
    let prev = 0;
    for (let i = 1; i <= 20; i++) { const v = ease(i / 20); expect(v).toBeGreaterThanOrEqual(prev); prev = v; }
    expect(ease(0.01)).toBeLessThan(0.0001);
  });
  it('the chat flow: plaza -> approachingChat -> chat -> leavingChat -> plaza', () => {
    let s = initial();
    s = reduce(s, { type: 'chatStart', id: 'f3' }); expect(s.phase).toBe('approachingChat'); expect(s.chat).toBe('f3'); expect(interactive(s)).toBe(false); expect(inChat(s)).toBe(true); expect(othersHidden(s)).toBe(true);
    s = reduce(s, { type: 'chatArrived' }); expect(s.phase).toBe('chat'); expect(othersHidden(s)).toBe(true);
    s = reduce(s, { type: 'chatLeave' }); expect(s.phase).toBe('leavingChat'); expect(othersHidden(s)).toBe(false); expect(inChat(s)).toBe(true);
    s = reduce(s, { type: 'chatDone' }); expect(s.phase).toBe('plaza'); expect(s.chat).toBeNull(); expect(inChat(s)).toBe(false); expect(interactive(s)).toBe(true);
  });
  it('a chat cannot start while seated or lying, and the sofa cannot be used during a chat', () => {
    for (const phase of ['seatedLoading', 'seated', 'leaving'] as const) { const s = { phase, slot: 0, chat: null }; expect(reduce(s, { type: 'chatStart', id: 'f1' })).toBe(s); }
    for (const phase of ['approachingChat', 'chat', 'leavingChat'] as const) { const s = { phase, slot: 0, chat: 'f1' }; expect(reduce(s, { type: 'sit' })).toBe(s); expect(reduce(s, { type: 'stand' })).toBe(s); expect(reduce(s, { type: 'chatStart', id: 'f2' })).toBe(s); }
  });
  it('can leave before the friend arrived (back during the approach); other chat events are ignored out of order', () => {
    const a = reduce(initial(), { type: 'chatStart', id: 'f1' });
    expect(reduce(a, { type: 'chatLeave' }).phase).toBe('leavingChat');
    expect(reduce(initial(), { type: 'chatArrived' }).phase).toBe('plaza');
    expect(reduce(initial(), { type: 'chatLeave' }).phase).toBe('plaza');
    expect(reduce(initial(), { type: 'chatDone' }).phase).toBe('plaza');
    expect(reduce(a, { type: 'chatDone' })).toBe(a);
  });
});

describe('chat with Bati (id "bati") runs through the same states as a friend chat', () => {
  it('plaza -> approachingChat -> chat -> leavingChat -> plaza, only from the plaza', () => {
    let s = initial();
    s = reduce(s, { type: 'chatStart', id: 'bati' }); expect(s).toMatchObject({ phase: 'approachingChat', chat: 'bati' });
    expect(reduce(s, { type: 'sit' })).toBe(s);
    s = reduce(s, { type: 'chatArrived' }); expect(s.phase).toBe('chat');
    s = reduce(s, { type: 'chatLeave' }); expect(s.phase).toBe('leavingChat');
    s = reduce(s, { type: 'chatDone' }); expect(s).toMatchObject({ phase: 'plaza', chat: null });
    expect(reduce({ ...initial(), phase: 'seated' }, { type: 'chatStart', id: 'bati' }).phase).toBe('seated');
  });
});
