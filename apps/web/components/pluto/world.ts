import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_SITES, FURNITURE_AT, LIBRARY, MY_SITE, OSHI_LOOK, OSHI_SITES, PARK, PLUTO_GENRES, ROCKET_SITE, SEATS, SNOW } from '@/lib/pluto/config';
import { dipOf, groundHeight, siteAt } from '@/lib/pluto/terrain';
import type { Floating } from '@/lib/pluto/around';
import { CLEARING, TRAILS, fenceSide, lampSpots, roomFor, startCenterX, trailNear } from '@/lib/pluto/paths';
import { flakeAt } from '@/lib/pluto/snow';
import { plutoSettings, plutoTier } from '@/lib/pluto/tier';
import { BEND, bend } from '@/components/meadow/look';
import { bendRigid } from './rigid';
import { PLUTO_K } from '@/lib/planet/sphereGround';
import { loadCards, type CardItem, type Cards, type Spot } from './cards';
import { glbMaterial, LOD_NEAR, loadPlutoGlb, simplifiedGlb, tintedSet, type TintedSet } from './glb';
import type { QualityTier } from '@/lib/perf/qualityTier';

/**
 * The world of My Pluto: one round planet of painted snow with its trails, the painted dusk sky, My Library (the mushroom) in the middle, the 8 oshi libraries in one even ring (4 painted models, each twice in its genre's colour),
 * a dense forest of painted cut-outs that keeps every trail clear, lanterns, fence, benches, falling snow and the floating books. Everything visible is painted; nothing is shown before it is there (`ready`).
 */
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { shade: new THREE.Color('#dccdef'), cap: new THREE.Color('#fbf8fb'), wood: new THREE.Color('#9a7462'), flag: new THREE.Color('#f09ab4') };

export type PlutoWorld = {
  scene: THREE.Scene; fog: THREE.Fog; stage: number; tier: QualityTier;
  /** the painted models and sheets are in: the scene may be shown */ ready(): boolean;
  setFloating(items: readonly Floating[], cam?: { x: number; y: number; z: number }): void; setStage(n: number): void;
  /** `way` = the rider and where the rider will be in a moment: never hidden; `house` = the place one is going to (kept in sight too) */
  update(t: number, dt: number, camera: THREE.Camera, reduced: boolean, focus: { x: number; z: number }, way: readonly { x: number; z: number }[], house: { x: number; z: number } | null): void;
  info(): Record<string, unknown>; tris(): number; dispose(): void;
};

function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => { const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); return g; };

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
  const N = 2048, H = 130; const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, N, N);
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round'; g.filter = 'blur(5px)';
  const px = (v: number) => ((v + H) / (2 * H)) * N;
  // wheel / sled tracks: two thin lines either side of each trail's centre (green channel)
  g.save(); g.filter = 'blur(0.8px)'; g.strokeStyle = '#0f0'; for (const tr of TRAILS) { g.lineWidth = 2.4; for (const sd of [-1, 1]) { g.beginPath(); tr.pts.forEach((pt, i) => { const a = tr.pts[Math.max(0, i - 1)], b = tr.pts[Math.min(tr.pts.length - 1, i + 1)]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; const x = px(pt[0] - (dz / L) * 1.05 * sd), y = px(pt[1] + (dx / L) * 1.05 * sd); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); } } g.restore(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#f00';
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
        pm = smoothstep(0.15, 0.85, pm); float edge = pm * (1.0 - pm) * 4.0; vec3 gc = clamp((gt - 0.74) * 0.8 + 0.94, 0.0, 1.0); float gl = dot(gc, vec3(0.333)); gc = mix(vec3(gl), gc, 1.18) * vec3(1.0, 0.975, 0.975); float pl = dot(pt, vec3(0.333)); vec3 pc = vec3(1.0, 0.985, 0.98) * (0.98 + pl * 0.08); vec3 tex = mix(gc, pc, pm); tex *= mix(vec3(1.0), vec3(0.78, 0.72, 0.92), edge * 0.3); tex *= mix(vec3(1.0), vec3(0.7, 0.64, 0.9), tk * pm * 0.8); diffuseColor.rgb *= tex * 1.1;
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
/** the library's flag pole: a slim wooden pole, a gold ball and a pink pennant (one merged mesh, vertex colours), its foot at `y` in the library's own coordinates so it takes the same scale and bend as the model */
function finial(y: number): THREE.Mesh {
  const pole = new THREE.CylinderGeometry(0.08, 0.1, 3.8, 7).toNonIndexed(); pole.translate(0, y - 0.9, 0); paint(pole, C.wood);
  const ball = new THREE.SphereGeometry(0.17, 8, 6).toNonIndexed(); ball.translate(0, y + 1.4, 0); paint(ball, new THREE.Color('#f3cf7a'));
  const flag = new THREE.PlaneGeometry(1.5, 0.85, 12, 5).toNonIndexed(); const fp = flag.attributes.position; for (let i = 0; i < fp.count; i++) { const fx = fp.getX(i); fp.setZ(i, Math.sin(fx * 3.1) * 0.12 * (fx + 0.75)); fp.setY(i, fp.getY(i) - (fx + 0.75) * 0.12); } flag.translate(0.8, y + 0.9, 0); paint(flag, C.flag); { const col = flag.attributes.color, cream = new THREE.Color('#fdf3ee'); for (let i = 0; i < fp.count; i += 3) { const face = i / 3, band = Math.floor(face / 24) === 2, sh = 1 - 0.06 * (1 + Math.sin(Math.floor((face % 24) / 2) * 0.62)); for (let q = i; q < i + 3; q++) col.setXYZ(q, (band ? cream.r : C.flag.r) * sh, (band ? cream.g : C.flag.g) * sh, (band ? cream.b : C.flag.b) * sh); } }
  const m = new THREE.Mesh(merge([pole, ball, flag]), curveUp(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'finial')); m.name = 'finial'; return m;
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
function flakeTexture(): THREE.Texture { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; const gr = g.createRadialGradient(16, 16, 1, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** the sphere ground: every world material takes the shared bend patch (components/meadow/look.ts) with its own program key (lib/planet/sphereGround.ts) and is never frustum-culled by its FLAT bounds */
const curve = <M extends THREE.Material>(m: M, key: string): M => bend(m, 'pl-' + key);
/** standing props keep their shape on the sphere (rigid bend, see rigid.ts) */
const curveUp = <M extends THREE.Material>(m: M, key: string): M => bendRigid(m, 'pl-' + key);
/** My Library's height (share of the full one) as it grows; below stage 4 it is a small mushroom house (the lilac one of the oshi models) */
const GROW = [0.45, 0.62, 0.82, 1.06, 0.62, 0.72, 0.82, 0.91, 1] as const, FULL = 1.22, SMALL_UNTIL = 4;
const TREES = { url: '/pluto/trees.webp', cols: 4, rows: 2, aspect: 0.75 }, PROPS = { url: '/pluto/props.webp', cols: 4, rows: 2, aspect: 0.75 }, BOOKS = { url: '/pluto/books.webp', cols: 4, rows: 2, aspect: 0.75 };
/** cells of props.webp */
const PROP = { lamp: 0, fence: 1, berries: 2, violets: 3, stack: 4, sign: 5, mound: 6, bench: 7 } as const;
const bushOf = (r: number) => (r < 0.4 ? PROP.berries : r < 0.8 ? PROP.violets : PROP.mound);

/** where everything stands (pure, the same on every visit) */
export function plant(k: { pines: number; mounds: number; lamps: number }): { trees: CardItem[]; props: CardItem[] } {
  const trees: CardItem[] = [], props: CardItem[] = [];
  const clear: [number, number, number][] = [[ROCKET_SITE.x, ROCKET_SITE.z, 3.6], [ROCKET_SITE.x + 1.5, ROCKET_SITE.z + 4, 3], [FURNITURE_AT.x, FURNITURE_AT.z, 2.2], ...SEATS.flatMap((s): [number, number, number][] => [[s.x, s.z, 2.2], [s.x + 2.4, s.z + 1, 1.9], [s.x + 0.6, s.z + 3, 2.2]]), ...ALL_SITES.map((s): [number, number, number] => [s.cx + PARK[s.kind].x, s.cz + PARK[s.kind].z, 2.4])];
  /** free of the houses, the view of every front door and the things on the snow */
  const free = (x: number, z: number, pad = 0) => !OSHI_SITES.some((o) => Math.abs(x - o.cx) < 5.4 + (z - o.cz) * 0.02 && z > o.cz - 1 && z < o.cz + 17) && !ALL_SITES.some((q) => Math.hypot(x - q.cx, z - q.cz) < (q.kind === 'my' ? 8.5 : 5.2) + pad) && !clear.some(([a, b, r]) => Math.hypot(x - a, z - b) < r + pad * 0.5);
  /** a tree, as high as the sight lines allow; where only something low may stand, a snowy bush */
  const tree = (x: number, z: number, h: number, r: () => number): boolean => {
    if (!free(x, z, 1)) return false; const top = roomFor(x, z, h); if (top < 1.3) return false;
    if (top >= 3) trees.push({ x, y: groundHeight(x, z) - top * 0.06, z, h: top, cell: Math.floor(r() * 8), flip: r() > 0.5 }); else if (r() < 0.45) props.push({ x, y: groundHeight(x, z) - 0.15, z, h: Math.min(2.4, top), cell: bushOf(r()), flip: r() > 0.5 }); return true;
  };
  const scatter = (seed: number, count: number, at: (r: () => number) => [x: number, z: number, h: number] | null) => { const r = mul(seed); let n = 0; for (let g = 0; n < count && g < count * 60; g++) { const p = at(r); if (p && tree(p[0], p[1], p[2], r)) n++; } };
  const P = k.pines, side = (r: () => number) => (r() > 0.5 ? 1 : -1);
  scatter(41, P * 3, (r) => { const a = r() * Math.PI * 2, d = 13 + Math.pow(r(), 0.7) * 75; return [Math.cos(a) * d, Math.sin(a) * d, 5 + r() * 6.5]; });
  // a belt framing the view along the approach, the ring of forest behind the library, both flanks of the start lane
  scatter(42, P * 3.4, (r) => { const z = -34 + Math.pow(r(), 0.8) * 74; return [side(r) * (5.6 + Math.pow(r(), 1.3) * 26), z, z > 16 ? 3.4 + r() * 3 : 5 + r() * 6.5]; });
  scatter(43, P * 5, (r) => { const a = (r() - 0.5) * 3.4, d = 8.5 + r() * 13; return [Math.sin(a) * d * 1.15, -Math.cos(a) * d, 4.6 + r() * 5.6]; });
  scatter(44, P * 3.6, (r) => { const z = -26 + r() * 50; return [side(r) * (6 + Math.pow(r(), 1.5) * 14), z, z > 14 ? 3.2 + r() * 3 : 4.6 + r() * 5.4]; });
  scatter(45, P * 2.2, (r) => [side(r) * (4.6 + Math.pow(r(), 1.2) * 10), -6 + r() * 30, 2.8 + r() * 2.6]);
  // woods with a natural outline: a slow noise says where the trees stand
  const wood = (x: number, z: number): number => 0.5 + 0.25 * Math.sin(x * 0.085 + 1.3) * Math.cos(z * 0.07 - 0.4) + 0.2 * Math.sin((x + z) * 0.052 + 2.1) + 0.12 * Math.sin(x * 0.19 - z * 0.13);
  scatter(46, P * 6, (r) => { const a = r() * Math.PI * 2, d = 12 + Math.sqrt(r()) * 62, x = Math.sin(a) * d, z = -Math.cos(a) * d; return wood(x, z) < 0.5 + (r() - 0.5) * 0.12 || (Math.abs(x) < 6 && z > 0) ? null : [x, z, 5.5 + r() * 6]; });
  const r = mul(57), put = (x: number, z: number, h: number, cell: number, o: Partial<CardItem> = {}) => props.push({ x, y: groundHeight(x, z) - 0.15, z, h, cell, flip: r() > 0.5, ...o });
  for (const [x, z] of lampSpots().slice(0, k.lamps)) put(x, z, 4.4, PROP.lamp, { flip: x < 0, y: groundHeight(x, z) - 0.3 });
  for (const sd of [-1, 1] as const) for (const sp of fenceSide(sd).spans) put(sp.x, sp.z, 2.9, PROP.fence, { yaw: sp.yaw, flip: false });
  // layered snowy bushes framing the start lane in the lower third
  for (const sd of [-1, 1] as const) for (let row = 0; row < 4; row++) for (let i = 0; i < 11 - row; i++) { const z = 12 + i * 1.55 + row * 0.6 + r() * 0.8, x = startCenterX(z) + sd * (3.9 + row * 2.4 + r() * 1.5 + Math.max(0, 16 - z) * 0.45); if (!free(x, z, 0.3) || Math.hypot(x - CLEARING.x, z - CLEARING.z) < 8.6) continue; put(x, z, 3.0 + r() * 1.6 + row * 0.3, bushOf(r())); }
  for (let n = 0, g = 0; n < k.mounds && g < k.mounds * 60; g++) { const a = r() * Math.PI * 2, d = 9 + Math.sqrt(r()) * 100, x = Math.cos(a) * d, z = Math.sin(a) * d; if (!free(x, z, 1) || trailNear(x, z) < 1.6) continue; put(x, z, 1.6 + r() * 1.8, bushOf(r())); n++; }
  for (let n = 0, g = 0; n < k.mounds * 2.4 && g < 4000; g++) { const x = side(r) * (3.9 + Math.pow(r(), 1.3) * 11), z = 2 + r() * 28; if (!free(x, z, 0.6) || trailNear(x, z) < 1.4) continue; put(x, z, 1.3 + r() * 1.5, bushOf(r())); n++; }
  for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2 + r() * 0.2, d = 4.6 + r() * 2.2, x = Math.sin(a) * d, z = Math.cos(a) * d; if (z > 1.5 && Math.abs(x) < 2.8) continue; if (clear.some(([p, q, s]) => Math.hypot(x - p, z - q) < s)) continue; put(x, z, 1.7 + r(), bushOf(r())); }
  // bushes round the back and at the sides of every oshi library (the door, the penguin's place and the bench stay free), its little flag sign behind the left corner
  for (const o of OSHI_SITES) { for (let i = 0; i < 7; i++) { const a = Math.PI * (0.42 + (i / 6) * 1.16), d = 3.5 + r() * 1.6; put(o.cx + Math.sin(a) * d, o.cz + Math.cos(a) * d, 1.6 + r() * 1.2, bushOf(r())); } put(o.cx - 3.5, o.cz - 0.4, 3.1, PROP.sign, { flip: true }); }
  put(LIBRARY.door.x + 3.1, LIBRARY.door.z + 0.4, 2.5, PROP.stack, { flip: false });
  for (const q of SEATS) put(q.x, q.z, q.site === 'my' ? 4.1 : 3.6, PROP.bench, { flip: false });
  return { trees, props };
}
export function createWorld(o: { stage: number; tier?: QualityTier }): PlutoWorld {
  const tier = o.tier ?? plutoTier(), S = plutoSettings(tier), scene = new THREE.Scene(); BEND.uBend.value = PLUTO_K; scene.background = new THREE.Color('#e7d3ee');
  const fog = new THREE.Fog('#ece0f0', 90, 150); scene.fog = fog; if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('fog') === '0') fog.far = 1e6; /* QA top view */
  scene.add(new THREE.HemisphereLight('#fdf2fa', '#cfc2e8', 0.95), new THREE.AmbientLight('#f6eefa', 0.55)); const sun = new THREE.DirectionalLight('#fff1e6', 1.7); sun.position.set(-40, 60, 50); scene.add(sun);
  const gone: (() => void)[] = []; let dead = false, left = 0; const load = <T,>(p: Promise<T | null>, got: (x: T) => void) => { left++; void p.then((x) => { if (dead) return; if (x) got(x); left--; }); };
  const skyD = skyDome(), sky = skyD.mesh; scene.add(sky); skyD.load(); const gm = groundMaterial(); gm.load(); /* past about 100 units the sphere has dropped below the horizon, so the plane ends at 130 */ const ground = groundMesh(S.groundStep, 130, curve(gm.mat, 'ground')); ground.frustumCulled = false; scene.add(ground);
  const sh = shadows([{ x: MY_SITE.cx + 0.6, z: MY_SITE.cz + 0.4, r: 7.5 }, ...OSHI_SITES.map((q) => ({ x: q.cx, z: q.cz, r: 4.6 })), ...lampSpots().slice(0, S.lamps).map(([x, z]) => ({ x, z, r: 0.75 })), ...SEATS.map((q) => ({ x: q.x, z: q.z - 0.1, r: 1.05 }))])!; scene.add(sh);
  const planted = plant(S), cards: Cards[] = []; let books: Cards | null = null;
  const use = (c: Cards) => { scene.add(c.group); gone.push(() => c.dispose()); }; load(loadCards(TREES, planted.trees, 'trees'), (c) => { use(c); cards.push(c); }); load(loadCards(PROPS, planted.props, 'props'), (c) => { use(c); cards.push(c); }); load(loadCards(BOOKS, [], 'books', 48), (c) => { use(c); books = c; });
  // My Library: the big mushroom from stage 4, before that a small one that grows; it turns to glass while the rider is behind it
  const at = new THREE.Vector3(MY_SITE.cx, groundHeight(MY_SITE.cx, MY_SITE.cz), MY_SITE.cz); let big: THREE.Mesh | null = null, pole: THREE.Mesh | null = null, small: TintedSet | null = null, glass = 1;
  const sync = () => { const g = GROW[w.stage], on = w.stage >= SMALL_UNTIL; for (const m of [big, pole]) if (m) { m.visible = on; m.scale.setScalar(FULL * g); } if (small) { small.mesh.visible = !on; small.fill([{ x: at.x, y: at.y, z: at.z + (on ? 0 : 1), yaw: 0, tint: '#c3b2ea', scale: 1.5 * g }]); } const m = new THREE.Matrix4(), k = on ? 7.5 * (0.4 + 0.6 * g) : 5.4 * g; m.compose(new THREE.Vector3(at.x + 0.3, at.y + 0.06, at.z + 0.4), new THREE.Quaternion(), new THREE.Vector3(k, 1, k)); sh.setMatrixAt(0, m); sh.instanceMatrix.needsUpdate = true; };
  load(loadPlutoGlb('library'), (g) => { big = new THREE.Mesh(g.geometry, curveUp(glbMaterial(g.map), 'glb')); big.name = 'library'; pole = finial(g.apex ?? g.size.y); for (const m of [big, pole]) { m.position.copy(at); m.frustumCulled = false; m.renderOrder = 2; scene.add(m); } sync(); });
  const lods: { items: { x: number; y: number; z: number; yaw: number; tint: string | null; scale: number; alpha: number }[]; hi: TintedSet; lo: TintedSet; key: string; tris: { hi: number; lo: number } }[] = [];
  for (const base of ['base1', 'base2', 'base3', 'base4'] as const) load(loadPlutoGlb(base), (g) => {
    const hosts = OSHI_SITES.filter((x) => x.genre && OSHI_LOOK[x.genre].base === base), far = simplifiedGlb(g), items = hosts.map((h) => ({ x: h.cx, y: groundHeight(h.cx, h.cz), z: h.cz, yaw: 0, tint: PLUTO_GENRES.find((q) => q.id === h.genre)!.hex as string, scale: 1.15, alpha: 1 }));
    const hi = tintedSet(g, hosts.length, base + 'Glb'), lo = tintedSet(far, hosts.length, base + 'GlbLod'), add = (t: TintedSet) => { curveUp(t.mesh.material as THREE.Material, 'tint'); t.mesh.renderOrder = 2; scene.add(t.mesh); gone.push(() => t.dispose()); }; add(hi); add(lo); lods.push({ items, hi, lo, key: '', tris: { hi: g.tris, lo: far.tris } });
    if (base === 'base4') { small = tintedSet(g, 1, 'smallLibrary'); add(small); sync(); }
  });
  const snowG = new THREE.BufferGeometry(), sp = new Float32Array(S.flakes * 3), tex = flakeTexture(); snowG.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const snow = new THREE.Points(snowG, curve(new THREE.PointsMaterial({ color: '#ffffff', size: SNOW.size * 2.4, sizeAttenuation: true, map: tex, transparent: true, alphaTest: 0.02, depthWrite: false, fog: true }), 'snow')); { const sm = snow.material as THREE.PointsMaterial, prev = sm.onBeforeCompile; sm.onBeforeCompile = (x, rr) => { prev?.call(sm, x, rr); x.vertexShader = x.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n gl_PointSize = min(gl_PointSize, 22.0);'); }; } snow.frustumCulled = false; snow.renderOrder = 4; snow.name = 'snow'; scene.add(snow);
  const cp = new THREE.Vector3(), ease = (v: number, to: number, dt: number) => (Math.abs(to - v) < 0.004 ? to : v + (to - v) * (1 - Math.exp(-dt * 7)));
  const w: PlutoWorld = {
    scene, fog, stage: Math.max(0, Math.min(8, Math.round(o.stage))), tier, ready: () => left === 0,
    setFloating(items, cam) { books?.set(items.slice(0, 48).map((f, i) => { const k = cam ? Math.max(0.62, Math.min(1, (Math.hypot(f.x - cam.x, f.y - cam.y, f.z - cam.z) - 6) / 22)) : 1; return { x: f.x, y: f.y, z: f.z, h: FLOAT_H * k * (f.scale ?? 1), cell: Math.max(0, PLUTO_GENRES.findIndex((g) => g.id === f.book.genre)) % 8, flip: i % 2 === 0 }; })); },
    setStage(n) { w.stage = Math.max(0, Math.min(8, Math.round(n))); sync(); },
    info: () => ({ left, fading: cards.reduce((a, c) => a + c.fading(), 0), trees: planted.trees.length, props: planted.props.length, glass: +glass.toFixed(2), lod: lods.map((l) => ({ hi: Math.round(l.tris.hi), lo: Math.round(l.tris.lo), near: l.key })) }),
    update(t, dt, camera, reduced, focus, way, house) {
      BEND.uFocus.value.set(focus.x, focus.z); sky.position.copy(camera.position); cp.copy(camera.position); const fast = reduced ? 1 : dt;
      const rider = way[0], spots: Spot[] = way.map((q) => ({ ...q, half: 1.5 })); if (house) spots.push({ x: house.x, z: house.z + 2, half: 3.2 }); for (const c of cards) c.clear(cp, spots, fast);
      /** the rider is right behind a building of this half width and height */
      const behind = (x: number, z: number, half: number, h: number) => { const q = (z - rider.z) / Math.max(0.1, cp.z - rider.z); return q > 0.01 && q < 1.05 && Math.abs(x - (rider.x + (cp.x - rider.x) * q)) < half + 0.8 && h > cp.y * q; };
      glass = ease(glass, behind(at.x, at.z, w.stage >= SMALL_UNTIL ? 5 : 3, 16) ? 0.22 : 1, fast); for (const m of [big, pole]) if (m) { const mt = m.material as THREE.MeshBasicMaterial, tr = glass < 1; if (mt.transparent !== tr) { mt.transparent = tr; mt.needsUpdate = true; } mt.opacity = glass; }
      for (const l of lods) { let moved = false; for (const i of l.items) { const a = ease(i.alpha, behind(i.x, i.z, 3, 6) ? 0.25 : 1, fast); if (a !== i.alpha) { i.alpha = a; moved = true; } } const near = l.items.map((i) => Math.hypot(i.x - focus.x, i.z - focus.z) < LOD_NEAR), key = near.map(Number).join(''); if (key !== l.key || moved) { l.key = key; l.hi.fill(l.items.filter((_, i) => near[i])); l.lo.fill(l.items.filter((_, i) => !near[i])); } }
      const p: [number, number, number] = [0, 0, 0]; for (let i = 0; i < S.flakes; i++) { flakeAt(i, t, cp.x, cp.z, reduced, p); sp[i * 3] = p[0]; sp[i * 3 + 1] = p[1]; sp[i * 3 + 2] = p[2]; } snowG.attributes.position.needsUpdate = true;
    },
    tris() { let n = 0; scene.traverseVisible((m) => { const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined; if (g && (m as THREE.Mesh).isMesh) { const c = (g.index ? g.index.count : g.attributes.position.count) / 3; n += m instanceof THREE.InstancedMesh ? c * m.count : c; } }); return Math.round(n); },
    dispose() { dead = true; gone.forEach((d) => d()); scene.traverse((m) => { const x = m as THREE.Mesh; if (x.name !== 'library') x.geometry?.dispose?.(); (x.material as THREE.Material | undefined)?.dispose?.(); }); tex.dispose(); },
  };
  return w;
}
/** a floating book's picture is this high */
export const FLOAT_H = 3.2;
