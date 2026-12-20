import { describe, expect, it } from 'vitest';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { BLUENA_SCALE, FOLLOW, bluenaWins, followStep, followTarget, blendStep, bluenaLookFrom, bluenaPos, bluenaScale, holdWorld, smooth } from './bluena';

describe('Bluena flag and poses', () => {
  it('?bluena= defaults to new, only "old" brings the old globe back', () => {
    expect(bluenaLookFrom(null)).toBe('new');
    expect(bluenaLookFrom('x')).toBe('new');
    expect(bluenaLookFrom('old')).toBe('old');
  });
  it('blend steps toward the target and stays in 0..1', () => {
    expect(blendStep(0, 1, 0.45)).toBeCloseTo(0.5);
    expect(blendStep(0.9, 1, 5)).toBe(1);
    expect(blendStep(0.2, 0, 5)).toBe(0);
    expect(smooth(0.5)).toBeCloseTo(0.5);
  });
  it('scale goes from carried (x1) to presented', () => {
    expect(bluenaScale(0)).toBe(BLUENA_SCALE.carried);
    expect(bluenaScale(1)).toBe(BLUENA_SCALE.presented);
    expect(BLUENA_SCALE.presented).toBeGreaterThan(BLUENA_SCALE.carried);
  });
  it('the hold point follows the Bati yaw (in front of it) and scale', () => {
    const f = holdWorld(0, 2, { x: 0, y: 0.2, z: 0.3 });
    expect(f.z).toBeCloseTo(0.6); expect(f.x).toBeCloseTo(0); expect(f.y).toBeCloseTo(0.4);
    const r = holdWorld(Math.PI / 2, 1, { x: 0, y: 0, z: 1 });
    expect(r.x).toBeCloseTo(1); expect(r.z).toBeCloseTo(0);
  });
  it('position blends from the hand to the spot', () => {
    const a = { x: 0, y: 1, z: 0 }, b = { x: 2, y: 3, z: 4 };
    expect(bluenaPos(a, b, 0)).toEqual({ x: 0, y: 1, z: 0 });
    const e = bluenaPos(a, b, 1);
    expect(e.x).toBe(2); expect(e.z).toBe(4); expect(e.y).toBeCloseTo(3);
  });
});

describe('Bluena follows Bati (a set)', () => {
  it('the target is a little behind (-z of her travel) and beside her, toward the hero', () => {
    const t = followTarget({ x: 0, y: 0, z: 0 }, 0, 1);
    expect(t.z).toBeLessThan(0); expect(t.x).toBeLessThan(0); expect(t.y).toBe(FOLLOW.y);
    const u = followTarget({ x: 0, y: 0, z: 0 }, Math.PI, 1); // travelling toward -z: behind is +z
    expect(u.z).toBeGreaterThan(0);
  });
  it('lags smoothly: moves part of the way, never overshoots, same result for two half steps', () => {
    const a = { x: 0, y: 0, z: 0 }, tg = { x: 1, y: 0, z: 0 };
    const one = followStep(a, tg, 0.1);
    expect(one.x).toBeGreaterThan(0); expect(one.x).toBeLessThan(1);
    const two = followStep(followStep(a, tg, 0.05), tg, 0.05);
    expect(two.x).toBeCloseTo(one.x, 6);
    expect(followStep(a, tg, 0).x).toBe(0);
  });
  it('snaps after a teleport', () => { expect(followStep({ x: 0, y: 0, z: 0 }, { x: 50, y: 0, z: 0 }, 0.016).x).toBe(50); });
  it('Bati keeps the tap unless the Bluena is clearly nearer', () => {
    expect(bluenaWins(0.5, 0.6)).toBe(false);
    expect(bluenaWins(0.3, 0.9)).toBe(true);
    expect(bluenaWins(1.2, 3)).toBe(false);
  });
});

describe('bluena.glb asset', () => {
  it('is small (<= 400 KB)', () => {
    expect(statSync(join(process.cwd(), 'public/lab/moon/bluena.glb')).size).toBeLessThanOrEqual(400 * 1024);
  });
});
