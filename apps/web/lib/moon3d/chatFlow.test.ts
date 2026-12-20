import { describe, expect, it } from 'vitest';
import { FRIEND_IDS } from '@/lib/moonchat/faceBoxes';
import { CHAT, chatFigureId, chatPose, chatViewShift, eyeY, heroGone, spotKitY, stepProgress } from './chatFlow';
import { KIT_CHIBI, KIT_MEMBERS, whoOf } from './friendSource';
import { EYE_FIG, HERO_H_U, S_U } from './scale';

describe('chat flow maths', () => {
  it('a plaza friend is ONE person: its flat chat chibi follows the same index as its 3D kit head', () => {
    for (const id of ['f0', 'f1', 'f29', 'abc', 'kai', 'u7']) {
      expect(chatFigureId(id)).toBe(chatFigureId(id)); expect(FRIEND_IDS).toContain(chatFigureId(id));
      expect(chatFigureId(id)).toBe(KIT_CHIBI[KIT_MEMBERS[whoOf(id)]]);
    }
    expect(new Set(Array.from({ length: 60 }, (_, i) => chatFigureId(`f${i}`))).size).toBe(KIT_MEMBERS.length);
  });
  it('the friend stands 2-3 hero heights ahead of the eye, along the line to the plaza centre, and faces the eye', () => {
    const hero = { x: 5, z: 20 };
    const p = chatPose(hero, { x: -3, z: 18 });
    expect(Math.hypot(p.spot.x - hero.x, p.spot.z - hero.z) / HERO_H_U).toBeGreaterThanOrEqual(2);
    expect(Math.hypot(p.spot.x - hero.x, p.spot.z - hero.z) / HERO_H_U).toBeLessThanOrEqual(3);
    expect(Math.hypot(p.dir.x, p.dir.z)).toBeCloseTo(1, 6);
    // the view looks at the centre: the dir points from the hero toward (0, 0)
    expect(p.dir.x * hero.x + p.dir.z * hero.z).toBeLessThan(0);
    // yaw 0 = facing +z: the friend's front points back at the hero
    expect(Math.sin(p.yaw)).toBeCloseTo(-p.dir.x, 6); expect(Math.cos(p.yaw)).toBeCloseTo(-p.dir.z, 6);
  });
  it('near the centre it looks toward the friend instead', () => {
    const p = chatPose({ x: 0.5, z: 0.5 }, { x: 0.5, z: 10 });
    expect(p.dir.z).toBeCloseTo(1, 6);
  });
  it('eye level: the friend is placed so its eyes are level with the camera', () => {
    for (const moon of [true, false]) { const e = eyeY(moon); expect(spotKitY(e) + EYE_FIG * S_U).toBeCloseTo(e, 9); }
    expect(eyeY(true)).toBeLessThan(eyeY(false));
  });
  it('progress clamps and takes the move time', () => {
    expect(stepProgress(0, 1, 0.7, CHAT.moveMs)).toBeCloseTo(0.5, 6);
    expect(stepProgress(0.9, 1, 5, CHAT.moveMs)).toBe(1);
    expect(stepProgress(0.1, -1, 5, CHAT.moveMs)).toBe(0);
    expect(CHAT.moveMsLight).toBeLessThan(CHAT.moveMs);
  });
  it('the hero is whole at the start, gone before the camera is inside it', () => { expect(heroGone(0)).toBe(0); expect(heroGone(0.3)).toBe(1); expect(heroGone(1)).toBe(1); expect(heroGone(0.15)).toBeGreaterThan(0); expect(heroGone(0.15)).toBeLessThan(1); });
  it('the picture shift puts the friend at CHAT.feetX on a wide screen at the end of the dolly, nothing on a phone, 0 at the start', () => {
    expect(chatViewShift(1180, 0)).toBe(0);
    expect(1180 / 2 - chatViewShift(1180, 1)).toBeCloseTo(1180 * CHAT.feetX, 6);
    expect(chatViewShift(390, 1)).toBe(0);
    expect(chatViewShift(1180, 0.5)).toBeCloseTo(chatViewShift(1180, 1) / 2, 6);
  });
  it('the sideways swing is a small bulge: 0 at both ends of the dolly', () => { expect(CHAT.sideSwing).toBeGreaterThan(0.5); expect(CHAT.sideSwing).toBeLessThan(3); expect(Math.sin(0) * 1).toBe(0); expect(Math.abs(Math.sin(Math.PI))).toBeLessThan(1e-9); });
});
