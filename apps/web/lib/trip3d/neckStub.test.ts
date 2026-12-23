import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { addNeckStub } from './friendKits';

describe('addNeckStub', () => {
  it('hangs a skin-uv neck under the chin and pins the chin so the kit does not seat the stub', () => {
    const g = new THREE.BoxGeometry(0.8, 0.5, 0.6); // a stand-in head: unit-ish, centre moved so its bottom is y 0.3
    g.translate(0, 0.55, 0);
    const before = g.attributes.position.count, tris = g.index!.count;
    addNeckStub(g, 1, 0, 0.3);
    expect(g.attributes.position.count).toBe(before + 24);
    expect(g.index!.count).toBe(tris + 12 * 6);
    expect(g.userData.chinOverride).toBe(0.3);
    const pos = g.attributes.position;
    let lo = 1e9; for (let i = before; i < pos.count; i++) lo = Math.min(lo, pos.getY(i));
    expect(lo).toBeLessThan(0.3 - 0.4); // reaches well below the chin: no gap to the collar
    expect(g.attributes.uv.count).toBe(pos.count);
  });
});
