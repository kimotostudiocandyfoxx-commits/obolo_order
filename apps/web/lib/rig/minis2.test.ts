import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { blinkOn, frame2, MINI_PLANETS, type ChibiSpec, type MiniDef2 } from './minis2';

const PUB = join(__dirname, '../../public/rig/minis2');

describe('planet minis round 2', () => {
  it('every planet has a def whose parts fit its atlas and whose bones exist', () => {
    for (const p of MINI_PLANETS) {
      const d = JSON.parse(readFileSync(join(PUB, p, 'def.json'), 'utf8')) as MiniDef2;
      const bones = new Set(d.bones.map((b) => b.id));
      expect(d.parts.length).toBeGreaterThan(0);
      for (const part of d.parts) {
        expect(bones.has(part.bone), `${p}/${part.id} bone`).toBe(true);
        expect(part.uv[0] + part.uv[2]).toBeLessThanOrEqual(d.aw);
        expect(part.uv[1] + part.uv[3]).toBeLessThanOrEqual(d.ah);
      }
      expect(bones.has(d.face.bone)).toBe(true);
      expect(bones.has(d.ears.bone)).toBe(true);
      expect(d.height).toBeGreaterThan(0);
    }
  });
  it('every member face has a chibi spec in range', () => {
    const specs = JSON.parse(readFileSync(join(PUB, 'members.json'), 'utf8')) as Record<string, ChibiSpec>;
    expect(Object.keys(specs).length).toBeGreaterThanOrEqual(8);
    for (const s of Object.values(specs)) {
      expect(s.eyeSize).toBeGreaterThanOrEqual(0.8);
      expect(s.eyeSize).toBeLessThanOrEqual(1.25);
      expect(s.skin.every((v) => v >= 0 && v <= 255)).toBe(true);
    }
  });
  it('a crowd never moves in step, and a tap makes a happy face and a hop', () => {
    const a = frame2('butterfly', 2, 1, -1);
    const b = frame2('butterfly', 2, 4, -1);
    expect(a.lift).not.toBeCloseTo(b.lift, 3);
    const tapped = frame2('stand', 5, 3, 0.3);
    expect(tapped.face).toBe('happy');
    expect(tapped.lift).toBeGreaterThan(frame2('stand', 5, 3, -1).lift);
  });
  it('blinks are short and rare', () => {
    let closed = 0;
    for (let t = 0; t < 20; t += 0.01) if (blinkOn(t, 5)) closed++;
    expect(closed / 2000).toBeLessThan(0.08);
    expect(closed).toBeGreaterThan(0);
  });
});
