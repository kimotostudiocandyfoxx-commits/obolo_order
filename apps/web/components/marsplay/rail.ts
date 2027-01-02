import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { curve, planetDrop, PLANET } from '@/components/uranusBalloon/kit';
import { RAIL, RAIL_LENGTH, carAt, pillars, railAt, trainAt } from '@/lib/marsplay/rail';
import { building, loadModel, tex } from './mats';

/** the painted bands of marsC10 (public/mars/bands.webp): which fifth of the picture, top to bottom */
export const BAND = { rail: 0, stone: 1, gold: 2, cloth: 3, wood: 4 } as const;
const bv = (row: number, t: number) => 1 - (row + 0.06 + t * 0.88) / 5;
const shade = (g: THREE.BufferGeometry, k: number | ((i: number) => number)): THREE.BufferGeometry => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.fill(typeof k === 'number' ? k : k(i), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('normal'); return g; };
/** a turned post: radius profile along the height, painted with one band, lit softly from the left */
export function turned(x: number, z: number, prof: readonly (readonly [number, number])[], row: number, seg = 8): THREE.BufferGeometry { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, bv(row, 1 - uv.getY(i))); const k = Array.from({ length: p.count }, (_, i) => { const a = Math.atan2(p.getX(i), p.getZ(i)); return 0.9 + 0.13 * Math.cos(a + 0.7); }); g.translate(x, 0, z); return shade(g, (i) => k[i]); }
/** the beam: a closed box ribbon along the loop (top, both sides, belly) */
function beam(): THREE.BufferGeometry {
  const n = 150, w = 0.42, h = 0.55, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []; const P = Array.from({ length: n + 1 }, (_, i) => { const s = (i / n) * RAIL_LENGTH, a = railAt(s - 0.2), b = railAt(s + 0.2), l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = railAt(s); return { x: p.x, z: p.z, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l, s }; });
  const faces = [[-w, RAIL.y, w, RAIL.y, 1.04, 0.1, 0.3], [w, RAIL.y, w * 0.8, RAIL.y - h, 0.93, 0.15, 1], [-w * 0.8, RAIL.y - h, -w, RAIL.y, 0.97, 1, 0.15], [w * 0.8, RAIL.y - h, -w * 0.8, RAIL.y - h, 0.78, 0.9, 1]] as const;
  for (const [o0, y0, o1, y1, k, v0, v1] of faces) { const base = pos.length / 3; P.forEach((p, i) => { pos.push(p.x + p.nx * o0, y0, p.z + p.nz * o0, p.x + p.nx * o1, y1, p.z + p.nz * o1); const u = p.s / 5; uv.push(u, bv(BAND.rail, v0), u, bv(BAND.rail, v1)); col.push(k, k, k, k, k, k); if (i < n) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
export type Rail = { group: THREE.Group; ready: Promise<void>; update(t: number, reduced: boolean): void };
/** the white rail on its pillars and the little train. `extra` = more painted simple geometry for the same draw (posts, rims) */
export function createRail(extra: THREE.BufferGeometry[] = []): Rail {
  const group = new THREE.Group(); group.name = 'rail'; const map = tex('/mars/bands.webp', { wrap: THREE.RepeatWrapping, aniso: 8 }); const PR: readonly (readonly [number, number])[] = [[0.42, -0.6], [0.4, 0.15], [0.26, 0.35], [0.22, 2.6], [0.26, RAIL.y - 1.3], [0.62, RAIL.y - 0.62], [0.62, RAIL.y - 0.5]];
  const g = mergeGeometries([beam(), ...pillars().map((p) => turned(p.x, p.z, PR, BAND.stone, 7)), ...extra], false)!; const m = new THREE.Mesh(g, curve(new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide }), 'mars-band')); m.frustumCulled = false; m.name = 'beam'; group.add(m);
  const cars: THREE.Object3D[] = []; const ready = (async () => { const nose = await loadModel('train'), mid = await loadModel('train-mid'); if (!nose) return; for (let i = 0; i < RAIL.cars; i++) { const end = i === 0 || i === RAIL.cars - 1, src = end || !mid ? nose : mid; const x = new THREE.Mesh(src.geo, building(src.map, 'train', 0, 0)); x.scale.setScalar(RAIL.carLength); x.frustumCulled = false; x.name = 'car'; const o = new THREE.Group(); o.add(x); if (i === RAIL.cars - 1) x.rotation.y = Math.PI; group.add(o); cars.push(o); } })();
  return { group, ready, update(t, reduced) { const s = trainAt(reduced ? t * 0.35 : t); cars.forEach((c, i) => { const p = carAt(s - i * (RAIL.carLength + RAIL.carGap), RAIL.carLength); c.position.set(p.x, RAIL.y - 0.18, p.z); c.rotation.y = p.yaw; }); } };
}
void planetDrop; void PLANET;
