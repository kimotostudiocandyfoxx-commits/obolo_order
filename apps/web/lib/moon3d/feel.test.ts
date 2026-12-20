import { describe, expect, it } from 'vitest';
import { PLANETS, PLAZA_FRIEND_R } from '@/lib/planet/planets';
import { SPEED, HOVER_Y } from '@/lib/meadow/world';
import { appearScale } from '@/components/meadow/plazaFx';
import { AHEAD, CAM_J, FIG, FR_IN, FR_OUT, HERO_H, RISE_RATE, U, aspectFov } from './feel';
import { DOME } from './params';
import { BAND_D, RIM, placeFriend } from './placement';
import { FIGURE_R, anchorGap } from './scale';

describe('the Moon plaza uses the Jupiter numbers', () => {
  it('shared constants are the Jupiter code itself', () => {
    expect(SPEED).toBe(7.5); expect(HOVER_Y).toBe(1);
    expect(FR_IN).toBe(PLANETS.jupiter.friendRadius ?? PLAZA_FRIEND_R); expect(FR_OUT).toBe(FR_IN + 3);
  });
  it('copied values (MeadowCanvas.tsx)', () => {
    expect(HERO_H).toBe(2.9); expect(FIG).toBe(2.5); expect(AHEAD).toBe(8.6); expect(RISE_RATE).toBe(2.2);
    expect(CAM_J).toEqual({ pitchDeg: 33, dist: 30, fov: 38 });
  });
  it('a friend is a little smaller than the hero, in avatar heights', () => { expect(FIG * U).toBeCloseTo(0.862, 3); expect(FIG).toBeLessThan(HERO_H); });
  it('the fov widens with the aspect like Jupiter (fovFor)', () => { expect(aspectFov(0.5)).toBe(38); expect(aspectFov(1.44)).toBeGreaterThan(38); expect(aspectFov(2)).toBe(45); });
  it('the appear curve ends at 1', () => { expect(appearScale(1)).toBe(1); expect(appearScale(0)).toBe(0); });
});

describe('friend placement (Jupiter addFriend rules, outside the dome)', () => {
  const DOME_J = DOME.r * HERO_H;
  const place = (band: 'near' | 'mid' | 'far', n: number) => { const taken: { ax: number; az: number; rad: number }[] = []; return Array.from({ length: n }, (_, i) => { const f = placeFriend(i + 1, `${band}${i}`, band, taken, DOME_J); taken.push(f); return f; }); };
  it('no friend circle ever touches the glass dome', () => {
    for (const band of ['near', 'mid', 'far'] as const) for (const f of place(band, 20)) expect(Math.hypot(f.ax, f.az) - f.rad).toBeGreaterThan(DOME_J);
  });
  it("Jupiter's circle, speed and height rules", () => {
    for (const f of place('near', 20)) { expect(f.rad).toBeGreaterThanOrEqual(0.8); expect(f.rad).toBeLessThanOrEqual(2.2); expect(Math.abs(f.w)).toBeGreaterThanOrEqual(0.25); expect(Math.abs(f.w)).toBeLessThanOrEqual(0.5); expect(f.y).toBeGreaterThanOrEqual(HOVER_Y + 0.6); expect(f.y).toBeLessThanOrEqual(HOVER_Y + 1.1); }
  });
  it('near stands closer to the centre than mid, mid than far; all inside the rim', () => {
    const avg = (b: 'near' | 'mid' | 'far') => { const l = place(b, 20); return l.reduce((s, f) => s + Math.hypot(f.ax, f.az), 0) / l.length; };
    expect(avg('near')).toBeLessThan(avg('mid')); expect(avg('mid')).toBeLessThan(avg('far'));
    for (const b of ['near', 'mid', 'far'] as const) for (const f of place(b, 20)) expect(Math.hypot(f.ax, f.az) + f.rad).toBeLessThanOrEqual(RIM + 1e-6);
    expect(BAND_D.near.d0).toBeLessThan(BAND_D.far.d1);
  });
  it('near friends are on the player-start side (south, +z) like the My Tree crowd, mostly', () => {
    const l = place('near', 40); expect(l.filter((f) => f.az > 0).length).toBeGreaterThanOrEqual(l.length * 0.5);
  });
  it('bigger Moon figures: friends keep their orbits and bodies apart (anchorGap), and the dome clearance includes the body', () => {
    const taken: { ax: number; az: number; rad: number }[] = [];
    const all = Array.from({ length: 12 }, (_, i) => { const f = placeFriend(i + 1, `m${i}`, i < 4 ? 'near' : i < 8 ? 'mid' : 'far', taken, DOME_J); taken.push(f); return f; });
    for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) expect(Math.hypot(all[i].ax - all[j].ax, all[i].az - all[j].az)).toBeGreaterThanOrEqual(anchorGap(all[i].rad, all[j].rad) - 1e-6);
    for (const f of all) expect(Math.hypot(f.ax, f.az) - f.rad - FIGURE_R).toBeGreaterThan(DOME_J);
    expect(anchorGap(0.8, 0.8)).toBeGreaterThanOrEqual(3.2);
  });
  it('is deterministic per friend', () => { expect(placeFriend(1, 'a', 'near', [], DOME_J)).toEqual(placeFriend(1, 'a', 'near', [], DOME_J)); });
});
import { MOON_SPEED_MULT as MSM, BATI_CAP as BC } from './feel';
describe('owner 12/20 size feel', () => { it('the Moon hero glides 1.4x Jupiter speed and Bati is capped at 0.8 of the hero', () => { expect(MSM).toBe(1.4); expect(BC).toBe(0.8); }); });
