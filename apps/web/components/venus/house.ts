import * as THREE from 'three';
import { HOUSE, HOUSE_AT, type HousePiece } from '@/lib/venus/config';
import { BOOTH_COLOURS, MUSH, box, cyl, merge, mushroom, put, sphere, type Part } from './booth';

/**
 * The HALL MUSHROOM HOUSE: the enterable mushroom BEHIND the booth (owner 2026-12-30), procedural, ONE merged draw. Frame: the terrace centre = origin, the arched door faces +z (toward the booth). Growth 0..8 is additive,
 * one piece per stage (bud, cap, door, windows, wider cap, annexes, antenna, balcony); the stem and cap widen at stage 4. Footprint about 8 wide at stage 8 (cap r 3.9), 4.8 tall.
 */
export type House = { group: THREE.Group; stage: number; tris: number; dispose(): void };
const HOUSE_CAP = '#e8b9c6', HONEY = '#e0a96a', HONEY_DK = '#c98f52', GLASS = '#fbe9d2';
export function buildHouse(stage: number): House {
  const st = Math.max(0, Math.min(8, Math.round(stage))); const have = new Set<HousePiece>(HOUSE_AT[st]); const C = BOOTH_COLOURS; const parts: Part[] = [];
  const wide = have.has('wideCap'); const stemR = wide ? HOUSE.stemR : 1.35, stemH = wide ? 2.6 : 1.8, capR = wide ? 3.9 : 2.3, capH = wide ? 1.7 : 1.15; const y0 = 0.1;
  put(parts, sphere(1, 14, 8), C.cloud, 0, 0.05, 0.2, { sx: stemR + 1.6, sy: 0.3, sz: stemR + 1.5 }); // a cloud puff base on the terrace
  if (st === 0) { put(parts, cyl(0.38, 0.5, 1.0, 10), MUSH.stem, 0, y0 + 0.5, 0); put(parts, sphere(1, 12, 8), HOUSE_CAP, 0, y0 + 1.25, 0, { sx: 0.95, sy: 0.95, sz: 0.95 }); put(parts, sphere(1, 6, 4), MUSH.spot, 0.3, y0 + 2.1, 0.2, { sx: 0.2, sy: 0.08, sz: 0.2 }); }
  else {
    const m = mushroom(parts, 0, 0, { capR, capH, stemR, stemH, cap: HOUSE_CAP, spots: wide ? 11 : 7, y: y0, seed: 0.3 }); const top = m.top;
    if (have.has('door')) { // the arched honey-wood door with a brass frame and a small step
      const z = stemR - 0.02; put(parts, box(1.05, 1.35, 0.18), HONEY, 0, y0 + 0.68, z); const arch = new THREE.CylinderGeometry(0.525, 0.525, 0.18, 14, 1, false, Math.PI / 2, Math.PI); arch.rotateX(Math.PI / 2); put(parts, arch, HONEY, 0, y0 + 1.35, z);
      put(parts, box(0.07, 1.6, 0.06), C.brass, 0, y0 + 0.85, z + 0.1); put(parts, sphere(0.07, 8, 6), C.brass, 0.3, y0 + 0.75, z + 0.13); put(parts, cyl(0.95, 1.05, 0.14, 14), MUSH.pale, 0, y0 + 0.07, z + 0.55);
    }
    if (have.has('windows')) { for (const sx of [-1, 1]) { const a = sx * 0.95; const g = cyl(0.3, 0.3, 0.06, 14); g.rotateX(Math.PI / 2); put(parts, g, GLASS, Math.sin(a) * (stemR - 0.03), y0 + stemH * 0.55, Math.cos(a) * (stemR - 0.03), { ry: a }); const t = new THREE.TorusGeometry(0.31, 0.05, 6, 16); put(parts, t, C.brass, Math.sin(a) * (stemR + 0.0), y0 + stemH * 0.55, Math.cos(a) * (stemR + 0.0), { ry: a }); }
      const g2 = cyl(0.36, 0.36, 0.06, 14); g2.rotateX(Math.PI / 2); put(parts, g2, GLASS, 0, y0 + stemH + capH * 0.42, capR * 0.62); put(parts, new THREE.TorusGeometry(0.37, 0.05, 6, 16), C.brass, 0, y0 + stemH + capH * 0.42, capR * 0.62 + 0.03); }
    if (have.has('annexL')) { const mm = mushroom(parts, -(capR + 0.6), 1.3, { capR: 1.15, capH: 0.65, stemR: 0.55, stemH: 0.9, cap: MUSH.apricot, spots: 5, y: y0, seed: 0.9 }); void mm; put(parts, cyl(0.55, 0.6, 0.05, 10), GLASS, -(capR + 0.6), y0 + 0.5, 1.3 + 0.52); }
    if (have.has('annexR')) { const mm = mushroom(parts, capR + 0.6, 1.1, { capR: 1.3, capH: 0.7, stemR: 0.6, stemH: 1.1, cap: MUSH.lilac, spots: 6, y: y0, seed: 0.2 }); void mm; const g = cyl(0.28, 0.28, 0.06, 12); g.rotateX(Math.PI / 2); put(parts, g, GLASS, capR + 0.6, y0 + 0.75, 1.1 + 0.58); }
    if (have.has('antenna')) { put(parts, cyl(0.05, 0.06, 1.9, 6), C.brass, -0.4, y0 + top + 0.85 - 0.1, -0.5, { rz: 0.08 }); put(parts, sphere(0.11, 8, 6), C.roseDk, -0.46, y0 + top + 1.78, -0.5); }
    if (have.has('balcony')) { put(parts, cyl(stemR + 0.75, stemR + 0.75, 0.14, 22), MUSH.pale, 0, y0 + stemH - 0.15, 0); for (let k = 0; k < 9; k++) { const a = -1.3 + (k / 8) * 2.6; put(parts, cyl(0.04, 0.04, 0.55, 5), C.brass, Math.sin(a) * (stemR + 0.7), y0 + stemH + 0.15, Math.cos(a) * (stemR + 0.7)); } const fl = new THREE.BufferGeometry(); fl.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.7, -0.2, 0, 0, -0.42, 0], 3)); put(parts, fl, MUSH.rose, -0.46, y0 + top + 1.7, -0.5); }
  }
  const geo = merge(parts); const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const mesh = new THREE.Mesh(geo, mat); mesh.name = 'house'; const group = new THREE.Group(); group.add(mesh);
  return { group, stage: st, tris: geo.attributes.position.count / 3, dispose() { geo.dispose(); mat.dispose(); } };
}
