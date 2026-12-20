import { describe, expect, it } from 'vitest';
import { domeWanted, ease, initial, interactive, reduce } from './stateMachine';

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
});
