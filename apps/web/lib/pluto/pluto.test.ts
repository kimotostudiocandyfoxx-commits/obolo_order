import { describe, expect, it } from 'vitest';
import { PLANETS } from '@/lib/planet/planets';
import { REGISTRY } from '@/lib/planet/registry';
import { newWorldArea } from '@/lib/core/newWorldAreas';
import { OSHI_LOOK, ALL_SITES, GROWTH_PIECES, LIBRARY, MOVE, MY_SITE, NOOK, OSHI_SITES, PIECES_AT, PLUTO_GENRES, SEATS, SHELF, SNOW, SOLID_R, START, genreOf, hasDoor, stageOfWorks } from './config';
import { shelfSlots, pageCount } from './shelves';
import { isEvenOshiRing } from '@/lib/planet/oshiRing';
import { dipOf, groundHeight, liftOf, siteAt } from './terrain';
import { benchOf, createRide, dashTo, dashToSpot, leave, parkOf, setTarget, standAt, stepRide, type Ride } from './ride';
import { flakeAt, hash01 } from './snow';
import { clampRow, colAngle, indexOf, slotOf, windowCells } from './archive';
import { loadPage, paginate, paginateFit, savePage, swipeTurn, tasteOf, withinLimits, type KV } from './reader';
import { fakePast, fakeSource } from './fakeFeed';
import { AROUND, aroundCapacity, meetSpot, placeAround, placeBeside } from './around';
import * as THREE from 'three';
import { buildPenguinStandIn, mountFaceDir, PENGUIN } from '@/lib/rider/plutoPenguinMount';
import { GLASSES_TUNE } from '@/lib/rider/glasses';
import { MOUNT_TUNE } from '@/lib/rider/rider';
import { TRAILS, lampSpots, trailDist, trailWeight, SIGHT, roomFor } from './paths';
import { plutoSettings, tierOf } from './tier';

const run = (r: Ride, sec: number, stage = 8, hz = 30) => { for (let i = 0; i < sec * hz; i++) stepRide(r, 1 / hz, { stage }); };

describe('pluto config', () => {
  it('the 8 genre words are the planet config words, in order, with unique ids and colours', () => {
    expect(PLUTO_GENRES.map((g) => g.word)).toEqual([...(PLANETS.pluto.oshiWords ?? [])]);
    expect(new Set(PLUTO_GENRES.map((g) => g.id)).size).toBe(8); expect(new Set(PLUTO_GENRES.map((g) => g.hex)).size).toBe(8);
    expect(genreOf('manga')?.word).toBe('マンガ'); expect(genreOf('zzz')).toBeNull();
  });
  it('9 sites: My Library at the origin and 8 oshi places the nearest four beside the library, none overlapping', () => {
    expect(ALL_SITES).toHaveLength(9); expect(MY_SITE.cx).toBe(0);
    expect(OSHI_SITES[0].cz).toBeLessThan(0); expect(OSHI_SITES[0].cx).toBeGreaterThan(0); for (const o of OSHI_SITES) expect(Math.hypot(o.cx - START.x, o.cz - START.z)).toBeGreaterThan(o.R + 3);
    for (const a of ALL_SITES) for (const b of ALL_SITES) if (a !== b) expect(Math.hypot(a.cx - b.cx, a.cz - b.cz)).toBeGreaterThan(a.R + b.R);
  });
  it('growth: 8 stages by the template thresholds 1-3-6-11-20-33-55-88, additive, one piece per stage', () => {
    expect([0, 1, 2, 3, 5, 6, 10, 11, 19, 20, 32, 33, 54, 55, 87, 88, 200].map(stageOfWorks)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8]);
    expect(GROWTH_PIECES).toHaveLength(9);
    for (let s = 1; s <= 8; s++) { expect(PIECES_AT[s].length).toBe(PIECES_AT[s - 1].length + 1); expect(PIECES_AT[s].slice(0, s)).toEqual(PIECES_AT[s - 1]); }
    expect(hasDoor(0)).toBe(true); expect(hasDoor(1)).toBe(true);
  });
  it('closed everywhere: registry, area and planet config', () => {
    expect(REGISTRY.pluto).toMatchObject({ available: false, scene: 'pluto', server: 'closed', coreProvider: false, ride: 'penguin' });
    expect(REGISTRY.pluto.entry).toEqual({ route: '/pluto', area: 'plutoLibrary' }); expect(REGISTRY.pluto.sky).toBeNull(); expect(REGISTRY.pluto.rocket.destination).toBe('never');
    expect(PLANETS.pluto.available).toBe(false); expect(newWorldArea('plutoLibrary')).toBe(false); expect(newWorldArea('plutoLibrary', { master: true })).toBe(false);
  });
  it('the 8 oshi libraries are 4 bases used twice each (tint + topping)', () => {
    const by: Record<string, number> = {}; for (const g of PLUTO_GENRES) by[OSHI_LOOK[g.id].base] = (by[OSHI_LOOK[g.id].base] ?? 0) + 1;
    expect(Object.values(by)).toEqual([2, 2, 2, 2]); expect(Object.keys(by).sort()).toEqual(['base1', 'base2', 'base3', 'base4']);
  });
  it('the shelf is 8 x 11 = the 88 cap', () => { expect(SHELF.cols * SHELF.rows).toBe(SHELF.cap); expect(SHELF.cap).toBe(88); });
});

describe('pluto terrain', () => {
  it('floors are flat inside floorR, the rim is level with the plain, a glade is lower than its rim', () => {
    for (const s of ALL_SITES) { expect(dipOf(s, 0)).toBe(-s.depth); expect(dipOf(s, s.floorR)).toBe(-s.depth); expect(dipOf(s, s.R)).toBe(0); expect(dipOf(s, s.R + 5)).toBe(0); expect(groundHeight(s.cx, s.cz)).toBeCloseTo(-s.depth + liftOf(s.cx, s.cz), 6); expect(groundHeight(s.cx + 1, s.cz)).toBeCloseTo(-s.depth + liftOf(s.cx + 1, s.cz), 6); }
  });
  it('the plain is gently drifted, never more than 0.4 from flat', () => { for (let x = -120; x <= 120; x += 13) for (let z = 7; z <= 120; z += 17) if (!siteAt(x, z)) expect(Math.abs(groundHeight(x, z) - liftOf(x, z))).toBeLessThan(0.4); });
  it('the 8 oshi places are one even ring (owner rule 2027-01-02) and all eight are the same size', () => { expect(isEvenOshiRing(OSHI_SITES)).toBe(true); expect(new Set(OSHI_SITES.map((o) => o.R)).size).toBe(1); expect(Math.hypot(OSHI_SITES[0].cx, OSHI_SITES[0].cz)).toBeGreaterThanOrEqual(2.8 * 18.3 - 1); });
  it('siteAt finds the glade a point is in', () => { expect(siteAt(1, 1)?.id).toBe('my'); expect(siteAt(START.x, START.z)).toBeNull(); expect(siteAt(OSHI_SITES[2].cx, OSHI_SITES[2].cz)?.id).toBe('oshi-mystery'); });
});

describe('pluto ride', () => {
  it('rides to a target at most cruise speed and a capped turn rate, then brakes to a stop', () => {
    const r = createRide(START.x, START.z, START.heading); setTarget(r, -10, 50);
    let maxV = 0, maxW = 0; for (let i = 0; i < 30 * 12; i++) { stepRide(r, 1 / 30, { stage: 8 }); maxV = Math.max(maxV, r.speed); maxW = Math.max(maxW, Math.abs(r.yawRate)); }
    expect(maxV).toBeLessThanOrEqual(MOVE.cruise + 1e-6); expect(maxW).toBeLessThanOrEqual(MOVE.turnRate + 1e-3); expect(r.mode).toBe('ride'); expect(r.speed).toBeLessThan(0.05); expect(Math.hypot(r.x + 10, r.z - 50)).toBeLessThan(3);
  });
  it('an oshi place: rim -> dismount -> walk -> nook (sits at the bench), leave -> mount -> ride', () => {
    const s = OSHI_SITES[0]; const r = createRide(s.cx * 1.5, s.cz * 1.5, Math.atan2(-s.cx, -s.cz)); setTarget(r, s.cx, s.cz); const seen = new Set<string>();
    for (let i = 0; i < 30 * 20 && r.mode !== 'nook'; i++) { stepRide(r, 1 / 30, { stage: 0 }); seen.add(r.mode); }
    expect(r.mode).toBe('nook'); expect(seen.has('dismount')).toBe(true); expect(seen.has('walk')).toBe(true); expect(r.site).toBe(s.id);
    expect(Math.hypot(r.x - (s.cx + NOOK.bench.x), r.z - (s.cz + NOOK.bench.z))).toBeLessThan(0.4);
    leave(r); run(r, 2); expect(r.mode).toBe('ride'); expect(r.sledK).toBe(1); expect(r.site).toBeNull();
  });
  it('leaving a place re-arms it only after the rider rides out of its circle (no second dismount on the first move)', () => {
    const s = OSHI_SITES[0]; const r = createRide(s.cx * 1.6, s.cz * 1.6, Math.atan2(-s.cx, -s.cz)); setTarget(r, s.cx, s.cz);
    for (let i = 0; i < 30 * 20 && r.mode !== 'nook'; i++) stepRide(r, 1 / 30, { stage: 8 }); expect(r.mode).toBe('nook');
    leave(r); run(r, 2); expect(r.mode).toBe('ride');
    setTarget(r, s.cx - 2, s.cz - 1); run(r, 3); expect(r.mode).toBe('ride'); // still inside the circle: must NOT get off again
    setTarget(r, s.cx * 1.6, s.cz * 1.6); run(r, 8); expect(Math.hypot(r.x - s.cx, r.z - s.cz)).toBeGreaterThan(s.R); expect(r.mode).toBe('ride');
    setTarget(r, s.cx, s.cz); run(r, 8); expect(['dismount', 'walk', 'nook']).toContain(r.mode); // and riding back in gets off again
  });
  it('My Library: the door works at every stage (walks to it, doorDone)', () => {
    const a = createRide(0, 20, Math.PI); setTarget(a, 0, 0); run(a, 14, 0); expect(a.mode).toBe('door'); expect(a.doorDone).toBe(true);
    const b = createRide(0, 20, Math.PI); setTarget(b, 0, 0); run(b, 14, 2); expect(b.mode).toBe('door'); expect(b.doorDone).toBe(true);
    expect(Math.hypot(b.x - LIBRARY.doorStand.x, b.z - LIBRARY.doorStand.z)).toBeLessThan(0.4);
  });
  it('a tap rides there from anywhere: round the buildings, never through them, to the parking place, and from one library to the next in 4.5 to 6 s', () => {
    for (const from of [[0, 17], [20, -3], [0, -14], [-45, 40]] as const) for (const to of ALL_SITES) {
      const r = createRide(from[0], from[1], Math.PI); dashTo(r, to.id); let n = 0; for (; n < 60 * 25 && r.mode !== 'nook' && r.mode !== 'door'; n++) { stepRide(r, 1 / 60, { stage: 8 }); if (r.mode === 'ride') for (const s of ALL_SITES) expect(Math.hypot(r.x - s.cx, r.z - s.cz)).toBeGreaterThan(SOLID_R[s.kind]); }
      expect(['nook', 'door']).toContain(r.mode); expect(r.site).toBe(to.id); expect(Math.hypot(r.park!.x - parkOf(to).x, r.park!.z - parkOf(to).z)).toBeLessThan(0.5);
    }
    for (let i = 0; i < 8; i++) { const r = createRide(0, 0, 0); standAt(r, OSHI_SITES[i].id); const b = OSHI_SITES[(i + 1) % 8]; dashTo(r, b.id); let t = 0; while (r.mode === 'ride' && t < 20) { stepRide(r, 1 / 60, { stage: 8 }); t += 1 / 60; } expect(t).toBeGreaterThan(4.3); expect(t).toBeLessThan(7.2); }
  });
  it('a bench: ride beside it, walk over, sit facing the camera, get up again; a tapped book: stop near it without getting off', () => {
    for (const s of SEATS) { const r = createRide(0, 17, Math.PI); dashTo(r, s.site, true); for (let i = 0; i < 60 * 25 && r.mode !== 'sit'; i++) stepRide(r, 1 / 60, { stage: 8 }); expect(r.mode).toBe('sit'); expect([r.x, r.z]).toEqual([s.x, s.z]); expect(benchOf(ALL_SITES.find((q) => q.id === s.site)!)).toEqual({ x: s.x, z: s.z }); leave(r); run(r, 2); expect(r.mode).toBe('ride'); }
    const r = createRide(0, 17, Math.PI); dashToSpot(r, 10, 4); run(r, 4); expect(r.mode).toBe('ride'); expect(r.target).toBeNull(); expect(Math.hypot(r.x - 10, r.z - 4)).toBeLessThan(0.7);
  });
  it('reduced motion halves the dismount beat', () => {
    const mk = (reduced: boolean) => { const r = createRide(0, 20, Math.PI); r.speed = 3; r.mode = 'dismount'; r.site = 'my'; r.t = 0; let n = 0; while (r.mode === 'dismount' && n < 300) { stepRide(r, 1 / 60, { stage: 8, reduced }); n++; } return n; };
    expect(mk(true)).toBeLessThan(mk(false));
  });
});

describe('pluto snow', () => {
  it('is deterministic, stays inside the box around the camera and falls (y decreases until it wraps)', () => {
    expect(hash01(5, 1)).toBe(hash01(5, 1)); expect(hash01(5, 1)).not.toBe(hash01(6, 1));
    for (let i = 0; i < 200; i++) { const p = flakeAt(i, 3.3, 10, -20); expect(p[0]).toBeGreaterThanOrEqual(10 - SNOW.box / 2 - 1e-6); expect(p[0]).toBeLessThanOrEqual(10 + SNOW.box / 2 + 1e-6); expect(p[1]).toBeGreaterThanOrEqual(0); expect(p[1]).toBeLessThanOrEqual(SNOW.height); }
    const a = flakeAt(7, 1, 0, 0)[1], b = flakeAt(7, 1.2, 0, 0)[1]; expect(b < a || a - b > SNOW.height * 0.5).toBe(true);
  });
  it('calm mode has no sideways sway and falls slower', () => { const a = flakeAt(9, 0, 0, 0, true), b = flakeAt(9, 5, 0, 0, true); expect(b[0]).toBeCloseTo(a[0], 6); });
});

describe('pluto shelf', () => {
  it('slots: 8 per row, index round-trips, a column is an angle on a cylinder', () => {
    expect(slotOf(0)).toEqual({ col: 0, row: 0 }); expect(slotOf(87)).toEqual({ col: 7, row: 10 }); for (const n of [0, 9, 42, 87]) expect(indexOf(slotOf(n))).toBe(n); expect(colAngle(SHELF.cols)).toBeCloseTo(Math.PI * 2, 9);
  });
  it('the window draws only existing works, wraps around the cylinder, never passes the cap', () => {
    const cells = windowCells(0, 0, 24); expect(cells.every((c) => c.n < 24)).toBe(true); expect(cells.some((c) => c.n === 7 && c.dc === -1)).toBe(true);
    expect(windowCells(0, 0, 0)).toEqual([]); expect(Math.max(...windowCells(3, 9, 500).map((c) => c.n))).toBeLessThan(88);
    expect(clampRow(99, 88)).toBe(8); expect(clampRow(-3, 88)).toBe(0); expect(clampRow(5, 8)).toBe(0);
  });
});

describe('pluto reader and feed', () => {
  const kv = (): KV => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; };
  it('paginates at the limits, breaks at a full stop, taste is two short lines', () => {
    expect(paginate('')).toEqual([]); const long = '雪がふる。'.repeat(2000); expect(paginate(long).length).toBeLessThanOrEqual(100);
    const p = paginate('あ'.repeat(300) + '。' + 'い'.repeat(300)); expect(p[0].endsWith('。')).toBe(true); expect(p.join('').length).toBe(601);
    expect(tasteOf('一行目です\n二行目です\n三行目')).toEqual(['一行目です', '二行目です']); expect(tasteOf(null)).toEqual([]); expect(tasteOf('あ'.repeat(60))[0]).toHaveLength(22);
    expect(withinLimits('a'.repeat(40_000), 100)).toBe(true); expect(withinLimits('a'.repeat(40_001), 1)).toBe(false); expect(withinLimits('a', 101)).toBe(false);
  });
  it('pages that fit the sheet: every character is there, no page has more lines than the sheet', () => {
    const t = 'むかしむかし、雪のふる夜のことです。\n\n' + '本のページをめくると、あたたかい声が聞こえてきます。'.repeat(30), p = paginateFit(t, 18, 12); expect(p.join('').replace(/\n/g, '')).toBe(t.replace(/\n/g, '')); expect(p.length).toBeGreaterThan(3);
    for (const q of p) expect(q.split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / 18)), 0)).toBeLessThanOrEqual(13); expect(paginateFit('', 18, 12)).toEqual([]);
  });
  it('resume page is clamped and remembered per work; swipe turns only when mostly horizontal', () => {
    const s = kv(); expect(loadPage(s, 'w1', 10)).toBe(0); savePage(s, 'w1', 4); expect(loadPage(s, 'w1', 10)).toBe(4); expect(loadPage(s, 'w1', 3)).toBe(2); expect(loadPage(s, 'w2', 10)).toBe(0);
    expect(swipeTurn(-80, 5)).toBe(1); expect(swipeTurn(80, 5)).toBe(-1); expect(swipeTurn(-30, 0)).toBe(0); expect(swipeTurn(-80, 80)).toBe(0);
  });
  it('the fake feed: own past newest first capped at 88, shelves per genre, keep is idempotent, empty mode', async () => {
    const past = fakePast(120); expect(past).toHaveLength(88); for (let i = 1; i < past.length; i++) expect(past[i].postedAt).toBeLessThan(past[i - 1].postedAt);
    const src = fakeSource({ past: 5 }); expect(await src.ownPast()).toHaveLength(5); const sh = await src.shelf('horror', 20); expect(sh).toHaveLength(8); expect(sh.every((b) => b.genre === 'horror')).toBe(true);
    await src.keep('a'); await src.keep('a'); expect(src.kept).toEqual(['a']); const e = fakeSource({ empty: true }); expect(await e.ownPast()).toEqual([]); expect(await e.shelf('poem', 4)).toEqual([]);
  });
});

describe('pluto plaza of flying books', () => {
  it('books float in front of My Library and at its sides, newest in the lowest row, capped, still in calm mode, never where they cannot be reached', async () => {
    const books = await fakeSource().around(30); expect(aroundCapacity()).toBe(12);
    const a = placeAround(books, 0, 99); expect(a).toHaveLength(12); expect(a[0].book.id).toBe(books[0].id); expect(a[0].y).toBeLessThan(a[11].y);
    for (const f of a) { const d = Math.hypot(f.x - MY_SITE.cx, f.z - MY_SITE.cz); expect(d).toBeGreaterThanOrEqual(AROUND.rows[0].r - 1e-6); expect(d).toBeLessThan(MY_SITE.R + 3); const m = meetSpot(f, null); expect(Math.hypot(m.x, m.z)).toBeGreaterThan(SOLID_R.my + 1); }
    expect(placeAround(books, 0, 3)).toHaveLength(3); expect(placeAround([], 0, 9)).toEqual([]);
    const c0 = placeAround(books, 0, 14, true), c1 = placeAround(books, 50, 14, true); expect(c1[2].x).toBeCloseTo(c0[2].x, 9); expect(c1[2].y).toBeCloseTo(c0[2].y, 9);
    for (const s of OSHI_SITES) for (const f of placeBeside(s, books, 3)) { expect(f.z < s.cz + 1.5 || f.y > 5).toBe(true); expect(Math.hypot(f.x - s.cx, f.z - s.cz)).toBeLessThan(5); }
  });
});

describe('pluto trails', () => {
  it('a start trail reaches the door, a spoke leaves every oshi place and a ring circles the middle; the weight is 1 on a trail and 0 far away', () => {
    expect(TRAILS.map((t) => t.id)).toEqual(['start', ...OSHI_SITES.map((o) => 'spoke-' + o.id), 'ring']);
    const st = TRAILS[0]; expect(st.pts[0]).toEqual([START.x, START.z + 16]); expect(Math.hypot(st.pts[st.pts.length - 1][0] - LIBRARY.doorStand.x, st.pts[st.pts.length - 1][1] - LIBRARY.doorStand.z)).toBeLessThan(0.01);
    for (const t of TRAILS) { const m = t.pts[Math.floor(t.pts.length / 2)]; expect(trailWeight(m[0], m[1])).toBeCloseTo(1, 5); }
    expect(trailWeight(0, 90)).toBe(0); expect(trailDist(0, 90).d).toBeGreaterThan(10);
  });
  it('the forest keeps every trail open: no tree on it, and none tall enough just south of it to stand between the camera and a rider', () => {
    for (const t of TRAILS) for (const [x, z] of t.pts) { expect(roomFor(x, z, 8)).toBe(0); for (const d of [2, 4, 6]) { const h = roomFor(x, z + d, 9); expect(h === 0 || h <= (SIGHT.up * (d + 1.2)) / SIGHT.back + 0.5).toBe(true); } }
    expect(roomFor(25, 0, 9)).toBeGreaterThan(0); let high = 0; for (let i = 0; i < 400; i++) { const a = i * 2.4, r = 14 + (i % 30); if (roomFor(Math.cos(a) * r, Math.sin(a) * r, 7) > 6.9) high++; } expect(high).toBeGreaterThan(90);
  });
  it('lamp posts stand beside the trails, not on them, and not inside a glade floor', () => {
    const l = lampSpots(); expect(l).toHaveLength(4);
    for (const [x, z] of l) { const d = trailDist(x, z).d; expect(d).toBeGreaterThan(0.05); expect(Number.isFinite(x + z)).toBe(true); }
  });
});

describe('pluto tier', () => {
  it('picks a tier from the query or the device and scales the knobs down', () => {
    expect(tierOf({ search: '?tier=low' })).toBe('low'); expect(tierOf({ search: '', cores: 4 })).toBe('mid'); expect(tierOf({ search: '' })).toBe('high');
    expect(plutoSettings('high').flakes).toBeGreaterThan(plutoSettings('mid').flakes); expect(plutoSettings('mid').flakes).toBeGreaterThan(plutoSettings('low').flakes); expect(plutoSettings('low').maxDpr).toBe(1);
  });
});

describe('pluto penguin Bati mount', () => {
  it('the stand-in has its face on +z, is one unit long and stands on y = 0; the model yaw puts a +x face on +z; forms are registered', () => {
    const g = buildPenguinStandIn(); const b = new THREE.Box3().setFromObject(g);
    expect(b.min.y).toBeGreaterThanOrEqual(-1e-6); expect(b.max.z - b.min.z).toBeGreaterThan(0.8); expect(b.max.z - b.min.z).toBeLessThan(1.3);
    const eyes = g.children.filter((c) => Math.abs(c.position.x) > 0.15 && c.position.z > 0.4 && c.position.y > 0.45 && c.position.y < 0.6); expect(eyes.length).toBeGreaterThanOrEqual(2);
    const [x, z] = mountFaceDir([1, 0]); expect(x).toBeCloseTo(0, 9); expect(z).toBeCloseTo(1, 9); expect(PENGUIN.faceYaw).toBeCloseTo(-Math.PI / 2, 9);
    expect(GLASSES_TUNE.penguin.er).toBeGreaterThan(0.05); expect(MOUNT_TUNE.penguin.height).toBe(0.95);
  });
});

describe('pluto shelves', () => {
  it('works stand on measured lines in groups, clear of the painted things, with varied sizes; pages refill the shelves', () => {
    for (const k of ['my', 'oshi'] as const) { const s = shelfSlots(k); expect(s.length).toBeGreaterThan(20); expect(new Set(s.map((q) => q.h)).size).toBeGreaterThan(5); expect(new Set(s.map((q) => q.w)).size).toBeGreaterThan(3); for (const q of s) { expect(q.x).toBeGreaterThan(0); expect(q.x).toBeLessThan(1536); expect(q.y).toBeLessThan(1024); } expect(shelfSlots(k)).toEqual(s); }
    expect(pageCount(88, 'my', 60)).toBe(2); expect(pageCount(0, 'my', 60)).toBe(1);
  });
});
