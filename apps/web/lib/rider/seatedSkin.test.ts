import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { makeTwoSided, seatedSkin, useSeatedSkin } from './seatedSkin';

// a tiny skeleton: hips, hemFL, hemBL, upperLegL, upperLegR
const names = ['hips', 'hemFL', 'hemBL', 'upperLegL', 'upperLegR'];
const J = (...a: number[]) => Uint16Array.from([...a, 0, 0, 0, 0].slice(0, 4)); const Wt = (...a: number[]) => Float32Array.from([...a, 0, 0, 0, 0].slice(0, 4));
const cat = (...x: (Uint16Array | Float32Array)[]) => { const o: number[] = []; x.forEach((a) => o.push(...a)); return o; };

describe('seatedSkin', () => {
  it('a skirt vertex with hem weight loses its leg weight and stays normalised; a plain leg vertex is untouched', () => {
    const idx = cat(J(1, 3), J(3), J(0, 1)); const w = cat(Wt(0.6, 0.4), Wt(1), Wt(0.5, 0.5)); const pos = [0, 0.25, 0.1, 0.05, 0.1, 0, 0, 0.3, 0.1];
    const r = seatedSkin(idx, w, pos, names, { patchHips: 0, legMin: 0.05, legKeep: 0 });
    expect(r.weight[0]).toBeCloseTo(1, 6); expect(r.index[0]).toBe(1); expect(r.weight[1]).toBe(0);
    expect(r.index[4]).toBe(3); expect(r.weight[4]).toBeCloseTo(1, 6); // the trouser vertex keeps its leg
    for (let v = 0; v < 3; v++) { let s = 0; for (let k = 0; k < 4; k++) s += r.weight[v * 4 + k]; expect(s).toBeCloseTo(1, 5); }
  });
  it('legKeep lets a skirt vertex keep a share of its UPPER-leg weight (the thigh lifts the lap panel a little), never lowerLeg / foot', () => {
    const nm = [...names, 'lowerLegL']; const idx = cat(J(1, 3, 5)); const w = cat(Wt(0.5, 0.3, 0.2));
    const r = seatedSkin(idx, w, [0, 0.25, 0.1], nm, { legKeep: 0.5, patchHips: 0 });
    const by: Record<string, number> = {}; for (let k = 0; k < 4; k++) if (r.weight[k] > 0) by[nm[r.index[k]]] = r.weight[k];
    expect(by.lowerLegL).toBeUndefined(); expect(by.upperLegL).toBeCloseTo(0.15 / 0.65, 5); expect(by.hemFL).toBeCloseTo(0.5 / 0.65, 5);
  });
  it('a hem corner (leg-weighted, touching a hem-driven vertex, far from the leg axis) goes to the hem sectors, a vertex on the leg axis stays a leg', () => {
    // two triangles sharing vertex 0 (hem-driven): vertex 1 far from the axis, vertex 2 on the axis
    const idx = cat(J(1), J(3), J(3), J(2)); const w = cat(Wt(1), Wt(1), Wt(1), Wt(1)); const pos = [0.1, 0.2, 0.1, 0.16, 0.2, 0.1, 0.05, 0.2, 0.0, -0.1, 0.2, -0.1];
    const tri = [0, 1, 2, 0, 2, 3]; const r = seatedSkin(idx, w, pos, names, { axis: { x0: 0, dx: 0.05, z: 0 }, cornerR: 0.04, cornerDy: 0.09, patchHips: 0 }, tri);
    expect(names[r.index[4]]).toMatch(/^hem/); // vertex 1: |0.16-0.05| = 0.11 > 0.06 from the axis -> skirt
    expect(r.index[8]).toBe(3); expect(r.weight[8]).toBeCloseTo(1, 6); // vertex 2 is on the axis (0.05, 0): stays a leg
  });
  it('useSeatedSkin clones the geometry (shared positions, new skin), caches it, and flipReport can still find the published skin', () => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.2, 0, 0.1, 0.2, 0, 0, 0.1, 0.1], 3)); g.setIndex([0, 1, 2]);
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(cat(J(1, 3), J(1), J(3)), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(cat(Wt(0.5, 0.5), Wt(1), Wt(1)), 4));
    const bones = names.map((n) => { const b = new THREE.Bone(); b.name = n; return b; }); const mesh = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); mesh.bind(new THREE.Skeleton(bones));
    const s = useSeatedSkin(mesh); expect(s).not.toBe(g); expect(mesh.geometry).toBe(s); expect(s.attributes.position).toBe(g.attributes.position); expect(s.attributes.skinWeight).not.toBe(g.attributes.skinWeight);
    expect(g.attributes.skinWeight.getX(0)).toBeCloseTo(0.5, 6); expect(s.attributes.skinWeight.getX(0)).toBeGreaterThan(0.8); expect(s.userData.seatSource).toBe(g);
    const mesh2 = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); mesh2.bind(new THREE.Skeleton(bones)); expect(useSeatedSkin(mesh2)).toBe(s); // cached per source geometry
  });
  it('makeTwoSided: double sided, back faces shade with the flipped normal, idempotent', () => {
    const m = new THREE.ShaderMaterial({ fragmentShader: 'void main(){ float sh = dot(normalize(vN), vec3(0.0,1.0,0.0)); gl_FragColor = vec4(sh); }', vertexShader: 'void main(){}' });
    makeTwoSided(m); expect(m.side).toBe(THREE.DoubleSide); expect(m.fragmentShader).toContain('normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0)');
    const once = m.fragmentShader; makeTwoSided(m); expect(m.fragmentShader).toBe(once);
  });
});
