import { describe, expect, it } from 'vitest';
import { pullEase, pullStep, type PullFriend } from './pull';

const fr = (id: number, x: number, z: number, o: Partial<PullFriend> = {}): PullFriend => ({ id, x, y: 1, z, taken: false, pop: 0, ...o });
const O = { magnetR: 6, touchR: 1.9, pullSec: 0.32, room: 30 };
const out = () => ({ started: [] as PullFriend[], arrived: [] as PullFriend[] });

describe('gekioshi pull', () => {
  it('pulls friends inside the magnet radius, ignores those outside', () => {
    const fs = [fr(1, 3, 0), fr(2, 5.9, 0), fr(3, 6.5, 0), fr(4, 20, 0)];
    const o = out();
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, O, o);
    expect(o.started.map((f) => f.id)).toEqual([1, 2]);
    expect(fs[2].pull).toBeUndefined();
  });
  it('a pulled friend flies into the hero and arrives once', () => {
    const fs = [fr(1, 5, 0)];
    const o = out();
    const hero = { x: 0, y: 1, z: 0 };
    pullStep(fs, hero, 0.016, O, o);
    let arrived = 0, prev = 5;
    for (let t = 0; t < 0.6; t += 0.016) {
      pullStep(fs, hero, 0.016, O, o);
      expect(fs[0].x).toBeLessThanOrEqual(prev + 1e-9);
      prev = fs[0].x;
      arrived += o.arrived.length;
      if (o.arrived.length) fs[0].taken = true; // the caller collects it
    }
    expect(arrived).toBe(1);
    expect(fs[0].x).toBeCloseTo(0, 1);
  });
  it('touching the hero collects on the very next step', () => {
    const fs = [fr(1, 1, 0)];
    const o = out();
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, O, o);
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, O, o);
    expect(o.arrived.length).toBe(1);
  });
  it('never starts more pulls than the works cap leaves room for', () => {
    const fs = [fr(1, 1, 0), fr(2, 2, 0), fr(3, 3, 0), fr(4, 4, 0)];
    const o = out();
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, { ...O, room: 2 }, o);
    expect(o.started.length).toBe(2);
    // two are in flight: no room for the others until they land
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, { ...O, room: 2 }, o);
    expect(o.started.length).toBe(0);
  });
  it('the visited plaza owner and taken friends are never pulled', () => {
    const fs = [fr(1, 2, 0, { owner: true }), fr(2, 2, 0, { taken: true })];
    const o = out();
    pullStep(fs, { x: 0, y: 1, z: 0 }, 0.016, O, o);
    expect(o.started.length).toBe(0);
  });
  it('the ease starts slow and ends fast, 0 -> 1', () => {
    expect(pullEase(0)).toBe(0);
    expect(pullEase(1)).toBeCloseTo(1, 5);
    expect(pullEase(0.5)).toBeLessThan(0.5);
  });
});
