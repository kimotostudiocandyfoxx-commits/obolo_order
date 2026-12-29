import { describe, expect, it } from 'vitest';
import { jupiterMeadowOn } from './jupiterEntry';
const store = (v: string | null) => ({ getItem: () => v });
const flag = (at: number) => JSON.stringify({ from: 'moon', at });
describe('/jupiter: meadow or the common home', () => {
  it('nothing changes by default', () => { expect(jupiterMeadowOn(false, '', store(null))).toBe(false); expect(jupiterMeadowOn(false, '?x=1', null)).toBe(false); });
  it('?meadow=1 and the cutover flag show the meadow; ?meadow=0 always shows the common home', () => {
    expect(jupiterMeadowOn(false, '?meadow=1', null)).toBe(true); expect(jupiterMeadowOn(true, '', null)).toBe(true);
    expect(jupiterMeadowOn(true, '?meadow=0', null)).toBe(false); expect(jupiterMeadowOn(false, '?meadow=0', store(flag(Date.now())))).toBe(false);
  });
  it('a fresh rocket arrival from the Moon shows the meadow so the landing can play; a stale or broken flag does not', () => {
    const t = 1_000_000; expect(jupiterMeadowOn(false, '', store(flag(t)), t + 5000)).toBe(true);
    expect(jupiterMeadowOn(false, '', store(flag(t)), t + 61_000)).toBe(false);
    expect(jupiterMeadowOn(false, '', store('{nope'), t)).toBe(false);
    expect(jupiterMeadowOn(false, '', { getItem: () => { throw new Error('x'); } }, t)).toBe(false);
  });
});
