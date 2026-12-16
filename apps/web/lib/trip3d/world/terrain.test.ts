import { describe, expect, it } from 'vitest';
import { terrainAt, terrainGLSL, type TerrainCfg } from './terrain';
import { offsetDir } from './sphereCells';
import type { V3 } from './sphere';

const C: TerrainCfg = {
  R: 170,
  home: [0, 0, 1],
  riverAng: Math.PI / 2,
  riverW: 22,
  lake: { r: 70, island: 26 },
  mount: { az: 0, a0: 0.9, a1: 1.4, spread: 1.1, h: 85 },
  canyon: { az: Math.PI, ang: 1.1, w: 26, depth: 30, span: 0.9 },
};
const at = (az: number, ang: number) => terrainAt(C, offsetDir(C.home, az, ang * C.R, C.R) as V3);

describe('terrain landmarks', () => {
  it('is flat and dry round My Tree (the plaza)', () => {
    for (let a = 0; a < 6.3; a += 0.7) {
      const t = at(a, 0.45);
      expect(t.h).toBeCloseTo(0, 6);
      expect(t.water).toBe(0);
    }
  });
  it('has a river all the way round at a quarter lap, with water in the middle and dry on both banks', () => {
    for (let a = 0; a < 6.3; a += 0.45) {
      let wet = 0;
      for (let ang = 1.3; ang < 1.85; ang += 0.005) if (at(a, ang).river > 0.5) wet++;
      expect(wet).toBeGreaterThan(8);
    }
    expect(at(0.3, 1.2).river).toBe(0);
    expect(at(0.3, 2.0).river).toBe(0);
  });
  it('has one lake at the antipode with an island in the middle', () => {
    const antipode = [0, 0, -1] as V3;
    expect(terrainAt(C, antipode).lake).toBe(0); // the island
    expect(terrainAt(C, offsetDir(antipode, 1, 45, C.R) as V3).lake).toBeGreaterThan(0.9);
    expect(terrainAt(C, offsetDir(antipode, 1, 120, C.R) as V3).lake).toBe(0);
  });
  it('has mountains on one side and a canyon on the other', () => {
    let hi = 0;
    for (let ang = 0.9; ang < 1.4; ang += 0.02) for (let a = -0.6; a < 0.6; a += 0.1) hi = Math.max(hi, at(a, ang).h);
    expect(hi).toBeGreaterThan(40);
    let lo = 0;
    for (let ang = 1.0; ang < 1.2; ang += 0.01) lo = Math.min(lo, at(Math.PI, ang).h);
    expect(lo).toBeLessThan(-20);
    // the other directions stay low
    expect(at(Math.PI, 1.15 + 0.5).h).toBeLessThan(15);
  });
  it('emits a GLSL mirror with the same numbers', () => {
    const g = terrainGLSL(C);
    expect(g).toContain('vec4 terrainMasks');
    expect(g).toContain('const float T_R = 170.000000');
  });
});
