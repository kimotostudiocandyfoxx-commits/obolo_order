// The explore SKY scene pieces (SATURN-EXPLORE-DESIGN 3, phase P3): low-resolution course miniatures made from the SAME generator output (so the course you pick is the course you get), one merged vertex-coloured mesh per identity (road, rim, label disc) = ONE draw per live course;
// a single 14-cell word-plate atlas drawn by ONE instanced billboard mesh; a cloud sea (a pastel plane + puffs that follow the flier). All procedural, cost 0. Budget (390x844, dpr 1): <= 28 draws, <= 60k triangles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BEND, bend } from '@/components/meadow/look';
import { genreOf, type GenreId } from '@/lib/saturnplay/config';
import { generateCourse, specFor, type Course } from '@/lib/saturnplay/course/generate';
import { sampleAt } from '@/lib/saturnplay/course/frame';
import { PUBLIC_GENRES, SKY, type SkyCourse } from '@/lib/saturnplay/explore/skyField';
import { createSky, updateSky } from './world';
import { ribbon, colorGeo, plain, type Prof } from './ribbonGeo';
import { deckGeometries } from './deckWorld';
import { loadKit } from './kitLoad';
import { eggHill, puffCluster, seaTexture, treeGeo } from './cloudWorld';
import { ROAD_TINT, TREE_OF, TREE_TINT, roadTintOf, treePlan } from '@/lib/saturnplay/course/style';
import { islandLife, RISE_LEAD, RISE_S, SINK_S } from '@/lib/sky/rise';
import type { SaturnTextures } from './saturnTextures';

const col = colorGeo;
const SAMPLES = 52;
/** how far (rad) the backdrop camera is tilted up from the real one */
const SKY_LIFT = 0.5;
/** the course resampled to ~96 points (the low LOD of design 3.5): the same shape, a fraction of the triangles */
function lowCourse(c: Course): Course { const n = SAMPLES, ds = c.length / n, x: number[] = [], z: number[] = [], h: number[] = [], k: number[] = [], y: number[] = []; for (let i = 0; i < n; i++) { const p = sampleAt(c, i * ds); x.push(p.x); z.push(p.z); h.push(p.h); k.push(p.k); y.push(p.y); } return { ...c, n, ds, x, z, h, k, y }; }
const geoCache = new Map<string, THREE.BufferGeometry>();
/** the miniature of an identity: road (the genre tint over dusty plum), cream rim both sides, the round label disc in its infield, a small brass tonearm post at the start gate. Local units = course units; the mesh is scaled by SKY.scale. */
export function skyCourseGeometry(genre: GenreId, variant: number, stage = 0, detail: 'low' | 'mid' | 'high' = 'mid'): THREE.BufferGeometry {
  const key = genre + variant + ':' + stage + detail; const got = geoCache.get(key); if (got) return got;
  const c = generateCourse(specFor(genre, variant)), lo = lowCourse(c), road = roadTintOf(genre), cream = '#f4e6c1', creamTop = '#fbf1d6';
  // the XC2 look: an elevated pastel ribbon (the genre's own tint) on a stone deck, a cream rim, brass posts, a paved plaza with petals and trees round a small hall
  const parts: THREE.BufferGeometry[] = [ribbon(lo, [{ d: -3.9, y: 0, hex: road }, { d: 3.9, y: 0, hex: road }] as Prof, { flip: false })];
  parts.push(ribbon(lo, [{ d: -3.9, y: 0, hex: cream }, { d: -4.0, y: 0.8, hex: creamTop }, { d: -4.4, y: 0.8, hex: creamTop }, { d: -4.5, y: 0, hex: cream }], { flip: true }), ribbon(lo, [{ d: 3.9, y: 0, hex: cream }, { d: 4.0, y: 0.8, hex: creamTop }, { d: 4.4, y: 0.8, hex: creamTop }, { d: 4.5, y: 0, hex: cream }]));
  parts.push(...deckGeometries(c, { spacing: detail === 'low' ? 26 : 19, yBase: -23, strip: lo, arches: detail !== 'low' }));
  for (let i = 0; i < lo.n; i += 5) for (const sd of [-1, 1]) { const p = sampleAt(lo, i * lo.ds); parts.push(col(new THREE.BoxGeometry(0.7, 2.2, 0.7).translate(p.x - Math.cos(p.h) * sd * 4.2, 1.3, p.z + Math.sin(p.h) * sd * 4.2), '#d9ad4b')); }
  { const P = c.plaza; parts.push(col(new THREE.CircleGeometry(P.r, 22).rotateX(-Math.PI / 2).translate(P.cx, 0.55, P.cz), '#f3e6c6'), col(new THREE.RingGeometry(P.r * 0.6, P.r * 0.8, 22, 1).rotateX(-Math.PI / 2).translate(P.cx, 0.6, P.cz), '#' + new THREE.Color(road).lerp(new THREE.Color('#ffffff'), 0.45).getHexString()));
    for (const t of treePlan(c, detail === 'low' ? 3 : 5)) { const kind = TREE_OF[genre], tt = TREE_TINT[kind]; parts.push(col(new THREE.CylinderGeometry(0.2, 0.3, 1.2 * t.size, 4).translate(t.x, 1.1, t.z), '#9a7350'), col(t.kind === 'cone' ? new THREE.ConeGeometry(1.1 * t.size, 3.2 * t.size, 5).translate(t.x, 2.6, t.z) : new THREE.SphereGeometry(1.3 * t.size, 5, 4).translate(t.x, 2.7, t.z), t.pick ? tt.crown2 : tt.crown)); } }
  { // the hall's silhouette at its middle: the foundation plate, then a body that grows with the stage (cream body, honey dome, pink annexes from stage 4, a brass spire at 8)
    const hx = c.plaza.cx, hz = c.plaza.cz; parts.push(col(new THREE.CylinderGeometry(3.6, 3.8, 0.7, 12).translate(hx, 0.7, hz), '#f3e8d2'));
    if (stage >= 1) { const r = 1.9 + 0.1 * stage, h = 2.4 + 0.7 * stage; parts.push(col(new THREE.CylinderGeometry(r, r + 0.2, h, 10).translate(hx, 1.05 + h / 2, hz), '#f2e6d0'), col(new THREE.SphereGeometry(r + 0.1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(hx, 1.05 + h, hz), '#c9a85a')); }
    if (stage >= 4) for (const sx of [-1, 1]) parts.push(col(new THREE.CylinderGeometry(1.0, 1.1, 2.4, 8).translate(hx + sx * 3.0, 2.2, hz), '#f6b3c9'));
    if (stage >= 8) parts.push(col(new THREE.CylinderGeometry(0.15, 0.2, 5, 5).translate(hx, 1.05 + 2.4 + 0.7 * 8 + 3.5, hz), '#d9ad4b')); }
  const p0 = sampleAt(lo, 0); parts.push(col(new THREE.CylinderGeometry(0.4, 0.5, 9, 6).translate(p0.x + Math.cos(p0.h) * 6, 4.8, p0.z - Math.sin(p0.h) * 6), '#d9ad4b'), col(new THREE.BoxGeometry(6.6, 0.1, 1.5).rotateY(p0.h).translate(p0.x, 0.42, p0.z), '#fbf1d6'));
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

export type SkyWorld = {
  scene: THREE.Scene; sky: THREE.Mesh; fog: THREE.Fog; group: THREE.Group;
  /** place the live courses (nearest first) and the cloud sea round the flier; `awake` says which genres sleep */
  update(o: { time: number; /** reduced motion: a plain grow, no rise */ calm?: boolean; /** the quality tier (low: no arches, trees, props) */ tier?: 'low' | 'mid' | 'high'; cam: THREE.PerspectiveCamera; fx: number; fz: number; courses: SkyCourse[]; awake: (g: GenreId) => boolean; /** the genres the member loves (a tiny star on their plates) */ oshi?: (g: GenreId) => boolean; /** the hall stage of a genre's courses (0 when asleep / unknown) */ stage?: (g: GenreId) => number }): void; liveCount(): number; dispose(): void;
};
export function createSkyWorld(tx: SaturnTextures | null): SkyWorld {
  const scene = new THREE.Scene(); const fog = new THREE.Fog(0xf6d6bf, 160, 520); scene.fog = fog; scene.background = new THREE.Color(0xf6d6bf);
  scene.add(new THREE.HemisphereLight(0xfff3e6, 0xe9c9a6, 1.9)); const sun = new THREE.DirectionalLight(0xffe7c8, 2.0); sun.position.set(-60, 120, 80); scene.add(sun);
  const sky = createSky(tx ? tx.sky : null, !!tx); scene.add(sky); const group = new THREE.Group(); group.name = 'skyCourses'; scene.add(group); const own: { dispose(): void }[] = [];
  // the cloud sea: a pastel plane far below + puffs on a grid round the flier (a deterministic cell hash, re-laid every frame: 70 matrices)
  const seaG = new THREE.PlaneGeometry(2400, 2400, 12, 12).rotateX(-Math.PI / 2); const seaT = seaTexture(20);
  const seaM = bend(new THREE.MeshLambertMaterial({ map: seaT }), 'skysea'); const sea = new THREE.Mesh(seaG, seaM); sea.position.y = SKY.seaY; sea.name = 'cloudSea'; sea.frustumCulled = false; scene.add(sea); own.push(seaG, seaM, seaT);
  const puffG = puffCluster(), puffM = bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'skypuff'); const puffs = new THREE.InstancedMesh(puffG, puffM, 32); puffs.frustumCulled = false; puffs.name = 'puffs'; scene.add(puffs); own.push(puffG, puffM);
  // the word plates: ONE instanced billboard draw from the atlas
  const atlas = plateAtlas(); own.push(atlas); const quad = new THREE.PlaneGeometry(1, 1); const aCell = new THREE.InstancedBufferAttribute(new Float32Array(SKY.cap), 1), aAlpha = new THREE.InstancedBufferAttribute(new Float32Array(SKY.cap), 1); quad.setAttribute('aCell', aCell); quad.setAttribute('aAlpha', aAlpha);
  const plateM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: atlas }, uBend: BEND.uBend, uFocus: BEND.uFocus }, vertexShader: `uniform float uBend; uniform vec2 uFocus; attribute float aCell; attribute float aAlpha; varying vec2 vUv; varying float vA;
    void main(){ float col = mod(aCell, ${COLS}.0); float row = floor(aCell / ${COLS}.0); vUv = (vec2(col, ${ROWS - 1}.0 - row) + uv) / vec2(${COLS}.0, ${ROWS}.0); vA = aAlpha; vec4 c = modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.); vec2 bd = c.xz - uFocus; c.y -= uBend * dot(bd, bd); vec3 s = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.0); vec4 mv = viewMatrix * c; mv.xy += position.xy * s.xy; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vA; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb, t.a * vA); }` });
  const plates = new THREE.InstancedMesh(quad, plateM, SKY.cap); plates.frustumCulled = false; plates.count = 0; plates.renderOrder = 4; plates.name = 'plates'; scene.add(plates); own.push(quad, plateM);
  // the course meshes: a pool of `cap`, geometry swapped per identity (shared, never cloned); two materials (awake / sleeping)
  const matAwake = bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'skycourse'), matSleep = bend(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0xb7aec2 }), 'skycoursesleep'); own.push(matAwake, matSleep);
  const pool: THREE.Mesh[] = []; for (let i = 0; i < SKY.cap; i++) { const m = new THREE.Mesh(skyCourseGeometry('food', 0), matAwake); m.visible = false; m.frustumCulled = false; m.name = 'skyCourse'; group.add(m); pool.push(m); }
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3(), cc = new THREE.Color(); const cell = 44; const hh = (a: number, b: number, s: number) => { let h = (Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ s) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  // the props round the courses (the XC2 sheet): candy sandstone rocks and pastel striped egg hills standing in the clouds, 2 per chunk on the side away from the course; 2 instanced draws
  const rockG = (() => { const g = new THREE.CylinderGeometry(0.62, 1, 1, 6, 1); g.translate(0, 0.5, 0); return g; })(), rockM = bend(new THREE.MeshLambertMaterial({ color: 0xffffff }), 'skyrock'); const rocks = new THREE.InstancedMesh(rockG, rockM, 14); rocks.frustumCulled = false; rocks.name = 'skyRocks'; scene.add(rocks); own.push(rockG, rockM);
  // the painted mesa cluster (saturnXKTrocks, low-poly LOD) replaces the drawn cones once loaded: at most 5 stand at a time, uniform scale
  let rockKit: { size: THREE.Vector3 } | null = null; void loadKit('rocks-lo').then((k) => { if (!k) return; (rocks as unknown as THREE.InstancedMesh<THREE.BufferGeometry>).geometry = k.geo; rockM.map = k.map; rockM.needsUpdate = true; rockKit = k; });
  const eggG = eggHill(), eggM = bend(new THREE.MeshLambertMaterial({ vertexColors: true }), 'skyegg'); const eggs = new THREE.InstancedMesh(eggG, eggM, 10); eggs.frustumCulled = false; eggs.name = 'skyEggs'; scene.add(eggs); own.push(eggG, eggM);
  // the backdrop is read through a virtual camera tilted UP by SKY_LIFT: the real camera looks steeply down (to read the courses), but the painted sky (rings, clouds) lives higher up
  const skyCam = new THREE.PerspectiveCamera(60, 0.46, 1, 100); const lift = new THREE.Quaternion(); const rightAx = new THREE.Vector3(); let live = 0;
  // the life of a course in the sky (lib/sky/rise.ts, the Jupiter / Mercury island language): it RISES from under the clouds with an overshoot (RISE_S), a course that leaves the range SINKS back (SINK_S)
  const lives = new Map<string, { k: number; out: number; c: SkyCourse }>(); let lastT = -1; const smooth = (t: number) => t * t * (3 - 2 * t);
  return {
    scene, sky, fog, group, liveCount: () => live,
    update(o) {
      skyCam.fov = o.cam.fov * 1.2; skyCam.aspect = o.cam.aspect; rightAx.set(1, 0, 0).applyQuaternion(o.cam.quaternion); lift.setFromAxisAngle(rightAx, SKY_LIFT); skyCam.quaternion.copy(o.cam.quaternion).premultiply(lift); updateSky(sky, skyCam); BEND.uFocus.value.set(o.fx, o.fz); sea.position.x = Math.round(o.fx / 120) * 120; sea.position.z = Math.round(o.fz / 120) * 120;
      const dt = lastT < 0 ? 0 : Math.min(0.1, Math.max(0, o.time - lastT)); lastT = o.time; const liveIds = new Set(o.courses.map((c) => c.id));
      for (const c of o.courses) { let l = lives.get(c.id); if (!l) { l = { k: -RISE_LEAD, out: -1, c }; lives.set(c.id, l); } l.c = c; if (l.out >= 0) { l.out = -1; l.k = Math.max(l.k, 0.4); } }
      for (const [id, l] of lives) { if (!liveIds.has(id)) { if (l.out < 0) l.out = 0; l.out += dt / SINK_S; if (l.out >= 1) lives.delete(id); } else if (l.k < 1) l.k += dt / RISE_S; }
      const items = [...o.courses.map((c) => lives.get(c.id)!), ...[...lives.values()].filter((l) => l.out >= 0)].slice(0, SKY.cap);
      // puffs: the cloud sea (a window of cells round the flier) + a ring of clouds curling round the base of every course (they swell while it rises)
      let pn = 0; const MAXP = 26; const ccx = Math.round(o.fx / cell), ccz = Math.round(o.fz / cell);
      for (let i = -6; i <= 5 && pn < 18; i++) for (let j = -8; j <= 4 && pn < 18; j++) { const cx = ccx + i, cz = ccz + j; if (hh(cx, cz, 1) > 0.5) continue; const k = 2.5 + hh(cx, cz, 2) * 3.5; pos.set(cx * cell + (hh(cx, cz, 3) - 0.5) * cell * 0.8, SKY.seaY + 0.5 + hh(cx, cz, 4) * 2.5 + Math.sin(o.time * 0.3 + cx) * 0.4, cz * cell + (hh(cx, cz, 5) - 0.5) * cell * 0.8); sc.set(k * 0.95, k * 0.7, k * 0.95); mm.compose(pos, q, sc); puffs.setMatrixAt(pn++, mm); }
      live = 0; let pc = 0; pool.forEach((m) => { m.visible = false; });
      items.forEach((l, i) => { const c = l.c, life = islandLife({ k: l.k, out: l.out, leaving: l.out >= 0 }, o.calm); if (life.s <= 0.01) return; const m = pool[i], awake = o.awake(c.genre), tier = o.tier ?? 'mid';
        m.geometry = skyCourseGeometry(c.genre, c.variant, awake ? Math.max(0, Math.min(8, Math.floor(o.stage?.(c.genre) ?? 0))) : 0, tier); m.material = awake ? matAwake : matSleep; m.position.set(c.x, SKY.courseY - life.dy + Math.sin(o.time * 0.5 + c.cx) * 0.3, c.z); m.rotation.set(c.tilt * 0.4, c.yaw, c.tilt * 0.25, 'YXZ'); m.scale.setScalar(SKY.scale * life.s); m.visible = true; live++;
        const bump = 1 + (l.k < 1 && l.out < 0 ? 0.9 * (1 - smooth(Math.max(0, l.k))) : 0), ring = 19; for (let j = 0; j < 4 && pn < MAXP; j++) { const a = c.yaw + (j / 4) * Math.PI * 2 + hh(c.cx, c.cz, 9 + j); pos.set(c.x + Math.cos(a) * ring * (0.8 + hh(c.cx, j, 2) * 0.5), SKY.seaY + 1.2 - (l.out >= 0 ? l.out * 2 : 0), c.z + Math.sin(a) * ring * (0.8 + hh(c.cz, j, 3) * 0.5)); const kk = (3 + hh(c.cx + j, c.cz, 7) * 1.8) * bump * Math.max(0.3, life.s); sc.set(kk * 0.95, kk * 0.7, kk * 0.95); mm.compose(pos, q, sc); puffs.setMatrixAt(pn++, mm); }
        pos.set(c.x, SKY.courseY - life.dy + 11 * life.s + Math.sin(o.time * 0.8 + c.cz) * 0.6, c.z); sc.set(10 * life.s, 3.7 * life.s, 1); mm.compose(pos, q, sc); plates.setMatrixAt(pc, mm); aCell.setX(pc, plateCell(c.genre, !awake, !!o.oshi?.(c.genre))); aAlpha.setX(pc, life.s); pc++; });
      puffs.count = pn; puffs.instanceMatrix.needsUpdate = true; plates.count = pc; plates.instanceMatrix.needsUpdate = true; aCell.needsUpdate = aAlpha.needsUpdate = true;
      // the props: 2 per chunk in a 7 x 7 window, away from the chunk's course (rocks up to 22, eggs up to 10)
      let rn = 0, en = 0; const rockCols = ['#ecc3a0', '#f0cdb0', '#e8bb98'];
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const cx = Math.round(o.fx / SKY.chunk) + i, cz = Math.round(o.fz / SKY.chunk) + j; for (let p = 0; p < 2; p++) { const a = hh(cx, cz, 20 + p) * Math.PI * 2, r = SKY.chunk * 0.42 + hh(cx, cz, 30 + p) * 6, x = cx * SKY.chunk + Math.cos(a) * r, z = cz * SKY.chunk + Math.sin(a) * r; if (Math.hypot(x - o.fx, z - o.fz) > SKY.range * 1.25) continue;
        if (hh(cx, cz, 40 + p) < 0.5) { if (rn >= (rockKit ? 5 : 14) || (o.tier ?? 'mid') === 'low') continue; const h = 5 + hh(cx, cz, 50 + p) * 8, w = 3.5 + hh(cx, cz, 60 + p) * 3.5; pos.set(x, SKY.seaY - (rockKit ? 1.5 : 4), z); if (rockKit) { const k = (h + 3) / rockKit.size.y; sc.set(k, k, k); } else sc.set(w, h + 4, w); mm.compose(pos, q, sc); rocks.setMatrixAt(rn, mm); cc.set(rockKit ? '#ffffff' : rockCols[(cx + cz + p + 9) % 3]); rocks.setColorAt(rn, cc); rn++; }
        else { if (en >= 10 || (o.tier ?? 'mid') === 'low') continue; const w = 4 + hh(cx, cz, 70 + p) * 4; pos.set(x, SKY.seaY - 1, z); sc.set(w, w * 1.1, w); mm.compose(pos, q, sc); eggs.setMatrixAt(en++, mm); } } }
      rocks.count = rn; eggs.count = en; rocks.instanceMatrix.needsUpdate = eggs.instanceMatrix.needsUpdate = true; if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    },
    dispose() { for (const d of own) d.dispose(); rocks.dispose(); eggs.dispose(); puffs.dispose(); plates.dispose(); (sky.material as THREE.Material).dispose(); sky.geometry.dispose(); },
  };
}
