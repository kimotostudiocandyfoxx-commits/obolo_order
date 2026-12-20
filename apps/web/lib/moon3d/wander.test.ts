import { describe, expect, it } from 'vitest';
import { rng } from '@/lib/meadow/world';
import { WANDER, holdWander, newWander, stepWander, wanderPos, wanderSpeedJ } from './wander';
import { walkSpeedJ } from './steer';

describe('friend wander state machine', () => {
  const run = (secs: number, seed = 3) => {
    const r = rng(seed), w = newWander(r, 0.5, 1), rad = 1.5, v = wanderSpeedJ(3.6);
    const log: { mode: string; speed: number; x: number; z: number }[] = [];
    for (let t = 0; t < secs; t += 1 / 30) { stepWander(w, 1 / 30, rad, v, r); const p = wanderPos(w, 10, 5, rad); log.push({ mode: w.mode, speed: w.speed, ...p }); }
    return { w, log, v };
  };
  it('walks at 0.3 of the hero walk and never faster', () => {
    const { log, v } = run(60);
    expect(v).toBeCloseTo(0.3 * walkSpeedJ(3.6), 9);
    expect(Math.max(...log.map((l) => l.speed))).toBeLessThanOrEqual(v + 1e-9);
    expect(Math.max(...log.map((l) => l.speed))).toBeGreaterThan(v * 0.8);
  });
  it('pauses and walks again, with both modes lasting in the set ranges', () => {
    const { log } = run(120);
    const modes = new Set(log.map((l) => l.mode)); expect(modes.has('idle')).toBe(true); expect(modes.has('walk')).toBe(true);
    let changes = 0; for (let i = 1; i < log.length; i++) if (log[i].mode !== log[i - 1].mode) changes++;
    expect(changes).toBeGreaterThanOrEqual(120 / (WANDER.walkS[1] + WANDER.idleS[1]) * 2 - 2);
  });
  it('stays on its circle and faces the way it moves; idle is still', () => {
    const r = rng(9), w = newWander(r, 0, 1); w.mode = 'walk'; w.left = 100;
    for (let i = 0; i < 90; i++) stepWander(w, 1 / 30, 2, 2, r);
    const p = wanderPos(w, 0, 0, 2); expect(Math.hypot(p.x, p.z)).toBeCloseTo(2, 6);
    // moving counter-clockwise on (x = cos a, z = sin a): tangent (-sin a, cos a); heading yaw = atan2(dx, dz)
    const want = Math.atan2(-Math.sin(w.ang), Math.cos(w.ang)); let d = want - w.heading; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    expect(Math.abs(d)).toBeLessThan(0.35);
    const i = newWander(r, 0, 1); i.mode = 'idle'; i.left = 100; const a0 = i.ang; for (let k = 0; k < 30; k++) stepWander(i, 1 / 30, 2, 2, r); expect(i.ang).toBe(a0); expect(i.speed).toBe(0);
  });
  it('the walk phase advances only while walking and stays in 0..1', () => {
    const r = rng(4), w = newWander(r, 0, 1); w.mode = 'idle'; w.left = 100; const p0 = w.phase; for (let k = 0; k < 60; k++) stepWander(w, 1 / 30, 1, 1, r); expect(w.phase).toBe(p0);
    w.mode = 'walk'; w.left = 100; for (let k = 0; k < 300; k++) { stepWander(w, 1 / 30, 1, 1, r); expect(w.phase).toBeGreaterThanOrEqual(0); expect(w.phase).toBeLessThan(1); }
  });
  it('a held friend eases to a stop and its angle and timers wait', () => {
    const r = rng(2), w = newWander(r, 0, 1); w.mode = 'walk'; w.left = 100; for (let i = 0; i < 60; i++) stepWander(w, 1 / 30, 1.5, 1.5, r);
    const a = w.ang, left = w.left; for (let i = 0; i < 90; i++) holdWander(w, 1 / 30);
    expect(w.speed).toBe(0); expect(w.left).toBe(left); expect(w.ang).toBeGreaterThanOrEqual(a);
  });
});
