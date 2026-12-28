import { describe, expect, it } from 'vitest';
import { EMOTES, REST3, add3, emote3, idle3, nod3, talk3, tilt3 } from './motion3d';

const bounded = (p: ReturnType<typeof idle3>) => { expect(Math.abs(p.x)).toBeLessThan(0.05); expect(Math.abs(p.y)).toBeLessThan(0.08); expect(Math.abs(p.rot)).toBeLessThan(0.2); expect(Math.abs(p.pitch)).toBeLessThan(0.3); expect(Math.abs(p.yaw)).toBeLessThan(0.3); expect(p.sx).toBeGreaterThan(0.9); expect(p.sy).toBeLessThan(1.1); };
describe('3D chat motion', () => {
  it('idle, talk, nod, tilt stay small and finite', () => {
    for (let t = 0; t < 12; t += 0.05) { bounded(idle3(t)); bounded(talk3(t, 1)); bounded(nod3(t % 1, 2)); bounded(tilt3(t % 3)); }
  });
  it('every emote is bounded, starts and ends at rest, and uses the mouth where the design says', () => {
    for (const e of EMOTES) { for (let t = -0.2; t < 3; t += 0.02) bounded(emote3(e, t).pose); const end = emote3(e, 5); expect(end.pose).toEqual(REST3); expect(end.mouth).toBeNull(); }
    expect(emote3('happy', 0.3).mouth).toBe('smile'); expect(emote3('surprised', 0.2).mouth).toBe('wide'); expect(emote3('thinking', 0.8).mouth).toBe('small'); expect(emote3('nod', 0.2).mouth).toBeNull();
  });
  it('talk sway scales with the voice level and is zero-ish when silent', () => {
    const quiet = Math.abs(talk3(1.234, 0).pitch), loud = Math.abs(talk3(1.234, 1).pitch); expect(quiet).toBe(0); expect(loud).toBeGreaterThan(0);
  });
  it('add3 composes like the 2D addPose (offsets add, scales multiply)', () => {
    const p = add3({ ...REST3, y: 0.01, sx: 1.1 }, { ...REST3, y: 0.02, sx: 1.1, pitch: 0.1 }); expect(p.y).toBeCloseTo(0.03); expect(p.sx).toBeCloseTo(1.21); expect(p.pitch).toBeCloseTo(0.1);
  });
});
