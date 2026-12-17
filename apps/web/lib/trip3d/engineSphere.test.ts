import { describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { BL_ABSORB, BL_BACK, BL_OUT, rateWork, removeWork } from './engine';
import { gardenOutside, pushTreeCategory, unpushTreeCategory, CANOPY_TOP, flyToIsland, inSky, canCaptureSphere, captureSphere, compassSphere, exitSphereTrip, nearestTargetSphere, startSphereTrip, stepSphere, sphereSummary, localOfSphere, nearHomeSphere, type SphereTripState } from './engineSphere';
import { JUPITER, homeSkin, simpleSkin } from './skins';
import { localYaw } from './world';
import { terrainAt } from './world/terrain';
import { SphereWorld, advanceFrame, angleBetween, cellFromIndex, cellIndex, cellOfDir, sphereCellOfId, sphereCreatureId, cubeDir, fromLocal, frameAt, genSphereCell, offsetDir, sphereStartFrame, toLocal, turnFrame, type SphereCreature } from './world';

const M = JUPITER.motion;
const W = JUPITER.sphere!;
const run = (st: SphereTripState, sec: number, inp = { hold: true, dx: 0, dy: 0 }) => {
  for (let t = 0; t < sec; t += 1 / 60) stepSphere(st, inp, 1 / 60, M);
  return st;
};
const hold = { hold: true, dx: 0, dy: 0 };
const still = { hold: false, dx: 0, dy: 0 };
/** a creature placed `arc` ahead of the player (local flat), at altitude y */
const placeAhead = (st: SphereTripState, id: number, arc: number, y: number, az = 0): SphereCreature => ({ id, dir: fromLocal(st.frame, Math.sin(az) * arc, -Math.cos(az) * arc, W.R), y, kind: 'mini', who: 3, view: 'side', heading: 0, phase: 0, work: 1, radius: 0 });

describe('sphere maths (a closed planet turned under the player)', () => {
  it('local ↔ planet is a round trip, and what is ahead is −z', () => {
    const f = sphereStartFrame(W);
    const q = fromLocal(f, 30, -80, W.R);
    const L = toLocal(f, q, W.R);
    expect(L.x).toBeCloseTo(30, 5);
    expect(L.z).toBeCloseTo(-80, 5);
    expect(toLocal(f, fromLocal(f, 0, -50, W.R), W.R).z).toBeCloseTo(-50, 5);
  });
  it('a lap along a great circle (2πR) comes back to the start, in either direction, with the heading kept', () => {
    let f = sphereStartFrame(W);
    const p0 = f.P;
    const t0 = f.T;
    const lap = 2 * Math.PI * W.R;
    for (let k = 0; k < 1000; k++) f = advanceFrame(f, 0, (lap / 1000) / W.R);
    expect(angleBetween(f.P, p0)).toBeLessThan(1e-6);
    expect(angleBetween(f.T, t0)).toBeLessThan(1e-6);
    let g = sphereStartFrame(W);
    for (let k = 0; k < 1000; k++) g = advanceFrame(g, 1.1, (lap / 1000) / W.R);
    expect(angleBetween(g.P, p0)).toBeLessThan(1e-6);
  });
  it('has no pole: flying straight through every face never degenerates', () => {
    let f = frameAt([0, 1, 0], [0, 0, 1]); // standing on a cube-sphere pole
    for (let k = 0; k < 3000; k++) f = advanceFrame(turnFrame(f, 0.002), 0, 0.01);
    expect(Math.hypot(...f.P)).toBeCloseTo(1, 9);
    expect(Math.abs(f.T[0] * f.P[0] + f.T[1] * f.P[1] + f.T[2] * f.P[2])).toBeLessThan(1e-9);
  });
  it('the cube-sphere cells are 6·N², fixed, each point belongs to the cell that made it, and they are nearly equal in area', () => {
    const N = W.N;
    expect(new Set(Array.from({ length: 6 * N * N }, (_, k) => k)).size).toBe(216);
    for (let k = 0; k < 6 * N * N; k++) {
      const { face, i, j } = cellFromIndex(k, N);
      expect(cellIndex(face, N, i, j)).toBe(k);
      expect(cellOfDir(N, cubeDir(face, N, i, j, 0.5, 0.5))).toBe(k);
      expect(cellOfDir(N, cubeDir(face, N, i, j, 0.2, 0.8))).toBe(k);
    }
    const ang = (k: number) => { const { face, i, j } = cellFromIndex(k, N); return angleBetween(cubeDir(face, N, i, j, 0, 0), cubeDir(face, N, i, j, 1, 1)); };
    const sizes = Array.from({ length: 6 * N * N }, (_, k) => ang(k));
    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(1.6);
  });
});

describe('trip engine (free flight on the planet)', () => {
  it('moves only while held and eases to a stop on release', () => {
    const st = startSphereTrip(M, W);
    run(st, 0.5, still);
    expect(st.flown).toBe(0);
    run(st, 2, hold);
    expect(st.flown).toBeGreaterThan(8);
    run(st, 3, still);
    expect(st.speed).toBe(0);
  });
  it('starts looking at home (My Tree) about startDist away', () => {
    const st = startSphereTrip(M, W);
    const c = compassSphere(st)!;
    expect(c.dist).toBeGreaterThan(W.startDist - 3);
    expect(c.dist).toBeLessThan(W.startDist + 3);
    expect(Math.abs(c.bearing)).toBeLessThan(0.05);
    expect(c.kind).toBe('home');
  });
  it('turns toward the finger in every direction and keeps going: you can circle the planet and come back (a closed world)', () => {
    const left = run(startSphereTrip(M, W), 1.2, { hold: true, dx: -1, dy: 0 });
    const right = run(startSphereTrip(M, W), 1.2, { hold: true, dx: 1, dy: 0 });
    // the heading turned: the home that was dead ahead is now to the right (we turned left) or left
    expect(Math.abs(compassSphere(left)!.bearing)).toBeGreaterThan(0.3);
    expect(Math.sign(compassSphere(right)!.bearing)).toBe(-Math.sign(compassSphere(left)!.bearing));
    // straight on for a lap (the planet's circumference) passes home again: home is on the great circle we fly
    const st = startSphereTrip(M, W);
    let seenHomeNear = 0;
    let t = 0;
    const lapT = (2 * Math.PI * W.R) / M.speed;
    for (; t < lapT * 1.3; t += 1 / 60) {
      stepSphere(st, hold, 1 / 60, M);
      if (nearHomeSphere(st, 135)) seenHomeNear++;
    }
    expect(seenHomeNear).toBeGreaterThan(5);
    expect(st.flown).toBeGreaterThan(2 * Math.PI * W.R * 0.85);
  });
  it('climbs and descends gently inside the band', () => {
    const st = startSphereTrip(M, W);
    run(st, 60, { hold: true, dx: 0, dy: 1 });
    expect(st.y).toBeCloseTo(M.yRange[1], 5);
    run(st, 60, { hold: true, dx: 0, dy: -1 });
    expect(st.y).toBeCloseTo(M.yRange[0], 5);
  });
  it('a tap on ANY creature, near or far, starts a dash that takes 0.6-1.3 s, then Bluena catches it', () => {
    for (const d of [10, 40, 90]) {
      const st = startSphereTrip(M, W);
      const it = placeAhead(st, -5000 - d, d, st.y, 0.6); // off the line to home (My Tree is straight ahead at the start)
      st.world.extraCreatures.push(it);
      expect(canCaptureSphere(st, it, M)).toBe(true);
      expect(captureSphere(st, it.id, M)).toBe(true);
      const dur = st.dash!.dur;
      expect(dur).toBeGreaterThanOrEqual(0.6);
      expect(dur).toBeLessThanOrEqual(1.3);
      run(st, dur + 0.05, still);
      expect(st.dash).toBeNull();
      const L = localOfSphere(st, it.dir);
      expect(Math.hypot(L.x, L.z)).toBeLessThan(9);
      run(st, BL_OUT + BL_ABSORB + BL_BACK + 0.3, still);
      expect(st.collected.map((c) => c.itemId)).toEqual([it.id]);
      expect(st.bl.phase).toBe('idle');
    }
  });
  it('a chain of five far taps takes about 6-9 seconds and builds a combo; a new hold hands control back', () => {
    const st = startSphereTrip(M, W);
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) {
      const c = placeAhead(st, -6000 - i, 70 + i * 12, 40, (i - 2) * 0.25);
      st.world.extraCreatures.push(c);
      ids.push(c.id);
    }
    let t = 0;
    for (const id of ids) {
      captureSphere(st, id, M);
      for (let k = 0; k < 600 && (st.dash || st.bl.phase === 'out' || (st.bl.phase === 'absorb' && st.bl.t < 0.3)); k++) (stepSphere(st, still, 1 / 60, M), (t += 1 / 60));
    }
    run(st, 2, still);
    expect(st.collected).toHaveLength(5);
    expect(t).toBeGreaterThan(4);
    expect(t).toBeLessThan(10);
    expect(st.combo).toBe(5);
    const s2 = startSphereTrip(M, W);
    const c2 = placeAhead(s2, -7000, 120, 40);
    s2.world.extraCreatures.push(c2);
    captureSphere(s2, c2.id, M);
    run(s2, 0.3, still);
    run(s2, 0.1, hold);
    expect(s2.dash).toBeNull();
  });
  it('nearestTargetSphere picks the creature in front that is easiest to reach', () => {
    const st = startSphereTrip(M, W);
    const a = placeAhead(st, -8001, 60, st.y, 0.1);
    const b = placeAhead(st, -8002, 30, st.y, 1.4);
    st.world.extraCreatures.push(a, b);
    expect(nearestTargetSphere(st, M)?.id).toBe(a.id);
  });
  it('ends by the exit button, with the reason', () => {
    const st = startSphereTrip(M, W);
    exitSphereTrip(st);
    expect(st.ended).toBe(true);
    expect(st.reason).toBe('exit');
  });
  it('the finale rings My Tree with friends near the end, and arriving home ends the trip with a burst', () => {
    const m = { ...M, duration: 12, finale: 8 };
    const st = startSphereTrip(m, W);
    for (let t = 0; t < 5; t += 1 / 60) stepSphere(st, hold, 1 / 60, m);
    expect(st.finale).not.toBeNull();
    expect(st.world.extraCreatures.filter((c) => c.id < 0 && c.id > -100).length).toBeGreaterThanOrEqual(14);
    // fly home (steer toward the compassSphere)
    for (let t = 0; t < 60 && !st.ended; t += 1 / 60) {
      const c = compassSphere(st)!;
      stepSphere(st, { hold: true, dx: Math.max(-1, Math.min(1, c.bearing * 2)), dy: 0 }, 1 / 60, m);
    }
    expect(st.ended).toBe(true);
    expect(st.reason).toBe('finale');
  });
  it('collected works can be rated and deleted later, and the summary counts the rest', () => {
    const st = startSphereTrip(M, W);
    st.collected.push({ work: 1, itemId: 5, at: 1, stars: 0, removed: false }, { work: 2, itemId: 6, at: 2, stars: 0, removed: false });
    st.collected = rateWork(st.collected, 5, 3);
    expect(st.collected[0].stars).toBe(3);
    st.collected = removeWork(st.collected, 6);
    expect(sphereSummary(st)).toMatchObject({ count: 1, works: [1] });
  });
  it('trunks push you away, and you glide round a tree flown straight at', () => {
    const st = startSphereTrip(M, W);
    st.y = 20;
    const tree = { card: -1, model: 0, tint: 0.5, dir: fromLocal(st.frame, 3, -50, W.R), y: 0, scale: 60, phase: 0, flip: false, solid: 5, top: 33 };
    st.world.extraDecor.push(tree);
    run(st, 10, hold);
    const L = localOfSphere(st, tree.dir);
    expect(Math.hypot(L.x, L.z)).toBeGreaterThanOrEqual(5 + 8 - 0.5);
    expect(st.flown).toBeGreaterThan(60);
  });
});

describe('closed sphere world', () => {
  it('same place = same content (deterministic), different seed = different', () => {
    expect(genSphereCell(W, 17)).toEqual(genSphereCell(W, 17));
    expect(JSON.stringify(genSphereCell(W, 17))).not.toBe(JSON.stringify(genSphereCell({ ...W, seed: 99 }, 17)));
  });
  it('creature ids round-trip to their cell', () => {
    expect(sphereCellOfId(sphereCreatureId(215, 5))).toEqual({ cell: 215, i: 5 });
    expect(sphereCellOfId(sphereCreatureId(0, 0))).toEqual({ cell: 0, i: 0 });
  });
  it('has exactly one home (My Tree) at the fixed home point, and a few fixed friends trees, none near home', () => {
    const w = new SphereWorld(W, 2);
    const lms = w.landmarks();
    expect(lms.filter((l) => l.home)).toHaveLength(1);
    expect(lms[0].home).toBe(true);
    expect(angleBetween(lms[0].dir, W.landmark.home)).toBeLessThan(1e-9);
    const friends = lms.filter((l) => !l.home);
    expect(friends.length).toBeGreaterThanOrEqual(2);
    expect(friends.length).toBeLessThan(20);
    for (const f of friends) expect(angleBetween(f.dir, W.landmark.home) * W.R).toBeGreaterThan(150);
    expect(new SphereWorld(W, 2).landmarks().map((l) => l.id)).toEqual(lms.map((l) => l.id));
  });
  it('the alive cell count is constant wherever you are (culled by angle) and the cache is bounded by the planet', () => {
    const w = new SphereWorld(W);
    let f = sphereStartFrame(W);
    const counts = new Set<number>();
    for (let k = 0; k < 300; k++) {
      f = advanceFrame(turnFrame(f, 0.01), 0, 0.02);
      counts.add(w.active(f).length);
    }
    const spread = Math.max(...counts) - Math.min(...counts);
    expect(spread).toBeLessThanOrEqual(Math.ceil(Math.max(...counts) * 0.35));
    expect(w.cache.size).toBeLessThanOrEqual(6 * W.N * W.N);
  });
  it('keeps the home plaza open, never puts your own mini in the sky, and has a steady density of creatures', () => {
    const w = new SphereWorld(W, 2);
    let cr = 0;
    for (let k = 0; k < 6 * W.N * W.N; k++) {
      const c = w.cell(k);
      cr += c.creatures.length;
      for (const q of c.creatures) if (q.kind === 'mini') expect(q.who).not.toBe(2);
      for (const d of c.decor) if (d.model != null && !d.landmark) expect(angleBetween(d.dir, W.landmark.home) * W.R).toBeGreaterThan(125);
    }
    expect(cr).toBeGreaterThan(10);
    expect(cr).toBeLessThan(80);
    void offsetDir;
  });
});

describe('population rule', () => {
  it('keeps at least 6 characters alive around you (and some ahead), spawning new ones when you collect them', () => {
    const st = startSphereTrip(M, W);
    run(st, 3, hold);
    const live = () => st.world.creaturesNear(st.frame, 180).length;
    expect(live()).toBeGreaterThanOrEqual(6);
    for (const c of st.world.creaturesNear(st.frame, 600)) st.world.taken.add(c.id);
    run(st, 14, still);
    expect(live()).toBeGreaterThanOrEqual(6);
    expect(live()).toBeLessThanOrEqual(14);
    expect(st.world.extraCreatures.filter((c) => c.id <= -1000).length).toBeGreaterThanOrEqual(6);
  });
});


describe('the sky layer and the secret grove', () => {
  it('flying straight up breaks through the cloud layer (My Tree is the highest crown, the clouds sit above it)', () => {
    const st = startSphereTrip(M, W);
    expect(W.landmark.homeH).toBeLessThan(W.sky!.cloud[0]);
    run(st, 50, { hold: true, dx: 0, dy: 1 });
    expect(inSky(W, st.y)).toBe(true);
    expect(st.sky.broke).toBe(true);
  });
  it('has four genre islands above the clouds, and a tap-dash takes you to one and back down returns you below', () => {
    const st = startSphereTrip(M, W);
    expect(st.world.islands.map((i) => i.name)).toEqual(['おすすめ', 'トレンド', '友達', '新着']);
    for (const i of st.world.islands) expect(i.y).toBeGreaterThan(W.sky!.cloud[1]);
    run(st, 50, { hold: true, dx: 0, dy: 1 });
    expect(flyToIsland(st, 2, M)).toBe(true);
    for (let k = 0; k < 60 * 4; k++) stepSphere(st, still, 1 / 60, M);
    expect(st.sky.at).toBe(2);
    const L = toLocal(st.frame, st.world.islands[2].dir, W.R);
    expect(Math.hypot(L.x, L.z)).toBeLessThan(40);
    run(st, 60, { hold: true, dx: 0, dy: -1 });
    expect(inSky(W, st.y)).toBe(false);
  });
  it('the antipode holds a secret grove with other people, and live friends stay below the clouds in the forest', () => {
    const st = startSphereTrip(M, W);
    const sd = st.world.secretDir!;
    const h = W.landmark.home;
    expect(sd[2]).toBeCloseTo(-h[2], 9);
    expect(st.world.extraCreatures.filter((c) => c.id <= -100 && c.id > -200).length).toBe(10);
    run(st, 5);
    for (const c of st.world.creaturesNear(st.frame, 180)) expect(c.y).toBeLessThan(W.sky!.cloud[0]);
    expect(CANOPY_TOP).toBeLessThan(W.sky!.cloud[0]);
  });
  it('a chain of three taps takes under 8 seconds (population keeps friends in front of the camera)', () => {
    const st = startSphereTrip(M, W);
    run(st, 3);
    const t0 = st.t;
    let got = 0;
    for (let n = 0; n < 3; n++) {
      const t = nearestTargetSphere(st, M);
      expect(t).not.toBeNull();
      captureSphere(st, t!.id, M);
      const before = st.collected.length;
      for (let k = 0; k < 60 * 6 && st.collected.length === before; k++) stepSphere(st, still, 1 / 60, M);
      got += st.collected.length - before;
    }
    expect(got).toBe(3);
    expect(st.t - t0).toBeLessThan(8);
  });
});

describe('terrain on the planet', () => {
  const HS = homeSkin(JUPITER);
  const WT = HS.sphere!;
  it('lifts the player over a mountain and keeps trees, creatures and friends\' trees out of the water, canyon and rock', () => {
    const st = startSphereTrip(HS.motion, WT);
    // stand on the highest peak of the range
    let best = { h: -1, dir: [0, 0, 1] as [number, number, number] };
    for (let a = -0.6; a < 0.6; a += 0.04) for (let g = 0.8; g < 1.3; g += 0.01) {
      const d = offsetDir(WT.landmark.home, a, g * WT.R, WT.R);
      const h = terrainAt(WT.terrain!, d).h;
      if (h > best.h) best = { h, dir: d as [number, number, number] };
    }
    expect(best.h).toBeGreaterThan(50);
    st.frame = frameAt(best.dir, [0, 0, 1]);
    st.y = 10;
    for (let k = 0; k < 120; k++) stepSphere(st, { hold: false, dx: 0, dy: 0 }, 1 / 60, HS.motion);
    expect(st.y).toBeGreaterThan(best.h + 3);
    // nothing planted in water / canyon
    let checked = 0;
    for (let i = 0; i < st.world.cellCount; i++) for (const d of st.world.cell(i).decor) {
      const t = terrainAt(WT.terrain!, d.dir);
      if (d.model != null || (d.y === t.h && d.card >= 3 && d.card < 26)) {
        expect(t.water).toBeLessThan(0.05);
        expect(t.canyon).toBeLessThan(0.05);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
    for (const lm of st.world.landmarks()) if (!lm.home) expect(terrainAt(WT.terrain!, lm.dir).water).toBeLessThan(0.05);
  });
  it('puts the secret grove on the lake island', () => {
    const w = new SphereWorld(WT, 2);
    const t = terrainAt(WT.terrain!, w.secretDir!);
    expect(t.lake).toBe(0);
    expect(t.h).toBeGreaterThan(-1);
    for (const c of w.extraCreatures.filter((c) => c.id <= -100 && c.id > -200)) expect(terrainAt(WT.terrain!, c.dir).water).toBeLessThan(0.3);
  });
});

describe('simple Jupiter: My Tree, pushed ring and category trees', () => {
  const SS = simpleSkin(JUPITER);
  const WS = SS.sphere!;
  const MS = SS.motion;
  const runS = (st: SphereTripState, sec: number, inp = { hold: true, dx: 0, dy: 0 }) => { for (let t = 0; t < sec; t += 1 / 60) stepSphere(st, inp, 1 / 60, MS); return st; };
  it('starts with only My Tree, its butterflies and the pushed ring (no wandering trees, no forest, no terrain, no sky layer)', () => {
    const st = startSphereTrip(MS, WS, 2, { pushed: [{ categoryId: 'ramen', pushedAt: 1 }, { categoryId: 'kpop', pushedAt: 2 }] });
    expect(st.trees.length).toBe(2);
    expect(st.trees.every((t) => t.pushed && t.state === 'live' && t.k === 1)).toBe(true);
    for (const i of [0, 1, 2, 3, 4, 5]) expect(st.world.cell(i).decor.filter((d) => d.model == null || d.landmark !== true).length).toBeLessThan(40);
    expect(WS.terrain).toBeUndefined();
    expect(WS.sky).toBeUndefined();
    expect(WS.landmark.homeH).toBeLessThan(60);
    expect(MS.yRange[1]).toBeLessThanOrEqual(60);
    expect(st.world.extraCreatures.filter((c) => c.host === 0).length).toBe(8);
  });
  it('the pushed ring stands round My Tree at fixed slots; inside the ring is yours, nothing wandering grows there', () => {
    const list = ['ramen', 'kpop', 'game', 'cat', 'illust', 'music', 'fashion', 'photo'].map((categoryId, i) => ({ categoryId, pushedAt: i }));
    const st = startSphereTrip(MS, WS, 2, { pushed: list });
    expect(st.trees.length).toBe(8);
    const home = st.world.home().dir;
    for (const t of st.trees) expect(Math.abs(angleBetween(t.dir, home) * WS.R - (WS.ringR ?? 22))).toBeLessThan(0.5);
    run(st, 3);
    expect(st.trees.filter((t) => !t.pushed).length).toBe(0);
  });
  it('flying out past the ring keeps 3-5 unpushed trees round you; they stay with their butterflies; the cap holds', () => {
    const st = startSphereTrip(MS, WS, 2, { pushed: [] });
    runS(st, 12, { hold: true, dx: 0, dy: 0 });
    // heading toward My Tree from the start: turn away and leave
    const away = { hold: true, dx: 1, dy: 0 };
    runS(st, 2.2, away);
    runS(st, 12, { hold: true, dx: 0, dy: 0 });
    const w = st.trees.filter((t) => !t.pushed && t.state !== 'dying');
    {
      expect(w.length).toBeGreaterThanOrEqual(2);
      expect(w.length).toBeLessThanOrEqual(7);
      for (const t of w) {
        const L = localOfSphere(st, t.dir);
        expect(L.arc).toBeLessThan(120);
        expect(st.world.extraCreatures.filter((c) => c.host === t.uid).length).toBeGreaterThan(0);
      }
    }
    for (let k = 0; k < 6; k++) runS(st, 6, { hold: true, dx: k % 2 ? 0.4 : -0.4, dy: 0 });
    expect(st.trees.filter((t) => !t.pushed).length).toBeLessThanOrEqual(8);
  });
  it('push / unpush: the list keeps its slot order, max 8, a full ring says so', () => {
    const st = startSphereTrip(MS, WS, 2, { pushed: [] });
    // make a wandering tree by hand
    st.trees.push({ uid: 99, cat: 0, dir: st.frame.P, h: 18, r: 7, k: 1, state: 'live', pushed: false, born: 0, nextFill: 0 });
    expect(pushTreeCategory(st, 99)).toBe('ok');
    expect(st.pushed.map((p) => p.categoryId)).toEqual(['ramen']);
    expect(st.trees.find((t) => t.uid === 99)!.state).toBe('dying');
    expect(st.trees.some((t) => t.pushed && t.cat === 0)).toBe(true);
    expect(pushTreeCategory(st, 99)).toBe('already');
    for (let i = 1; i < 8; i++) { st.trees.push({ uid: 100 + i, cat: i, dir: st.frame.P, h: 18, r: 7, k: 1, state: 'live', pushed: false, born: 0, nextFill: 0 }); expect(pushTreeCategory(st, 100 + i)).toBe('ok'); }
    st.trees.push({ uid: 200, cat: 9, dir: st.frame.P, h: 18, r: 7, k: 1, state: 'live', pushed: false, born: 0, nextFill: 0 });
    expect(pushTreeCategory(st, 200)).toBe('full');
    expect(unpushTreeCategory(st, 'ramen')).toBe(true);
    expect(st.pushed.length).toBe(7);
  });
});

describe('rigid trees (an object keeps its planet heading while you turn and move)', () => {
  const R = W.R;
  const D = offsetDir(frameAt([0, 0, 1], [0, 1, 0]).P, 0.7, 30, R);
  /** where a feature of an asymmetric tree (a branch tip 6 units out at model yaw `phase`) lands on the planet, given the player's frame */
  const feature = (f: ReturnType<typeof frameAt>, fix: boolean) => {
    const phase = 1.1;
    const L = toLocal(f, D, R);
    const th = phase + (fix ? localYaw(f, D, R) : 0);
    const dx = 6 * Math.sin(th);
    const dz = 6 * Math.cos(th);
    return fromLocal(f, L.x + dx, L.z + dz, R);
  };
  const frames = () => {
    const out = [] as ReturnType<typeof frameAt>[];
    let f = frameAt([0, 0, 1], [0, 1, 0]);
    out.push(f);
    for (const [ang, step] of [[0.5, 3], [-1.2, 5], [2.4, 4], [0.9, 8], [-2.8, 2]]) {
      f = advanceFrame(turnFrame(f, ang), 0, step / R);
      out.push(f);
    }
    return out;
  };
  const spread = (fix: boolean) => {
    const pts = frames().map((f) => feature(f, fix));
    let m = 0;
    for (const a of pts) for (const b of pts) m = Math.max(m, angleBetween(a, b) * R);
    return m;
  };
  it('with the local-yaw correction the feature point stays put on the planet', () => {
    expect(spread(true)).toBeLessThan(0.6);
  });
  it('negative control: without it the same tree swings by several units', () => {
    expect(spread(false)).toBeGreaterThan(3);
  });
});

describe('the continuous tree flow', () => {
  const fly = (mode: 'near' | 'mid' | 'far', secs: number, finger: (t: number) => { fx: number; up: number }) => {
    const sk = simpleSkin(JUPITER);
    const m = { ...sk.motion, ctl: 'c' as const, spawn: mode };
    const st = startSphereTrip(m, { ...sk.sphere!, seed: 5 }, 2, { pushed: [] });
    st.y = 6;
    const series: { t: number; inView: number; alive: number }[] = [];
    const born: number[] = [];
    const cats: number[] = [];
    const seen = new Set<number>();
    for (let t = 0; t < secs; t += 1 / 30) {
      const f = finger(t);
      stepSphere(st, { hold: true, dx: f.fx, dy: f.up, ctl: f }, 1 / 30, m);
      for (const tr of st.trees) if (!tr.pushed && !seen.has(tr.uid)) (seen.add(tr.uid), born.push(t), cats.push(tr.cat));
      if (Math.round(t * 30) % 15 === 0) {
        const live = st.trees.filter((x) => !x.pushed && x.state !== 'dying');
        const inView = live.filter((x) => { const L = toLocal(st.frame, x.dir, st.world.R); return Math.hypot(L.x, L.z) < 75 && L.z < 8; }).length;
        series.push({ t: +t.toFixed(1), inView, alive: live.length });
      }
    }
    // gaps between births, once the flow has started
    const gaps = born.slice(1).map((b, i) => b - born[i]);
    return { series, born, cats, gaps, maxLive: Math.max(...series.map((x) => x.alive)) };
  };
  const straight = (t: number) => ({ fx: 0, up: 0.85 });
  const wander = (t: number) => ({ fx: 0.7 * Math.sin(t / 6) + (Math.floor(t / 35) % 2 ? 1.0 : 0), up: 0.8 });
  it('a straight 3-minute flight keeps meeting varied trees: never more than the cap, never a long gap, no near repeats', () => {
    const out: Record<string, unknown> = {};
    for (const mode of ['near', 'mid', 'far'] as const) {
      const r = fly(mode, 180, straight);
      out[mode] = r;
      const first = r.born[0] ?? 999;
      expect(first).toBeLessThan(25);
      expect(r.born.length).toBeGreaterThan(5); // low flight band: trees now block the path, so fewer are passed
      expect(Math.max(...r.gaps)).toBeLessThan(7);
      expect(r.maxLive).toBeLessThanOrEqual(7);
      // from 30 s on there is always at least one tree in view
      const after = r.series.filter((x) => x.t > 30);
      let run = 0, worst = 0;
      for (const x of after) { run = x.inView < 1 ? run + 0.5 : 0; worst = Math.max(worst, run); }
      expect(worst).toBeLessThanOrEqual(4); // the view is never empty for more than ~4 s
      // categories: no repeat within 4 births
      for (let i = 4; i < r.cats.length; i++) expect(r.cats.slice(i - 4, i)).not.toContain(r.cats[i]);
      console.log('flow', mode, JSON.stringify({ n: r.born.length, first, maxGap: +Math.max(...r.gaps).toFixed(1), maxLive: r.maxLive, minInView: Math.min(...after.map((x) => x.inView)), cats: new Set(r.cats).size }));
    }
    const w = fly('mid', 180, wander);
    out.wander = w;
    expect(w.born.length).toBeGreaterThan(8);
    expect(Math.max(...w.gaps)).toBeLessThan(15);
    if (process.env.FLOW_DUMP) writeFileSync(process.env.FLOW_DUMP, JSON.stringify(out));
    console.log('flow wander', JSON.stringify({ n: w.born.length, maxGap: +Math.max(...w.gaps).toFixed(1), maxLive: w.maxLive }));
  });
});

describe('the garden / islands zones', () => {
  const cfg = { garden: 36, islands: [{ az: 0.5, dist: 70, r: 17 }] } as unknown as Parameters<typeof gardenOutside>[0];
  it('the home plate, the corridor and the island are inside; the sky between is outside', () => {
    expect(gardenOutside(cfg, 0, 10)).toBe(0);
    expect(gardenOutside(cfg, 0.5, 45)).toBe(0); // on the path
    expect(gardenOutside(cfg, 0.5, 70)).toBe(0); // the island centre
    expect(gardenOutside(cfg, 0.5 + 1.2, 55)).toBeGreaterThan(5); // off to the side over the gap
    expect(gardenOutside(cfg, 3.0, 60)).toBeGreaterThan(10);
  });
});
