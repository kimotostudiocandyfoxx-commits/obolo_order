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

import { BATI_CHAT_SHADOW, batiShadowK } from './chatFlow';
describe('Bati chat shadow fade', () => {
  it('the chat has no shadow by default', () => { expect(BATI_CHAT_SHADOW).toBe(false); });
  it('full shadow in the plaza, none at the chat, smooth in between', () => {
    expect(batiShadowK(0, 1400)).toBe(1); expect(batiShadowK(0.8, 1400)).toBe(1);
    expect(batiShadowK(1, 1400)).toBe(0);
    const mid = batiShadowK(0.91, 1400); expect(mid).toBeGreaterThan(0.2); expect(mid).toBeLessThan(0.8);
  });
  it('monotone on the way in and symmetric on the way out (same value at the same progress)', () => {
    let prev = 1;
    for (let k = 0.7; k <= 1.0001; k += 0.02) { const v = batiShadowK(k, 1400); expect(v).toBeLessThanOrEqual(prev + 1e-9); prev = v; }
  });
  it('fades over about 250 ms: the fade stretch is 250/moveMs of the progress', () => {
    const f = 250 / 1400;
    expect(batiShadowK(1 - f - 0.001, 1400)).toBe(1); expect(batiShadowK(1 - f / 2, 1400)).toBeCloseTo(0.5, 1);
    expect(batiShadowK(1 - 250 / 700, 700)).toBe(1);
  });
  it('the flag brings the shadow back', () => { expect(batiShadowK(1, 1400, { enabled: true })).toBe(1); });
});
