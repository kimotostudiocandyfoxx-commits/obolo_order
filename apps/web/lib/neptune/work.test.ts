import { describe, expect, it } from 'vitest';
import { NEPTUNE_GENRES } from './config';
import { fakePast, fakeSource } from './fakeFeed';
import { MINE_TINT, shellWorkOf, tintOfWork } from './work';

describe('a Neptune work as a closed shell', () => {
  it('own works are warm pearl, the others take their genre colour, all soft (light)', () => {
    expect(tintOfWork({ mine: true, genre: 'action' })).toBe(MINE_TINT); const seen = new Set<string>();
    for (const g of NEPTUNE_GENRES) { const t = tintOfWork({ genre: g.id }); seen.add(t); const n = parseInt(t.slice(1), 16); expect(Math.min((n >> 16) & 255, (n >> 8) & 255, n & 255)).toBeGreaterThan(150); }
    expect(seen.size).toBe(8);
  });
  it('the charm differs between neighbouring works and is one of the 8 painted objects', async () => {
    const past = fakePast(24); const w = past.map(shellWorkOf); expect(w.every((x) => x.charm >= 0 && x.charm < 8)).toBe(true); expect(new Set(w.map((x) => x.charm)).size).toBeGreaterThanOrEqual(5);
    const around = await fakeSource().around(10); expect(around.map(shellWorkOf).every((x) => x.title.length > 0 && x.maker.length > 0)).toBe(true);
  });
  it('half of the lab posts stand in for member-made games (game-maker templates), the rest are the built-in samples', () => { const w = fakePast(16).map(shellWorkOf); expect(w.filter((x) => x.memberMade).length).toBe(8); });
});
