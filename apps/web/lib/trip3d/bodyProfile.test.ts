import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FIG_BODY, MOON_BODY } from './moonWalk';

/** a vertex cloud over the figure body's box: a grid of x (-0.17..0.17) and y (0..0.49) */
const grid = () => {
  const p: number[] = [];
  for (let xi = -17; xi <= 17; xi += 2) for (let yi = 0; yi <= 49; yi += 2) p.push(xi / 100, yi / 100, 0.05);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3));
  return g;
};

describe('BodyProfile rig weights (FIG_BODY: legs, arms; the vertex-shader pose has no skeleton)', () => {
  const g = grid(), w = FIG_BODY.rig(g), P = g.attributes.position as THREE.BufferAttribute;
  const at = (x: number, y: number) => { let b = 0, bd = 1e9; for (let i = 0; i < P.count; i++) { const d = Math.hypot(P.getX(i) - x, P.getY(i) - y); if (d < bd) { bd = d; b = i; } } return [w[b * 4], w[b * 4 + 1], w[b * 4 + 2], w[b * 4 + 3]]; };
  it('four weights per vertex, all in 0..1, legs and arms never both full', () => {
    expect(w.length).toBe(P.count * 4);
    for (let i = 0; i < w.length; i += 4) { for (let k = 0; k < 4; k++) { expect(w[i + k]).toBeGreaterThanOrEqual(0); expect(w[i + k]).toBeLessThanOrEqual(1); } expect(Math.max(w[i], w[i + 1]) * Math.max(w[i + 2], w[i + 3])).toBeLessThan(0.01); }
  });
  it('boots are legs (one side each), the head-height torso moves with nothing', () => {
    const l = at(0.05, 0.04), r = at(-0.05, 0.04);
    expect(l[0] + l[1]).toBeGreaterThan(0.99); expect(l[0]).toBeGreaterThan(0.9); expect(r[1]).toBeGreaterThan(0.9);
    const torso = at(0, 0.4); expect(torso.every((v) => v < 0.01)).toBe(true);
  });
  it('the sleeves and hands (outside |x| 0.125, between y 0.29 and 0.42) are arms, left and right apart', () => {
    const l = at(0.15, 0.35), r = at(-0.15, 0.35);
    expect(l[2]).toBeGreaterThan(0.9); expect(l[3]).toBeLessThan(0.01); expect(r[3]).toBeGreaterThan(0.9); expect(r[2]).toBeLessThan(0.01);
    expect(at(0.15, 0.04).slice(2).every((v) => v < 0.01)).toBe(true); // arms end above the hem
  });
  it('the figure body hangs its arms already (no armDown), has a mask atlas and no neck patch; the Moon body has none of these', () => {
    expect(FIG_BODY.armDown).toBe(0); expect(FIG_BODY.maskUrl).toContain('body-fig.mask'); expect(FIG_BODY.neckPatch).toBe(false);
    expect(MOON_BODY.maskUrl).toBeFalsy();
  });
});
