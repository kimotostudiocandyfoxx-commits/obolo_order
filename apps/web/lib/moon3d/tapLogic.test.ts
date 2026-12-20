import { describe, expect, it } from 'vitest';
import { closeChat, idle, tap } from './tapLogic';

describe('tap logic', () => {
  it('first tap on a friend = bubble, the same friend again = chat', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza');
    expect(a.state.bubble).toBe('f1'); expect(a.effect.type).toBe('none');
    const b = tap(a.state, { kind: 'friend', id: 'f1' }, 'plaza');
    expect(b.effect).toEqual({ type: 'openChat', who: { kind: 'friend', id: 'f1' } });
    expect(b.state.bubble).toBeNull(); expect(b.state.chat).toEqual({ kind: 'friend', id: 'f1' });
  });
  it('another friend moves the bubble (no chat)', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza');
    const b = tap(a.state, { kind: 'friend', id: 'f2' }, 'plaza');
    expect(b.state.bubble).toBe('f2'); expect(b.effect.type).toBe('none');
  });
  it('tapping elsewhere closes the bubble; the ground walks', () => {
    const a = tap(idle, { kind: 'friend', id: 'f1' }, 'plaza');
    expect(tap(a.state, { kind: 'none' }, 'plaza').state.bubble).toBeNull();
    const g = tap(a.state, { kind: 'ground', x: 1, z: 2 }, 'plaza');
    expect(g.state.bubble).toBeNull(); expect(g.effect).toEqual({ type: 'walk', x: 1, z: 2 });
  });
  it('Bati opens the Bati chat at once', () => {
    const r = tap(idle, { kind: 'bati' }, 'plaza');
    expect(r.effect).toEqual({ type: 'openChat', who: { kind: 'bati' } });
  });
  it('the sofa sits in the plaza and stands up when lying', () => {
    expect(tap(idle, { kind: 'sofa' }, 'plaza').effect.type).toBe('sit');
    expect(tap(idle, { kind: 'sofa' }, 'seated').effect.type).toBe('stand');
  });
  it('friends are not tappable while lying, loading or leaving', () => {
    for (const ph of ['seated', 'seatedLoading', 'leaving'] as const) {
      const r = tap(idle, { kind: 'friend', id: 'f1' }, ph);
      expect(r.state.bubble).toBeNull(); expect(r.effect.type).toBe('none');
    }
  });
  it('with a chat open the plaza ignores taps; closing the chat makes friends tappable again', () => {
    const open = tap(tap(idle, { kind: 'bati' }, 'plaza').state, { kind: 'friend', id: 'f1' }, 'plaza');
    expect(open.effect.type).toBe('none'); expect(open.state.bubble).toBeNull();
    const back = closeChat(open.state);
    expect(tap(back, { kind: 'friend', id: 'f1' }, 'plaza').state.bubble).toBe('f1');
  });
});
