import { describe, expect, it, vi } from 'vitest';
import { uranusBatiFromQuery, uranusForm } from '@/lib/rider/uranusBatiMount';
import { MIN_RADIUS_PER_HEIGHT, isEvenOshiRing } from '@/lib/planet/oshiRing';
import { REGISTRY } from '@/lib/planet/registry';
import { newWorldArea } from '@/lib/core/newWorldAreas';
import { SLOTS, clampTurn, workAt } from '@/components/uranusBalloon/room';
import { ALL_SITES, GENRES, GROWTH_PARTS, GROWTH_SCALE, MY, OSHI, MY_SITE, OSHI_SITES, START, hasDoor, hasPart, landed, siteAt, stageOfWorks } from './config';
import { PATHS, cards, stoneDist } from './layout';
import { createRide, goalOf, leave, setTarget, stepRide, walkVia } from './ride';
import { fakeSource, flying } from './works';

const run = (r: ReturnType<typeof createRide>, sec: number, stop?: () => boolean, stage = 8) => { for (let i = 0; i < sec * 60; i++) { stepRide(r, 1 / 60, { stage }); if (stop?.()) return true; } return false; };
describe('My Uranus', () => {
  it('rides the spinning top (owner 2027-01-02) unless ?bati=saucer asks for the other', () => { expect(REGISTRY.uranus.ride).toBe('uranustop'); expect(uranusForm(uranusBatiFromQuery())).toBe('uranustop'); vi.stubGlobal('window', { location: { search: '?bati=saucer' } }); expect(uranusBatiFromQuery()).toBe('saucer'); vi.unstubAllGlobals(); });
  it('is closed everywhere', () => { expect(REGISTRY.uranus).toMatchObject({ available: false, scene: 'uranus', server: 'closed', coreProvider: false, sky: null }); expect(REGISTRY.uranus.rocket.destination).toBe('never'); expect(newWorldArea('uranusBalloon')).toBe(false); });
  it('has My Balloon and 8 oshi balloons that do not overlap; neighbours use different base shapes', () => {
    expect(ALL_SITES).toHaveLength(9); for (const a of ALL_SITES) for (const b of ALL_SITES) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cz - b.cz)).toBeGreaterThan(a.R + b.R);
    GENRES.forEach((g, i) => expect(g.base).not.toBe(GENRES[(i + 1) % 8].base)); expect(new Set(GENRES.map((g) => g.patches.join())).size).toBe(8);
    expect(siteAt(START.x, START.z)).toBeNull();
  });
  it('the eight stand evenly round My Balloon on one wide ring (owner 2027-01-02), each floating over its own place at a similar height', () => { expect(isEvenOshiRing(OSHI_SITES)).toBe(true); expect(OSHI.ringR).toBeGreaterThanOrEqual(MY.deck * MIN_RADIUS_PER_HEIGHT - 1e-9); const h = OSHI_SITES.map((s) => s.sky[1]); expect(Math.max(...h) - Math.min(...h)).toBeLessThan(2); for (const s of OSHI_SITES) { expect(s.sky[0]).toBe(s.cx); expect(s.sky[2]).toBe(s.cz); } });
  it('an oshi balloon floats far away and is down where the visitor stops', () => { for (const s of OSHI_SITES) { expect(landed(s, START.x, START.z)).toBeLessThan(0.05); const g = goalOf(s, 8)!; expect(landed(s, g.x, g.z)).toBe(1); } });
  it('grows: scale never shrinks, the door opens at stage 2, every part comes once', () => { for (let i = 1; i < GROWTH_SCALE.length; i++) expect(GROWTH_SCALE[i]).toBeGreaterThan(GROWTH_SCALE[i - 1]); expect(GROWTH_PARTS).toHaveLength(9); expect(hasDoor(1)).toBe(false); expect(hasDoor(2)).toBe(true); expect(hasPart(6, 'deck')).toBe(false); expect(hasPart(8, 'flag')).toBe(true); expect([0, 1, 3, 6, 11, 20, 33, 55, 88].map(stageOfWorks)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]); });
  it('rides to the door and away again without falling back in', () => { const r = createRide(START.x, START.z, START.heading); setTarget(r, 0, 4); expect(run(r, 20, () => r.mode === 'door')).toBe(true); expect(r.doorDone).toBe(true); leave(r); expect(run(r, 3, () => r.mode === 'ride')).toBe(true); setTarget(r, 0, 30); run(r, 12); expect(r.mode).toBe('ride'); expect(r.z).toBeGreaterThan(MY.R); });
  it('reaches every oshi balloon from the start and the door from behind, never through My Balloon', () => {
    for (const s of OSHI_SITES) { const r = createRide(START.x, START.z, START.heading); let min = 99; const ok = run(r, 60, () => { min = Math.min(min, Math.hypot(r.x, r.z)); if (r.mode === 'ride' && !r.target) { const a = Math.atan2(r.x, r.z), b = Math.atan2(s.cx, s.cz), d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (Math.abs(d) < 0.3) setTarget(r, s.cx, s.cz); else { const c = a + Math.sign(d) * 0.4; setTarget(r, Math.sin(c) * 21, Math.cos(c) * 21); } } return r.mode === 'nook'; }); expect(ok, s.id).toBe(true); expect(r.site).toBe(s.id); expect(min).toBeGreaterThan(MY.body); }
    const r = createRide(3, -18, 0); setTarget(r, 0, 0); let min = 99; expect(run(r, 40, () => { min = Math.min(min, Math.hypot(r.x, r.z)); return r.mode === 'door'; })).toBe(true); expect(min).toBeGreaterThan(MY.body); expect(walkVia(12, 0, { x: 12, z: 5 })).toEqual({ x: 12, z: 5 });
  });
  it('without a door nothing opens', () => { const r = createRide(START.x, START.z, START.heading); setTarget(r, 0, 0); run(r, 15, undefined, 1); expect(r.mode).toBe('ride'); expect(goalOf(MY_SITE, 1)).toBeNull(); });
  it('keeps the seeded cards off the stones and the start lane', () => { const c = cards({ bushes: 48, clouds: 36 }); expect(c.length).toBeGreaterThan(120); expect(cards({ bushes: 48, clouds: 36 })).toEqual(c); expect(c.filter((k) => Math.abs(k.x) < 2 && k.z > 10)).toHaveLength(0); expect(stoneDist(0, 15)).toBeLessThan(0); expect(PATHS).toHaveLength(10); });
  it('only works younger than 88 h fly; the feed keeps a kept work once', async () => { const f = fakeSource(); const now = Date.UTC(2027, 0, 2); for (const w of await f.around(8)) expect(now - w.postedAt).toBeLessThan(88 * 3_600_000); for (const w of await f.ownPast()) expect(flying([w], now)).toHaveLength(0); await f.keep('a'); await f.keep('a'); expect(f.kept).toEqual(['a']); expect(await fakeSource({ empty: true }).ownPast()).toEqual([]); });
  it('the table shows 8 works at a time and reaches the last one', () => { expect(SLOTS).toBe(8); const seen = (t: number, n: number) => Array.from({ length: 8 }, (_, s) => workAt(s, t, n)).filter((x) => x !== null); expect(seen(0, 12)).toContain(0); expect(seen(11, 12)).toContain(11); expect(seen(50, 88)).toHaveLength(8); expect(workAt(0, 0, 0)).toBeNull(); expect(clampTurn(99, 12)).toBeCloseTo(11.3); expect(clampTurn(5, 0)).toBeLessThanOrEqual(0.3); });
});
import { CUES, cueOfMode, windOf } from './cues';
import { SAMPLE_URLS } from '@/lib/planetTemplate/sfx';
import { existsSync, readFileSync } from 'node:fs';
describe('My Uranus sound', () => {
  it('uses only effects that are already in the app; the recorded ones are in the licence list', () => { const lic = new URL('../../../../docs/sfx/LICENSES.md', import.meta.url); for (const q of Object.values(CUES)) if ('sample' in q) { expect(SAMPLE_URLS[q.sample]).toMatch(/^\/sfx\//); if (existsSync(lic)) expect(readFileSync(lic, 'utf8')).toContain(SAMPLE_URLS[q.sample]); } });
  it('one cue per change of state, wind only while flying', () => { expect(cueOfMode('ride', 'ride')).toBeNull(); expect(cueOfMode('ride', 'dismount')).toBe('stepOff'); expect(cueOfMode('walk', 'door')).toBe('door'); expect(cueOfMode('walk', 'nook')).toBe('arrive'); expect(cueOfMode('nook', 'mount')).toBe('climbOn'); expect(windOf('walk', 3, 7)).toBe(0); expect(windOf('ride', 0, 7)).toBe(0); expect(windOf('ride', 7, 7)).toBe(1); });
});
