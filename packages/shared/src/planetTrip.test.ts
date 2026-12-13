import { describe, expect, it } from 'vitest';
import type { HomeWork } from './planetHome';
import { laneStep, nextTrio, TRIP_LANE_PLACE } from './planetTrip';

const w = (id: string, maker = id): HomeWork => ({ id, kind: 'planet_post', author: { id: maker, name: maker }, rel: 'stranger', text: '', url: null, flownAt: '2026-12-13T00:00:00Z' });

describe('旅 (client 2026-12-13)', () => {
  it('one per lane, left trend / centre recommended / right fresh', () => {
    expect(TRIP_LANE_PLACE).toEqual({ trend: -1, recommended: 0, fresh: 1 });
    const t = nextTrio({ trend: [w('a')], recommended: [w('b')], fresh: [w('c')] }, new Set());
    expect([t.trend?.id, t.recommended?.id, t.fresh?.id]).toEqual(['a', 'b', 'c']);
  });
  it('never a work twice in the trip, nor twice in a trio', () => {
    const t = nextTrio({ trend: [w('a'), w('b')], recommended: [w('a'), w('c')], fresh: [w('a'), w('d')] }, new Set(['b']));
    expect([t.trend?.id, t.recommended?.id, t.fresh?.id]).toEqual(['a', 'c', 'd']);
  });
  it('avoids one maker twice in a trio while it can', () => {
    const t = nextTrio({ trend: [w('a', 'm')], recommended: [w('b', 'm'), w('c', 'n')], fresh: [w('d', 'm')] }, new Set());
    expect(t.recommended?.id).toBe('c');
    expect(t.fresh?.id).toBe('d'); // nobody else: the same maker after all
  });
  it('an empty lane borrows from the others; nothing left → null', () => {
    const t = nextTrio({ trend: [], recommended: [w('a'), w('b')], fresh: [] }, new Set());
    expect([t.trend?.id, t.recommended?.id, t.fresh]).toEqual(['b', 'a', null]);
  });
  it('lane steps clamp', () => {
    expect(laneStep('recommended', -1)).toBe('trend');
    expect(laneStep('trend', -1)).toBe('trend');
    expect(laneStep('recommended', 1)).toBe('fresh');
    expect(laneStep('fresh', 1)).toBe('fresh');
  });
});
