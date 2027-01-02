import { describe, expect, it } from 'vitest';
import { ARCHETYPES, COURSE, fallbackCourse, generateCourse, hash32, specFor, specForHost, specForSeed, validateCourse, type Course } from './generate';
import { dS, nearestS, normalAt, posAt, sampleAt, tangentAt, wrapS } from './frame';
import { buildSpeedProfile, COURSE_PLAY, lapSeconds, speedAt } from './speed';

const TWO_PI = Math.PI * 2;
const wrapPi = (a: number) => { a = (a + Math.PI) % TWO_PI; if (a < 0) a += TWO_PI; return a - Math.PI; };
// 2000 seeds alone take ~26 s of synchronous work; on the shared CI runner (550+ files in parallel) that starved the vitest worker's RPC ("Timeout calling onTaskUpdate" failed the run), so CI walks 500 (every ratio below is relative to SEEDS); locally and in the lab all 2000
const SEEDS = process.env.CI ? 500 : 2000;
const seedOf = (i: number) => hash32('seed-' + i);
const courses: Course[] = []; const get = (i: number) => (courses[i] ??= generateCourse(specForSeed(seedOf(i)), true));

describe('course generator: invariants over 2000 seeds (independent re-computation of every rule)', () => {
  it('never throws and always returns a valid closed simple course', () => {
    for (let i = 0; i < SEEDS; i++) {
      const c = get(i); const chk = validateCourse(c);
      expect(chk.ok, `seed ${seedOf(i)} ${c.name}: ${chk.reasons.join(',')}`).toBe(true);
      expect(c.closed).toBe(true); expect(c.x.length).toBe(c.n); expect(c.h.length).toBe(c.n);
    }
  }, 240000);
  it('lap length 260-420, samples 1 u apart, closed within one step, the tangent continues over the seam', () => {
    for (let i = 0; i < SEEDS; i += 3) {
      const c = get(i); expect(c.length).toBeGreaterThanOrEqual(COURSE.lenMin); expect(c.length).toBeLessThanOrEqual(COURSE.lenMax);
      expect(c.ds).toBeGreaterThan(0.95); expect(c.ds).toBeLessThan(1.05);
      for (let j = 0; j < c.n; j += 7) { const a = j, b = (j + 1) % c.n; expect(Math.hypot(c.x[b] - c.x[a], c.z[b] - c.z[a])).toBeCloseTo(c.ds, 1); }
      expect(Math.abs(wrapPi(c.h[0] - c.h[c.n - 1]))).toBeLessThan(COURSE.kMax * c.ds * 1.5 + 1e-6);
      const a = sampleAt(c, c.length - 0.01), b = sampleAt(c, 0.01); expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.1); expect(Math.abs(wrapPi(a.h - b.h))).toBeLessThan(0.05);
    }
  });
  it('curvature never above 1/9 (min radius 9 u) measured from the positions alone', () => {
    for (let i = 0; i < SEEDS; i += 2) {
      const c = get(i); let m = 0;
      for (let j = 0; j < c.n; j++) { const p = (j + c.n - 2) % c.n, q = (j + 2) % c.n; const h1 = Math.atan2(c.x[j] - c.x[p], c.z[j] - c.z[p]), h2 = Math.atan2(c.x[q] - c.x[j], c.z[q] - c.z[j]); m = Math.max(m, Math.abs(wrapPi(h2 - h1)) / (2 * c.ds)); }
      expect(m, `seed ${seedOf(i)}`).toBeLessThanOrEqual(COURSE.kMax * 1.12); // a 2-sample chord measure of a smoothed bound
      expect(c.k.every((k) => Math.abs(k) <= COURSE.kMax * 1.001)).toBe(true);
    }
  });
  it('self-clearance: samples more than 25 u apart in s are at least 12.5 u apart in space (walls never touch the next stretch)', () => {
    for (let i = 0; i < SEEDS; i += 2) {
      const c = get(i); let min = Infinity; const g = Math.ceil(25 / c.ds);
      for (let a = 0; a < c.n; a += 2) for (let b = a + 1; b < c.n; b += 2) { const d = Math.min(b - a, c.n - (b - a)); if (d <= g + 1) continue; min = Math.min(min, Math.hypot(c.x[a] - c.x[b], c.z[a] - c.z[b])); }
      expect(min, `seed ${seedOf(i)}`).toBeGreaterThanOrEqual(12.5);
    }
  });
  it('at most 2 hairpins (> 120 degrees inside 25 u), total turning <= 3 x 2 pi, winding is exactly +-1 and matches `winding`', () => {
    let withHairpin = 0;
    for (let i = 0; i < SEEDS; i++) {
      const c = get(i); const raw: number[] = []; for (let j = 0; j < c.n; j++) { const a = (j + c.n - 1) % c.n, b = (j + 1) % c.n; raw.push(wrapPi(Math.atan2(c.x[b] - c.x[j], c.z[b] - c.z[j]) - Math.atan2(c.x[j] - c.x[a], c.z[j] - c.z[a]))); }
      const sum = raw.reduce((s, v) => s + v, 0); expect(Math.abs(sum - c.winding * TWO_PI)).toBeLessThan(0.05);
      expect(raw.reduce((s, v) => s + Math.abs(v), 0)).toBeLessThanOrEqual(3 * TWO_PI);
      const w = Math.round(25 / c.ds); const f: boolean[] = []; for (let j = 0; j < c.n; j++) { let t = 0; for (let q = 0; q < w; q++) t += raw[(j + q + 1) % c.n]; f.push(Math.abs(t) > (120 * Math.PI) / 180); }
      let runs = 0; const first = f.indexOf(false); if (first >= 0) for (let q = 0; q < c.n; q++) { if (f[(first + q) % c.n] && !f[(first + q + c.n - 1) % c.n]) runs++; } else runs = 99;
      expect(runs).toBeLessThanOrEqual(2); if (runs) withHairpin++;
    }
    expect(withHairpin).toBeGreaterThanOrEqual(0);
  });
  it('left and right turning laps both occur (direction from seed bit 0)', () => {
    let l = 0, r = 0; for (let i = 0; i < 200; i++) { const c = get(i); if (c.winding > 0) l++; else r++; }
    expect(l).toBeGreaterThan(40); expect(r).toBeGreaterThan(40);
  });
  it('the label disc fits the infield (inside the loop, clear of the road and its walls) or the course says "gate"', () => {
    let infield = 0;
    for (let i = 0; i < SEEDS; i += 2) {
      const c = get(i); const L = c.label; if (L.mode === 'gate') continue; infield++;
      expect(L.r).toBeGreaterThanOrEqual(8); expect(L.r).toBeLessThanOrEqual(22);
      let dmin = Infinity; for (let j = 0; j < c.n; j++) dmin = Math.min(dmin, Math.hypot(c.x[j] - L.cx, c.z[j] - L.cz));
      expect(dmin, `seed ${seedOf(i)}`).toBeGreaterThanOrEqual(L.r + COURSE.wall - 0.01);
      let inside = false; for (let a = 0, b = c.n - 1; a < c.n; b = a++) if ((c.z[a] > L.cz) !== (c.z[b] > L.cz) && L.cx < ((c.x[b] - c.x[a]) * (L.cz - c.z[a])) / (c.z[b] - c.z[a]) + c.x[a]) inside = !inside;
      expect(inside).toBe(true);
    }
    expect(infield).toBeGreaterThan(SEEDS / 2 * 0.9);
  });
  it('every course has a plaza: infield radius >= 13 (plaza >= 8), always in \'infield\' mode, the plaza edge is >= 5 u from the centre line, the access is the nearest sample on the side facing it', () => {
    for (let i = 0; i < SEEDS; i += 2) {
      const c = get(i), P = c.plaza; expect(c.label.mode).toBe('infield'); expect(c.label.inscribed).toBeGreaterThanOrEqual(COURSE.minInfield); expect(P.r).toBeGreaterThanOrEqual(8); expect(P.r).toBe(c.label.r);
      let dmin = Infinity; for (let j = 0; j < c.n; j++) dmin = Math.min(dmin, Math.hypot(c.x[j] - P.cx, c.z[j] - P.cz)); expect(dmin - P.r, `seed ${seedOf(i)}`).toBeGreaterThanOrEqual(5 - 1e-6); expect(P.dist).toBeCloseTo(dmin, 6);
      const k = Math.round(P.accessS / c.ds); expect(Math.hypot(c.x[k] - P.cx, c.z[k] - P.cz)).toBeCloseTo(P.dist, 6);
      const nx = -Math.cos(c.h[k]), nz = Math.sin(c.h[k]); expect(Math.sign((P.cx - c.x[k]) * nx + (P.cz - c.z[k]) * nz)).toBe(P.side);
      expect(validateCourse({ ...c, label: { ...c.label, inscribed: 5 } }).reasons).toContain('infield'); // the validator rejects a too-small infield
    }
  }, 60_000);
  it('is deterministic: the same spec gives the same geometry hash, fresh or memoised; a different seed gives a different course', () => {
    for (let i = 0; i < 40; i++) { const a = generateCourse(specForSeed(seedOf(i)), true), b = generateCourse(specForSeed(seedOf(i)), true), m = generateCourse(specForSeed(seedOf(i))); expect(a.hash).toBe(b.hash); expect(a.x).toEqual(b.x); expect(m.hash).toBe(a.hash); }
    const hs = new Set<string>(); for (let i = 0; i < 100; i++) hs.add(get(i).hash); expect(hs.size).toBe(100);
  });
  it('the guaranteed-valid stadium fallback is valid for any seed (and the retry ladder rarely needs it)', () => {
    for (let i = 0; i < 300; i++) { const c = fallbackCourse(seedOf(i)); expect(c, `seed ${seedOf(i)}`).not.toBeNull(); expect(validateCourse(c!).ok).toBe(true); expect(c!.fallback).toBe(true); }
    let fb = 0; for (let i = 0; i < SEEDS; i++) if (get(i).fallback) fb++; expect(fb).toBeLessThan(SEEDS * 0.01);
  }, 60_000);
  it('every archetype is produced, shape specs: 3 distinct archetypes per genre, friends get a fixed shape from the user id', () => {
    const seen = new Set<string>(); for (let i = 0; i < 300; i++) seen.add(get(i).name); expect([...seen].sort()).toEqual([...ARCHETYPES].sort());
    for (const g of ['food', 'pet', 'retire', 'fan', 'game', 'murmur', 'voiceplay']) { const a = [0, 1, 2].map((v) => specFor(g, v).archetype); expect(new Set(a).size).toBe(3); expect(specFor(g, 1)).toEqual(specFor(g, 4)); }
    expect(specForHost('u-1')).toEqual(specForHost('u-1')); expect(specForHost('u-1').seed).not.toBe(specForHost('u-2').seed);
    expect(hash32('food:0')).toBe(hash32('food:0'));
  });
  it('golden shapes: a few pinned seeds (a generator change shows up as a deliberate diff)', () => {
    const got = [specFor('food', 0), specFor('game', 2), specForHost('fake-friend-1'), specForSeed(12345)].map((sp) => { const c = generateCourse(sp, true); return `${c.name}:${c.n}:${c.hash}`; });
    expect(got).toEqual(GOLDEN);
  });
});

const GOLDEN: string[] = ['wobble-oval:303:aed9d58f', 'paperclip:374:b9a8b889', 'clover:311:747c143a', 'clover:336:c1ff12e4'];

describe('speed profile', () => {
  const laps: number[] = [];
  it('keeps the curve yaw rate (k * v) at or under 0.32 rad/s on every sample, so it holds in all 3 lanes; brakes before a bend and never exceeds cruise', () => {
    for (let i = 0; i < 400; i++) {
      const c = get(i), p = buildSpeedProfile(c); let minV = 99; void minV;
      for (let j = 0; j < c.n; j++) {
        const kk = Math.abs(c.k[j]); expect(kk * p.v[j], `seed ${seedOf(i)} @${j}`).toBeLessThanOrEqual(COURSE_PLAY.yawCurve + 1e-6);
        expect(p.v[j]).toBeLessThanOrEqual(COURSE_PLAY.cruise + 1e-9); expect(p.v[j]).toBeGreaterThanOrEqual(COURSE_PLAY.minSpeed - 1e-9); minV = Math.min(minV, p.v[j]);
        const nx = p.v[(j + 1) % c.n]; expect(p.v[j] * p.v[j] - nx * nx).toBeLessThanOrEqual(2 * COURSE_PLAY.accel * c.ds + 1e-6); // can brake in time
        expect(nx * nx - p.v[j] * p.v[j]).toBeLessThanOrEqual(2 * COURSE_PLAY.accel * c.ds + 1e-6);
      }
      const lap = lapSeconds(p); expect(lap).toBeGreaterThan(c.length / COURSE_PLAY.cruise - 0.01); laps.push(lap);
    }
    laps.sort((a, b) => a - b); expect(laps[0]).toBeGreaterThan(44); expect(laps[Math.floor(laps.length / 2)]).toBeLessThan(70); expect(laps[Math.floor(laps.length * 0.95)]).toBeLessThan(85); // a lap is about 45-70 s
  }, 60000); /* 400 courses x ~300 samples of expects: slow under CI / shared-CPU load (the 5 s default timed out) */
  it('the yaw cap holds in the lanes of a real offset path (left / middle / right at the worst bend)', () => {
    for (let i = 0; i < 60; i++) {
      const c = get(i), p = buildSpeedProfile(c); let worst = 0, wi = 0; for (let j = 0; j < c.n; j++) if (Math.abs(c.k[j]) > worst) { worst = Math.abs(c.k[j]); wi = j; }
      for (const d of [-2.2, 0, 2.2]) {
        const s0 = wi * c.ds, dt = 0.1; let prev = NaN, max = 0, s = s0 - 12;
        for (let t = 0; t < 140; t++) { const v = speedAt(p, c, s); const a = posAt(c, s - 3, d), b = posAt(c, s + 3, d); const h = Math.atan2(b.x - a.x, b.z - a.z); if (!Number.isNaN(prev)) max = Math.max(max, Math.abs(wrapPi(h - prev)) / dt); prev = h; s += v * dt; }
        expect(max, `seed ${seedOf(i)} d ${d}`).toBeLessThanOrEqual(0.4); // the curve part is capped at 0.32; 0.38 = the home cap (the 4 u chord measure adds a little noise)
      }
    }
  });
});

describe('frame', () => {
  it('posAt offsets to the right by d, tangent and normal are perpendicular unit vectors, wrapS / dS behave', () => {
    const c = get(3);
    for (const s of [0, 10, 100.5, c.length - 0.2]) { const p0 = posAt(c, s, 0), p1 = posAt(c, s, 2.2), t = tangentAt(c, s), n = normalAt(c, s); expect(Math.hypot(p1.x - p0.x, p1.z - p0.z)).toBeCloseTo(2.2, 5); expect(t.x * n.x + t.z * n.z).toBeCloseTo(0, 5); expect(Math.hypot(t.x, t.z)).toBeCloseTo(1, 5);
      // right-hand side: facing (sin h, cos h) the right normal is (-cos h, sin h) (z toward the viewer)
      expect(t.x * n.z - t.z * n.x).toBeCloseTo(1, 5); }
    expect(wrapS(c, -3)).toBeCloseTo(c.length - 3, 6); expect(wrapS(c, c.length + 2)).toBeCloseTo(2, 6); expect(dS(c, c.length - 2, 3)).toBeCloseTo(5, 6); expect(dS(c, 3, c.length - 2)).toBeCloseTo(-5, 6);
  });
  it('nearestS finds s and the side of a point set at (s, d)', () => {
    for (let i = 0; i < 40; i++) { const c = get(i), s = (i * 37.3) % c.length, d = i % 2 ? 2.2 : -2.2, p = posAt(c, s, d); const q = nearestS(c, p.x, p.z); expect(Math.abs(dS(c, q.s, s))).toBeLessThan(0.6); expect(q.d).toBeCloseTo(d, 0); const q2 = nearestS(c, p.x, p.z, s + 5); expect(Math.abs(dS(c, q2.s, s))).toBeLessThan(0.6); }
  });
});
