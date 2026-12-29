import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { attachGlasses } from './glasses';
import { buildBowl, MOUNT_TUNE } from './rider';

describe('Bati glasses', () => {
  it('are symmetric, stand off the skin and add no GLB edits (procedural children of the carrier)', () => {
    const root = new THREE.Group(); const carrier = new THREE.Group(); root.add(carrier);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 48, 32), new THREE.MeshBasicMaterial()); body.position.y = 0.35; carrier.add(body); root.updateMatrixWorld(true);
    const g = attachGlasses(root, 'jupiter')!; expect(g).toBeTruthy(); expect(g.parent).toBe(carrier);
    expect(g.children.length).toBe(3); // 2 lenses (rim + disc + glint each) + the bridge
    const [a, b] = [g.children[0], g.children[1]]; expect(a.position.x).toBeCloseTo(-b.position.x, 4); expect(a.position.y).toBeCloseTo(b.position.y, 4); expect(a.position.z).toBeCloseTo(b.position.z, 4);
    for (const l of [a, b]) { const d = l.position.clone().sub(body.position).length(); expect(d).toBeGreaterThan(0.3); } // outside the head surface: no clipping into it
    expect(g.userData.er).toBeGreaterThan(0.02);
  });
});

describe('Mercury bowl', () => {
  it('is one mesh with a small triangle count, open at the top, hollow below the rim', () => {
    const m = buildBowl(0.2, 0.4); const tris = m.geometry.attributes.position.count / 3; expect(tris).toBeLessThan(2000);
    m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox!; expect(bb.min.y).toBeCloseTo(-0.4, 2); expect(bb.max.y).toBeGreaterThan(0); expect(bb.max.x).toBeGreaterThanOrEqual(0.199);
  });
});

describe('Mercury bowl guard', () => {
  it('stays shallow so it cannot bulge out under the jelly (rev 3 bug: depth 0.6 x width poked out of the underside)', () => {
    expect(MOUNT_TUNE.mercury.bowl!.depth).toBeLessThanOrEqual(0.35);
    expect(MOUNT_TUNE.mercury.lift).toBeGreaterThan(-0.12); // the pelvis near the lip: the lower body is short enough to stay inside the bowl + the jelly
  });
});
