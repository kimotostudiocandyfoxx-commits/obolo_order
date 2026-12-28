import { describe, expect, it } from 'vitest';
import { camAt, selfYawAt, stageBox, stagePlan, turnK, uiMetrics, TURN_S } from './layout';

const box = (w: number, h: number) => stageBox({ w, h, safeTop: 47, safeBottom: 34 });
describe('chatstage layout', () => {
  it('gives the conversation the upper ~54 % and the bottom UI fits under the heads', () => {
    for (const [w, h] of [[390, 844], [360, 780], [430, 932], [820, 1180]]) {
      const b = box(w, h); expect(b.convBottom / h).toBeGreaterThan(0.49); expect(b.convBottom / h).toBeLessThan(0.58); expect(b.convH).toBeGreaterThan(150); expect(b.height).toBe(h - b.top);
      expect(h - b.ui.h).toBeGreaterThan(b.convBottom + 60); // room for the heads between the conversation and the bottom UI
    }
  });
  it('bottom UI buttons are at least 44 px and the five-button row fits the width', () => {
    for (const w of [320, 360, 390, 430, 820]) { const u = uiMetrics(w, 800, 34); expect(u.btn).toBeGreaterThanOrEqual(44); expect(u.mic).toBeGreaterThanOrEqual(80); expect(u.mic + 4 * u.btn + 4 * u.gap + 16).toBeLessThanOrEqual(Math.max(w, 336)); }
  });
  it('puts the partner on the left and you on the right, facing each other', () => {
    for (const n of [1, 2, 3, 4]) { const p = stagePlan(box(390, 844), n); for (const q of p.partners) expect(q.x).toBeLessThan(p.self.x); expect(p.self.z).toBeGreaterThan(p.partners[0].z); expect(p.partners[n - 1].yaw).toBeGreaterThan(0); expect(Math.sin(p.self.yaw)).toBeLessThan(0); expect(Math.cos(p.self.yaw)).toBeLessThan(0.2); }
  });
  it('the turn camera ends on the partner side, in front of you, and the orbit is smooth', () => {
    const p = stagePlan(box(390, 844), 1); expect(p.turn.pos[0]).toBeLessThan(p.self.x); expect(p.turn.pos[2]).toBeLessThan(p.cam.pos[2]);
    expect(camAt(p, 0)).toEqual(p.cam); expect(camAt(p, 1)).toEqual(p.turn);
    let prev = camAt(p, 0).pos; for (let k = 0.05; k <= 1.0001; k += 0.05) { const c = camAt(p, k).pos; expect(Math.hypot(c[0] - prev[0], c[2] - prev[2])).toBeLessThan(1.2); prev = c; }
  });
  it('your avatar turns from the back view to face the turned camera', () => {
    const p = stagePlan(box(390, 844), 1); expect(selfYawAt(p, 0)).toBeCloseTo(p.self.yaw, 6); expect(selfYawAt(p, 1)).toBeCloseTo(p.turnYaw, 6);
    const dir = [p.turn.pos[0] - p.self.x, p.turn.pos[2] - p.self.z]; const face = [Math.sin(p.turnYaw), Math.cos(p.turnYaw)]; const cos = (dir[0] * face[0] + dir[1] * face[1]) / Math.hypot(dir[0], dir[1]); expect(cos).toBeGreaterThan(0.9); // the camera sees its front
  });
  it('turn easing: 0 -> 1 within TURN_S, instant when reduced', () => {
    expect(turnK(0, 1, 0)).toBe(0); expect(turnK(0, 1, TURN_S)).toBe(1); expect(turnK(0, 1, TURN_S / 2)).toBeCloseTo(0.5, 5); expect(turnK(1, 0, 0.1, true)).toBe(0); expect(TURN_S).toBeLessThanOrEqual(0.8);
  });
});
