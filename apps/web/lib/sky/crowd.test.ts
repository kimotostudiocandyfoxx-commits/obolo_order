import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentPlanet } from '@/lib/planet/current';
import { PLANETS } from '@/lib/planet/planets';
import { buildIslandScene } from './island';
import { ISLANDS, MERCURY_ISLANDS } from './islands';
import { CENTRE } from './posts';
import { ISLAND_BUDGET_TRIS, HEADROOM, islandPeak, treeTarget } from './crowd';

afterEach(() => void setCurrentPlanet('jupiter'));
const now = Date.UTC(2026, 11, 19, 12);
const perTree = (sc: ReturnType<typeof buildIslandScene>) => sc.st.trees.map((t) => sc.st.friends.filter((f) => f.host === t.uid && !f.taken).length);

describe('figures per island tree (owner 12/19: 3-4 per tree)', () => {
  it('the target is 4 with headroom, 3 on a heavy planet; ?treecrowd forces it', () => {
    for (const id of ['jupiter', 'mercury'] as const) {
      const p = PLANETS[id], t = treeTarget(p, '');
      expect([3, 4]).toContain(t);
      expect(t === 4).toBe(islandPeak(p.world.style ?? 'meadow', 4) <= ISLAND_BUDGET_TRIS * HEADROOM);
    }
    expect(treeTarget(PLANETS.jupiter, '?treecrowd=2')).toBe(2);
  });
  it.each([['jupiter', ISLANDS], ['mercury', MERCURY_ISLANDS]] as const)('%s: every awake tree shows the target (never 1-2), a sleeping tree none', (planet, islands) => {
    setCurrentPlanet(planet);
    for (const isl of islands) for (const target of [3, 4]) {
      const sc = buildIslandScene(isl, { now, target });
      sc.st.trees.forEach((t, i) => {
        const eligible = (sc.byTree.get(t.uid === 0 ? CENTRE : isl.subs[t.uid - 1].id) ?? []).length;
        expect(perTree(sc)[i]).toBe(Math.min(target, eligible));
        if (!t.sleep) expect(eligible).toBeGreaterThanOrEqual(4);
        else expect(perTree(sc)[i]).toBe(0);
      });
    }
  });
  it('deterministic per island: the same figures in the same places every build (no flicker)', () => {
    const a = buildIslandScene(ISLANDS[2], { now, target: 4 }), b = buildIslandScene(ISLANDS[2], { now, target: 4 });
    expect(a.st.friends.map((f) => [f.host, f.ax, f.az, a.posts.get(f.id)?.id])).toEqual(b.st.friends.map((f) => [f.host, f.ax, f.az, b.posts.get(f.id)?.id]));
  });
  it('a collected figure is replaced by its tree\'s next post (the same work source), until the line is empty', () => {
    const sc = buildIslandScene(ISLANDS[0], { now, target: 3 });
    const t = sc.st.trees.find((x) => !x.sleep && x.uid > 0)!;
    const line = (sc.byTree.get(sc.island.subs[t.uid - 1].id) ?? []).length - 3;
    const got: (string | undefined)[] = [];
    for (let k = 0; k < line; k++) got.push(sc.posts.get(sc.st.spawn!(t.uid)!.id)?.id);
    expect(got.every(Boolean)).toBe(true);
    expect(new Set(got).size).toBe(line);
    expect(sc.st.spawn!(t.uid)).toBeNull();
  });
});
