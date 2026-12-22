import { describe, expect, it } from 'vitest';
import { composerMetrics } from '@/components/moonchat/Composer';
import { duoLayout, overlapFor } from '@/lib/moonchat/duo';
import { SHOT, angDiff, pickTwoShot, projectLevel, stageBottom, stageGeo, turnedFacing, twoShotHide, twoShotRig, yawOf } from './twoShot';
import type { Circle } from './chatCam';

const ART = { top: 0.04, feet: 0.97 };
const SIZES: [number, number][] = [[390, 844], [360, 640], [430, 932], [375, 667], [768, 1024], [1024, 768], [1180, 820], [1366, 1024], [1440, 900], [1920, 1080]];
const BODY = 0.7, EYE = 0.62;

describe('stage geometry = the duo chat\'s own', () => {
  it('stageBottom copies the composer\'s neutral metrics (arc, no keyboard)', () => {
    for (const [w, h] of SIZES) {
      const m = composerMetrics('arc', w, h, false, false, false, w < 760);
      expect(stageBottom(w, h)).toEqual({ bottom: m.bottom, arcH: m.arcH });
      expect(stageGeo(w, h)).toEqual(duoLayout({ w, h, bottomUi: m.bottom, overlap: overlapFor(m.arcH) }));
    }
  });
});

describe('the camera rig lands two figures on the duo slots (every aspect)', () => {
  for (const [w, h] of SIZES) it(`${w}x${h}`, () => {
    const geo = stageGeo(w, h);
    const rig = twoShotRig({ geo, art: ART, bodyH: BODY, eyeH: EYE });
    const left = projectLevel(rig, geo, -rig.sep / 2, 0), right = projectLevel(rig, geo, rig.sep / 2, 0);
    const headL = projectLevel(rig, geo, -rig.sep / 2, BODY);
    // boots on the floor line, centres on the slots, painted height = the flat art's
    expect(left.y).toBeCloseTo(geo.floorY, 4); expect(right.y).toBeCloseTo(geo.floorY, 4);
    // the pair stands (sepK - 1) / 2 of the slot gap outside the slots each (the bodies' turn pulls the painted masses inward)
    if (rig.sep > SHOT.minSep + 1e-9) { const dx = ((SHOT.sepK - 1) / 2) * (geo.slot.me - geo.slot.friend); expect(left.x).toBeCloseTo(geo.slot.friend - dx, 3); expect(right.x).toBeCloseTo(geo.slot.me + dx, 3); expect(dx).toBeLessThan(6); }
    expect(left.y - headL.y).toBeCloseTo(geo.figH * (ART.feet - ART.top), 3);
    expect(rig.sep).toBeGreaterThanOrEqual(SHOT.minSep);
    expect(rig.D).toBeGreaterThan(1);
    // the lens shift is modest (no wild off-axis picture)
    expect(Math.abs(rig.shiftY)).toBeLessThan(h * 0.25); expect(Math.abs(rig.shiftX)).toBeLessThan(1e-6);
  });
  it('a pair of the real world size stays clear of each other on a phone', () => {
    const geo = stageGeo(390, 844);
    const rig = twoShotRig({ geo, art: ART, bodyH: BODY, eyeH: EYE });
    expect(rig.sep).toBeGreaterThan(BODY * 0.5); // wider than a body's width over its height (0.5)
  });
});

const bound = { centre: { x: 0, z: 0 }, r: 14 };
const camBound = { centre: { x: 0, z: 0 }, r: 24 };
const sofa: Circle = { x: 0, z: 0, r: 3.2 };
const d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const rig = twoShotRig({ geo: stageGeo(390, 844), art: ART, bodyH: BODY, eyeH: EYE });

describe('the pair\'s place', () => {
  it('the hero stops exactly sep from the friend, on the friend\'s right as the camera sees it', () => {
    const friend = { x: 7, z: 6 };
    const p = pickTwoShot({ friend, hero: { x: 9, z: 12 }, sep: rig.sep, D: rig.D, circles: [sofa], solids: [sofa], bound, camBound });
    expect(p.ok).toBe(true);
    expect(d(p.hero, friend)).toBeCloseTo(rig.sep, 6);
    // the camera looks along fwd; right = fwd rotated so the hero is to its right: right x fwd's sign (screen right of a view along fwd is (-fz, fx))
    expect(-p.fwd.z).toBeCloseTo(p.right.x, 6); expect(p.fwd.x).toBeCloseTo(p.right.z, 6);
    expect(d(p.cam, p.mid)).toBeCloseTo(rig.D, 6);
    // the camera looks at the middle and the line friend -> hero is across the view
    expect(p.right.x * p.fwd.x + p.right.z * p.fwd.z).toBeCloseTo(0, 6);
  });
  it('the hero arrives on the side it is already on (the shortest run)', () => {
    const friend = { x: 6, z: 0 };
    const east = pickTwoShot({ friend, hero: { x: 12, z: 0 }, sep: rig.sep, D: rig.D, circles: [sofa], solids: [sofa], bound, camBound });
    const west = pickTwoShot({ friend, hero: { x: 2, z: 0 }, sep: rig.sep, D: rig.D, circles: [sofa], solids: [sofa], bound, camBound });
    expect(east.hero.x).toBeGreaterThan(friend.x - 0.01); expect(west.hero.x).toBeLessThan(friend.x + 0.01);
    expect(east.cam.z).not.toBeCloseTo(west.cam.z, 1); // a different side of the pair: the camera swaps with it, the hero is still on the screen's right
  });
  it('never in the sofa: the hero, the camera and the view line are clear all round the plaza', () => {
    for (let a = 0; a < 360; a += 20) {
      const friend = { x: Math.sin((a * Math.PI) / 180) * 6.5, z: Math.cos((a * Math.PI) / 180) * 6.5 };
      const p = pickTwoShot({ friend, hero: { x: 0, z: 1 }, sep: rig.sep, D: rig.D, circles: [sofa], solids: [sofa], bound, camBound });
      expect(p.ok, `a=${a}`).toBe(true);
      expect(d(p.hero, sofa)).toBeGreaterThanOrEqual(sofa.r + SHOT.heroClear - 1e-9);
      expect(d(p.cam, sofa)).toBeGreaterThanOrEqual(sofa.r + SHOT.camClear - 1e-9);
      for (let t = 0; t <= 1; t += 0.125) expect(d({ x: p.cam.x + (p.mid.x - p.cam.x) * t, z: p.cam.z + (p.mid.z - p.cam.z) * t }, sofa)).toBeGreaterThanOrEqual(sofa.r + 0.1 - 1e-9);
    }
  });
  it('another friend beside the first: the hero does not stand in it', () => {
    const other: Circle = { x: 7, z: 7.2, r: 0.8 };
    const p = pickTwoShot({ friend: { x: 7, z: 6 }, hero: { x: 7, z: 12 }, sep: rig.sep, D: rig.D, circles: [sofa, other], solids: [sofa], bound, camBound });
    expect(p.ok).toBe(true); expect(d(p.hero, other)).toBeGreaterThanOrEqual(0.8 + SHOT.heroClear - 1e-9);
  });
  it('a friend at the plaza edge: the hero stays inside the plaza', () => {
    const p = pickTwoShot({ friend: { x: 0, z: 13.6 }, hero: { x: 0, z: 9 }, sep: rig.sep, D: rig.D, circles: [sofa], solids: [sofa], bound, camBound });
    expect(d(p.hero, bound.centre)).toBeLessThanOrEqual(14 + 1e-9);
  });
});

describe('facing', () => {
  it('both figures face each other, turned a little toward the camera', () => {
    const friend = { x: 5, z: 5 };
    const p = pickTwoShot({ friend, hero: { x: 9, z: 9 }, sep: rig.sep, D: rig.D, circles: [], solids: [], bound, camBound });
    const toHero = yawOf({ x: p.hero.x - friend.x, z: p.hero.z - friend.z }), toFriend = yawOf({ x: friend.x - p.hero.x, z: friend.z - p.hero.z });
    expect(Math.abs(angDiff(p.yawFriend, toHero))).toBeCloseTo((SHOT.turnDeg * Math.PI) / 180, 6);
    expect(Math.abs(angDiff(p.yawHero, toFriend))).toBeCloseTo((SHOT.turnDeg * Math.PI) / 180, 6);
    // both look nearer the camera than an exact profile would
    const camF = yawOf({ x: p.cam.x - friend.x, z: p.cam.z - friend.z }), camH = yawOf({ x: p.cam.x - p.hero.x, z: p.cam.z - p.hero.z });
    expect(Math.abs(angDiff(p.yawFriend, camF))).toBeLessThan(Math.abs(angDiff(toHero, camF)));
    expect(Math.abs(angDiff(p.yawHero, camH))).toBeLessThan(Math.abs(angDiff(toFriend, camH)));
    expect(turnedFacing({ x: 0, z: 0 }, { x: 1, z: 0 }, { x: 0, z: 5 }, 0.3)).toBeLessThan(Math.PI / 2); // toward +z camera: from +x (pi/2) turns toward 0
  });
});

describe('who scales away', () => {
  const frame = { fovV: SHOT.fovV, aspect: 390 / 844 };
  const from = { x: 20, z: 20 };
  const p = pickTwoShot({ friend: { x: 5, z: 5 }, hero: { x: 9, z: 9 }, sep: rig.sep, D: rig.D, circles: [], solids: [], bound, camBound });
  const base = { from, to: p.cam, detour: { x: 0, z: 0 }, mid: p.mid, fwd: p.fwd, D: rig.D, frame };
  it('a figure between the camera and the pair goes; one far behind the pair stays', () => {
    const near = { id: 'a', x: p.cam.x + p.fwd.x * rig.D * 0.5, z: p.cam.z + p.fwd.z * rig.D * 0.5 };
    const far = { id: 'b', x: p.mid.x + p.fwd.x * 6, z: p.mid.z + p.fwd.z * 6 };
    const r = twoShotHide({ ...base, figs: [near, far] });
    expect(r.a).not.toBeNull(); expect(r.b).toBeNull();
  });
  it('one on the camera\'s way goes before the camera gets there', () => {
    const r = twoShotHide({ ...base, figs: [{ id: 'w', x: (from.x + p.cam.x) / 2, z: (from.z + p.cam.z) / 2 }] });
    expect(r.w).not.toBeNull(); expect(r.w!).toBeLessThan(0.7);
  });
  it('one well to the side, outside the view and the way, stays', () => {
    const side = { id: 's', x: p.mid.x + p.right.x * 25, z: p.mid.z + p.right.z * 25 };
    expect(twoShotHide({ ...base, figs: [side] }).s).toBeNull();
  });
});

describe('wide stages: the hero stops where the duo slots are (never clamped to the least separation)', () => {
  for (const [w, h] of SIZES.filter(([w0]) => w0 >= 760)) it(`${w}x${h}`, () => {
    const geo = stageGeo(w, h);
    const rig = twoShotRig({ geo, art: ART, bodyH: BODY, eyeH: EYE });
    expect(rig.sep).toBeGreaterThan(SHOT.minSep + 1e-9); // the separation comes from the slot gap, so the 3D pair matches the flat pair exactly
  });
});
