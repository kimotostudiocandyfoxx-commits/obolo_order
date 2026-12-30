// The explore SKY scene pieces (SATURN-EXPLORE-DESIGN 3, phase P3): low-resolution course miniatures made from the SAME generator output (so the course you pick is the course you get), one merged vertex-coloured mesh per identity (road, rim, label disc) = ONE draw per live course;
// a single 14-cell word-plate atlas drawn by ONE instanced billboard mesh; a cloud sea (a pastel plane + puffs that follow the flier). All procedural, cost 0. Budget (390x844, dpr 1): <= 28 draws, <= 60k triangles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, bend } from '@/components/meadow/look';
import { genreOf, type GenreId } from '@/lib/saturnplay/config';
import { generateCourse, specFor, type Course } from '@/lib/saturnplay/course/generate';
import { sampleAt } from '@/lib/saturnplay/course/frame';
import { PUBLIC_GENRES, SKY, rangeScale, type SkyCourse } from '@/lib/saturnplay/explore/skyField';
import { createSky, updateSky } from './world';
import { ribbon, type Prof } from './courseWorld';
import type { SaturnTextures } from './saturnTextures';

const col = (g: THREE.BufferGeometry, hex: THREE.ColorRepresentation) => { const k = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const plain = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; };
const SAMPLES = 96;
/** how far (rad) the backdrop camera is tilted up from the real one */
const SKY_LIFT = 0.5;
/** the course resampled to ~96 points (the low LOD of design 3.5): the same shape, a fraction of the triangles */
function lowCourse(c: Course): Course { const n = SAMPLES, ds = c.length / n, x: number[] = [], z: number[] = [], h: number[] = [], k: number[] = [], y: number[] = []; for (let i = 0; i < n; i++) { const p = sampleAt(c, i * ds); x.push(p.x); z.push(p.z); h.push(p.h); k.push(p.k); y.push(p.y); } return { ...c, n, ds, x, z, h, k, y }; }
const geoCache = new Map<string, THREE.BufferGeometry>();
/** the miniature of an identity: road (the genre tint over dusty plum), cream rim both sides, the round label disc in its infield, a small brass tonearm post at the start gate. Local units = course units; the mesh is scaled by SKY.scale. */
export function skyCourseGeometry(genre: GenreId, variant: number, stage = 0): THREE.BufferGeometry {
  const key = genre + variant + ':' + stage; const got = geoCache.get(key); if (got) return got;
  const c = generateCourse(specFor(genre, variant)), lo = lowCourse(c); const tint = new THREE.Color('#756ba8').lerp(new THREE.Color(genreOf(genre)?.hex ?? '#cfc8e8'), 0.4).getHexString(); const road = '#' + tint, cream = '#f4e6c1', creamTop = '#fbf1d6';
  const parts: THREE.BufferGeometry[] = [ribbon(lo, [{ d: -3.9, y: 0, hex: road }, { d: 3.9, y: 0, hex: road }] as Prof, { flip: false })];
  parts.push(ribbon(lo, [{ d: -3.9, y: 0, hex: cream }, { d: -4.0, y: 0.8, hex: creamTop }, { d: -4.4, y: 0.8, hex: creamTop }, { d: -4.5, y: 0, hex: cream }], { flip: true }), ribbon(lo, [{ d: 3.9, y: 0, hex: cream }, { d: 4.0, y: 0.8, hex: creamTop }, { d: 4.4, y: 0.8, hex: creamTop }, { d: 4.5, y: 0, hex: cream }]));
  if (c.label.mode === 'infield') { const d = new THREE.CircleGeometry(c.label.r, 24).rotateX(-Math.PI / 2).translate(c.label.cx, 0.6, c.label.cz); parts.push(col(d, genreOf(genre)?.hex ?? '#f3e4bd'), col(new THREE.RingGeometry(c.label.r * 0.86, c.label.r, 24).rotateX(-Math.PI / 2).translate(c.label.cx, 0.62, c.label.cz), '#efdcb0')); }
  { // the hall's silhouette at its middle: the foundation plate, then a body that grows with the stage (cream body, honey dome, pink annexes from stage 4, a brass spire at 8)
    const hx = c.plaza.cx, hz = c.plaza.cz; parts.push(col(new THREE.CylinderGeometry(3.6, 3.8, 0.7, 14).translate(hx, 0.35, hz), '#f3e8d2'));
    if (stage >= 1) { const r = 1.9 + 0.1 * stage, h = 2.4 + 0.7 * stage; parts.push(col(new THREE.CylinderGeometry(r, r + 0.2, h, 12).translate(hx, 0.7 + h / 2, hz), '#f2e6d0'), col(new THREE.SphereGeometry(r + 0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(hx, 0.7 + h, hz), '#c9a85a')); }
    if (stage >= 4) for (const sx of [-1, 1]) parts.push(col(new THREE.CylinderGeometry(1.0, 1.1, 2.4, 10).translate(hx + sx * 3.0, 1.9, hz), '#f6b3c9'));
    if (stage >= 8) parts.push(col(new THREE.CylinderGeometry(0.15, 0.2, 5, 5).translate(hx, 0.7 + 2.4 + 0.7 * 8 + 3.5, hz), '#d9ad4b'));
  }
  const p0 = sampleAt(lo, 0); parts.push(col(new THREE.CylinderGeometry(0.4, 0.5, 9, 6).translate(p0.x + Math.cos(p0.h) * 6, 4.5, p0.z - Math.sin(p0.h) * 6), '#d9ad4b'), col(new THREE.SphereGeometry(0.9, 8, 6).translate(p0.x + Math.cos(p0.h) * 6, 9.2, p0.z - Math.sin(p0.h) * 6), '#f0cf7a'));
  const g = mergeGeometries(parts.map(plain))!; geoCache.set(key, g); return g;
}
export const disposeSkyGeometries = () => { for (const g of geoCache.values()) g.dispose(); geoCache.clear(); };
/** where a course's start gate is in the world (the sky miniature is scaled, rotated and moved) */
export function gateWorld(sc: SkyCourse): { x: number; z: number } { const c = generateCourse(specFor(sc.genre, sc.variant)), p = sampleAt(c, 0), co = Math.cos(sc.yaw), si = Math.sin(sc.yaw); return { x: sc.x + (p.x * co + p.z * si) * SKY.scale, z: sc.z + (-p.x * si + p.z * co) * SKY.scale }; }

const CELL_W = 256, CELL_H = 96, COLS = 4, ROWS = 6;
/** the word-plate atlas: 7 awake plates (genre word, pastel rim) + 7 sleeping ones (word + ねむってる, grey) + 7 awake ones with a tiny 推し star (the genres the member loves) */
export function plateAtlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = CELL_W * COLS; c.height = CELL_H * ROWS; const g = c.getContext('2d')!; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let s = 0; s < 3; s++) PUBLIC_GENRES.forEach((id, i) => { const cell = s * 7 + i, x = (cell % COLS) * CELL_W, y = Math.floor(cell / COLS) * CELL_H, gi = genreOf(id)!; g.fillStyle = s === 1 ? 'rgba(236,230,240,0.94)' : 'rgba(255,250,236,0.95)'; g.strokeStyle = s === 1 ? '#bdb4c8' : gi.hex; g.lineWidth = 8; g.beginPath(); g.roundRect(x + 8, y + 8, CELL_W - 16, CELL_H - 16, 36); g.fill(); g.stroke(); g.fillStyle = s === 1 ? '#8d819c' : '#6a5384'; g.font = `700 ${s === 1 ? 32 : 38}px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif`; g.fillText(gi.label, x + CELL_W / 2, y + (s === 1 ? 34 : 48), CELL_W - 60); if (s === 2) { g.fillStyle = '#f4a6c0'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 6 : 13; g.lineTo(x + 30 + Math.cos(a) * r, y + 48 + Math.sin(a) * r); } g.closePath(); g.fill(); } if (s === 1) { g.font = '700 20px "Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif'; g.fillText('ねむってる', x + CELL_W / 2, y + 64, CELL_W - 70); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return t;
}
export const plateCell = (genre: GenreId, sleeping: boolean, oshi = false) => Math.max(0, PUBLIC_GENRES.indexOf(genre)) + (sleeping ? 7 : oshi ? 14 : 0);

/** a soft cloud: 5 overlapping blobs, shaded by height (a pale cream top, a lilac belly), no glow; one geometry, instanced */
function puffCluster(): THREE.BufferGeometry {
  const blobs: [number, number, number, number][] = [[0, 0, 0, 1], [1.3, -0.15, 0.3, 0.78], [-1.25, -0.1, -0.2, 0.82], [0.35, 0.45, -0.45, 0.7], [-0.3, 0.1, 0.8, 0.62]]; const top = new THREE.Color('#fffaf4'), bot = new THREE.Color('#e3d1ea'), k = new THREE.Color(); const gs: THREE.BufferGeometry[] = [];
  for (const [x, y, z, r] of blobs) { const g = new THREE.SphereGeometry(r, 8, 6).translate(x, y, z); const n = g.attributes.position.count, cs = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = Math.max(0, Math.min(1, (g.attributes.position.getY(i) + 1) / 2.2)); k.copy(bot).lerp(top, t); cs[i * 3] = k.r; cs[i * 3 + 1] = k.g; cs[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); gs.push(plain(g)); }
  return mergeGeometries(gs)!;
}
export type SkyWorld = {
  scene: THREE.Scene; sky: THREE.Mesh; fog: THREE.Fog; group: THREE.Group;
  /** place the live courses (nearest first) and the cloud sea round the flier; `awake` says which genres sleep */
  update(o: { time: number; cam: THREE.PerspectiveCamera; fx: number; fz: number; courses: SkyCourse[]; awake: (g: GenreId) => boolean; /** the genres the member loves (a tiny star on their plates) */ oshi?: (g: GenreId) => boolean; /** the hall stage of a genre's courses (0 when asleep / unknown) */ stage?: (g: GenreId) => number }): void; liveCount(): number; dispose(): void;
};
export function createSkyWorld(tx: SaturnTextures | null): SkyWorld {
  const scene = new THREE.Scene(); const fog = new THREE.Fog(0xf6d6bf, 160, 520); scene.fog = fog; scene.background = new THREE.Color(0xf6d6bf);
  scene.add(new THREE.HemisphereLight(0xfff3e6, 0xe9c9a6, 1.9)); const sun = new THREE.DirectionalLight(0xffe7c8, 2.0); sun.position.set(-60, 120, 80); scene.add(sun);
  const sky = createSky(tx ? tx.sky : null, !!tx); scene.add(sky); const group = new THREE.Group(); group.name = 'skyCourses'; scene.add(group); const own: { dispose(): void }[] = [];
  // the cloud sea: a pastel plane far below + puffs on a grid round the flier (a deterministic cell hash, re-laid every frame: 70 matrices)
  const seaG = new THREE.PlaneGeometry(2400, 2400, 40, 40).rotateX(-Math.PI / 2); { const cs = new Float32Array(seaG.attributes.position.count * 3), a = new THREE.Color('#f7e2e8'), b = new THREE.Color('#e7d3ea'), k = new THREE.Color(); for (let i = 0; i < seaG.attributes.position.count; i++) { const x = seaG.attributes.position.getX(i), z = seaG.attributes.position.getZ(i); k.copy(a).lerp(b, 0.5 + 0.5 * Math.sin(x * 0.01) * Math.cos(z * 0.013)); cs[i * 3] = k.r; cs[i * 3 + 1] = k.g; cs[i * 3 + 2] = k.b; } seaG.setAttribute('color', new THREE.BufferAttribute(cs, 3)); }
  const seaM = bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'skysea'); const sea = new THREE.Mesh(seaG, seaM); sea.position.y = SKY.seaY; sea.name = 'cloudSea'; sea.frustumCulled = false; scene.add(sea); own.push(seaG, seaM);
  const puffG = puffCluster(), puffM = bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'skypuff'); const puffs = new THREE.InstancedMesh(puffG, puffM, 56); puffs.frustumCulled = false; puffs.name = 'puffs'; scene.add(puffs); own.push(puffG, puffM);
  // the word plates: ONE instanced billboard draw from the atlas
  const atlas = plateAtlas(); own.push(atlas); const quad = new THREE.PlaneGeometry(1, 1); const aCell = new THREE.InstancedBufferAttribute(new Float32Array(SKY.cap), 1), aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(SKY.cap), 1); quad.setAttribute('aCell', aCell); quad.setAttribute('aAlpha', aAlpha);
  const plateM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: atlas }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; attribute float aAlpha; varying vec2 vUv; varying float vA;
    void main(){ float col = mod(aCell, ${COLS}.0); float row = floor(aCell / ${COLS}.0); vUv = (vec2(col, ${ROWS - 1}.0 - row) + uv) / vec2(${COLS}.0, ${ROWS}.0); vA = aAlpha; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.0); vec4 mv = viewMatrix * c; mv.xy += position.xy * s.xy; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * vA); }` });
  const plates = new THREE.InstancedMesh(quad, plateM, SKY.cap); plates.frustumCulled = false; plates.count = 0; plates.renderOrder = 4; plates.name = 'plates'; scene.add(plates); own.push(quad, plateM);
  // the course meshes: a pool of `cap`, geometry swapped per identity (shared, never cloned); two materials (awake / sleeping)
  const matAwake = bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'skycourse'), matSleep = bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0xb7aec2 }), 'skycoursesleep'); own.push(matAwake, matSleep);
  const pool: THREE.Mesh[] = []; for (let i = 0; i < SKY.cap; i++) { const m = new THREE.Mesh(skyCourseGeometry('food', 0), matAwake); m.visible = false; m.frustumCulled = false; m.name = 'skyCourse'; group.add(m); pool.push(m); }
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(); const cell = 40; const hh = (a: number, b: number, s: number) => { let h = (Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ s) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // the backdrop is read through a virtual camera tilted UP by SKY_LIFT: the real camera looks steeply down (to read the courses), but the painted sky (rings, clouds) lives higher up
  const skyCam = new THREE.PerspectiveCamera(60, 0.46, 1, 100); const lift = new THREE.Quaternion(); const rightAx = new THREE.Vector3(); let live = 0;
  return {
    scene, sky, fog, group, liveCount: () => live,
    update(o) {
      skyCam.fov = o.cam.fov * 1.2; skyCam.aspect = o.cam.aspect; rightAx.set(1, 0, 0).applyQuaternion(o.cam.quaternion); lift.setFromAxisAngle(rightAx, SKY_LIFT); skyCam.quaternion.copy(o.cam.quaternion).premultiply(lift); updateSky(sky, skyCam); BEND.uFocus.value.set(o.fx, o.fz); sea.position.x = Math.round(o.fx / 120) * 120; sea.position.z = Math.round(o.fz / 120) * 120;
      // puffs: a 9 x 10 window of cells round the flier, each cell may hold a soft cloud (hash), re-laid every frame
      let pn = 0; const MAXP = 56; const ccx = Math.round(o.fx / cell), ccz = Math.round(o.fz / cell);
      for (let i = -6; i <= 5 && pn < MAXP; i++) for (let j = -8; j <= 4 && pn < MAXP; j++) { const cx = ccx + i, cz = ccz + j; if (hh(cx, cz, 1) > 0.55) continue; const k = 4 + hh(cx, cz, 2) * 6; pos.set(cx * cell + (hh(cx, cz, 3) - 0.5) * cell * 0.8, SKY.seaY + 1.5 + hh(cx, cz, 4) * 3 + Math.sin(o.time * 0.3 + cx) * 0.4, cz * cell + (hh(cx, cz, 5) - 0.5) * cell * 0.8); sc.set(k * 0.95, k * 0.7, k * 0.95); mm.compose(pos, q, sc); puffs.setMatrixAt(pn++, mm); }
      puffs.count = pn; puffs.instanceMatrix.needsUpdate = true;
      live = 0; let pc = 0; pool.forEach((m) => { m.visible = false; });
      o.courses.slice(0, SKY.cap).forEach((c, i) => { const m = pool[i], d = Math.hypot(c.x - o.fx, c.z - o.fz), k = rangeScale(d); if (k <= 0.01) return; const awake = o.awake(c.genre); m.geometry = skyCourseGeometry(c.genre, c.variant, awake ? Math.max(0, Math.min(8, Math.floor(o.stage?.(c.genre) ?? 0))) : 0); m.material = awake ? matAwake : matSleep; m.position.set(c.x, SKY.courseY + Math.sin(o.time * 0.5 + c.cx) * 0.5, c.z); m.rotation.set(c.tilt, c.yaw, c.tilt * 0.6, 'YXZ'); m.scale.setScalar(SKY.scale * k); m.visible = true; live++;
        pos.set(c.x, SKY.courseY + 11 * k + Math.sin(o.time * 0.8 + c.cz) * 0.6, c.z); sc.set(10 * k, 3.7 * k, 1); mm.compose(pos, q, sc); plates.setMatrixAt(pc, mm); aCell.setX(pc, plateCell(c.genre, !awake, !!o.oshi?.(c.genre))); aAlpha.setX(pc, k); pc++; });
      plates.count = pc; plates.instanceMatrix.needsUpdate = true; aCell.needsUpdate = aAlpha.needsUpdate = true;
    },
    dispose() { for (const d of own) d.dispose(); puffs.dispose(); plates.dispose(); (sky.material as THREE.Material).dispose(); sky.geometry.dispose(); },
  };
}
