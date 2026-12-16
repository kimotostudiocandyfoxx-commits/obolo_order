import { describe, expect, it } from 'vitest';
import { advanceFrame, angleBetween, orthonormalize, turnFrame, type Frame } from './sphere';
import { HOME_DIR, TOWN_R, buildTown, inShopBody, nearDoor, pushOut } from './sphereTown';
import { cellRng } from './rng';

const W = buildTown();

describe('the closed town planet', () => {
  it('is deterministic and the same every visit', () => {
    const b = buildTown();
    expect(b.shops.length).toBe(W.shops.length);
    expect(b.shops[5].d).toEqual(W.shops[5].d);
    expect(W.shops.length).toBeGreaterThan(50);
  });
  it('has My Shop at the centre, big, and the player starts in front of it', () => {
    const mine = W.shops[0];
    expect(mine.kind).toBe('mine');
    expect(angleBetween(mine.d, HOME_DIR)).toBeLessThan(1e-9);
    expect(mine.h).toBeGreaterThan(W.shops[1].h * 1.8);
    const a = angleBetween(W.start.P, HOME_DIR) * TOWN_R;
    expect(a).toBeGreaterThan(20);
    expect(a).toBeLessThan(35);
  });
  it('has no overlapping shops and every door is outside every body', () => {
    for (const s of W.shops) for (const o of W.shops) if (s !== o) expect(angleBetween(s.d, o.d) * TOWN_R).toBeGreaterThan(Math.min(s.h, o.h) * 0.6);
    for (const s of W.shops) for (const o of W.shops) expect(inShopBody(o, s.door, TOWN_R, 0)).toBe(false);
  });
  it('never traps a walker: 80 random walks keep moving and never enter a body', () => {
    const r = cellRng(3, 1, 1);
    for (let n = 0; n < 80; n++) {
      let f: Frame = orthonormalize({ P: W.shops[1 + Math.floor(r() * (W.shops.length - 1))].door, T: [0, 1, 0], B: [1, 0, 0] });
      const az = (r() - 0.5) * 6;
      let moved = 0;
      for (let k = 0; k < 300; k++) {
        const nf = advanceFrame(f, az * 0.1, 0.05 / TOWN_R);
        const P = pushOut(W, nf.P, 0.05);
        moved += angleBetween(P, f.P) * TOWN_R;
        f = orthonormalize({ P, T: nf.T, B: nf.B });
        if (k % 40 === 0) f = turnFrame(f, 0.3);
        for (const s of W.shops) expect(inShopBody(s, f.P, TOWN_R, -0.15)).toBe(false);
      }
      expect(moved).toBeGreaterThan(8);
    }
  }, 60000);
  it('a lap is closed: walking straight 2πR returns to the start', () => {
    let f = W.start;
    const p0 = f.P;
    for (let k = 0; k < 2000; k++) f = advanceFrame(f, 0, (2 * Math.PI) / 2000);
    expect(angleBetween(f.P, p0)).toBeLessThan(1e-6);
  });
  it('finds the door you stand at', () => {
    const s = W.shops[7];
    expect(nearDoor(W, s.door, 1)?.id).toBe(s.id);
  });
});
