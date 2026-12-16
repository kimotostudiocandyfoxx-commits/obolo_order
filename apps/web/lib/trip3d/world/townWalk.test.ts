import { describe, expect, it } from 'vitest';
import { angleBetween } from './sphere';
import { buildTown, TOWN_R } from './sphereTown';
import { MAX_AUTO_S, TownWalker } from './townWalk';

const W = buildTown();

describe('the town walker', () => {
  it('walks by hand and stops when let go', () => {
    const k = new TownWalker(W);
    const p0 = k.frame.P;
    for (let i = 0; i < 90; i++) {
      k.steer(0, 1);
      k.step(1 / 30);
    }
    expect(angleBetween(k.frame.P, p0) * TOWN_R).toBeGreaterThan(5);
    for (let i = 0; i < 90; i++) {
      k.release();
      k.step(1 / 30);
    }
    expect(k.speed).toBe(0);
  });
  it('the camera swings after a sideways walk (the heading eases back to 0)', () => {
    const k = new TownWalker(W);
    for (let i = 0; i < 120; i++) {
      k.steer(1.2, 0.6);
      k.step(1 / 30);
    }
    expect(Math.abs(k.rel)).toBeLessThan(1.25);
  });
  it('a tap-walk to any door ends there inside the time cap', () => {
    for (const s of W.shops.slice(0, 200)) {
      const k = new TownWalker(W);
      k.goTo(s.door);
      let t = 0;
      let done = false;
      while (t < MAX_AUTO_S + 4 && !done) {
        k.step(1 / 30);
        t += 1 / 30;
        done = k.arrived(0.5);
      }
      expect(done).toBe(true);
      expect(t).toBeLessThan(MAX_AUTO_S + 3);
      expect(angleBetween(k.frame.P, s.door) * TOWN_R).toBeLessThan(0.9);
    }
  });
});
