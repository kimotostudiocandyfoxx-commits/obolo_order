import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_SITES, LIBRARY, MY_SITE, NOOK, OSHI_SITES, PIECES_AT, PLUTO_GENRES, SNOW, type GrowthPiece } from '@/lib/pluto/config';
import { dipOf, groundHeight, siteAt } from '@/lib/pluto/terrain';
import { flakeAt } from '@/lib/pluto/snow';
import { plutoSettings, plutoTier } from '@/lib/pluto/tier';
import type { QualityTier } from '@/lib/perf/qualityTier';

/**
 * The world of Pluto, procedural stand-ins (¥0): a snowy lilac plain with the 9 glades cut in, a pink-lilac dusk sky dome, pines, falling snow, My Library as a stack of pastel books that grows 0..8,
 * and 8 small book cottages. STAND-INS ONLY: the real look comes from the concept rounds (mushroom library, book tower, cabin ...); this file fixes the scale, the footprint and the draw budget.
 * Ground = ONE displaced grid coloured by height; sky = vertex-coloured dome; library = ONE merged mesh rebuilt per stage; cottages = ONE merged mesh; pines = ONE InstancedMesh; snow = ONE Points. No glow, no post-process, no textures.
 */
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { snow: new THREE.Color('#f7f2f8'), shade: new THREE.Color('#dccdef'), pinkSnow: new THREE.Color('#f6e3ee'), cap: new THREE.Color('#fbf8fb'), wood: new THREE.Color('#8b6a66'), lamp: new THREE.Color('#f7d98a'), flag: new THREE.Color('#f09ab4'), cream: new THREE.Color('#f3e6d0'), pine: new THREE.Color('#9fb7d0') };
const BOOKS = ['#b9a6dd', '#f0a8bd', '#8fb4e3', '#f3cf7a', '#9fd4b8', '#e9b7a0', '#a8a0d8'].map((c) => new THREE.Color(c));

export type PlutoWorld = { scene: THREE.Scene; fog: THREE.Fog; stage: number; tier: QualityTier; setStage(n: number): void; update(t: number, camera: THREE.Camera, reduced: boolean): void; tris(): number; dispose(): void };

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
/** a painted box at a place (x, y of its bottom, z), with a yaw */
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, yaw = 0, tiltZ = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, h / 2, 0); if (tiltZ) g.rotateZ(tiltZ); g.rotateY(yaw); g.translate(x, y, z); return paint(g, c);
}
function cyl(r: number, h: number, x: number, y: number, z: number, c: THREE.Color, rotX = 0): THREE.BufferGeometry { const g = new THREE.CylinderGeometry(r, r, h, 10).toNonIndexed(); g.rotateX(rotX); g.translate(x, y, z); return paint(g, c); }
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); return g; };

/** My Library stand-in at a stage: a stack of books (each a coloured slab with a snow cap), pieces per PIECES_AT. Returns the geometry (ONE draw) */
export function buildLibrary(stage: number): THREE.BufferGeometry {
  const has = (p: GrowthPiece) => PIECES_AT[Math.max(0, Math.min(8, stage))].includes(p); const P: THREE.BufferGeometry[] = []; let y = 0;
  const slab = (w: number, d: number, h: number, i: number, yaw: number) => { P.push(box(w, h, d, 0, y, 0, BOOKS[i % BOOKS.length], yaw)); P.push(box(w * 0.98, 0.16, d * 0.98, 0, y + h, 0, C.cap, yaw)); y += h + 0.1; };
  const mound = new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); mound.scale(1.3, 0.35, 1.3); P.push(paint(mound, C.cap));
  slab(has('body') ? 6.4 : 2.4, has('body') ? 4.6 : 1.7, has('body') ? 1.3 : 0.5, 0, 0);
  if (has('body')) { slab(5.8, 4.2, 1.1, 1, 0.12); slab(5.2, 3.8, 1.3, 2, -0.1); slab(4.6, 3.4, 1.0, 3, 0.08); }
  if (has('door')) { P.push(box(1.3, 1.9, 0.3, LIBRARY.door.x, 0.05, 2.35, C.wood)); P.push(cyl(0.65, 0.3, LIBRARY.door.x, 1.95, 2.5, C.wood, Math.PI / 2)); for (let s = 0; s < 2; s++) P.push(box(2.6 - s * 0.4, 0.25, 1.0, 0, -0.05 + s * 0.22, 3.2 - s * 0.55, C.cap)); }
  if (has('windows')) for (const [wx, wy] of [[-2.0, 2.3], [2.0, 2.3], [-1.4, 4.4], [1.4, 4.4]]) P.push(cyl(0.45, 0.2, wx, wy, 1.95, C.lamp, Math.PI / 2));
  if (has('upper')) { slab(4.0, 3.0, 1.1, 4, -0.15); slab(3.4, 2.6, 1.0, 5, 0.1); slab(2.8, 2.2, 1.0, 6, -0.05); }
  if (has('balcony')) { const by = 4.9; for (const [bx, bz, bw, bd] of [[0, 1.95, 4.2, 0.12], [-2.05, 0.9, 0.12, 2.2], [2.05, 0.9, 0.12, 2.2]] as const) P.push(box(bw, 0.5, bd, bx, by, bz, C.wood)); }
  if (has('annex')) { P.push(box(2.6, 1.4, 2.2, -4.6, 0, 0.4, BOOKS[3], 0.2)); P.push(box(2.5, 0.14, 2.1, -4.6, 1.4, 0.4, C.cap, 0.2)); P.push(box(1.9, 1.1, 1.8, -4.6, 1.54, 0.4, BOOKS[1], -0.1)); P.push(box(1.8, 0.14, 1.7, -4.6, 2.64, 0.4, C.cap, -0.1)); }
  if (has('lanterns')) for (const [lx, lz] of [[-3.4, 5.2], [3.4, 5.2], [-3.4, -3.4], [3.4, -3.4]] as const) { P.push(box(0.16, 1.7, 0.16, lx, 0, lz, C.wood)); P.push(box(0.5, 0.5, 0.5, lx, 1.7, lz, C.lamp)); P.push(box(0.6, 0.12, 0.6, lx, 2.2, lz, C.cap)); }
  if (has('crown')) { slab(2.2, 1.8, 0.8, 0, 0.2); P.push(box(0.12, 2.6, 0.12, 0, y, 0, C.wood)); P.push(box(1.3, 0.8, 0.06, 0.7, y + 1.7, 0, C.flag)); }
  return merge(P);
}
/** the 8 book cottages (ONE merged geometry, hall-local pieces moved to each oshi site): an upright book with an A-frame cover roof, a door, a ribbon bookmark, a bench, in the genre colour */
export function buildCottages(): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = [];
  for (const s of OSHI_SITES) {
    const col = new THREE.Color(PLUTO_GENRES.find((g) => g.id === s.genre)!.hex); const at = (g: THREE.BufferGeometry) => { g.translate(s.cx, groundHeight(s.cx, s.cz), s.cz); P.push(g); };
    at(box(3.4, 2.6, 2.6, 0, 0, 0, col)); at(box(3.5, 0.12, 2.7, 0, 0.0, 0, C.cream)); at(box(1.9, 0.14, 3.1, -0.85, 2.6, 0, col.clone().lerp(C.cap, 0.25), 0, 0.5)); at(box(1.9, 0.14, 3.1, 0.85, 2.6, 0, col.clone().lerp(C.cap, 0.25), 0, -0.5));
    at(box(2.1, 0.16, 3.2, -0.85, 3.05, 0, C.cap, 0, 0.5)); at(box(2.1, 0.16, 3.2, 0.85, 3.05, 0, C.cap, 0, -0.5));
    at(box(0.9, 1.4, 0.2, 0, 0, 1.32, C.wood)); at(box(0.22, 1.6, 0.06, 1.2, 0.2, 1.32, C.cap.clone().lerp(col, 0.6))); at(box(1.8, 0.3, 0.7, NOOK.bench.x - 0.4, 0, NOOK.bench.z - 0.9, C.wood)); at(box(1.9, 0.08, 0.8, NOOK.bench.x - 0.4, 0.3, NOOK.bench.z - 0.9, C.cap));
    at(box(0.14, 1.6, 0.14, -2.4, 0, 1.9, C.wood)); at(box(0.4, 0.4, 0.4, -2.4, 1.6, 1.9, C.lamp));
  }
  return merge(P);
}
function skyDome(): THREE.Mesh {
  const g = new THREE.SphereGeometry(900, 24, 14); const pos = g.attributes.position, n = pos.count, a = new Float32Array(n * 3);
  const top = new THREE.Color('#b6b8ec'), mid = new THREE.Color('#dcc0ee'), hor = new THREE.Color('#f8d4e0'); const c = new THREE.Color();
  for (let i = 0; i < n; i++) { const y = pos.getY(i) / 900; if (y > 0.2) c.copy(mid).lerp(top, Math.min(1, (y - 0.2) / 0.7)); else c.copy(hor).lerp(mid, Math.max(0, y) / 0.2); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); m.name = 'sky'; m.renderOrder = -10; return m;
}
function groundMesh(step: number, half: number): THREE.Mesh {
  const n = Math.round((half * 2) / step); const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n); g.rotateX(-Math.PI / 2); const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z); pos.setY(i, y); const s = siteAt(x, z); let dip = 0; if (s) dip = -dipOf(s, Math.hypot(x - s.cx, z - s.cz)) / s.depth;
    c.copy(C.snow).lerp(C.shade, Math.max(0, Math.min(1, (0.2 - y) * 0.8)) * 0.6).lerp(C.pinkSnow, 0.25 + 0.15 * Math.sin(x * 0.05 + z * 0.04)); if (s && s.kind === 'my') c.lerp(C.cap, dip * 0.5);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.name = 'ground'; return m;
}
function pines(count: number): THREE.InstancedMesh | null {
  if (count <= 0) return null;
  const a = new THREE.ConeGeometry(1.5, 3.2, 7).toNonIndexed(); a.translate(0, 2.4, 0); paint(a, C.pine); const b = new THREE.ConeGeometry(1.0, 2.4, 7).toNonIndexed(); b.translate(0, 4.4, 0); paint(b, C.cap); const t = new THREE.CylinderGeometry(0.22, 0.28, 1, 6).toNonIndexed(); t.translate(0, 0.5, 0); paint(t, C.wood);
  const im = new THREE.InstancedMesh(merge([a, b, t]), new THREE.MeshLambertMaterial({ vertexColors: true }), count); const r = mul(7), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0, guard = 0;
  while (k < count && guard++ < count * 40) {
    const ang = r() * Math.PI * 2, rad = 30 + r() * 120, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < s.R + 2)) continue; if (Math.abs(x) < 7 && z > 8) continue; // keep the start lane free
    const sc = 0.8 + r() * 0.9; e.set(0, r() * 6.28, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.1, z), q, new THREE.Vector3(sc, sc, sc)); im.setMatrixAt(k++, m);
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; im.name = 'pines'; return im;
}
function flakeTexture(): THREE.Texture { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function createWorld(o: { stage: number; tier?: QualityTier }): PlutoWorld {
  const tier = o.tier ?? plutoTier(); const S = plutoSettings(tier); const scene = new THREE.Scene(); scene.background = new THREE.Color('#e7d3ee');
  const fog = new THREE.Fog('#ecd9ef', 90, 330); scene.fog = fog;
  scene.add(new THREE.HemisphereLight('#fdf2fa', '#cfc2e8', 0.95)); scene.add(new THREE.AmbientLight('#f6eefa', 0.55)); const sun = new THREE.DirectionalLight('#fff1e6', 1.7); sun.position.set(-40, 60, 50); scene.add(sun);
  const sky = skyDome(); scene.add(sky); const ground = groundMesh(S.groundStep, 170); scene.add(ground);
  const cott = new THREE.Mesh(buildCottages(), new THREE.MeshLambertMaterial({ vertexColors: true })); cott.name = 'cottages'; scene.add(cott);
  const pn = pines(S.pines); if (pn) scene.add(pn);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const lib = new THREE.Mesh(buildLibrary(o.stage), mat); lib.name = 'library'; lib.position.set(MY_SITE.cx, groundHeight(MY_SITE.cx, MY_SITE.cz), MY_SITE.cz); scene.add(lib);
  const snowG = new THREE.BufferGeometry(); const sp = new Float32Array(S.flakes * 3); snowG.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const tex = flakeTexture();
  const snow = new THREE.Points(snowG, new THREE.PointsMaterial({ color: '#ffffff', size: SNOW.size * 2.4, sizeAttenuation: true, map: tex, transparent: true, alphaTest: 0.5, depthWrite: false, fog: true })); snow.frustumCulled = false; snow.name = 'snow'; scene.add(snow);
  const w: PlutoWorld = {
    scene, fog, stage: o.stage, tier,
    setStage(n) { w.stage = Math.max(0, Math.min(8, Math.round(n))); lib.geometry.dispose(); lib.geometry = buildLibrary(w.stage); },
    update(t, camera, reduced) {
      sky.position.copy(camera.position); const cx = camera.position.x, cz = camera.position.z, p: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < S.flakes; i++) { flakeAt(i, t, cx, cz, reduced, p); sp[i * 3] = p[0]; sp[i * 3 + 1] = p[1] + groundHeight(p[0], p[2]) * 0; sp[i * 3 + 2] = p[2]; }
      snowG.attributes.position.needsUpdate = true;
    },
    tris() { let n = 0; scene.traverse((m) => { const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && (m as THREE.Mesh).isMesh) { const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += m instanceof THREE.InstancedMesh ? c * m.count : c; } }); return Math.round(n); },
    dispose() { scene.traverse((m) => { const x = m as THREE.Mesh; x.geometry?.dispose?.(); const mt = x.material as THREE.Material | undefined; mt?.dispose?.(); }); tex.dispose(); },
  };
  return w;
}
