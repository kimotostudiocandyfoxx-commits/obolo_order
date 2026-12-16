import { describe, expect, it } from 'vitest';
import { bandsOf, CHAIN, makeBody, makeSpring, seatOf, stepBody, stepSpring, type BodyDef } from './body';
import { pickRider } from './rider';

const DEF: BodyDef = { w: 512, h: 620, bell: [8, 7, 485, 255], seat: { x: 255, y: 38 } };
const run = (b: ReturnType<typeof makeBody>, sec: number, o = {}, tap = -1) => {
  if (tap >= 0) b.tapAt = tap;
  for (let i = 0; i < sec * 60; i++) stepBody(DEF, b, i / 60, 1 / 60, o);
};

describe('水星のクラゲ (production body)', () => {
  it('the bands run top to bottom with no gap and no overlap, in every state (no seams, no ragged tips)', () => {
    const b = makeBody(DEF, 7, 100, 150, 0.25);
    for (let i = 0; i < 400; i++) {
      stepBody(DEF, b, i / 60, 1 / 60, { roam: 6 });
      if (i % 20) continue;
      for (const snap of [0, 2]) {
        const bands = bandsOf(DEF, b, 8, snap);
        for (let j = 1; j < bands.length; j++) {
          expect(bands[j].dy).toBeGreaterThanOrEqual(bands[j - 1].dy - 1e-6);
          expect(Math.abs(bands[j - 1].dy + bands[j - 1].dh - bands[j].dy)).toBeLessThan(snap ? 1e-6 : 1e-6);
          expect(bands[j].dw).toBeGreaterThan(0);
        }
      }
    }
  });
  it('the tentacle tips follow the bell: they never drift more than half a bell width, nor stretch away', () => {
    const b = makeBody(DEF, 3, 100, 150, 0.25);
    const U = DEF.bell[2] * 0.25;
    let maxOff = 0;
    let maxStretch = 0;
    for (let i = 0; i < 1500; i++) {
      stepBody(DEF, b, i / 60, 1 / 60, { roam: 20 });
      if (i === 600) b.tapAt = i / 60;
      maxOff = Math.max(maxOff, ...b.off.map(Math.abs));
      maxStretch = Math.max(maxStretch, ...b.stretch.map(Math.abs));
    }
    expect(b.off).toHaveLength(CHAIN);
    expect(maxOff).toBeLessThan(U * 0.5);
    expect(maxStretch).toBeLessThan(0.21);
    // the whole picture stays about its size: the last band ends within 25 % of the rest height
    const bands = bandsOf(DEF, b, 8);
    const last = bands[bands.length - 1];
    expect(last.dy + last.dh - bands[0].dy).toBeLessThan(DEF.h * 0.25 * 1.25 * 1.1);
    expect(last.dy + last.dh - bands[0].dy).toBeGreaterThan(DEF.h * 0.25 * 0.85);
  });
  it('the bell stays near home and bobs gently (under one bell-width, no flying off)', () => {
    const b = makeBody(DEF, 11, 100, 150, 0.25);
    const U = DEF.bell[2] * 0.25;
    let dy = 0, dx = 0;
    for (let i = 0; i < 3000; i++) {
      stepBody(DEF, b, i / 60, 1 / 60, { roam: 0.04 * 130 });
      dy = Math.max(dy, Math.abs(b.y - 150));
      dx = Math.max(dx, Math.abs(b.x - 100));
    }
    expect(dy).toBeLessThan(U * 0.35);
    expect(dx).toBeLessThan(U * 0.3);
  });
  it('a tap squeezes it more than a pulse and it settles; it never turns round (the rider must not flip)', () => {
    const quiet = makeBody(DEF, 5, 100, 150, 0.25);
    const tapped = makeBody(DEF, 5, 100, 150, 0.25);
    let kq = 0, kt = 0;
    tapped.tapAt = 0;
    for (let i = 0; i < 90; i++) {
      stepBody(DEF, quiet, i / 60, 1 / 60);
      stepBody(DEF, tapped, i / 60, 1 / 60);
      kq = Math.max(kq, quiet.k);
      kt = Math.max(kt, tapped.k);
      // bands are always left-to-right drawn (positive width): no mirrored turn
      for (const band of bandsOf(DEF, tapped, 16)) expect(band.dw).toBeGreaterThan(0);
    }
    expect(kt).toBeGreaterThanOrEqual(kq);
    run(tapped, 6);
    expect(Math.abs(tapped.k)).toBeLessThan(1.01);
  });
  it('reduced motion: nothing moves, only the light breathes', () => {
    const b = makeBody(DEF, 9, 100, 150, 0.25);
    const lights: number[] = [];
    for (let i = 0; i < 300; i++) {
      stepBody(DEF, b, i / 60, 1 / 60, { still: true });
      lights.push(b.light);
      expect(b.x).toBe(100);
      expect(b.y).toBe(150);
      expect(b.angle).toBe(0);
      expect(b.off.every((v) => v === 0)).toBe(true);
    }
    expect(Math.max(...lights) - Math.min(...lights)).toBeGreaterThan(0.1);
    const spring = makeSpring(0, 0);
    stepSpring(spring, 50, 60, 100, 0, 1, 1 / 60, true);
    expect([spring.x, spring.y, spring.a]).toEqual([50, 60, 0]);
  });
  it('the rider follows the seat on a spring: lags a jerk, then lands on the seat', () => {
    const b = makeBody(DEF, 2, 100, 150, 0.25);
    const s0 = seatOf(DEF, b);
    const sp = makeSpring(s0.x, s0.y);
    // the seat jumps 20 px: the sprite is still behind a few frames later, and on it after a second
    stepSpring(sp, s0.x, s0.y - 20, 120, 0, 0, 1 / 60, false);
    expect(sp.y).toBeGreaterThan(s0.y - 20 + 10);
    for (let i = 0; i < 90; i++) stepSpring(sp, s0.x, s0.y - 20, 120, 0, i / 60, 1 / 60, false);
    expect(Math.abs(sp.y - (s0.y - 20))).toBeLessThan(0.5);
  });
  it('the seat sits on the bell top, centred, and above the bell centre', () => {
    const b = makeBody(DEF, 2, 100, 150, 0.25);
    const s = seatOf(DEF, b);
    expect(s.y).toBeLessThan(150);
    expect(Math.abs(s.x - 100)).toBeLessThan(2);
  });
});

describe('who rides: a member\'s own seated mini, else a stable sample', () => {
  it('uses the member\'s own url when it is a plain picture url; otherwise a sample by their id (always the same)', () => {
    expect(pickRider('m1', '/m/rider.webp', 4).own).toBe('/m/rider.webp');
    expect(pickRider('m1', 'https://cdn.example/x.webp', 4).own).toBe('https://cdn.example/x.webp');
    expect(pickRider('m1', null, 4).own).toBeNull();
    expect(pickRider('m1', 'javascript:alert(1)', 4).own).toBeNull();
    expect(pickRider('m1', '/x.svg', 4).own).toBeNull();
    expect(pickRider('m1', undefined, 4).sample).toBe(pickRider('m1', undefined, 4).sample);
    const seen = new Set<number>();
    for (let i = 0; i < 40; i++) seen.add(pickRider(`member-${i}`, null, 4).sample);
    expect(seen.size).toBe(4);
    for (const v of seen) expect(v).toBeLessThan(4);
  });
});
