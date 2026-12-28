import { describe, expect, it } from 'vitest';
import { WAZA_LIST, wazaOf } from './library';
import { validateWaza } from './validate';
import { channelsAt, lowestPoint, sampleTrack, sampleWaza, sfxBetween } from './sample';
import { BOUNDS, CHANNELS, LIMITS, MAX_RATE, REST, type WazaScript } from './types';

const clone = (s: WazaScript): WazaScript => JSON.parse(JSON.stringify(s));
describe('waza library', () => {
  it('ships at least 10 scripts with unique ids, and every one passes the validator', () => {
    expect(WAZA_LIST.length).toBeGreaterThanOrEqual(10);
    expect(new Set(WAZA_LIST.map((w) => w.id)).size).toBe(WAZA_LIST.length);
    for (const w of WAZA_LIST) expect(validateWaza(w), w.id).toEqual([]);
  });
  it('is at most 4 s, rests at both ends (so scripts chain)', () => {
    for (const w of WAZA_LIST) {
      expect(w.dur, w.id).toBeLessThanOrEqual(LIMITS.maxDur);
      for (const t of [0, w.dur]) { const p = sampleWaza(w, t).pose; expect(Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.sx - 1) + Math.abs(p.sy - 1) + Math.abs(p.rot) + Math.abs(p.bodyPitch ?? 0) + Math.abs(p.bodyRoll ?? 0) + Math.abs(p.head?.pitch ?? 0), `${w.id}@${t}`).toBeLessThan(0.05); }
    }
  });
  it('the sampler is continuous: no channel jumps between 1/120 s steps beyond its speed limit', () => {
    for (const w of WAZA_LIST) { let prev = channelsAt(w, 0); const dt = 1 / 120; for (let t = dt; t <= w.dur; t += dt) { const c = channelsAt(w, t); for (const ch of CHANNELS) expect(Math.abs(c[ch] - prev[ch]) / dt, `${w.id} ${ch} @${t.toFixed(2)}`).toBeLessThanOrEqual(MAX_RATE[ch] + 1e-6); prev = c; } }
  });
  it('stays inside the bounds and never goes under the ground', () => {
    for (const w of WAZA_LIST) for (let t = 0; t <= w.dur; t += 1 / 60) {
      const c = channelsAt(w, t); for (const ch of CHANNELS) { expect(c[ch]).toBeGreaterThanOrEqual(BOUNDS[ch][0] - 1e-9); expect(c[ch]).toBeLessThanOrEqual(BOUNDS[ch][1] + 1e-9); }
      expect(lowestPoint(sampleWaza(w, t).pose), `${w.id}@${t.toFixed(2)}`).toBeGreaterThanOrEqual(-LIMITS.groundTol);
    }
  });
  it('is rest outside its time window', () => {
    const w = wazaOf('jump-dogeza')!; expect(sampleWaza(w, -0.1).pose.y).toBe(0); expect(sampleWaza(w, w.dur + 0.01).pose.sy).toBe(1); expect(sampleWaza(w, w.dur + 1).marks).toEqual([]);
  });
  it('ジャンプ土下座: jumps very high, lands, and ends in a bow (pitch forward, sunk, head down)', () => {
    const w = wazaOf('jump-dogeza')!; let top = 0, tTop = 0; for (let t = 0; t < w.dur; t += 0.01) { const y = sampleWaza(w, t).pose.y; if (y > top) { top = y; tTop = t; } }
    expect(top).toBeGreaterThanOrEqual(0.9); expect(tTop).toBeGreaterThan(0.8); expect(tTop).toBeLessThan(1.7);
    const d = sampleWaza(w, 2.9).pose; expect(d.bodyPitch).toBeGreaterThan(1.0); expect(d.sy).toBeLessThan(0.7); expect(d.head!.pitch).toBeGreaterThan(0.4); expect(d.y).toBeLessThan(0.01);
    expect(sampleWaza(w, 2.15).marks.some((m) => m.kind === 'dust')).toBe(true);
    expect(sampleWaza(w, 1.25).cam.zoom).toBeGreaterThan(1.2); expect(sampleWaza(w, 1.25).cam.follow).toBeGreaterThanOrEqual(0.5);
  });
  it('reduced motion is a quarter of the movement, with no spin and a calm camera', () => {
    const w = wazaOf('spin-pose')!; let a = 0, b = 0; for (let t = 0; t < w.dur; t += 0.05) { a = Math.max(a, Math.abs(sampleWaza(w, t).pose.yaw)); b = Math.max(b, Math.abs(sampleWaza(w, t, { reduced: true }).pose.yaw)); }
    expect(a).toBeGreaterThan(6); expect(b).toBe(0); const j = wazaOf('jump-dogeza')!; expect(sampleWaza(j, 1.25, { reduced: true }).pose.y).toBeLessThan(0.3); expect(sampleWaza(j, 1.25, { reduced: true }).cam).toEqual({ follow: 0, zoom: 1, orbit: 0 });
  });
  it('speed stretches time; sound cues fire once as time passes', () => {
    const w = wazaOf('jump-dogeza')!; expect(sampleWaza(w, 1.25 / 2, { speed: 2 }).pose.y).toBeCloseTo(sampleWaza(w, 1.25).pose.y, 6);
    expect(sfxBetween(w, 2.0, 2.1).map((c) => c.id)).toEqual(['thud']); expect(sfxBetween(w, 2.05, 2.1)).toEqual([]);
    expect(sfxBetween(w, 1.0, 1.05, 2).map((c) => c.id)).toEqual(['thud']);
  });
  it('tracks interpolate with the easing of the earlier key and hold their ends', () => {
    expect(sampleTrack([[0, 0, 'linear'], [1, 2]], 0.5, 0)).toBeCloseTo(1, 6); expect(sampleTrack([[0, 0, 'step'], [1, 2]], 0.9, 0)).toBe(0); expect(sampleTrack([[0, 1], [1, 2]], 5, 0)).toBe(2); expect(sampleTrack(undefined, 3, 7)).toBe(7);
  });
  it('mouth holds and marks follow their windows', () => {
    const w = wazaOf('bikkuri')!; expect(sampleWaza(w, 0.3).mouth).toBe('wide'); expect(sampleWaza(w, 1.2).mouth).toBe('small'); expect(sampleWaza(w, 1.9).mouth).toBeNull();
    expect(sampleWaza(w, 0.6).marks.map((m) => m.kind).sort()).toEqual(['lines', 'sweat']); expect(sampleWaza(w, 0.0).marks).toEqual([]);
  });
});

describe('validator gates reject bad scripts (the mass-production safety net)', () => {
  const base = () => clone(wazaOf('ojigi')!);
  const gates = (s: unknown) => validateWaza(s).map((i) => i.gate);
  it('structure', () => {
    expect(gates(null)).toContain('shape'); expect(gates({ ...base(), v: 2 })).toContain('version'); expect(gates({ ...base(), id: 'Bad Id' })).toContain('id'); expect(gates({ ...base(), ja: '' })).toContain('name');
    const t = base(); (t.tracks as Record<string, unknown>).wiggle = [[0, 0], [1, 0]]; expect(gates(t)).toContain('channel');
  });
  it('duration cap of 4 s', () => { expect(gates({ ...base(), dur: 4.5 })).toContain('duration'); expect(gates({ ...base(), dur: 0.1 })).toContain('duration'); });
  it('bounds and key order', () => {
    const a = base(); a.tracks.bodyPitch = [[0, 0], [1, 2.4], [2.6, 0]]; expect(gates(a)).toContain('bounds');
    const b = base(); b.tracks.sy = [[0, 1], [1, 0.9], [0.5, 1], [2.6, 1]]; expect(gates(b)).toContain('keys');
    const c = base(); c.tracks.x = [[0, 0], [1, 0.3], [2.6, 0.9]]; expect(gates(c)).toContain('bounds');
  });
  it('rest-to-rest', () => { const a = base(); a.tracks.sy = [[0, 1], [1, 0.9], [2.6, 0.8]]; expect(gates(a)).toContain('rest'); const b = base(); b.tracks.headPitch = [[0.2, 0], [2.6, 0]]; expect(gates(b)).toContain('rest'); });
  it('ground: a body that sinks through the floor is rejected', () => { const a = base(); a.tracks.y = [[0, 0], [1, -0.2], [2.6, 0]]; expect(gates(a).some((g) => g === 'bounds' || g === 'ground')).toBe(true); const b = base(); b.tracks.bodyPitch = [[0, 0], [1, 1.6], [1.5, 1.6], [2.6, 0]]; b.tracks.bodyRoll = [[0, 0], [1, 1.6], [1.5, 1.6], [2.6, 0]]; expect(validateWaza(b).every((i) => i.gate !== 'x')).toBe(true); });
  it('speed: a teleport or an impossible spin is rejected', () => {
    const a = base(); a.tracks.y = [[0, 0], [1, 0], [1.02, 1.0], [1.05, 0], [2.6, 0]]; expect(gates(a)).toContain('speed');
    const b = base(); b.tracks.spin = [[0, 0], [0.1, 6.28], [2.6, 6.283185]]; expect(gates(b)).toContain('speed');
  });
  it('marks, sound, mouth, camera, loop', () => {
    const a = base(); a.marks = [{ k: 'glow' as never, at: 0, dur: 1 }]; expect(gates(a)).toContain('marks');
    const b = base(); b.sfx = [[0.5, 'explosion' as never]]; expect(gates(b)).toContain('sfx');
    const c = base(); c.mouth = [[0, 5, 'wide']]; expect(gates(c)).toContain('mouth');
    const d = base(); d.cam = { zoom: [[0, 1], [1, 3], [2.6, 1]] }; expect(gates(d)).toContain('camera');
    const e = base(); e.loop = { beats: 1 }; expect(gates(e)).toContain('loop');
    const f = base(); f.marks = Array.from({ length: 9 }, (_, i) => ({ k: 'heart' as const, at: i * 0.1, dur: 0.2 })); expect(gates(f)).toContain('marks');
  });
  it('REST is what the validator treats as rest', () => { expect(REST.sy).toBe(1); expect(REST.y).toBe(0); });
});
