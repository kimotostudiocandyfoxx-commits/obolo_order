import { describe, expect, it } from 'vitest';
import { loopOf } from './RenseiCircle';

const circle = (turns: number, r = 110, n = 60, jitter = 0) =>
  Array.from({ length: n }, (_, k) => {
    const a = (k / (n - 1)) * turns * Math.PI * 2;
    const rr = r + (k % 2 ? jitter : -jitter);
    return { x: 150 + Math.cos(a) * rr, y: 150 + Math.sin(a) * rr };
  });

describe('錬成陣: one loop is enough (M-R454)', () => {
  it('a full circle casts', () => expect(loopOf(circle(1)).ok).toBe(true));
  it('a wobbly, smaller circle still casts', () => expect(loopOf(circle(0.9, 70, 50, 18)).ok).toBe(true));
  it('either way round', () => expect(loopOf(circle(-1)).ok).toBe(true));
  it('half a circle does not', () => expect(loopOf(circle(0.5)).ok).toBe(false));
  it('a straight line does not', () => expect(loopOf(Array.from({ length: 30 }, (_, k) => ({ x: 20 + k * 8, y: 150 }))).ok).toBe(false));
  it('a loop far away from the guide does not', () => expect(loopOf(circle(1, 8)).ok).toBe(false));
  it('a tap does not', () => expect(loopOf([{ x: 150, y: 40 }]).ok).toBe(false));
});
