import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { curve } from '@/components/uranusBalloon/kit';
import { RAIL, RAIL_LENGTH, carAt, pillars, railAt, trainAt } from '@/lib/marsplay/rail';
import { building, loadModel, tex } from './mats';

/** the painted bands of marsC10 (public/mars/bands.webp): top and bottom edge of each, measured from the top of the picture */
export const BAND = { rail: [0.005, 0.18], stone: [0.19, 0.385], gold: [0.41, 0.55], cloth: [0.575, 0.745], wood: [0.76, 0.99] } as const;
export type Band = readonly [number, number];
/** texture v of a band: t = 0 its top edge, 1 its bottom edge */
export const bv = (b: Band, t: number): number => 1 - (b[0] + t * (b[1] - b[0]));
const shade = (g: THREE.BufferGeometry, k: (i: number) => number, c: readonly [number, number, number] = [1, 1, 1]): THREE.BufferGeometry => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k(i) * c[0], k(i) * c[1], k(i) * c[2]], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('normal'); return g; };
/** a turned post: radius profile along the height, painted with one band, lit softly from the left */
export function turned(x: number, z: number, prof: readonly (readonly [number, number])[], row: Band, seg = 8): THREE.BufferGeometry { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg); const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, bv(row, 1 - uv.getY(i))); const k = Array.from({ length: p.count }, (_, i) => { const a = Math.atan2(p.getX(i), p.getZ(i)); return 0.9 + 0.13 * Math.cos(a + 0.7); }); g.translate(x, 0, z); return shade(g, (i) => k[i], row === BAND.gold ? [0.92, 0.74, 0.56] : undefined); }
/** the beam: a closed box ribbon along the loop (top, both sides, belly) */
function beam(): THREE.BufferGeometry {
  const n = 130, w = 0.62, h = 0.8, pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = []; const P = Array.from({ length: n + 1 }, (_, i) => { const s = (i / n) * RAIL_LENGTH, a = railAt(s - 0.2), b = railAt(s + 0.2), l = Math.hypot(b.x - a.x, b.z - a.z) || 1, p = railAt(s); return { x: p.x, z: p.z, nx: (b.z - a.z) / l, nz: -(b.x - a.x) / l, s }; });
  const faces = [[-w, RAIL.y, w, RAIL.y, 1.04, 0.1, 0.3], [w, RAIL.y, w * 0.8, RAIL.y - h, 0.93, 0.15, 1], [-w * 0.8, RAIL.y - h, -w, RAIL.y, 0.97, 1, 0.15], [w * 0.8, RAIL.y - h, -w * 0.8, RAIL.y - h, 0.78, 0.9, 1]] as const;
  for (const [o0, y0, o1, y1, k, v0, v1] of faces) { const base = pos.length / 3; P.forEach((p, i) => { pos.push(p.x + p.nx * o0, y0, p.z + p.nz * o0, p.x + p.nx * o1, y1, p.z + p.nz * o1); const u = p.s / 7; uv.push(u, bv(BAND.rail, v0), u, bv(BAND.rail, v1)); col.push(k, k, k, k, k, k); if (i < n) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
/** the part of the rail and the posts that comes between the camera and the visitor dissolves, like the buildings do */
function dissolve(m: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial { m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHide;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec2 hd = position.xz - uFocus; vHide = smoothstep(5.0, 7.5, hd.y) * (1.0 - smoothstep(9.0, 13.0, abs(hd.x))); }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHide;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vHide > 0.01 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / 2.0), vec2(0.06711056, 0.00583715)))) < vHide * 1.02) discard;'); }; return m; }
/** the planet is rounder than the far view needs: the rail stands outside everything on tall pillars, so it sinks only this share of the ground's fall and its line stays in the picture above the blossom (near the visitor there is no difference) */
const FALL = 0.55;
const high = <M extends THREE.Material>(m: M, all: boolean): M => { const f = m.onBeforeCompile, k = m.customProgramCacheKey; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.vertexShader = s.vertexShader.replaceAll('uBend * dot(', `uBend * ${all ? FALL.toFixed(2) : `(length(position.xz) > 37.5 ? ${FALL.toFixed(2)} : 1.0)`} * dot(`); }; m.customProgramCacheKey = () => k.call(m) + 'high'; return m; };
export type Rail = { group: THREE.Group; ready: Promise<void>; update(t: number, reduced: boolean): void };
/** the white rail on its pillars and the little train. `extra` = more painted simple geometry for the same draw (posts, rims) */
export function createRail(extra: THREE.BufferGeometry[] = []): Rail {
  const group = new THREE.Group(); group.name = 'rail'; const map = tex('/mars/bands.webp', { wrap: THREE.RepeatWrapping, aniso: 8 }); const PR: readonly (readonly [number, number])[] = [[0.62, -14], [0.6, 0.2], [0.38, 0.5], [0.33, 3.8], [0.38, RAIL.y - 1.9], [0.9, RAIL.y - 0.9], [0.9, RAIL.y - 0.7]];
  const g = mergeGeometries([beam(), ...pillars().map((p) => turned(p.x, p.z, PR, BAND.stone, 6)), ...extra], false)!; const m = new THREE.Mesh(g, high(curve(dissolve(new THREE.MeshBasicMaterial({ map, vertexColors: true, side: THREE.DoubleSide })), 'mars-band'), false)); m.frustumCulled = false; m.name = 'beam'; group.add(m);
  // two trains on opposite sides of the loop: end cars and middle cars are one instanced draw each
  const n = RAIL.trains; let ends: THREE.InstancedMesh | null = null, mids: THREE.InstancedMesh | null = null; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(RAIL.carLength, RAIL.carLength, RAIL.carLength);
  const set = async (name: string, count: number) => { const m = await loadModel(name); if (!m) return null; const x = new THREE.InstancedMesh(m.geo, high(building(m.map, 'train', 0, 0), true), count); x.frustumCulled = false; x.name = name; group.add(x); return x; }; const ready = Promise.all([set('train', n * 2), set('train-mid', n * (RAIL.cars - 2))]).then(([a, b]) => { ends = a; mids = b; });
  return { group, ready, update(t, reduced) { const s0 = trainAt(reduced ? t * 0.35 : t); let e = 0, k = 0; for (let j = 0; j < n; j++) for (let i = 0; i < RAIL.cars; i++) { const end = i === 0 || i === RAIL.cars - 1, im = end ? ends : mids; if (!im) continue; const p = carAt(s0 + (j / n) * RAIL_LENGTH - i * (RAIL.carLength + RAIL.carGap), RAIL.carLength); im.setMatrixAt(end ? e++ : k++, M.compose(v.set(p.x, RAIL.y - 0.18, p.z), q.setFromAxisAngle(up, p.yaw + (i === RAIL.cars - 1 ? Math.PI : 0)), sc)); im.instanceMatrix.needsUpdate = true; } } };
}
