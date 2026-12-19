import { afterEach, describe, expect, it } from 'vitest';
import { setCurrentPlanet } from '@/lib/planet/current';
import { buildIslandScene } from './island';
import { ISLANDS, MERCURY_ISLANDS, type Island } from './islands';
import { idleWorksOf, islandWorkOf, sameWorkMismatches } from './islandWorks';
import { itemsFromPosts } from '@/lib/showtime/source';

afterEach(() => void setCurrentPlanet('jupiter'));

const DAY = 24 * 3600 * 1000;
/** many sampled skies: each island at 12 moments (the mock feed re-rolls its ages per moment) */
const sample = (islands: Island[]) => {
  const out = { bad: [] as string[], figures: 0, sale: 0 };
  for (let k = 0; k < 12; k++) {
    const now = Date.UTC(2026, 11, 1) + k * 0.7 * DAY;
    const r = sameWorkMismatches(islands, (id) => {
      const sc = buildIslandScene(islands.find((i) => i.id === id)!, { now });
      // every figure that can ever stand there: the shown ones and the ones waiting in line (they step in as figures are collected)
      for (const t of sc.st.trees) while (sc.st.spawn?.(t.uid));
      return { posts: sc.posts, srcs: sc.srcs, friends: sc.st.friends, showItems: (ids) => itemsFromPosts(ids.map((i) => sc.posts.get(i)!)) };
    });
    out.bad.push(...r.bad), (out.figures += r.figures), (out.sale += r.sale);
  }
  return out;
};

describe('one work per sky figure: idle frame = tap card = Showtime (owner 12/19)', () => {
  it.each([['jupiter', ISLANDS], ['mercury', MERCURY_ISLANDS]] as const)('%s: same art, same round / 8 shape, same price', (planet, islands) => {
    setCurrentPlanet(planet);
    const r = sample([...islands]);
    expect(r.bad).toEqual([]);
    expect(r.figures).toBeGreaterThan(200);
    // both shapes really occur (a check that never meets an 8 proves nothing)
    expect(r.sale).toBeGreaterThan(0);
    expect(r.sale).toBeLessThan(r.figures);
  });
  it('Mercury islands carry record jackets, Jupiter islands art (one cover per work, lib/planet/covers.ts)', () => {
    setCurrentPlanet('mercury');
    const m = buildIslandScene(MERCURY_ISLANDS[0]);
    expect([...m.posts.values()].every((p) => /jacket-\d\.webp$/.test(p.src))).toBe(true);
    setCurrentPlanet('jupiter');
    const j = buildIslandScene(ISLANDS[0]);
    expect([...j.posts.values()].every((p) => p.src.endsWith('/art.webp'))).toBe(true);
  });
  it('a figure whose picture does not fit the atlas carries no frame, never a wrong one', () => {
    const works = new Map(Array.from({ length: 15 }, (_, i) => [i, { src: `s${i}`, price: i === 3 ? 8 : null }] as const));
    const w = idleWorksOf([...works.values()].map((x) => x.src), (id) => works.get(id) ?? null);
    expect(w.srcs).toHaveLength(12);
    expect(w.cellOf(3)).toBe(3 + 12);
    expect(w.cellOf(13)).toBeNull();
    expect(islandWorkOf(new Map())(1)).toBeNull();
  });
});
