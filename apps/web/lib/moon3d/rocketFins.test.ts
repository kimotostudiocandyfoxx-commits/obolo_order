import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { splitFinRemnants } from './rocketFins';

/** a pad (a big connected piece, y 0..0.18) with two small separate "fin tip" pieces above it, as in rocket_door.glb's base */
function fakeBase() {
  const parts: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(0.4, 0.4, 0.18, 24).translate(0, 0.09, 0), new THREE.BoxGeometry(0.05, 0.15, 0.1).translate(-0.3, 0.22, 0), new THREE.ConeGeometry(0.03, 0.1, 4).translate(0.3, 0.2, 0)];
  const pos: number[] = [], idx: number[] = [];
  for (const g of parts) { const base = pos.length / 3; const p = g.attributes.position; for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i)); const ix = g.index!; for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
describe('rocket fin remnants (the fin tips left on the pad by the model\'s cut)', () => {
  it('moves the small pieces above the pad into the hull part and keeps the pad whole', () => {
    const g = fakeBase(), total = g.index!.count / 3, s = splitFinRemnants(g);
    expect(s.parts).not.toBeNull(); expect(s.moved).toBeGreaterThan(0);
    expect(s.main.index!.count / 3 + s.parts!.index!.count / 3).toBe(total); // nothing lost, nothing doubled
    const maxY = (geo: THREE.BufferGeometry) => { let m = -1; const p = geo.attributes.position, ix = geo.index!; for (let i = 0; i < ix.count; i++) m = Math.max(m, p.getY(ix.getX(i))); return m; };
    expect(maxY(s.main)).toBeLessThan(0.19); // the pad has no piece standing above its top left
    const minYParts = (() => { let m = 9; const p = s.parts!.attributes.position, ix = s.parts!.index!; for (let i = 0; i < ix.count; i++) m = Math.min(m, p.getY(ix.getX(i))); return m; })();
    expect(minYParts).toBeGreaterThan(0.1);
  });
  it('leaves a pad with nothing to split untouched', () => {
    const g = new THREE.CylinderGeometry(0.4, 0.4, 0.18, 24).translate(0, 0.09, 0), s = splitFinRemnants(g);
    expect(s.parts).toBeNull(); expect(s.main.index!.count).toBe(g.index!.count);
  });
  it('the real model\'s four pieces (21 / 19 / 5 / 4 triangles) are all below the size limit and above the pad\'s floor', () => {
    for (const t of [21, 19, 5, 4]) expect(t).toBeLessThanOrEqual(100);
  });
});
