import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { leafMaskOf } from './myTreeGrowth';

/** the member colour only on the crown (owner 12/19: it went onto the trunk, roots and stairs) */
describe('My Tree member-colour mask', () => {
  const mask = (pts: [number, number, number][], kind: 'tree' | 'sprout' = 'tree') => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts.flat()), 3));
    return Array.from((leafMaskOf(g, kind).attributes.aLeaf as THREE.BufferAttribute).array);
  };
  it('keeps the trunk, roots, door, stairs and the forks under the crown out', () => {
    // roots, the stairs, the door bulge, the trunk beside the door, the forks near the axis under the crown
    expect(mask([[0.4, 0.02, 0], [0.36, 0.03, 0], [0.28, 0.25, 0], [0.2, 0.16, -0.17], [0.05, 0.38, 0.1], [-0.15, 0.3, 0.1]])).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('takes the crown: high up, and the lumps out from the trunk', () => {
    expect(mask([[0, 0.8, 0], [0.3, 0.6, 0.3], [0, 0.3, -0.5], [0.25, 0.45, 0.1]])).toEqual([1, 1, 1, 1]);
  });
  it('the sprout: only its leaves', () => {
    expect(mask([[0.4, 0.05, 0], [0, 0.4, 0], [0, 0.75, 0.2]], 'sprout')).toEqual([0, 0, 1]);
  });
});
