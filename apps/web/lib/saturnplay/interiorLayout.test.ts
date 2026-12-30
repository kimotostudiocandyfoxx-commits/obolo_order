import { describe, expect, it } from 'vitest';
import { IN, TURN, VMAX, angleAt, bikePose, cameraFor, clampS, createRide, dateLabel, dragRide, heightAt, jumpTo, jumpVeil, lanePoint, markers, maxS, minS, nearestOrb, orbCentre, ordered, pickScan, railMarkers, releaseRide, roomHeight, sideOf, stepCamAngle, stepRide, visibleRange, wantsExit, type OwnVoice } from './interiorLayout';
import { fakeOwnVoices } from './fakeFeed';

const run = (r: ReturnType<typeof createRide>, sec: number, n: number, reduced = false, hz = 60) => { const picks: number[] = []; let maxRate = 0, prevA = angleAt(r.s); for (let k = 0; k < sec * hz; k++) { const p = stepRide(r, 1 / hz, n, reduced); picks.push(...pickScan(r, p, n)); const a = angleAt(r.s); maxRate = Math.max(maxRate, Math.abs(a - prevA) * hz); prevA = a; } return { picks, maxRate }; };
const intro = (n: number) => { const r = createRide(); run(r, 8, n); return r; };
describe('house interior: the helix and the trike ride (owner 2026-12-30)', () => {
  it('ordering: newest first (the bottom of the helix is the newest); ties are stable', () => {
    const v = fakeOwnVoices(24); const o = ordered([...v].reverse()); for (let i = 1; i < o.length; i++) expect(o[i - 1].postedAt).toBeGreaterThanOrEqual(o[i].postedAt); expect(o[0].id).toBe(v[0].id);
    const tie: OwnVoice[] = [{ ...v[0], id: 'b', postedAt: 5 }, { ...v[1], id: 'a', postedAt: 5 }]; expect(ordered(tie).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('helix is WIDE and gentle: radius 13, one turn = perTurn orbs, a ~5 degree slope, constant radius, climbing', () => {
    expect(IN.laneR).toBeGreaterThanOrEqual(12); expect(angleAt(IN.perTurn) - angleAt(0)).toBeCloseTo(Math.PI * 2, 6); expect(heightAt(IN.perTurn) - heightAt(0)).toBeCloseTo(IN.dyTurn, 6);
    const slope = Math.atan2(IN.dyTurn, 2 * Math.PI * IN.laneR); expect(slope).toBeLessThan((6 * Math.PI) / 180); expect(IN.laneR + IN.laneW / 2).toBeLessThan(IN.wallR - 2);
    for (let i = 0; i < 40; i++) { const p = lanePoint(i); expect(Math.hypot(p.x, p.z)).toBeCloseTo(IN.laneR, 6); expect(heightAt(i + 1)).toBeGreaterThan(heightAt(i)); }
    expect(roomHeight(88)).toBeGreaterThan(roomHeight(24));
  });
  it('orbs stand on the inner side: the bike centre line is clear and the orbs stay on the lane', () => {
    expect(sideOf(0)).toBe(-1); expect(sideOf(7)).toBe(-1); for (let i = 0; i < 30; i++) { const c = orbCentre(i); const r = Math.hypot(c.x, c.z); expect(Math.abs(r - IN.laneR)).toBeCloseTo(IN.orbSide, 6); expect(IN.orbSide + IN.orbD / 2).toBeLessThan(IN.laneW / 2 + 0.2); expect(IN.orbSide - IN.orbD / 2).toBeLessThan(0.5); }
    expect(IN.orbSide).toBeGreaterThan(0.9);
  });
  it('drag <-> position: finger UP rides forward, DOWN back; the target leads the bike by at most maxLead; clamped to the porch ends', () => {
    const n = 24; const r = intro(n); expect(r.s).toBeCloseTo(0, 3); dragRide(r, -IN.pxPerOrb * 1, n); expect(r.target - r.s).toBeCloseTo(1, 6); dragRide(r, -IN.pxPerOrb * 9, n); expect(r.target - r.s).toBeCloseTo(IN.maxLead, 6);
    const q = intro(n); dragRide(q, IN.pxPerOrb * 1, n); expect(q.target).toBeLessThan(q.s); dragRide(q, IN.pxPerOrb * 40, n); expect(q.target).toBeGreaterThanOrEqual(minS); const e = intro(n); e.s = maxS(n) - 0.1; e.target = e.s; dragRide(e, -IN.pxPerOrb * 5, n); expect(e.target).toBe(maxS(n)); expect(clampS(99, 0)).toBe(maxS(0));
  });
  it('speed/yaw caps: the heading rate never exceeds 0.38 rad/s (entry may be 2.2x), the bike accelerates smoothly and stops without bounce', () => {
    const n = 40; const r = intro(n); dragRide(r, -IN.pxPerOrb * 1.6, n); const a = run(r, 6, n); expect(a.maxRate).toBeLessThanOrEqual(IN.maxYawRate + 1e-6); expect(r.s).toBeCloseTo(r.target, 6); expect(r.v).toBe(0);
    const q = intro(n); let prevV = 0, maxDv = 0, back = 0; dragRide(q, -IN.pxPerOrb * 1.6, n); for (let k = 0; k < 400; k++) { const before = q.s; stepRide(q, 1 / 60, n); if (q.v !== 0) maxDv = Math.max(maxDv, Math.abs(q.v - prevV)); prevV = q.v; if (q.s < before - 1e-9) back++; } expect(maxDv).toBeLessThan(IN.accel / 60 + 1e-9); expect(back).toBe(0);
    const c = createRide(); const ent = run(c, 6, n); expect(ent.maxRate).toBeLessThanOrEqual(IN.maxYawRate * IN.introSpeed + 1e-6); expect(c.intro).toBe(false); expect(c.s).toBeCloseTo(0, 3); expect(VMAX * TURN).toBeCloseTo(IN.maxYawRate, 9);
  });
  it('release: the bike eases to a stop a little further on (a no-bounce stop distance v^2/2a), and can be sent back to any orb', () => {
    const n = 40; const r = intro(n); dragRide(r, -IN.pxPerOrb * 1.6, n); run(r, 1.0, n); const v = r.v, s = r.s; expect(v).toBeGreaterThan(0); releaseRide(r, n); expect(r.target - s).toBeCloseTo((v * v) / (2 * IN.accel), 6); run(r, 5, n); expect(r.v).toBe(0); expect(r.s).toBeCloseTo(r.target, 6);
    dragRide(r, IN.pxPerOrb * 1.6, n); run(r, 5, n); expect(r.s).toBeLessThan(s + 0.5);
  });
  it('reduced motion: 1:1 with the drag, no easing or fling', () => { const n = 24; const r = createRide(); run(r, 3, n, true); expect(r.s).toBeCloseTo(0, 3); dragRide(r, -IN.pxPerOrb * 1.2, n); stepRide(r, 1 / 60, n, true); expect(r.s).toBeCloseTo(1.2, 6); expect(r.v).toBe(0); });
  it('pick-up: passing within pick plays the orb once; passing again plays it only after leaving; sweeping a big step still catches; no pick during a jump', () => {
    const n = 24; const r = createRide(); expect(run(r, 5, n).picks).toEqual([0]); /* the entry ride arrives at orb 0 */ dragRide(r, -IN.pxPerOrb * 1.6, n); expect(run(r, 4, n).picks).toEqual([1]);
    const q = intro(n); q.inside.clear(); q.s = 2.9; q.target = 3.0; const p = pickScan(q, 2.9, n); expect(p).toEqual([3]); expect(pickScan(q, 3.0, n)).toEqual([]); q.s = 3.3; expect(pickScan(q, 3.0, n)).toEqual([]); q.s = 3.7; pickScan(q, 3.3, n); expect(q.inside.has(3)).toBe(false); q.s = 3.05; expect(pickScan(q, 3.7, n)).toEqual([3]);
    const w = intro(n); w.inside.clear(); w.s = 6.2; expect(pickScan(w, 3.2, n)).toEqual([6, 5, 4].sort((x, y) => Math.abs(x - 6.2) - Math.abs(y - 6.2))); const j = intro(n); jumpTo(j, 10, n); expect(pickScan(j, 0, n)).toEqual([]);
  });
  it('jump to a plaque: an eased ride <= 1.5 s, lands exactly, then picks the landing orb; long jumps fade through the veil; ignores drags meanwhile', () => {
    const n = 88; const r = intro(n); expect(jumpTo(r, 60, n)).toBe(true); expect(r.jump!.dur).toBeLessThanOrEqual(IN.jumpMax); expect(jumpVeil(r.jump)).toBe(0); r.jump!.t = r.jump!.dur / 2; expect(jumpVeil(r.jump)).toBeGreaterThan(0.8); r.jump!.t = 0;
    dragRide(r, -9999, n); expect(r.target).toBe(60); let s = -1; for (let k = 0; k < 120; k++) { const p = stepRide(r, 1 / 60, n); expect(r.s).toBeGreaterThanOrEqual(p - 1e-9); s = r.s; if (!r.jump) break; } expect(s).toBe(60); expect(pickScan(r, 60, n)).toEqual([60]);
    const sh = intro(n); jumpTo(sh, 3, n); expect(jumpVeil(sh.jump)).toBe(0); expect(sh.jump!.dur).toBeLessThan(0.7); expect(jumpTo(intro(n), 0, n)).toBe(false); expect(jumpTo(createRide(), 5, n)).toBe(false); // none during the entry ride
    const rm = intro(n); jumpTo(rm, 30, n); stepRide(rm, 1 / 60, n, true); expect(rm.s).toBe(30);
  });
  it('door: the bike starts at the porch, rides in, and asking to leave needs the bike AND its target back at the door', () => {
    const n = 24; const r = createRide(); expect(r.s).toBe(IN.doorS); expect(wantsExit(r)).toBe(false); run(r, 5, n); expect(wantsExit(r)).toBe(false); dragRide(r, IN.pxPerOrb * 1.6, n); run(r, 4, n); dragRide(r, IN.pxPerOrb * 1.6, n); run(r, 3, n); expect(r.s).toBeCloseTo(minS, 3); expect(wantsExit(r)).toBe(true); expect(wantsExit(r)).toBe(false);
  });
  it('the chase camera: behind and outside the bike, above it, looking ahead along the lane; its yaw lags (first order); bike pose heads along the lane', () => {
    for (const s of [0, 3.5, 20, 87]) { const c = cameraFor(s), b = bikePose(s); const d = Math.hypot(c.pos.x - b.x, c.pos.z - b.z); expect(d).toBeGreaterThan(6); expect(d).toBeLessThan(IN.camBack + 2); expect(Math.hypot(c.pos.x, c.pos.z)).toBeLessThan(IN.wallR - 2); expect(c.pos.y).toBeGreaterThan(b.y - 1); expect(c.look.y).toBeGreaterThan(b.y); const fwd = { x: Math.sin(b.heading), z: Math.cos(b.heading) }; const to = { x: c.look.x - b.x, z: c.look.z - b.z }; expect(fwd.x * to.x + fwd.z * to.z).toBeGreaterThan(0); }
    expect(stepCamAngle(0, 1, 1 / 60)).toBeGreaterThan(0); expect(stepCamAngle(0, 1, 1 / 60)).toBeLessThan(0.1); expect(stepCamAngle(0, 1, 1 / 60, true)).toBe(1);
    let prev = cameraFor(0).pos; for (let s = 0.02; s < 12; s += 0.02) { const p = cameraFor(s).pos; expect(Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z)).toBeLessThan(0.3); prev = p; }
  });
  it('culling: only a window of orbs is drawn (<= 22 of 88+), clamped to the list', () => { const [lo, hi] = visibleRange(40, 200); expect(hi - lo + 1).toBeLessThanOrEqual(IN.below + IN.above + 2); expect(visibleRange(0, 5)).toEqual([0, 4]); expect(visibleRange(0, 0)[1]).toBe(-1); expect(visibleRange(199, 200)[1]).toBe(199); });
  it('date plaques every 6 orbs (Japan time, no year/counts); the rail spreads <= 7 over the whole list incl. first and last', () => {
    const v = ordered(fakeOwnVoices(24)); const m = markers(v); expect(m.map((x) => x.index)).toEqual([0, 6, 12, 18]); for (const x of m) expect(x.label).toMatch(/^\d{1,2}月\d{1,2}日$/); expect(dateLabel(Date.UTC(2026, 11, 29, 16, 0, 0))).toBe('12月30日');
    const big = markers(ordered(fakeOwnVoices(264))); const rail = railMarkers(big, 7); expect(rail.length).toBe(7); expect(rail[0].index).toBe(0); expect(rail[6].index).toBe(big[big.length - 1].index); expect(railMarkers(m, 7)).toEqual(m);
  });
  it('tap picking: the nearest projected orb within the radius, else none', () => { const s = [{ i: 2, x: 100, y: 100 }, { i: 3, x: 180, y: 90 }]; expect(nearestOrb(s, 104, 98)).toBe(2); expect(nearestOrb(s, 176, 95)).toBe(3); expect(nearestOrb(s, 400, 400)).toBe(-1); expect(nearestOrb([], 1, 1)).toBe(-1); });
});
