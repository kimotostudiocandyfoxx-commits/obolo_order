import { describe, expect, it } from 'vitest';
import { frameAt, blinkAt } from './anim';
import { apply, buildMesh, deform, segDist, solve, type RigBone, type RigPart } from './rig';

const bones: RigBone[] = [
  { id: 'root', x: 100, y: 300 },
  { id: 'arm_r', parent: 'root', x: 60, y: 100, tx: 60, ty: 160 },
  { id: 'fore_r', parent: 'arm_r', x: 60, y: 160, tx: 60, ty: 220 },
];
const sleeve: RigPart = { id: 'sleeve', src: 's.webp', x: 40, y: 100, w: 40, h: 120, z: 1, grid: [2, 6], bones: ['arm_r', 'fore_r'] };

describe('painted rig', () => {
  it('rotates a child about its own joint, carried by its parent', () => {
    const w = solve(bones, { arm_r: { rot: Math.PI / 2 } });
    // the elbow (60,160) swings about the shoulder (60,100) a quarter turn: to (0,100)
    const e = apply(w.get('fore_r')!, 60, 160);
    expect(e[0]).toBeCloseTo(0, 5);
    expect(e[1]).toBeCloseTo(100, 5);
    // the shoulder itself stays
    const s = apply(w.get('arm_r')!, 60, 100);
    expect(s[0]).toBeCloseTo(60, 5);
  });

  it('weights a mesh smoothly between two bones and leaves it in place at rest', () => {
    const m = buildMesh(sleeve, bones);
    expect(m.rest.length).toBe((2 + 1) * (6 + 1) * 2);
    for (let i = 0; i < m.bw.length; i += 2) expect(m.bw[i] + m.bw[i + 1]).toBeCloseTo(1, 5);
    const out = deform(m, solve(bones, {}), { t: 0 }, new Float32Array(m.rest.length));
    for (let i = 0; i < out.length; i++) expect(out[i]).toBeCloseTo(m.rest[i], 4);
  });

  it('bends the lower sleeve more than the top when the forearm turns', () => {
    const m = buildMesh(sleeve, bones);
    const out = deform(m, solve(bones, { fore_r: { rot: 0.8 } }), { t: 0 }, new Float32Array(m.rest.length));
    const moved = (i: number) => Math.hypot(out[i * 2] - m.rest[i * 2], out[i * 2 + 1] - m.rest[i * 2 + 1]);
    expect(moved(m.rest.length / 2 - 1)).toBeGreaterThan(moved(0) + 10);
  });

  it('measures a point against a segment', () => {
    expect(segDist([5, 5], [0, 0], [10, 0])).toBeCloseTo(5);
    expect(segDist([-3, 4], [0, 0], [10, 0])).toBeCloseTo(5);
  });

  it('keeps the motions subtle: idle never turns the head more than a few degrees', () => {
    for (let t = 0; t < 20; t += 0.37) {
      const f = frameAt('idle', t, { seed: 2 });
      expect(Math.abs(f.pose.head?.rot ?? 0)).toBeLessThan(0.05);
      expect(f.blink).toBeGreaterThanOrEqual(0);
      expect(f.blink).toBeLessThanOrEqual(1);
    }
    // a blink happens within every 5 s
    let seen = false;
    for (let t = 0; t < 5; t += 0.02) if (blinkAt(t, 3) > 0.9) seen = true;
    expect(seen).toBe(true);
  });
});
