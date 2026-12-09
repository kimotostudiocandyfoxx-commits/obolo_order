import { describe, expect, it } from 'vitest';
import { readDjBooth } from './users.service';

const S = { stars: {}, asked: null };
describe('the Moon DJ booth prefs kept per member (client 2026-12-09)', () => {
  it('reads the stored JSON string', () => {
    expect(readDjBooth(JSON.stringify({ mode: 'normal', done: [2, 1, 1] }))).toEqual({ mode: 'normal', done: [1, 2], ...S });
  });
  it('anything odd is the starting state', () => {
    expect(readDjBooth(undefined)).toEqual({ mode: 'easy', done: [], ...S });
    expect(readDjBooth('{oops')).toEqual({ mode: 'easy', done: [], ...S });
    expect(readDjBooth(JSON.stringify({ mode: 'legend', done: ['1', 0, 12, 3] }))).toEqual({ mode: 'easy', done: [3], ...S });
  });
  it('challenge stars (1–3, short ids) and the day {bati} last asked', () => {
    expect(readDjBooth(JSON.stringify({ mode: 'easy', done: [], stars: { mix2: 2, beat: 9, 'a b': 1 }, asked: '2026-12-09' }))).toEqual({ mode: 'easy', done: [], stars: { mix2: 2 }, asked: '2026-12-09' });
    expect(readDjBooth(JSON.stringify({ asked: 'yesterday' })).asked).toBeNull();
  });
});
