import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_SITES, LIBRARY, MY_SITE, NOOK, OSHI_SITES, PIECES_AT, PLUTO_GENRES, SNOW, type GrowthPiece, type Site } from '@/lib/pluto/config';
import { dipOf, groundHeight, siteAt } from '@/lib/pluto/terrain';
import type { Floating } from '@/lib/pluto/around';
import { CLEARING, TRAILS, fenceSide, lampSpots, startCenterX, trailDist } from '@/lib/pluto/paths';
import { flakeAt } from '@/lib/pluto/snow';
import { plutoSettings, plutoTier } from '@/lib/pluto/tier';
import { BEND, bend } from '@/components/meadow/look';
import { bendRigid } from './rigid';
import { PLUTO_K } from '@/lib/planet/sphereGround';
import { loadCards, type CardItem } from './cards';
import { GLB_FROM, glbMaterial, glbOn, LOD_NEAR, loadPlutoGlb, simplifiedGlb, tintedSet, type GlbKind, type TintedSet } from './glb';
import { OSHI_LOOK } from '@/lib/pluto/config';
import type { QualityTier } from '@/lib/perf/qualityTier';

/**
 * The world of Pluto, procedural stand-ins (¥0): a snowy lilac plain with the 9 glades cut in, a pink-lilac dusk sky dome, pines, falling snow, My Library as a stack of pastel books that grows 0..8,
 * and 8 small book cottages. STAND-INS ONLY: the real look comes from the concept rounds (mushroom library, book tower, cabin ...); this file fixes the scale, the footprint and the draw budget.
 * Ground = ONE displaced grid coloured by height; sky = vertex-coloured dome; library = ONE merged mesh rebuilt per stage; cottages = ONE merged mesh; pines = ONE InstancedMesh; snow = ONE Points. No glow, no post-process, no textures.
 */
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { snow: new THREE.Color('#f7f2f8'), shade: new THREE.Color('#dccdef'), pinkSnow: new THREE.Color('#f6e3ee'), cap: new THREE.Color('#fbf8fb'), wood: new THREE.Color('#8b6a66'), lamp: new THREE.Color('#f7d98a'), flag: new THREE.Color('#f09ab4'), cream: new THREE.Color('#f3e6d0'), pine: new THREE.Color('#9fb7d0') };
const BOOKS = ['#b9a6dd', '#f0a8bd', '#8fb4e3', '#f3cf7a', '#9fd4b8', '#e9b7a0', '#a8a0d8'].map((c) => new THREE.Color(c));

export type PlutoWorld = { glb(): { library: boolean; bases: number; lod: { hi: number; lo: number; nearHosts: number }[] }; setFloating(items: readonly Floating[], cam?: { x: number; y: number; z: number }): void; scene: THREE.Scene; fog: THREE.Fog; stage: number; tier: QualityTier; setStage(n: number): void; update(t: number, camera: THREE.Camera, reduced: boolean, focus?: { x: number; z: number }): void; tris(): number; dispose(): void };

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
/** a painted box at a place (x, y of its bottom, z), with a yaw */
function box(w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, yaw = 0, tiltZ = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(0, h / 2, 0); if (tiltZ) g.rotateZ(tiltZ); g.rotateY(yaw); g.translate(x, y, z); return paint(g, c);
}
function cyl(r: number, h: number, x: number, y: number, z: number, c: THREE.Color, rotX = 0): THREE.BufferGeometry { const g = new THREE.CylinderGeometry(r, r, h, 10).toNonIndexed(); g.rotateX(rotX); g.translate(x, y, z); return paint(g, c); }
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); return g; };

const dome = (r: number, sx: number, sy: number, x: number, y: number, z: number, c: THREE.Color, seg = 14): THREE.BufferGeometry => { const g = new THREE.SphereGeometry(r, seg, 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); g.scale(sx, sy, sx); g.translate(x, y, z); return paint(g, c); };
const stem = (r0: number, r1: number, h: number, x: number, y: number, z: number, c: THREE.Color): THREE.BufferGeometry => { const g = new THREE.CylinderGeometry(r1, r0, h, 12).toNonIndexed(); g.translate(x, y + h / 2, z); return paint(g, c); };
const CAPC = new THREE.Color('#f0a8bd'), STEMC = new THREE.Color('#f7ead8');
/** My Library, the MUSHROOM (owner 2027-01-01) as a procedural stand-in at a stage: a cream stem under a snow-capped pink cap; pieces per PIECES_AT (seed, body, door, windows, upper cap, balcony, annex, lanterns, crown). ONE draw. The shelves
 *  show through the round windows in the final art; the real look comes from the image rounds (plutoM1 ...). */
export function buildLibrary(stage: number): THREE.BufferGeometry {
  const has = (p: GrowthPiece) => PIECES_AT[Math.max(0, Math.min(8, stage))].includes(p); const P: THREE.BufferGeometry[] = [];
  const m = new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); m.scale(1.4, 0.3, 1.4); P.push(paint(m, C.cap));
  let top = 0.9;
  if (!has('body')) { P.push(stem(0.35, 0.3, 0.7, 0, 0, 0, STEMC)); P.push(dome(0.8, 1, 0.7, 0, 0.7, 0, CAPC)); return merge(P); }
  const upper = has('upper'); const stemH = upper ? 6.2 : 4.4; P.push(stem(2.6, 2.0, stemH, 0, 0, 0, STEMC)); top = stemH;
  const capR = upper ? 4.6 : 3.4; P.push(dome(capR, 1, upper ? 0.62 : 0.55, 0, top - 0.2, 0, CAPC, 18)); P.push(dome(capR * 0.93, 1, upper ? 0.62 : 0.55, 0, top + 0.02, 0, C.cap, 18));
  for (let i = 0; i < (upper ? 7 : 4); i++) { const a = i * 2.4 + 0.5, r = capR * (0.45 + (i % 3) * 0.16); P.push(cyl(0.3, 0.1, Math.sin(a) * r, top - 0.2 + Math.sqrt(Math.max(0, 1 - (r / capR) ** 2)) * capR * 0.5 + 0.02, Math.cos(a) * r, C.cream)); }
  if (has('door')) { P.push(box(1.3, 1.9, 0.3, 0, 0.05, 2.1, C.wood)); P.push(cyl(0.65, 0.3, 0, 1.95, 2.2, C.wood, Math.PI / 2)); for (let s = 0; s < 2; s++) P.push(box(2.6 - s * 0.4, 0.25, 1.0, 0, -0.05 + s * 0.22, 3.0 - s * 0.55, C.cap)); }
  if (has('windows')) for (const [wx, wy] of [[-1.15, stemH * 0.62], [1.15, stemH * 0.62], [0, stemH * 0.82]]) P.push(cyl(0.42, 0.2, wx, wy, 1.75, C.lamp, Math.PI / 2));
  if (has('balcony')) { const by = 2.7, R = 2.55; for (let i = 0; i < 12; i++) { const a = -1.1 + (i / 11) * 2.2; P.push(box(0.16, 0.5, 0.16, Math.sin(a) * R, by, Math.cos(a) * R, C.wood)); } P.push(box(3.6, 0.1, 0.12, 0, by + 0.5, 2.3, C.wood)); }
  if (has('annex')) { P.push(stem(0.9, 0.7, 1.7, -4.4, 0, 0.8, STEMC)); P.push(dome(1.5, 1, 0.7, -4.4, 1.5, 0.8, new THREE.Color('#b9a6dd'))); P.push(dome(1.4, 1, 0.7, -4.4, 1.7, 0.8, C.cap)); P.push(box(0.5, 0.8, 0.08, -4.4, 0, 1.6, C.wood)); }
  if (has('lanterns')) for (const [lx, lz] of [[-3.2, 4.6], [3.2, 4.6], [-3.4, -3.4], [3.4, -3.4]] as const) { P.push(box(0.16, 1.7, 0.16, lx, 0, lz, C.wood)); P.push(box(0.5, 0.5, 0.5, lx, 1.7, lz, C.lamp)); P.push(box(0.6, 0.12, 0.6, lx, 2.2, lz, C.cap)); }
  if (has('crown')) { const cy = top - 0.2 + capR * (upper ? 0.62 : 0.55); P.push(box(0.12, 2.4, 0.12, 0, cy - 0.1, 0, C.wood)); P.push(box(1.3, 0.8, 0.06, 0.7, cy + 1.5, 0, C.flag)); }
  return merge(P);
}
/** the 8 oshi libraries (ONE merged geometry): small mushroom libraries in the genre colour, each with a door, a lamp, a ribbon bookmark and a bench */
export function buildCottages(sites: readonly Site[] = OSHI_SITES): THREE.BufferGeometry {
  const P: THREE.BufferGeometry[] = [];
  if (!sites.length) P.push(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)).setAttribute('color', new THREE.BufferAttribute(new Float32Array(9), 3)));
  for (const s of sites) {
    const col = new THREE.Color(PLUTO_GENRES.find((g) => g.id === s.genre)!.hex); const y0 = groundHeight(s.cx, s.cz); const at = (g: THREE.BufferGeometry) => { g.translate(s.cx, y0, s.cz); P.push(g); };
    at(stem(1.3, 1.0, 2.0, 0, 0, 0, STEMC)); at(dome(2.3, 1, 0.62, 0, 1.8, 0, col, 12)); at(dome(2.15, 1, 0.62, 0, 2.0, 0, C.cap, 12));
    at(box(0.9, 1.4, 0.2, 0, 0, 1.15, C.wood)); at(box(0.22, 1.6, 0.06, 1.0, 0.2, 1.1, C.cap.clone().lerp(col, 0.6))); at(cyl(0.3, 0.16, -0.7, 1.2, 1.0, C.lamp, Math.PI / 2));
    at(box(1.8, 0.3, 0.7, NOOK.bench.x - 0.4, 0, NOOK.bench.z - 0.9, C.wood)); at(box(1.9, 0.08, 0.8, NOOK.bench.x - 0.4, 0.3, NOOK.bench.z - 0.9, C.cap));
    at(box(0.14, 1.6, 0.14, -2.4, 0, 1.9, C.wood)); at(box(0.4, 0.4, 0.4, -2.4, 1.6, 1.9, C.lamp));
  }
  return merge(P);
}
/** the painted sky panel (plutoS1: periwinkle to blush, flat white snow dots, cloud banks): u = azimuth all round (the strip is the panel mirrored 4 times, so it wraps with no seam), v = elevation -39..+53 degrees so the panel's lilac mountains and far pine hills stand right above the sphere's limb */
function skyDome(): { mesh: THREE.Mesh; load(): void } {
  const g = new THREE.SphereGeometry(900, 32, 20); const pos = g.attributes.position, n = pos.count, a = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const top = new THREE.Color('#aab0ec'), mid = new THREE.Color('#dcc0ee'), hor = new THREE.Color('#f8d4e0'); const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i) / 900, z = pos.getZ(i); const yy = Math.max(0, y); if (yy > 0.2) c.copy(mid).lerp(top, Math.min(1, (yy - 0.2) / 0.7)); else c.copy(hor).lerp(mid, yy / 0.2); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b;
    uv[i * 2] = g.attributes.uv.getX(i); /* the sphere's own u runs 0..1 round with a duplicated seam column: no triangle straddles a jump */ void x; void z; uv[i * 2 + 1] = Math.max(0, Math.min(1, (Math.asin(Math.max(-1, Math.min(1, y))) * 57.2958 + 39 + 3) / 92));
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  // the painted panel pinches into vertical streaks at the zenith (every azimuth meets there): fade to the painted zenith tone above about 45 degrees
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSkyY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkyY = normalize(position).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSkyY;').replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.64, 0.92) * (dot(diffuseColor.rgb, vec3(0.333)) * 1.45 + 0.05), 0.42); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.38, 0.8), smoothstep(0.12, 0.62, vSkyY) * 0.62); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.46, 0.84), smoothstep(0.5, 0.78, vSkyY)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.8, 0.78) * (dot(diffuseColor.rgb, vec3(0.333)) * 0.5 + 0.62), (1.0 - smoothstep(0.02, 0.3, vSkyY)) * 0.4);\n#endif');
  };
  const mesh = new THREE.Mesh(g, m); mesh.name = 'sky'; mesh.renderOrder = -10;
  return { mesh, load() { new THREE.TextureLoader().load('/pluto/sky.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; m.vertexColors = false; m.map = t; m.needsUpdate = true; }, undefined, () => undefined); } };
}
/** the painted ground (plutoG1 snow drifts, plutoG2 trampled trail with footprints, both seamless tiles; a world-sized mask says where the trails run) on top of the vertex shading; a radial shading gradient makes the sphere read: brighter under the player, cooler toward the limb */
function trailMask(): THREE.Texture {
  const N = 1024, H = 130; const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round'; g.filter = 'blur(5px)';
  const px = (v: number) => ((v + H) / (2 * H)) * N;
  // wheel / sled tracks: two thin lines either side of each trail's centre (green channel)
  g.save(); g.filter = 'blur(0.8px)'; g.strokeStyle = '#0f0'; for (const tr of TRAILS) { g.lineWidth = 1.5; for (const sd of [-1, 1]) { g.beginPath(); tr.pts.forEach((pt, i) => { const a = tr.pts[Math.max(0, i - 1)], b = tr.pts[Math.min(tr.pts.length - 1, i + 1)]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; const x = px(pt[0] - (dz / L) * 1.05 * sd), y = px(pt[1] + (dx / L) * 1.05 * sd); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } } g.restore(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#f00';
  for (const tr of TRAILS) { g.lineWidth = tr.w * (N / (2 * H)) * 1.05; g.beginPath(); tr.pts.forEach((p, i) => { const x = ((p[0] + H) / (2 * H)) * N, y = ((p[1] + H) / (2 * H)) * N; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
  g.fillStyle = '#f00'; g.beginPath(); g.arc(px(CLEARING.x), px(CLEARING.z), CLEARING.r * (N / (2 * H)), 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false; t.anisotropy = 4; return t;
}
function groundMaterial(): { mat: THREE.MeshLambertMaterial; load(): void } {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); one.needsUpdate = true;
  const U = { uG: { value: one as THREE.Texture }, uP: { value: one as THREE.Texture }, uM: { value: trailMask() as THREE.Texture } };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;\nvarying float vDist;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vDist = length(position.xz - uFocus);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uG;\nuniform sampler2D uP;\nuniform sampler2D uM;\nvarying vec2 vW;\nvarying float vDist;').replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 gt = texture2D(uG, vW / 15.0).rgb; vec3 pt = texture2D(uP, vW / 11.0).rgb; vec3 mk = texture2D(uM, (vW + 130.0) / 260.0).rgb; float pm = mk.r; float tk = mk.g;
        pm = smoothstep(0.15, 0.85, pm); float edge = pm * (1.0 - pm) * 4.0; vec3 gc = clamp((gt - 0.74) * 0.8 + 0.94, 0.0, 1.0); float gl = dot(gc, vec3(0.333)); gc = mix(vec3(gl), gc, 1.18) * vec3(1.0, 0.975, 0.975); float pl = dot(pt, vec3(0.333)); vec3 pc = vec3(1.0, 0.985, 0.98) * (0.98 + pl * 0.08); vec3 tex = mix(gc, pc, pm); tex *= mix(vec3(1.0), vec3(0.78, 0.72, 0.92), edge * 0.5); tex *= mix(vec3(1.0), vec3(0.7, 0.64, 0.9), tk * pm); diffuseColor.rgb *= tex * 1.1;
        float limb = smoothstep(22.0, 84.0, vDist); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.56, 0.9), limb * 0.68);
        diffuseColor.rgb *= 1.0 + 0.05 * (1.0 - smoothstep(0.0, 50.0, vDist)); }`);
  };
  return { mat, load() { const L = new THREE.TextureLoader(); for (const [k, url] of [['uG', '/pluto/ground.webp'], ['uP', '/pluto/path.webp']] as const) L.load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; U[k].value = t; }, undefined, () => undefined); } };
}
function groundMesh(step: number, half: number, mat: THREE.Material): THREE.Mesh {
  const n = Math.round((half * 2) / step); const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n); g.rotateX(-Math.PI / 2); const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z); pos.setY(i, y); const s = siteAt(x, z); let dip = 0; if (s) dip = -dipOf(s, Math.hypot(x - s.cx, z - s.cz)) / s.depth;
    c.setRGB(1, 1, 1).lerp(C.shade, Math.max(0, Math.min(1, (0.2 - y) * 0.8)) * 0.35); if (s && s.kind === 'my') c.lerp(C.cap, dip * 0.3);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = 'ground'; return m;
}
function pines(count: number): THREE.InstancedMesh | null {
  if (count <= 0) return null;
  const a = new THREE.ConeGeometry(1.5, 3.2, 7).toNonIndexed(); a.translate(0, 2.4, 0); paint(a, C.pine); const b = new THREE.ConeGeometry(1.0, 2.4, 7).toNonIndexed(); b.translate(0, 4.4, 0); paint(b, C.cap); const t = new THREE.CylinderGeometry(0.22, 0.28, 1, 6).toNonIndexed(); t.translate(0, 0.5, 0); paint(t, C.wood);
  const im = new THREE.InstancedMesh(merge([a, b, t]), curveUp(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lamU'), count); const r = mul(7), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0, guard = 0;
  while (k < count && guard++ < count * 40) {
    const ang = r() * Math.PI * 2, rad = 20 + r() * 95, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < s.R + 2)) continue; if (Math.abs(x) < 3.8 && z > 16) continue; if (trailDist(x, z).d < 4.5) continue; // keep the start lane and the camera behind it free, and the trails
    const sc = 0.8 + r() * 0.9; e.set(0, r() * 6.28, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, groundHeight(x, z) - 0.1, z), q, new THREE.Vector3(sc, sc, sc)); im.setMatrixAt(k++, m);
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; im.name = 'pines'; return im;
}
/** the library's flag pole: a slim wooden pole, a gold ball and a pink pennant (one merged mesh, vertex colours), its foot at `y` in the library's own coordinates so it takes the same scale and bend as the model */
function finial(y: number): THREE.Mesh {
  const pole = new THREE.CylinderGeometry(0.08, 0.1, 3.8, 7).toNonIndexed(); pole.translate(0, y - 0.9, 0); paint(pole, C.wood);
  const ball = new THREE.SphereGeometry(0.17, 8, 6).toNonIndexed(); ball.translate(0, y + 1.4, 0); paint(ball, new THREE.Color('#f3cf7a'));
  const flag = new THREE.PlaneGeometry(1.5, 0.85, 4, 1).toNonIndexed(); const fp = flag.attributes.position; for (let i = 0; i < fp.count; i++) { const fx = fp.getX(i); fp.setZ(i, Math.sin(fx * 3.1) * 0.12 * (fx + 0.75)); fp.setY(i, fp.getY(i) - (fx + 0.75) * 0.12); } flag.translate(0.8, y + 0.9, 0); paint(flag, C.flag);
  const m = new THREE.Mesh(merge([pole, ball, flag]), curveUp(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'finial')); m.name = 'finial'; return m;
}
/** soft snow mounds scattered over the whole visible sphere (the far ones drop below the limb): one instanced draw */
function mounds(count: number): THREE.InstancedMesh | null {
  if (count <= 0) return null;
  const g = new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); paint(g, new THREE.Color('#fbf5fb'));
  const im = new THREE.InstancedMesh(g, curveUp(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lamU'), count); const r = mul(23), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0, guard = 0;
  while (k < count && guard++ < count * 40) {
    const ang = r() * Math.PI * 2, rad = 10 + Math.sqrt(r()) * 105, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (ALL_SITES.some((s) => Math.hypot(x - s.cx, z - s.cz) < s.R + 2.5)) continue; if (trailDist(x, z).d < 3.5) continue; if (Math.abs(x) < 3.8 && z > 16) continue;
    const w = 1.6 + r() * 3.4, h = w * (0.28 + r() * 0.16); e.set(0, r() * 6.28, 0); q.setFromEuler(e); m.compose(new THREE.Vector3(x, groundHeight(x, z) - h * 0.15, z), q, new THREE.Vector3(w, h, w * (0.8 + r() * 0.4))); im.setMatrixAt(k++, m);
  }
  im.count = k; im.instanceMatrix.needsUpdate = true; im.name = 'mounds'; return im;
}
/** lamp posts along the start trail and the ring trail (one instanced draw): a brown post, a warm flat lamp box, a snow cap */
function lamps(max: number): THREE.InstancedMesh | null {
  const spots = lampSpots().slice(0, max); if (!spots.length) return null;
  const lan = new THREE.CylinderGeometry(0.3, 0.26, 0.56, 10).toNonIndexed(); lan.translate(0, 2.18, 0); const top = new THREE.SphereGeometry(0.4, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); top.scale(1, 0.55, 1); top.translate(0, 2.44, 0); const post = new THREE.CylinderGeometry(0.1, 0.14, 1.95, 7).toNonIndexed(); post.translate(0, 0.98, 0); const foot = new THREE.SphereGeometry(0.34, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); foot.scale(1.3, 0.5, 1.3); const geo = merge([paint(post, C.wood), paint(lan, C.lamp), paint(top, C.cap), paint(foot, C.cap)]);
  const im = new THREE.InstancedMesh(geo, curveUp(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lamU'), spots.length); const m = new THREE.Matrix4();
  spots.forEach(([x, z], i) => { m.makeTranslation(x, groundHeight(x, z), z); im.setMatrixAt(i, m); }); im.instanceMatrix.needsUpdate = true; im.name = 'lamps'; return im;
}
/** soft contact shadows (one instanced draw of radial-gradient discs, cool lilac, no black) under the library, the 8 oshi places, the lamp posts and the start: the things sit ON the snow */
function shadows(spots: readonly { x: number; z: number; r: number }[]): THREE.InstancedMesh | null {
  if (!spots.length) return null;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(120,104,170,0.55)'); gr.addColorStop(0.6, 'rgba(120,104,170,0.25)'); gr.addColorStop(1, 'rgba(120,104,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
  const mat = curve(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'shadow');
  const im = new THREE.InstancedMesh(geo, mat, spots.length); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  spots.forEach((s, i) => { m.compose(p.set(s.x, groundHeight(s.x, s.z) + 0.06, s.z), q, sc.set(s.r, 1, s.r)); im.setMatrixAt(i, m); }); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.name = 'shadows'; return im;
}
/** a floating book: rounded cover slab with a cream page block (the cover takes the instance's genre tint) */
function bookGeo(): THREE.BufferGeometry {
  const cover = new RoundedBoxGeometry(1.1, 0.2, 1.5, 2, 0.07).toNonIndexed(); paint(cover, new THREE.Color('#ffffff'));
  const pages = new RoundedBoxGeometry(1.0, 0.13, 1.4, 2, 0.04).toNonIndexed(); pages.translate(0.03, 0, 0); paint(pages, new THREE.Color('#fff3dc'));
  const g = mergeGeometries([cover, pages], false)!; g.computeVertexNormals(); return g;
}
function flakeTexture(): THREE.Texture { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** the sphere ground: every world material takes the shared bend patch (components/meadow/look.ts) with its own program key (lib/planet/sphereGround.ts) and is never frustum-culled by its FLAT bounds */
const curve = <M extends THREE.Material>(m: M, key: string): M => bend(m, 'pl-' + key);
/** standing props keep their shape on the sphere (rigid bend, see rigid.ts) */
const curveUp = <M extends THREE.Material>(m: M, key: string): M => bendRigid(m, 'pl-' + key);
export function createWorld(o: { stage: number; tier?: QualityTier }): PlutoWorld {
  const tier = o.tier ?? plutoTier(); const S = plutoSettings(tier); BEND.uBend.value = PLUTO_K; const scene = new THREE.Scene(); scene.background = new THREE.Color('#e7d3ee');
  const fog = new THREE.Fog('#ece0f0', 35, 150); scene.fog = fog; if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('fog') === '0') fog.far = 1e6; /* QA top view */
  scene.add(new THREE.HemisphereLight('#fdf2fa', '#cfc2e8', 0.95)); scene.add(new THREE.AmbientLight('#f6eefa', 0.55)); const sun = new THREE.DirectionalLight('#fff1e6', 1.7); sun.position.set(-40, 60, 50); scene.add(sun);
  const skyD = skyDome(); const sky = skyD.mesh; scene.add(sky); skyD.load(); /* past ~100 units the sphere has dropped below the horizon (sphereGround.ts), so the plane ends at 130 */ const gm = groundMaterial(); gm.load(); const ground = groundMesh(S.groundStep, 130, curve(gm.mat, 'ground')); scene.add(ground);
  const cott = new THREE.Mesh(buildCottages(), curve(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lam')); cott.name = 'cottages'; scene.add(cott);
  const pn = pines(S.pines); if (pn) scene.add(pn);
  // painted cut-out sheets (plutoC1 trees, plutoC2 props, plutoC3 floating books; 4 x 2 cells each, alpha): instanced upright cards replace the procedural pines, lamps, mounds and books when the sheets exist
  const cardDisposers: (() => void)[] = []; let fbCards: { set(items: readonly CardItem[]): void } | null = null; const hide: THREE.Object3D[] = [];
  const treeSheet = { url: '/pluto/trees.webp', cols: 4, rows: 2, aspect: 0.75 }, propSheet = { url: '/pluto/props.webp', cols: 4, rows: 2, aspect: 0.75 }, bookSheet = { url: '/pluto/books.webp', cols: 4, rows: 2, aspect: 0.75 };
  const inFront = (x: number, z: number): boolean => OSHI_SITES.some((o) => o.cz < 6 && Math.abs(x - o.cx) < 5.2 && z > o.cz - 1 && z < o.cz + 15);
  const free = (x: number, z: number, pad = 1.5) => !inFront(x, z) && !ALL_SITES.some((q) => Math.hypot(x - q.cx, z - q.cz) < (q.kind === 'my' ? 8.5 : q.R + 4.2) + pad) && !(Math.abs(x) < 3.8 && z > 16);
  { const r = mul(41); const trees: CardItem[] = []; let g = 0; while (trees.length < S.pines * 3 && g++ < S.pines * 80) { const ang = r() * Math.PI * 2, rad = 13 + Math.pow(r(), 0.7) * 75, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (!free(x, z) || trailDist(x, z).d < 4) continue; const h = 5 + r() * 6.5; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); }
    // a dense forest belt framing the view along the approach (both sides of the trail, from the lower corners to the horizon) like the goal painting; the near ones are small so they frame instead of block
    g = 0; const belt = Math.round(S.pines * 3.4); let nb = 0; while (nb < belt && g++ < belt * 80) { const z = -34 + Math.pow(r(), 0.8) * 74, side = r() > 0.5 ? 1 : -1, x = side * (5.6 + Math.pow(r(), 1.3) * 26); if (!free(x, z, 1) || trailDist(x, z).d < 3.4) continue; const h = (z > 16 ? 3.4 + r() * 3 : 5 + r() * 6.5); trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; }
    // the library stands in a ring of forest on its far side (from the back round to both flanks), as in the goal painting
    g = 0; nb = 0; const ringN = Math.round(S.pines * 5); while (nb < ringN && g++ < ringN * 80) { const a = (r() - 0.5) * 3.4, rad = 8.5 + Math.pow(r(), 1) * 13, x = Math.sin(a) * rad * 1.15, z = -Math.cos(a) * rad; if (!free(x, z, 0.8) || trailDist(x, z).d < 3.2 || OSHI_SITES.some((o) => Math.hypot(x - o.cx, z - o.cz) < 6.2)) continue; const h = 4.6 + r() * 5.6; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; }
    // two flanks of forest beside the trail between the start and the library (the lower corners and the sides of the view)
    g = 0; nb = 0; const flank = Math.round(S.pines * 3.6); while (nb < flank && g++ < flank * 80) { const side = r() > 0.5 ? 1 : -1, x = side * (6 + Math.pow(r(), 1.5) * 14), z = -26 + r() * 50; if (!free(x, z, 0.8) || trailDist(x, z).d < 3.4 || OSHI_SITES.some((o) => Math.hypot(x - o.cx, z - o.cz) < 6.2)) continue; const h = z > 14 ? 3.2 + r() * 3 : 4.6 + r() * 5.4; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; }
    g = 0; nb = 0; const corner = Math.round(S.pines * 2.2); while (nb < corner && g++ < corner * 80) { const side = r() > 0.5 ? 1 : -1, x = side * (4.6 + Math.pow(r(), 1.2) * 10), z = -6 + r() * 30; if (!free(x, z, 0.8) || trailDist(x, z).d < 3.5 || OSHI_SITES.some((o) => Math.hypot(x - o.cx, z - o.cz) < 6.2)) continue; const h = 2.8 + r() * 2.6; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; }
    // rows of trees up the slope behind and between the oshi libraries, closing the gap to the painted mountains
    for (let row = 0; row < 16; row++) { const zz = -11 - row * 3.1, n = 34 + row; for (let i = 0; i < n; i++) { const x = -38 + ((i + r() * 0.8) / n) * 76, z = zz + (r() - 0.5) * 2.4; if (!free(x, z, 0.8) || trailDist(x, z).d < 3 || OSHI_SITES.some((o) => Math.hypot(x - o.cx, z - o.cz) < 5.4) || Math.hypot(x, z) < 9.5) continue; const h = 6.5 + r() * 5 + row * 0.35; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); } }
    // forest all round the middle of the planet, between My Library and the ring and beyond it, so the ride from place to place runs through the trees (trails, places and the start lane stay open)
    g = 0; nb = 0; const annulus = Math.round(S.pines * 9); while (nb < annulus && g++ < annulus * 40) { const a = r() * Math.PI * 2, rad = 12 + Math.sqrt(r()) * 44, x = Math.sin(a) * rad, z = Math.cos(a) * rad; if (!free(x, z, 0.8) || trailDist(x, z).d < 3.6 || (Math.abs(x) < 6 && z > 0)) continue; const h = 5 + r() * 6; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; }
    // every oshi place stands in its own ring of trees and bushes (not in front of its door), so the eight read as places, not as bare huts on the snow
    for (const o of OSHI_SITES) { g = 0; nb = 0; while (nb < 16 && g++ < 400) { const a = r() * Math.PI * 2, rad = 8.6 + r() * 6, x = o.cx + Math.sin(a) * rad, z = o.cz + Math.cos(a) * rad; if (Math.abs(x - o.cx) < 6.5 && z > o.cz) continue; if (!free(x, z, 0.3) || trailDist(x, z).d < 2.6) continue; const h = 3.6 + r() * 3; trees.push({ x, y: groundHeight(x, z) - h * 0.06, z, h, cell: Math.floor(r() * 8), flip: r() > 0.5 }); nb++; } }
    void loadCards(treeSheet, trees, 'trees', trees.length).then((c) => { if (!c) return; if (pn) pn.visible = false; scene.add(c.mesh); cardDisposers.push(c.dispose); }); }
  { const r = mul(57); const props: CardItem[] = [];
    for (const [x, z] of lampSpots().slice(0, S.lamps)) props.push({ x, y: groundHeight(x, z) - 0.3, z, h: 4.4, cell: 0, flip: x < 0 });
    // the short painted fence at both lane edges in front of the clearing (plutoC2 cell 1), mirrored left / right, chunky and snow-capped; each span turns about 55 degrees toward the lane
    for (const sd of [-1, 1] as const) for (const sp of fenceSide(sd).spans) props.push({ x: sp.x, y: groundHeight(sp.x, sp.z) - 0.12, z: sp.z, h: 2.9, cell: 1, yaw: sp.yaw });
    // big layered painted bushes (berry cell 2, lilac cell 3, snow mound 6) framing the lane in the lower third, three rows deep each side
    for (const sd of [-1, 1] as const) for (let row = 0; row < 4; row++) for (let i = 0; i < 11 - row; i++) { const z = 12 + i * 1.55 + row * 0.6 + r() * 0.8, x = startCenterX(z) + sd * (3.9 + row * 2.4 + r() * 1.5 + Math.max(0, 16 - z) * 0.45); if (!free(x, z, 0.5) || Math.hypot(x - CLEARING.x, z - CLEARING.z) < 8.6) continue; const k = r(); props.push({ x, y: groundHeight(x, z) - 0.2, z, h: 3.0 + r() * 1.6 + row * 0.3, cell: k < 0.4 ? 2 : k < 0.8 ? 3 : 6, flip: r() > 0.5 }); }
    let g = 0, nb = 0; while (nb < S.mounds && g++ < S.mounds * 60) { const ang = r() * Math.PI * 2, rad = 9 + Math.sqrt(r()) * 100, x = Math.cos(ang) * rad, z = Math.sin(ang) * rad; if (!free(x, z, 2) || trailDist(x, z).d < 3.5) continue; const k = r(); props.push({ x, y: groundHeight(x, z) - 0.15, z, h: 1.6 + r() * 1.8, cell: k < 0.4 ? 2 : k < 0.75 ? 3 : 6, flip: r() > 0.5 }); nb++; }
    g = 0; nb = 0; while (nb < Math.round(S.mounds * 2.4) && g++ < 4000) { const side = r() > 0.5 ? 1 : -1, x = side * (3.9 + Math.pow(r(), 1.3) * 11), z = 2 + r() * 28; if (!free(x, z, 1) || trailDist(x, z).d < 3.5) continue; const k = r(); props.push({ x, y: groundHeight(x, z) - 0.15, z, h: 1.3 + r() * 1.5, cell: k < 0.4 ? 2 : k < 0.8 ? 3 : 6, flip: r() > 0.5 }); nb++; }
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + r() * 0.2, rad = 4.6 + r() * 2.2, x = Math.sin(a) * rad, z = Math.cos(a) * rad; if (z > 1.5 && Math.abs(x) < 2.8) continue; const k = r(); props.push({ x, y: groundHeight(x, z) - 0.1, z, h: 1.7 + r() * 1.0, cell: k < 0.4 ? 2 : k < 0.8 ? 3 : 6, flip: r() > 0.5 }); }
    for (const o of OSHI_SITES) for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, rad = 3.6 + r() * 3, x = o.cx + Math.sin(a) * rad, z = o.cz + Math.cos(a) * rad; if (Math.abs(x - o.cx) < 2.6 && z > o.cz) continue; const k = r(); props.push({ x, y: groundHeight(x, z) - 0.15, z, h: 1.6 + r() * 1.2, cell: k < 0.4 ? 2 : k < 0.8 ? 3 : 6, flip: r() > 0.5 }); }
    props.push({ x: LIBRARY.door.x + 3.4, y: groundHeight(3.4, 3.6) - 0.05, z: LIBRARY.door.z + 0.6, h: 2.5, cell: 4 });
    for (const o of OSHI_SITES) { const L = Math.hypot(o.cx, o.cz) || 1; props.push({ x: o.cx + (o.cz / L) * 2.6 + 0.5, y: groundHeight(o.cx, o.cz) - 0.1, z: o.cz - (o.cx / L) * 2.6 + 2.2, h: 2.6, cell: 5 }); }
    void loadCards(propSheet, props, 'props').then((c) => { if (!c) return; if (lp) lp.visible = false; if (mn) mn.visible = false; scene.add(c.mesh); cardDisposers.push(c.dispose); }); }
  void loadCards(bookSheet, [], 'books', 16).then((c) => { if (!c) return; fbCards = c; scene.add(c.mesh); cardDisposers.push(c.dispose); });
 const sh = shadows([{ x: MY_SITE.cx + 0.6, z: MY_SITE.cz + 0.4, r: 7.5 }, ...OSHI_SITES.map((o) => ({ x: o.cx, z: o.cz, r: 4.6 })), ...lampSpots().slice(0, S.lamps).map(([x, z]) => ({ x, z, r: 0.9 }))]); if (sh) scene.add(sh); const mn = mounds(S.mounds); if (mn) { mn.frustumCulled = false; scene.add(mn); } const lp = lamps(S.lamps); if (lp) { lp.frustumCulled = false; scene.add(lp); }
  const mat = curve(new THREE.MeshLambertMaterial({ vertexColors: true }), 'lam'); const lib = new THREE.Mesh(buildLibrary(o.stage), mat); lib.name = 'library'; lib.position.set(MY_SITE.cx, groundHeight(MY_SITE.cx, MY_SITE.cz), MY_SITE.cz); scene.add(lib);
  // ---- the Tripo GLBs (public/pluto/*.glb) when they exist: the library from stage GLB_FROM.library, the 4 oshi bases as tinted instances (2 hosts each); the procedural stand-ins stay for whatever did not load
  const disposers: (() => void)[] = []; const lods: { items: { x: number; y: number; z: number; yaw: number; tint: string | null }[]; hi: TintedSet; lo: TintedSet; key: string; tris: { hi: number; lo: number } }[] = []; let libGlb: THREE.Mesh | null = null; const baseDone = new Set<string>(); const glbInfo = { library: false, bases: 0 };
  let finialM: THREE.Mesh | null = null;
  const syncLib = () => { const on = !!libGlb && w.stage >= GLB_FROM.library; if (libGlb) { libGlb.visible = on; if (finialM) { finialM.visible = on; finialM.scale.setScalar(1.22 * Math.min(1, 0.8 + 0.05 * (w.stage - GLB_FROM.library))); } libGlb.scale.setScalar(1.22 * Math.min(1, 0.8 + 0.05 * (w.stage - GLB_FROM.library))); } lib.visible = !on; };
  if (glbOn() && typeof window !== 'undefined') {
    void loadPlutoGlb('library').then((g) => { if (!g) return; libGlb = new THREE.Mesh(g.geometry, curveUp(glbMaterial(g.map), 'glb')); libGlb.frustumCulled = false; libGlb.name = 'libraryGlb'; libGlb.position.copy(lib.position); scene.add(libGlb); glbInfo.library = true; if (g.apex !== undefined) { const fin = finial(g.apex); fin.position.copy(lib.position); fin.frustumCulled = false; scene.add(fin); finialM = fin; } syncLib(); });
    for (const base of ['base1', 'base2', 'base3', 'base4'] as const) {
      void loadPlutoGlb(base as GlbKind).then((g) => {
        if (!g) return; const hosts = OSHI_SITES.filter((x) => x.genre && OSHI_LOOK[x.genre].base === base); const lodG = simplifiedGlb(g);
        const items = hosts.map((h) => ({ x: h.cx, y: groundHeight(h.cx, h.cz), z: h.cz, yaw: 0, tint: PLUTO_GENRES.find((q) => q.id === h.genre)!.hex, scale: 1.15 }));
        const hi: TintedSet = tintedSet(g, hosts.length, base + 'Glb'), lo: TintedSet = tintedSet(lodG, hosts.length, base + 'GlbLod'); for (const t of [hi, lo]) { curveUp(t.mesh.material as THREE.Material, 'tint'); scene.add(t.mesh); disposers.push(() => t.dispose()); }
        lods.push({ items, hi, lo, key: '', tris: { hi: g.tris, lo: lodG.tris } });
        baseDone.add(base); glbInfo.bases = baseDone.size; cott.geometry.dispose(); cott.geometry = buildCottages(OSHI_SITES.filter((x) => !(x.genre && baseDone.has(OSHI_LOOK[x.genre].base))));
      });
    }
  }
  const bookG = bookGeo(); const fl = new THREE.InstancedMesh(bookG, curveUp(new THREE.MeshLambertMaterial({ vertexColors: true }), 'bookU'), Math.max(1, S.books)); fl.count = 0; fl.name = 'flyingBooks'; fl.frustumCulled = false; scene.add(fl);
  const fm = new THREE.Matrix4(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), fc = new THREE.Color();
  const snowG = new THREE.BufferGeometry(); const sp = new Float32Array(S.flakes * 3); snowG.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const tex = flakeTexture();
  const snow = new THREE.Points(snowG, curve(new THREE.PointsMaterial({ color: '#ffffff', size: SNOW.size * 2.4, sizeAttenuation: true, map: tex, transparent: true, alphaTest: 0.5, depthWrite: false, fog: true }), 'snow')); snow.frustumCulled = false; snow.name = 'snow'; scene.add(snow);
  for (const m of [ground, cott, lib]) m.frustumCulled = false; if (pn) pn.frustumCulled = false;
  const w: PlutoWorld = {
    scene, fog, stage: o.stage, tier,
    setFloating(items, cam) {
      const n = Math.min(items.length, S.books);
      if (fbCards) { fl.count = 0; fbCards.set(items.slice(0, n).map((f, i) => { const k = cam ? Math.max(0.3, Math.min(1, (Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z) - 6) / 22)) : 1; const gi = Math.max(0, PLUTO_GENRES.findIndex((g) => g.id === f.book.genre)); return { x: f.x, y: f.y, z: f.z, h: 3.4 * k, cell: gi % 8, flip: i % 2 === 0 }; })); return; }
      fl.count = n;
      for (let i = 0; i < n; i++) { const f = items[i]; fe.set(0.25, f.yaw, 0.2 * Math.sin(i)); fq.setFromEuler(fe); const k = cam ? Math.max(0.3, Math.min(1, (Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z) - 6) / 22)) : 1; fm.compose(new THREE.Vector3(f.x, f.y, f.z), fq, new THREE.Vector3(k, k, k)); fl.setMatrixAt(i, fm); fc.set(PLUTO_GENRES.find((g) => g.id === f.book.genre)?.hex ?? '#cccccc'); fl.setColorAt(i, fc); }
      fl.instanceMatrix.needsUpdate = true; if (fl.instanceColor) fl.instanceColor.needsUpdate = true;
    },
    setStage(n) { w.stage = Math.max(0, Math.min(8, Math.round(n))); lib.geometry.dispose(); lib.geometry = buildLibrary(w.stage); syncLib(); },
    glb: () => ({ ...glbInfo, lod: lods.map((l) => ({ hi: Math.round(l.tris.hi), lo: Math.round(l.tris.lo), nearHosts: l.key.split(',').filter((x) => x === 'true').length })) }),
    update(t, camera, reduced, focus) {
      if (focus) { BEND.uFocus.value.set(focus.x, focus.z); for (const l of lods) { const near = l.items.map((it) => Math.hypot(it.x - focus.x, it.z - focus.z) < LOD_NEAR); const key = near.join(); if (key !== l.key) { l.key = key; l.hi.fill(l.items.filter((_, i) => near[i])); l.lo.fill(l.items.filter((_, i) => !near[i])); } } }
      sky.position.copy(camera.position); const cx = camera.position.x, cz = camera.position.z, p: [number, number, number] = [0, 0, 0];
      for (let i = 0; i < S.flakes; i++) { flakeAt(i, t, cx, cz, reduced, p); sp[i * 3] = p[0]; sp[i * 3 + 1] = p[1] + groundHeight(p[0], p[2]) * 0; sp[i * 3 + 2] = p[2]; }
      snowG.attributes.position.needsUpdate = true;
    },
    tris() { let n = 0; scene.traverse((m) => { const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && (m as THREE.Mesh).isMesh) { const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += m instanceof THREE.InstancedMesh ? c * m.count : c; } }); return Math.round(n); },
    dispose() { disposers.forEach((d) => d()); cardDisposers.forEach((d) => d()); scene.traverse((m) => { const x = m as THREE.Mesh; x.geometry?.dispose?.(); const mt = x.material as THREE.Material | undefined; mt?.dispose?.(); }); tex.dispose(); },
  };
  return w;
}
