import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { reshapeJelly, JELLY_ARMS } from './jellyArms';

const makeJelly = () => {
  const root = new THREE.Group(); const carrier = new THREE.Group(); root.add(carrier);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.3, 32, 24), new THREE.MeshBasicMaterial()); bell.position.y = 0.3; carrier.add(bell);
  const tent = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.01, 0.12, 6), new THREE.MeshBasicMaterial()); tent.position.set(0.1, -0.04, 0); carrier.add(tent);
  root.updateMatrixWorld(true); return { root, carrier, bell, tent };
};
describe('jelly arms (Mercury)', () => {
  it('drops the tentacle triangles, closes the underside, adds two arms under the carrier', () => {
    const { root, carrier, bell, tent } = makeJelly(); const before = (bell.geometry.index?.count ?? 0) / 3;
    const j = reshapeJelly(root)!; expect(j).toBeTruthy();
    expect((tent.geometry.index?.count ?? 0)).toBe(0); // all tentacle triangles are below the cut
    expect(bell.geometry.index!.count / 3).toBeLessThan(before); expect(bell.geometry.index!.count / 3).toBeGreaterThan(before * 0.5);
    expect(j.cap.parent).toBe(carrier); expect(j.arms.parent).toBe(carrier); expect(j.arms.name).toBe('batiArms');
    const nv = 2 * 17 * 8 + 6 * 9 * 6; expect(j.arms.geometry.attributes.position.count).toBe(nv); expect(j.arms.geometry.index!.count / 3).toBe(2 * 16 * 8 * 2 + 6 * 8 * 6 * 2); // 2 long + 6 short = 8 limbs, 1.1 k triangles
    expect(root.userData.jellyBox).toBeTruthy();
  });
  it('the arms are mirror images at the sides of the face and sway when updated', () => {
    const { root } = makeJelly(); const j = reshapeJelly(root)!; const p = j.arms.geometry.attributes.position; const half = 17 * 8; /* the first long arm (left) = vertices 0..half, the second (right) = half..2 half */
    const mean = (a: number, b: number, k: number) => { let s = 0; for (let i = a; i < b; i++) s += p.getComponent(i, k); return s / (b - a); };
    expect(mean(0, half, 0)).toBeGreaterThan(0.1); expect(mean(half, 2 * half, 0)).toBeLessThan(-0.1); // left / right of the centre
    const tip0 = p.getComponent(half - 1, 0); j.update(0.7); expect(p.getComponent(half - 1, 0)).not.toBeCloseTo(tip0, 4);
    // six short arms: they stay clear of the two long ones at the start (their bases are inside the long arms' x)
    let minX = 9; for (let i = 2 * half; i < 2 * half + 9 * 6; i++) minX = Math.min(minX, Math.abs(p.getComponent(i, 0))); expect(minX).toBeLessThan(0.4 * 0.6 + 0.2);
    expect(JELLY_ARMS.len).toBeGreaterThan(0.5); // long arms
  });
  it('the sway loops seamlessly over the 4 s flight loop and stays still-free of jitter (small steps)', () => {
    const { root } = makeJelly(); const j = reshapeJelly(root)!; const p = j.arms.geometry.attributes.position; const a = Float32Array.from(p.array as Float32Array);
    let maxStep = 0; let prev = Float32Array.from(a); for (let i = 0; i < 80; i++) { j.update(0.05); let d = 0; for (let k = 0; k < p.count * 3; k++) d = Math.max(d, Math.abs((p.array as Float32Array)[k] - prev[k])); maxStep = Math.max(maxStep, d); prev = Float32Array.from(p.array as Float32Array); }
    for (let k = 0; k < p.count * 3; k++) expect((p.array as Float32Array)[k]).toBeCloseTo(a[k], 4); // t = 4 s = t = 0
    expect(maxStep).toBeLessThan(0.02); // no jitter: the largest vertex move per 50 ms step
  });
  it('reacts to the mount moving: more sway and a trailing lag', () => {
    const { root } = makeJelly(); const j = reshapeJelly(root)!; root.position.set(0, 0, 0); for (let i = 0; i < 20; i++) { root.position.x += 0.03; root.updateMatrixWorld(true); j.update(0.05); }
    const s = j.stats(); expect(s.speed01).toBeGreaterThan(0.5); expect(s.lag).toBeGreaterThan(0.005);
  });
});
