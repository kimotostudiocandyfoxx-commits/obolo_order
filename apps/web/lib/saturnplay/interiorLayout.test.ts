import { describe, expect, it } from 'vitest';
import { IN, TURN, angleAt, cameraFor, clampScroll, createScroll, dateLabel, dragScroll, heightAt, lanePoint, markers, maxScroll, nearestOrb, orbCentre, ordered, roomHeight, stepScroll, visibleRange, type OwnVoice } from './interiorLayout';
import { fakeOwnVoices } from './fakeFeed';

const V = (n: number) => fakeOwnVoices(n);
describe('house interior layout (concept saturnIN1)', () => {
  it('ordering: newest first (the bottom of the helix is the newest); ties are stable', () => {
    const v = V(24); const o = ordered([...v].reverse()); for (let i = 1; i < o.length; i++) expect(o[i - 1].postedAt).toBeGreaterThanOrEqual(o[i].postedAt); expect(o[0].id).toBe(v[0].id);
    const tie: OwnVoice[] = [{ ...v[0], id: 'b', postedAt: 5 }, { ...v[1], id: 'a', postedAt: 5 }]; expect(ordered(tie).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('helix: one turn = perTurn orbs, rises dyTurn per turn, constant radius, strictly climbing', () => {
    expect(angleAt(IN.perTurn) - angleAt(0)).toBeCloseTo(Math.PI * 2, 6); expect(heightAt(IN.perTurn) - heightAt(0)).toBeCloseTo(IN.dyTurn, 6);
    for (let i = 0; i < 40; i++) { const p = lanePoint(i); expect(Math.hypot(p.x, p.z)).toBeCloseTo(IN.laneR, 6); expect(heightAt(i + 1)).toBeGreaterThan(heightAt(i)); }
    expect(TURN).toBeCloseTo((Math.PI * 2) / IN.perTurn, 9); expect(orbCentre(0).y).toBeCloseTo(IN.orbY, 6);
  });
  it('orbs never overlap: neighbours are further apart than the orb diameter; the next turn is higher than an orb + its pedestal', () => {
    const a = orbCentre(3), b = orbCentre(4); expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(IN.orbD * 0.9); expect(IN.dyTurn).toBeGreaterThan(IN.orbD + 1.2); // the lane above clears the orb below
    expect(IN.laneW).toBeGreaterThan(IN.orbD + 0.4); expect(IN.laneR + IN.laneW / 2).toBeLessThan(IN.wallR - 2);
  });
  it('the camera follows the lane: outside the lane, inside the wall, above the focus, looking ahead along the lane; climbs with f', () => {
    for (const f of [0, 3.5, 20, 87]) { const c = cameraFor(f); expect(Math.hypot(c.pos.x, c.pos.z)).toBeCloseTo(IN.camR, 6); expect(IN.camR).toBeGreaterThan(IN.laneR + IN.laneW / 2); expect(IN.camR).toBeLessThan(IN.wallR - 1); expect(c.pos.y).toBeCloseTo(heightAt(f) + IN.camUp, 6); expect(c.look.y).toBeGreaterThan(c.pos.y - IN.camUp); }
    const c0 = cameraFor(0), c1 = cameraFor(10); expect(c1.pos.y).toBeGreaterThan(c0.pos.y + 5); const d = cameraFor(5, 0.3), e = cameraFor(5, 0); expect(Math.atan2(d.pos.z, d.pos.x) - Math.atan2(e.pos.z, e.pos.x)).toBeCloseTo(0.3, 6);
    // smooth path: a small step in f moves the camera a small distance (no jumps)
    let prev = cameraFor(0).pos; for (let f = 0.05; f < 12; f += 0.05) { const p = cameraFor(f).pos; expect(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)).toBeLessThan(0.9); prev = p; }
  });
  it('scroll: finger UP goes up the helix (older); clamped at both ends; momentum decays; no momentum at the ends; reduced motion has none', () => {
    const n = 24; const s = createScroll(); dragScroll(s, -IN.pxPerOrb * 3, n, 0.1); expect(s.f).toBeCloseTo(3, 6); expect(s.v).toBeGreaterThan(0); dragScroll(s, IN.pxPerOrb * 10, n, 0.1); expect(s.f).toBe(0);
    const t = createScroll(); dragScroll(t, -IN.pxPerOrb * 2, n, 0.05); const f0 = t.f; for (let i = 0; i < 30; i++) stepScroll(t, 1 / 60, n); expect(t.f).toBeGreaterThan(f0); const v1 = t.v; for (let i = 0; i < 300; i++) stepScroll(t, 1 / 60, n); expect(t.v).toBe(0); expect(v1).toBeGreaterThan(0);
    const e = createScroll(); dragScroll(e, -IN.pxPerOrb * 100, n, 0.01); expect(e.f).toBe(maxScroll(n)); expect(e.v).toBe(0);
    const r = createScroll(); dragScroll(r, -IN.pxPerOrb, n, 0.05); const fr = r.f; stepScroll(r, 0.5, n, true); expect(r.f).toBe(fr); expect(clampScroll(-3, n)).toBe(0); expect(clampScroll(99, 0)).toBe(0);
  });
  it('culling: only a window of orbs is drawn (<= 13 of 88+), clamped to the list', () => { const [lo, hi] = visibleRange(40, 200); expect(hi - lo + 1).toBeLessThanOrEqual(IN.below + IN.above + 2); expect(visibleRange(0, 5)).toEqual([0, 4]); expect(visibleRange(0, 0)[1]).toBe(-1); expect(visibleRange(199, 200)[1]).toBe(199); });
  it('date plaques every 6 orbs, month/day in Japan time, no year or counts; room height grows with the orbs', () => {
    const v = ordered(V(24)); const m = markers(v); expect(m.map((x) => x.index)).toEqual([0, 6, 12, 18]); for (const x of m) expect(x.label).toMatch(/^\d{1,2}月\d{1,2}日$/); expect(dateLabel(Date.UTC(2026, 11, 29, 16, 0, 0))).toBe('12月30日'); expect(roomHeight(88)).toBeGreaterThan(roomHeight(24)); expect(roomHeight(0)).toBeGreaterThan(heightAt(3));
  });
  it('tap picking: the nearest projected orb within the radius, else none', () => { const s = [{ i: 2, x: 100, y: 100 }, { i: 3, x: 180, y: 90 }]; expect(nearestOrb(s, 104, 98)).toBe(2); expect(nearestOrb(s, 176, 95)).toBe(3); expect(nearestOrb(s, 400, 400)).toBe(-1); expect(nearestOrb([], 1, 1)).toBe(-1); });
});
