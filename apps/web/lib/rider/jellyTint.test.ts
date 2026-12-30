import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { tintJelly, JELLY_SWAY } from './jellyTint';

const jelly = () => {
  const root = new THREE.Group(); const carrier = new THREE.Group(); root.add(carrier);
  const tex = new THREE.DataTexture(new Uint8Array([255, 200, 220, 255]), 1, 1); const mat = new THREE.MeshStandardMaterial({ map: tex });
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), mat); m.position.y = 0.4; carrier.add(m); root.updateMatrixWorld(true); return { root, carrier, m, mat };
};
describe('jelly tint + tentacle sway (Mercury)', () => {
  it('patches the material in place (a clone lost the rig\'s per-frame uniforms: grey jelly in the plaza), flags it, and keeps it opaque', () => {
    const { root, m, mat } = jelly(); const j = tintJelly(root); expect(j.count).toBe(1); expect(m.material).toBe(mat); expect((mat.userData as { jellyTint?: boolean }).jellyTint).toBe(true); expect(tintJelly(root).count).toBe(0); /* idempotent: a second tint (a shared material) does nothing */ expect((m.material as THREE.Material).transparent).toBe(false);
  });
  it('the sway time wraps at 4 s (the flight loop) and the speed reaction follows a moving mount with a trailing lag', () => {
    const { root } = jelly(); const j = tintJelly(root); for (let i = 0; i < 80; i++) j.update(0.05); const t4 = j.stats().t; expect(Math.min(t4, 4 - t4)).toBeLessThan(1e-3); // exactly 4 s: back at 0 (or 4 - epsilon)
    for (let i = 0; i < 20; i++) { root.position.x += 0.03; root.updateMatrixWorld(true); j.update(0.05); } const s = j.stats(); expect(s.speed01).toBeGreaterThan(0.5); expect(s.lag).toBeGreaterThan(0.005);
  });
  it('sways subtly (amplitude well below the body height)', () => { expect(JELLY_SWAY.amp).toBeLessThanOrEqual(0.08); });
});
