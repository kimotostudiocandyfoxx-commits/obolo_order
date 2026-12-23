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
    expect(W.shops.length).toBeGreaterThan(150);
  });
  it('has My Shop at the centre, big, and the player starts in front of it', () => {
    const mine = W.shops[0];
    expect(mine.kind).toBe('mine');
    expect(angleBetween(mine.d, HOME_DIR)).toBeLessThan(1e-9);
    expect(mine.h).toBeGreaterThan(W.shops[1].h * 1.3);
    const a = angleBetween(W.start.P, HOME_DIR) * TOWN_R;
    expect(a).toBeGreaterThan(30);
    expect(a).toBeLessThan(42);
  });
  it('has continuous facade rows whose doors are on the street and outside every body', () => {
    const boxes = W.shops.filter((s) => s.shape === 'box');
    expect(boxes.length).toBeGreaterThan(150);
    for (const s of W.shops) for (const o of W.shops) expect(inShopBody(o, s.door, TOWN_R, 0)).toBe(false);
  });
  it('never traps a walker: 12 random walks keep moving and never enter a body', () => {
    const r = cellRng(3, 1, 1);
    for (let n = 0; n < 12; n++) {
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
      expect(moved).toBeGreaterThan(3);
    }
  }, 180000);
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
