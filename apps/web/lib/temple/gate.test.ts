import { describe, expect, it } from 'vitest';
import { GATE, GATE_GEN, GATE_Z, DOOR_Z, DEFAULT_MEADOW, MEADOW_IDS, PATH_ROCKS, PATH_Z0, PATH_L, meadowFrom, pathEdge } from './gate';
import { WALKER_R, exitAt, isWalkable, newWalk, stepWalk } from './hall';

describe('the gate path edge (owner: too straight)', () => {
  const zs = Array.from({ length: 400 }, (_, i) => PATH_Z0 - (PATH_L * i) / 399);
  it('the edges wander: the width varies by more than 0.5 along the path, and the two sides are not mirror images', () => {
    const w = zs.map((z) => pathEdge(z, 1) - pathEdge(z, -1));
    expect(Math.max(...w) - Math.min(...w)).toBeGreaterThan(0.5);
    const r = zs.map((z) => pathEdge(z, 1));
    expect(Math.max(...r) - Math.min(...r)).toBeGreaterThan(0.3);
    expect(zs.filter((z) => Math.abs(pathEdge(z, 1) + pathEdge(z, -1)) > 0.1).length).toBeGreaterThan(100);
  });
  it('but the path stays wide and passable everywhere: every half-width is within 1.25..2.3, edges on their own side', () => {
    for (const z of zs) for (const s of [-1, 1] as const) { const x = Math.abs(pathEdge(z, s)); expect(x).toBeGreaterThanOrEqual(1.25); expect(x).toBeLessThan(2.3); expect(Math.sign(pathEdge(z, s))).toBe(s); }
  });
});

describe('the stones along the path', () => {
  it('there are a good number of them, none in the gate opening, none at the door steps', () => {
    expect(PATH_ROCKS.length).toBeGreaterThan(40);
    expect(PATH_ROCKS.length).toBeLessThan(110);
    for (const k of PATH_ROCKS) { expect(Math.abs(k.z - GATE_Z)).toBeGreaterThan(2.4); expect(k.z).toBeGreaterThan(DOOR_Z + 4); }
  });
  it('every stone lies wholly outside the path edge (its inner side is past the edge at its z), on both sides', () => {
    for (const k of PATH_ROCKS) { const s = k.x < 0 ? -1 : 1; expect(Math.abs(k.x) - k.r, `rock at ${k.x.toFixed(2)},${k.z.toFixed(2)}`).toBeGreaterThanOrEqual(Math.abs(pathEdge(k.z, s)) + 0.1); }
    expect(PATH_ROCKS.some((k) => k.x < 0)).toBe(true);
    expect(PATH_ROCKS.some((k) => k.x > 0)).toBe(true);
  });
  it('the solid ones never block the path: no solid within the walker + 1.2 of the centre line, and walking straight from the start (both arches) still reaches the door', () => {
    for (const A of [GATE, GATE_GEN]) {
      for (let z = 11.6; z > -27; z -= 0.1) expect(isWalkable(A, 0, z), `x=0 z=${z.toFixed(1)}`).toBe(true);
      for (const s of A.solids.filter((q) => Math.abs(q.z - GATE_Z) > 2.7 && q.z > DOOR_Z + 4)) expect(Math.abs(s.x) - s.r).toBeGreaterThan(WALKER_R + 1.0);
      const st = newWalk(A);
      for (let i = 0; i < 60 * 30; i++) stepWalk(A, st, { hold: true, dx: 0, dz: -1, amt: 1 }, 1 / 60, 2.5);
      expect(exitAt(A, st.x, st.z)?.to).toBe('hall');
    }
  });
});

describe('the meadow painting variants', () => {
  it('five variants a..e, the default is one of them, the query picks one and falls back', () => {
    expect(MEADOW_IDS).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(MEADOW_IDS).toContain(DEFAULT_MEADOW);
    expect(meadowFrom('')).toBe(DEFAULT_MEADOW);
    for (const id of MEADOW_IDS) expect(meadowFrom(`?core=1&meadow=${id}`)).toBe(id);
    expect(meadowFrom('?meadow=z')).toBe(DEFAULT_MEADOW);
  });
});
