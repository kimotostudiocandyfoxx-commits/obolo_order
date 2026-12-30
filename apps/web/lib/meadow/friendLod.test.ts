import { describe, expect, it } from 'vitest';
import { LOD_RADII, pickLod, type LodFriend } from './friendLod';

const F = (id: number, d: number, extra: Partial<LodFriend> = {}): LodFriend => ({ id, x: d, z: 0, ...extra });
const hero = { x: 0, z: 0 };
describe('friend LOD', () => {
  it('nearest friends are live up to the cap, the rest (inside the card radius) are cards, the far are culled', () => {
    const fs = [F(1, 3), F(2, 5), F(3, 7), F(4, 14), F(5, 60)];
    const r = pickLod(fs, hero, { liveCap: 2, cardCap: 10 });
    expect(r.live).toEqual([1, 2]); expect(r.cards).toEqual([3, 4]);
  });
  it('the card cap drops the farthest cards, not an arbitrary one', () => { const fs = [F(1, 12), F(2, 17), F(3, 14), F(4, 16)]; expect(pickLod(fs, hero, { liveCap: 0, cardCap: 2 }).cards).toEqual([1, 3]); });
  it('the pinned (tapped) friend is first and live even far away; a fresh-work friend beats a nearer old one', () => {
    const fs = [F(1, 3), F(2, 8, { born: 0.4 }), F(3, 17)];
    expect(pickLod(fs, hero, { liveCap: 1, cardCap: 5 }).live).toEqual([2]);
    expect(pickLod(fs, hero, { liveCap: 1, cardCap: 5, pinned: 3 }).live).toEqual([3]);
  });
  it('hysteresis: a live friend stays live between the in and out radius; a new one at the same distance is not promoted', () => {
    const d = (LOD_RADII.liveIn + LOD_RADII.liveOut) / 2;
    const fs = [F(1, d), F(2, d)];
    const prev = { live: [1], cards: [2] };
    const r = pickLod(fs, hero, { liveCap: 2, cardCap: 5 }, prev);
    expect(r.live).toEqual([1]); expect(r.cards).toEqual([2]);
    expect(pickLod([F(1, LOD_RADII.liveOut + 0.5)], hero, { liveCap: 2, cardCap: 5 }, prev).live).toEqual([]);
  });
  it('a card keeps its place until the card out radius', () => {
    const d = (LOD_RADII.cardIn + LOD_RADII.cardOut) / 2;
    expect(pickLod([F(1, d)], hero, { liveCap: 0, cardCap: 5 }).cards).toEqual([]);
    expect(pickLod([F(1, d)], hero, { liveCap: 0, cardCap: 5 }, { live: [], cards: [1] }).cards).toEqual([1]);
  });
  it('taken friends are never drawn; two nearly equal friends do not swap while the live one keeps a head start', () => {
    expect(pickLod([F(1, 3, { taken: true })], hero, { liveCap: 2, cardCap: 5 })).toEqual({ live: [], cards: [] });
    const prev = { live: [2], cards: [1] };
    expect(pickLod([F(1, 5.0), F(2, 6.0)], hero, { liveCap: 1, cardCap: 5 }, prev).live).toEqual([2]);
  });
  it('is stable over a walk along the boundary (no flicker): at most one change per crossing', () => {
    let prev = { live: [] as number[], cards: [] as number[] }; let flips = 0; let last: boolean | null = null;
    for (let d = 9; d <= 15; d += 0.25) { prev = pickLod([F(1, d)], hero, { liveCap: 1, cardCap: 5 }, prev); const l = prev.live.includes(1); if (last !== null && l !== last) flips++; last = l; }
    for (let d = 15; d >= 9; d -= 0.25) { prev = pickLod([F(1, d)], hero, { liveCap: 1, cardCap: 5 }, prev); const l = prev.live.includes(1); if (last !== null && l !== last) flips++; last = l; }
    expect(flips).toBe(2);
  });
});
