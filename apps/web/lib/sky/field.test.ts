import { describe, expect, it } from 'vitest';
import { CHUNK, HOME_CLEAR, MIN_GAP, MIN_SAME, createField, identityOf, paritySpeed, preference, updateLive } from './field';

describe('the endless island field', () => {
  it('is deterministic: the same seed gives the same islands whatever the query order', () => {
    const a = createField(42), b = createField(42);
    const ia = a.near(3000, -2000, 1200).map((i) => i.id + i.x.toFixed(2));
    b.near(-5000, 800, 900);
    const ib = b.near(3000, -2000, 1200).map((i) => i.id + i.x.toFixed(2));
    expect(ib).toEqual(ia);
    expect(createField(43).near(3000, -2000, 1200).map((i) => i.id)).not.toEqual(a.near(3000, -2000, 1200).map((i) => i.id));
  });
  it('keeps islands apart, same identities far apart, and home clear', () => {
    const f = createField(7);
    for (const [x, z] of [[0, 0], [4000, 4000], [-9000, 2500]]) {
      const l = f.near(x, z, 1600);
      expect(l.length).toBeGreaterThan(20);
      // plain arithmetic over every pair (one expect per region: half a million expect() calls took 5-13 s on CI)
      const bad: string[] = [];
      for (let i = 0; i < l.length; i++)
        for (let j = i + 1; j < l.length; j++) {
          const a = l[i], b = l[j], d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < a.r + b.r + MIN_GAP - 1e-6 || (a.identity === b.identity && d < MIN_SAME)) bad.push(`${a.id} ${b.id} ${d.toFixed(1)}`);
        }
      expect(bad).toEqual([]);
    }
    for (const i of f.near(0, 0, 400)) expect(Math.hypot(i.x, i.z) - i.r).toBeGreaterThan(HOME_CLEAR);
  }, 30000);
  it('spaces neighbours ~0.8-2 s apart at a parity cruise of ~90 u/s (the meadow pace; mean nearest-neighbour distance)', () => {
    const f = createField(11);
    const l = f.near(0, 0, 3000);
    const nn = l.map((a) => Math.min(...l.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
    const mean = nn.reduce((s, v) => s + v, 0) / nn.length;
    expect(mean / 90).toBeGreaterThan(0.8);
    expect(mean / 90).toBeLessThan(2);
  });
  it('draws identities by pool weight', () => {
    const f = createField(5, [{ id: 'ramen', w: 6 }, { id: 'kpop', w: 1 }, { id: 'game', w: 1 }, { id: 'cat', w: 1 }]);
    const l = f.near(0, 0, 6000);
    const n = (id: string) => l.filter((i) => i.identity === id).length;
    expect(n('ramen')).toBeGreaterThan(n('kpop'));
    let s = 1;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const firsts = Array.from({ length: 2000 }, () => preference([{ id: 'a', w: 3 }, { id: 'b', w: 1 }], r)[0]);
    expect(firsts.filter((x) => x === 'a').length / 2000).toBeCloseTo(0.75, 1);
  });
  it('finds an island by id and the nearest island of a category', () => {
    const f = createField(9);
    const some = f.near(2000, 2000, 800)[0];
    expect(f.byId(some.id)).toMatchObject({ id: some.id, x: some.x });
    expect(f.byId('ramen@nope')).toBe(null);
    expect(identityOf(some.id)?.id).toBe(some.identity);
    const n = f.nearestOf('cat', 2000, 2000)!;
    expect(n.identity).toBe('cat');
    const brute = f.near(2000, 2000, 3500).filter((i) => i.identity === 'cat')[0];
    expect(n.id).toBe(brute.id);
  });
  it('brings islands in and out of the live set with hysteresis and a cap', () => {
    const near = [{ id: 'a', d: 100 }, { id: 'b', d: 590 }, { id: 'c', d: 620 }];
    const s1 = updateLive(new Set(), near, 600, 660, 8);
    expect([...s1]).toEqual(['a', 'b']);
    const s2 = updateLive(s1, [{ id: 'a', d: 100 }, { id: 'b', d: 640 }], 600, 660, 8);
    expect(s2.has('b')).toBe(true);
    expect(updateLive(s2, [{ id: 'b', d: 670 }], 600, 660, 8).has('b')).toBe(false);
    expect(updateLive(new Set(), Array.from({ length: 12 }, (_, i) => ({ id: 'i' + i, d: i })), 600, 660, 8).size).toBe(8);
  });
  it('matches the on-screen speed of the meadow', () => {
    expect(paritySpeed(15, 30, 169)).toBeCloseTo(84.5, 1);
    expect(paritySpeed(15, 30, 169, 70)).toBe(70);
    expect(CHUNK).toBeGreaterThan(80);
  });
});

import { fieldFor } from './sky';
import { setCurrentPlanet } from '../planet/current';
describe('the sea trip (Mercury): the same endless field over its own island identities', () => {
  it('draws only Mercury categories on Mercury, Jupiter keeps its 4', () => {
    setCurrentPlanet('mercury');
    const m = fieldFor(7).near(0, 0, 1500);
    expect(m.length).toBeGreaterThan(5);
    expect(new Set(m.map((i) => i.identity))).toEqual(new Set(['vocaloid', 'jrock', 'anison', 'hikigatari']));
    setCurrentPlanet('jupiter');
    const j = fieldFor(7).near(0, 0, 1500);
    expect(new Set(j.map((i) => i.identity))).toEqual(new Set(['ramen', 'kpop', 'game', 'cat']));
  });
});
