import { describe, expect, it } from 'vitest';
import { readDjBooth } from './users.service';

describe('the Moon DJ booth prefs kept per member (client 2026-12-09)', () => {
  it('reads the stored JSON string', () => {
    expect(readDjBooth(JSON.stringify({ mode: 'normal', done: [2, 1, 1] }))).toEqual({ mode: 'normal', done: [1, 2] });
  });
  it('anything odd is the starting state', () => {
    expect(readDjBooth(undefined)).toEqual({ mode: 'easy', done: [] });
    expect(readDjBooth('{oops')).toEqual({ mode: 'easy', done: [] });
    expect(readDjBooth(JSON.stringify({ mode: 'legend', done: ['1', 0, 12, 3] }))).toEqual({ mode: 'easy', done: [3] });
  });
});
