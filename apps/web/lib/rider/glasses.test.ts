import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { attachGlasses, GLASSES_TUNE } from './glasses';
import { buildBowl, MOUNT_TUNE } from './rider';

describe('Bati glasses', () => {
  it('are symmetric, stand off the skin and add no GLB edits (procedural children of the carrier)', () => {
    const root = new THREE.Group(); const carrier = new THREE.Group(); root.add(carrier);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 48, 32), new THREE.MeshBasicMaterial()); body.position.y = 0.35; carrier.add(body); root.updateMatrixWorld(true);
    const g = attachGlasses(root, 'jupiter')!; expect(g).toBeTruthy(); expect(g.parent).toBe(carrier);
    expect(g.children.length).toBe(3); // 2 lenses (rim + disc + glint each) + the bridge
    expect(g.children.every((c) => !c.visible)).toBe(true); // asset-first: the procedural pair stays hidden while the real asset loads (shown only on failure / ?glasses=proc)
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
    expect(MOUNT_TUNE.mercury.bowl!.depth).toBeLessThanOrEqual(0.35); expect(MOUNT_TUNE.mercury.bowl!.r).toBeLessThanOrEqual(0.33); expect(MOUNT_TUNE.mercury.bowl!.dy).toBeLessThanOrEqual(0.01); // rev 8: the lip ring must stay inside the jelly (a lip above the surface showed as a white line across the forehead)
    expect(MOUNT_TUNE.mercury.lift).toBeGreaterThan(-0.12); // the pelvis near the lip: the lower body is short enough to stay inside the bowl + the jelly
  });
});

describe('Bati glasses asset (Tripo, cleaned)', () => {
  const buf = readFileSync(fileURLToPath(new URL('../../public/lab/rider/bati-glasses.glb', import.meta.url)));
  const jl = buf.readUInt32LE(12); const json = JSON.parse(buf.subarray(20, 20 + jl).toString('utf8'));
  it('is one mesh / one material / one 512 px texture within the budget', () => {
    expect(json.meshes.length).toBe(1); expect(json.meshes[0].primitives.length).toBe(1); expect(json.materials.length).toBe(1); expect(json.images.length).toBe(1);
    const prim = json.meshes[0].primitives[0]; const tris = json.accessors[prim.indices].count / 3; expect(tris).toBeLessThanOrEqual(3000); expect(buf.length).toBeLessThan(300_000);
  });
  it('has the pivot at the middle of the lens plane, width 1, symmetric in x, arms to -z', () => {
    const pa = json.accessors[json.meshes[0].primitives[0].attributes.POSITION]; const [x0, y0, z0] = pa.min, [x1, y1, z1] = pa.max;
    expect(x1 - x0).toBeCloseTo(1, 2); expect((x0 + x1) / 2).toBeCloseTo(0, 2); expect((y0 + y1) / 2).toBeCloseTo(0, 2); expect(z0).toBeLessThan(-0.2); expect(z1).toBeGreaterThanOrEqual(0); expect(z1).toBeLessThan(0.2);
  });
});

describe('Mercury glasses fit (rev 5)', () => {
  it('uses larger lenses and a small push so the jelly eyes stay covered', () => {
    const m = GLASSES_TUNE.mercury; expect(m.scale ?? 1).toBeGreaterThanOrEqual(1.2); expect(m.push ?? 1).toBeLessThanOrEqual(0.3); expect(m.tilt).toBeGreaterThan(0); expect(m.ey).toBeCloseTo(0.37, 2);
    expect(GLASSES_TUNE.jupiter.scale).toBeUndefined(); expect(GLASSES_TUNE.moon.scale).toBeUndefined(); // the other forms are unchanged
  });
});

describe('the rider is not part of the fit box', () => {
  it('a body mesh under a node named rider is ignored (the eye line does not move when a rider is added first)', async () => {
    const THREE = await import('three'); const { attachGlasses } = await import('./glasses');
    const mk = (withRider: boolean) => { const root = new THREE.Group(); const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), new THREE.MeshBasicMaterial()); root.add(body); if (withRider) { const r = new THREE.Group(); r.name = 'rider'; const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, 0.4), new THREE.MeshBasicMaterial()); m.position.y = 0.9; r.add(m); root.add(r); } root.updateMatrixWorld(true); return { root, g: attachGlasses(root, 'jupiter') }; };
    const a = mk(false), b = mk(true);
    const ya = new THREE.Box3().setFromObject(a.g!).getCenter(new THREE.Vector3()).y, yb = new THREE.Box3().setFromObject(b.g!).getCenter(new THREE.Vector3()).y;
    expect(Math.abs(ya - yb)).toBeLessThan(1e-3);
  });
});
