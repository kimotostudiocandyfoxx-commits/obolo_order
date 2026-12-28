import { describe, expect, it } from 'vitest';
import { COMP, FOV, HEAD_Y, camAt, selfYawAt, stageBox, stagePlan, turnK, uiMetrics, TURN_S, type Cam } from './layout';

const box = (w: number, h: number) => stageBox({ w, h, safeTop: 47, safeBottom: 34 });
describe('chatstage layout', () => {
  it('gives the conversation the upper ~54 % and the bottom UI fits under the heads', () => {
    for (const [w, h] of [[390, 844], [360, 780], [430, 932], [820, 1180]]) {
      const b = box(w, h); expect(b.convBottom / h).toBeGreaterThan(0.32); expect(b.convBottom / h).toBeLessThan(0.45); expect(b.convH).toBeGreaterThan(150); expect(b.height).toBe(h - b.top);
      expect(h - b.ui.h).toBeGreaterThan(b.convBottom + 120); // room for the heads between the conversation and the bottom UI
    }
  });
  it('bottom UI buttons are at least 44 px and the five-button row fits the width', () => {
    for (const w of [320, 360, 390, 430, 820]) { const u = uiMetrics(w, 800, 34); expect(u.btn).toBeGreaterThanOrEqual(44); expect(u.mic).toBeGreaterThanOrEqual(80); expect(u.mic + 4 * u.btn + 4 * u.gap + 16).toBeLessThanOrEqual(Math.max(w, 336)); }
  });
  it('puts the partner on the left and you on the right, facing each other', () => {
    for (const n of [1, 2, 3, 4]) { const p = stagePlan(box(390, 844), n); for (const q of p.partners) expect(q.x).toBeLessThan(p.self.x); expect(p.self.z).toBeGreaterThan(p.partners[0].z); expect(p.partners[n - 1].yaw).toBeGreaterThan(0); expect(p.partners[n - 1].yaw).toBeLessThanOrEqual(0.35); expect(Math.sin(p.self.yaw)).toBeLessThan(0); expect(Math.cos(p.self.yaw)).toBeLessThan(0.2); }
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

  // --- revision 3: the three compositions, checked in screen pixels ---
  const proj = (c: Cam, b: ReturnType<typeof box>, x: number, y: number, z: number) => { // canvas px of a world point
    const f = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]]; const fl = Math.hypot(...f); const fw = f.map((v) => v / fl);
    const right = [-fw[2], 0, fw[0]]; const rl = Math.hypot(right[0], right[2]); const r = [right[0] / rl, 0, right[2] / rl]; const up = [r[1] * fw[2] - r[2] * fw[1], r[2] * fw[0] - r[0] * fw[2], r[0] * fw[1] - r[1] * fw[0]];
    const v = [x - c.pos[0], y - c.pos[1], z - c.pos[2]]; const dz = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2]; const dx = v[0] * r[0] + v[1] * r[1] + v[2] * r[2]; const dy = v[0] * up[0] + v[1] * up[1] + v[2] * up[2];
    const t = Math.tan((FOV * Math.PI) / 360); return { x: (0.5 + dx / (2 * dz * t * (b.width / b.height))) * b.width, y: (0.5 - dy / (2 * dz * t)) * b.height, dz };
  };
  const sizes: [number, number][] = [[390, 844], [360, 780], [430, 932], [820, 1180]];
  it('LISTENING: the partner is large, left, between the conversation and the sticker row; you are small and cropped at the right edge', () => {
    for (const [w, h] of sizes) {
      const b = box(w, h); const p = stagePlan(b, 1); const pt = p.partners[0]; const head = proj(p.cam, b, pt.x, HEAD_Y, pt.z); const feet = proj(p.cam, b, pt.x, 0, pt.z);
      expect(head.y + b.top).toBeGreaterThanOrEqual(b.convBottom + 6); // bubbles never cover the face
      expect(feet.y + b.top).toBeLessThanOrEqual(h - b.ui.h + 2); // the feet stand above the sticker row
      expect(feet.y - head.y).toBeGreaterThan(Math.min(0.3 * h, 440) - 40); // large
      expect(head.x).toBeLessThan(w * 0.45); expect(head.x).toBeGreaterThan(w * 0.15);
      const sh = proj(p.cam, b, p.self.x, p.self.y + HEAD_Y * p.self.scale, p.self.z); const sf = proj(p.cam, b, p.self.x, p.self.y, p.self.z);
      expect(sh.x).toBeGreaterThan(w * 0.88); expect(sf.y - sh.y).toBeLessThan((feet.y - head.y) * 0.9); expect(sh.y).toBeGreaterThan(head.y); // small, lower, at the right edge
    }
  });
  it('SPEAKING dollies in (your figure larger than the partner at rest), SINGING is wider than SPEAKING, the face stays below the conversation', () => {
    for (const [w, h] of sizes) {
      const b = box(w, h); const p = stagePlan(b, 1); const sz = (c: Cam) => { const a = proj(c, b, p.self.x, p.self.y + HEAD_Y * p.self.scale, p.self.z); const z = proj(c, b, p.self.x, p.self.y, p.self.z); return { h: z.y - a.y, top: a.y, cx: a.x }; };
      const rest = proj(p.cam, b, p.partners[0].x, HEAD_Y, p.partners[0].z), restF = proj(p.cam, b, p.partners[0].x, 0, p.partners[0].z);
      const sp = sz(p.turn), si = sz(p.sing);
      expect(sp.h).toBeGreaterThan((restF.y - rest.y) * 1.15); expect(si.h).toBeLessThan(sp.h); expect(si.h).toBeGreaterThan(0.3 * b.height);
      expect(sp.top + b.top).toBeGreaterThanOrEqual(b.convBottom); expect(si.top + b.top).toBeGreaterThanOrEqual(b.convBottom);
      expect(sp.cx).toBeGreaterThan(w * 0.25); expect(sp.cx).toBeLessThan(w * 0.75);
      expect(camAt(p, 2)).toEqual(p.sing); expect(camAt(p, 1)).toEqual(p.turn);
    }
  });
  it('the partner is nearly frontal (<= ~20 deg) in every group size; groups stay left of you', () => {
    for (const n of [1, 2, 3, 4]) { const p = stagePlan(box(390, 844), n); for (const q of p.partners) { expect(q.yaw).toBeLessThanOrEqual(0.35); expect(q.yaw).toBeGreaterThan(0.15); expect(q.x).toBeLessThan(p.self.x); } }
    expect(COMP.partnerYaw * 57.3).toBeLessThan(20);
  });
  it('the camera path rest -> speaking -> singing is continuous', () => {
    const p = stagePlan(box(390, 844), 1); let prev = camAt(p, 0).pos; for (let k = 0.05; k <= 2.0001; k += 0.05) { const c = camAt(p, k).pos; expect(Math.hypot(c[0] - prev[0], c[1] - prev[1], c[2] - prev[2])).toBeLessThan(1.3); prev = c; }
  });
});
