import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLANET, curve, bendRigid, planetDrop } from '@/components/uranusBalloon/kit';
import { kFor } from '@/lib/planet/sphereGround';
import type { QualityTier } from '@/lib/perf/qualityTier';
import { ALL_SITES, MARS_GENRES, OSHI_SITES, RIDER_H, THEATRE, THEATRE_SCALE, hasPiece, type OshiBase, type Site } from '@/lib/marsplay/config';
import { groundHeight, pathSoft } from '@/lib/marsplay/ground';
import { BANKS, MY_POSTS, POST_H, SITE_POSTS, bulbs, cards, rng, strings, type Card, type P3 } from '@/lib/marsplay/layout';
import { ARC, type Floating } from '@/lib/marsplay/around';
import { LOOK } from '@/lib/marsplay/theme';
import { marsKnobs, marsTier } from '@/lib/marsplay/tier';
import { BANK, SCREEN_IN, rectOf, aspect, building, cardSet, freeTextures, keepOpaque, FOLD, loadModel, tex, tintedSet } from './mats';
import { BAND, bv, createRail, turned } from './rail';

/**
 * The world of My Mars after the picked goal painting marsR4, the near-future tent city: My Theatre in the middle of a small round planet under a floating arc of picture screens, the 8 oshi theatres in an oval round it, a white monorail, pale curved paths, globe lamps, masses of cherry
 * blossom and a far pastel city on the edge of the planet. Everything visible is a painted model, cut-out, tile or band; code only places, bends and moves it. Unlit, no glow.
 */
export const MARS_K = kFor(RIDER_H, (() => { const v = typeof window === 'undefined' ? NaN : Number(new URLSearchParams(window.location.search).get('k') ?? NaN); return Number.isFinite(v) ? v : 0.66; })()); // ?k= for QA
/** world size of the models' longest side (they are 1 long) */
const SIZE: Record<OshiBase, number> = { pavilion: 6.8, wagon: 6.8, awning: 7.3, tipi: 6.9 };
/** pearl balls between the floating screens: x, y, z, size */
const BUBBLES = [[-4.9, 7.9, -2.4, 0.8], [5, 8, -2.4, 0.8], [-1.3, 7.9, -4.1, 0.75], [1.5, 8, -4.1, 0.75], [0.1, 12.2, -4.6, 1.15]] as const;
const SKIP: Record<OshiBase, readonly [number, number]> = { pavilion: [0.15, 0.5], wagon: [0.28, 0.58], awning: [0.43, 0.43], tipi: [0.16, 0.44] };
const HALF = 130;
/** the painted panorama. The high riding camera sees the sky only between about -27 and -10 degrees, the close cameras see up to +25: `uHi` (the elevation of the picture's upper edge) follows the camera, so the whole painting always shows */
function sky(hi: { value: number }): THREE.Mesh {
  const g = new THREE.SphereGeometry(700, 40, 40, 0, Math.PI * 2, 0, Math.PI * 0.75), p = g.attributes.position, el = new Float32Array(p.count); for (let i = 0; i < p.count; i++) el[i] = (Math.asin(Math.max(-1, Math.min(1, p.getY(i) / 700))) * 180) / Math.PI; g.setAttribute('aEl', new THREE.BufferAttribute(el, 1)); const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setX(i, uv.getX(i) * LOOK.sky.turns);
  const map = tex(LOOK.sky.url); map.wrapS = THREE.MirroredRepeatWrapping; const mat = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false }); mat.onBeforeCompile = (sh) => { sh.uniforms.uHi = hi; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEl;\nuniform float uHi;').replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2(vMapUv.x, clamp((aEl - ${LOOK.sky.lo.toFixed(1)}) / (uHi - ${LOOK.sky.lo.toFixed(1)}), 0.004, 0.996));`); sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.98, 0.88, 0.97), 0.2);'); };
  const m = new THREE.Mesh(g, mat); m.name = 'sky'; m.renderOrder = -10; m.frustumCulled = false; m.rotation.y = LOOK.sky.yaw; return m;
}
/** the part of the ground that has paths: half size and the middle (z) of the mask picture */
const MASK = { half: 50, z: 7 } as const;
/** R = signed distance to the paths (0.5 = the edge, +-4 units), G = the soft shade under the theatres. Far from an edge a coarse grid is good enough, only the pixels near an edge are measured exactly */
function mask(): THREE.DataTexture {
  const N = 1024, C = 128, d = new Uint8Array(N * N * 4), at = (i: number, n: number) => ((i + 0.5) / n * 2 - 1) * MASK.half; const coarse = new Float32Array(C * C); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) coarse[j * C + i] = pathSoft(at(i, C), at(j, C) + MASK.z);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = at(i, N), z = at(j, N) + MASK.z, c = coarse[((j * C) / N | 0) * C + ((i * C) / N | 0)], p = Math.abs(c) > 1.5 ? c : pathSoft(x, z); let s = Math.max(0, 1 - Math.max(0, Math.hypot(x, z - 0.4) - 5.6) / 2.2); for (const o of OSHI_SITES) { const r = Math.abs(x - o.cx) + Math.abs(z - o.cz); if (r < 7) s = Math.max(s, 1 - Math.max(0, Math.hypot(x - o.cx, z - o.cz - 0.2) - 2.5) / 1.5); } const k = (j * N + i) * 4; d[k] = Math.max(0, Math.min(255, (0.5 + p / 8) * 255)); d[k + 1] = s * 255; d[k + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
function ground(): THREE.Mesh {
  const n = 54, g = new THREE.PlaneGeometry(2, 2, n, n); g.rotateX(-Math.PI / 2); g.deleteAttribute('normal'); const p = g.attributes.position, far = (v: number) => Math.sign(v) * (Math.abs(v) * 0.45 + Math.abs(v) ** 3 * 0.55) * HALF; for (let i = 0; i < p.count; i++) p.setXYZ(i, far(p.getX(i)), 0, far(p.getZ(i))); /* finer in the middle */ for (let i = 0; i < p.count; i++) p.setY(i, groundHeight(p.getX(i), p.getZ(i)));
  const v3 = (a: readonly number[]) => `vec3(${a.map((x) => x.toFixed(3)).join(', ')})`; const U = { uS: { value: tex(LOOK.ground, { wrap: THREE.RepeatWrapping, aniso: 8 }) }, uP: { value: tex(LOOK.paving, { wrap: THREE.RepeatWrapping, aniso: 8 }) }, uM: { value: mask() } }; const m = new THREE.MeshBasicMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;\nvarying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position.xz; vD = length(position.xz - uFocus);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uS, uP, uM;\nvarying vec2 vW;\nvarying float vD;').replace('#include <map_fragment>', `
      vec2 k = texture2D(uM, (vW - vec2(0.0, ${MASK.z.toFixed(1)})) / ${(MASK.half * 2).toFixed(1)} + 0.5).rg; vec3 a = texture2D(uS, vW / 7.0).rgb, b = texture2D(uS, vW.yx / 29.0 + 0.37).rgb, pv = texture2D(uP, vW / 8.5).rgb;
      float d = (k.r - 0.5) * 8.0 + sin(vW.x * 1.1 + vW.y * 0.9) * 0.1 + sin(vW.y * 0.63 - vW.x * 0.4 + 1.0) * 0.14, aa = fwidth(d) * 0.8 + 0.012; float path = smoothstep(aa, -aa, d), kerb = path * smoothstep(-0.24 - aa, -0.24 + aa, d), seam = path * smoothstep(-0.34 - aa, -0.3, d) * (1.0 - kerb), band = path * smoothstep(-0.98 - aa, -0.98 + aa, d) * (1.0 - kerb);
      a = mix(a, vec3(1.0, 0.9, 0.9), 0.12); vec3 grass = a * mix(vec3(0.96, 0.9, 0.94), vec3(1.03), smoothstep(0.6, 0.85, dot(b, vec3(0.333)))); grass *= 1.0 - 0.16 * smoothstep(0.7, 0.0, d) * (1.0 - path);
      vec3 pave = mix(pv, vec3(1.0, 0.95, 0.94), 0.22) * vec3(1.02, 0.99, 1.0); vec3 chip = texture2D(uS, vW / 2.6).rgb; pave = mix(pave, mix(vec3(0.9, 0.64, 0.7), chip, 0.35), band * 0.55); pave = mix(pave, vec3(0.89, 0.62, 0.66) * (1.0 - 0.1 * smoothstep(0.07, 0.03, abs(fract((vW.x + vW.y) * 0.8) - 0.5))), kerb * 0.92); pave = mix(pave, vec3(0.93, 0.72, 0.78), seam * 0.35);
      vec3 c = mix(grass, pave, path); c *= mix(vec3(1.0), ${v3(LOOK.shade)}, smoothstep(0.0, 1.0, k.g) * 0.42);
      c = mix(c, ${v3(LOOK.limb)}, smoothstep(34.0, 84.0, vD) * 0.6); diffuseColor.rgb = pow(c, vec3(1.3)) * 1.03;`);
  }; const o = new THREE.Mesh(g, curve(m, 'mars-ground')); o.name = 'ground'; o.frustumCulled = false; return o;
}
/** the far city stands on the edge of the planet: a ring round the camera whose foot follows the horizon */
function city(): { mesh: THREE.Mesh; place(camera: THREE.Camera, up: number): void } {
  const g = new THREE.CylinderGeometry(600, 600, 1, 64, 1, true); g.translate(0, 0.5, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, -uv.getX(i) * LOOK.city.turns); const map = tex(LOOK.city.url); map.wrapS = THREE.RepeatWrapping; const mat = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, transparent: true, depthWrite: false });
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 0.8, 0.9), 0.22); diffuseColor.a *= smoothstep(0.0, 0.1, vMapUv.y);'); };
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'city'; mesh.renderOrder = -9; mesh.frustumCulled = false; mesh.rotation.y = LOOK.city.yaw; return { mesh, place(camera, up) { const foot = -Math.atan(2 * Math.sqrt(Math.max(0.1, up) * MARS_K)) + LOOK.city.lift; mesh.position.set(camera.position.x, camera.position.y + Math.tan(foot) * 600, camera.position.z); mesh.scale.y = 600 * (Math.tan(foot + (LOOK.city.high * Math.PI) / 180) - Math.tan(foot)); } };
}
/** the pink planets in the sky (far cut-outs that go with the camera): azimuth, elevation (degrees), size in degrees */
function planets(): { group: THREE.Group; place(c: THREE.Camera): void } {
  const group = new THREE.Group(); group.name = 'planets'; const mat = new THREE.MeshBasicMaterial({ map: tex('/mars/props.webp', { aniso: 4 }), transparent: true, depthWrite: false }); const parts = ([['planetRing', 9.2, -2.6, 4.8], ['planet', -3, -3.4, 1.7]] as const).map(([n, az, el, d]) => { const r = rectOf(n), h = 2 * 500 * Math.tan((d * Math.PI) / 360), g = new THREE.PlaneGeometry(h * r[4], h), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180; g.deleteAttribute('normal'); g.rotateX(e); g.rotateY(-a); g.translate(Math.sin(a) * Math.cos(e) * 500, Math.sin(e) * 500, -Math.cos(a) * Math.cos(e) * 500); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * r[2], r[1] + uv.getY(i) * r[3]); return g; });
  const m = new THREE.Mesh(mergeGeometries(parts, false)!, mat); m.frustumCulled = false; m.renderOrder = -9.5; group.add(m); return { group, place(c) { group.position.copy(c.position); } };
}
/** the two banks of big blossom in the lower corners (a texture of their own: they are seen very close) */
function banks(): THREE.Mesh {
  const parts = BANKS.map((b) => { const r = b.side < 0 ? BANK.L : BANK.R, g = new THREE.PlaneGeometry(b.h * r[4], b.h); g.deleteAttribute('normal'); g.translate(0, b.h / 2 - 0.3, 0); g.rotateX(-0.45); g.translate(b.x, 0, b.z); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, r[0] + uv.getX(i) * r[2], r[1] + uv.getY(i) * r[3]); return g; });
  const m = new THREE.MeshBasicMaterial({ map: tex('/mars/banks.webp', { aniso: 4 }), alphaTest: 0.45, side: THREE.DoubleSide }); keepOpaque(m); const o = new THREE.Mesh(mergeGeometries(parts, false)!, curve(m, 'mars-bank')); o.name = 'banks'; o.frustumCulled = false; return o;
}
function ropes(list: readonly P3[][]): THREE.BufferGeometry { const g = mergeGeometries(list.map((s) => { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.map((p) => new THREE.Vector3(...p))), s.length - 1, 0.032, 4, false); t.deleteAttribute('normal'); t.deleteAttribute('uv'); return t; }), false)!; return g; }
function shadows(cap: number): THREE.InstancedMesh {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 4, 32, 32, 31); r.addColorStop(0, 'rgba(190,96,138,0.5)'); r.addColorStop(0.55, 'rgba(190,96,138,0.26)'); r.addColorStop(1, 'rgba(190,96,138,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const q = new THREE.PlaneGeometry(2, 2); q.rotateX(-Math.PI / 2); const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ ${FOLD} transformed *= up; }`); }; const im = new THREE.InstancedMesh(q, curve(m, 'mars-shadow'), cap); im.name = 'shadows'; im.frustumCulled = false; im.renderOrder = 1; return im;
}
const FLAG_U = 0.02;
function flagGeo(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(2.5, 1.15, 10, 2); g.translate(1.25, 0, 0); const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 2.5; p.setY(i, p.getY(i) * (1 - u * 0.45)); uv.setXY(i, FLAG_U + u * 0.06, bv(BAND.cloth, 0.1 + (1 - uv.getY(i)) * 0.8)); } return g; }

/** a slim gold post with a foot and a ball */
const GOLD = (h: number): readonly (readonly [number, number])[] => [[0.2, -0.2], [0.18, 0.18], [0.08, 0.3], [0.07, h - 0.1], [0.12, h - 0.04], [0.17, h + 0.12], [0.11, h + 0.26], [0.001, h + 0.3]];
/** the slim gold rim that carries the floating screens */
function arcRim(): THREE.BufferGeometry { const pts = Array.from({ length: 15 }, (_, i) => { const a = -1.28 + (i / 14) * 2.56; return new THREE.Vector3(Math.sin(a) * ARC.r, ARC.y + 0.35 - (1 - Math.cos(a)) * 0.5, ARC.z - 0.8 + (1 - Math.cos(a)) * ARC.r * 0.9); }); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.07, 5, false); g.deleteAttribute('normal'); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, bv(BAND.gold, 0.2 + uv.getY(i) * 0.5)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(uv.count * 3).fill(1), 3)); return g; }

export type MarsWorld = { scene: THREE.Scene; tier: QualityTier; stage: number; ready: Promise<void>; setStage(n: number): void; setFloating(f: readonly Floating[], /** over My Theatre (with the gold rim and the bubbles) */ mine: boolean): void; films(): THREE.Object3D[]; /** where a flat-world point appears on the screen (0..1 from the top left, z < 1 = in front) once the planet is bent */ onScreen(p: THREE.Vector3, camera: THREE.Camera): { x: number; y: number; z: number }; /** the theatre whose body the ray meets (tapping the tent is going there) */ siteAtRay(ray: THREE.Ray, focus: { x: number; z: number }): Site | null; update(t: number, camera: THREE.Camera, reduced: boolean, focus: { x: number; z: number }): void; info(): Record<string, unknown>; dispose(): void };
export function createWorld(o: { stage: number; tier?: QualityTier; }): MarsWorld {
  const tier = o.tier ?? marsTier(), K = marsKnobs(tier); PLANET.k.value = MARS_K; const scene = new THREE.Scene(); scene.background = new THREE.Color(LOOK.back);
  scene.add(new THREE.HemisphereLight('#ffffff', '#f6dcd8', 1.8), new THREE.AmbientLight('#fff2ee', 0.6)); const sun = new THREE.DirectionalLight('#fff0e0', 1.5); sun.position.set(-3, 6, 6); scene.add(sun); // only the Bati and the animal are lit
  const skyHi = { value: -6 }; const dome = sky(skyHi), far = city(), balls = planets(); scene.add(dome, balls.group, far.mesh, ground(), banks()); const sway = { value: 0 }, wave = { value: 0 }; const set = cardSet(1500, 'cards', sway); scene.add(set.mesh); const sh = shadows(1000); scene.add(sh); const ropeMat = curve(new THREE.MeshBasicMaterial({ color: LOOK.rope }), 'mars-rope'); const rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeMat); rope.name = 'ropes'; rope.frustumCulled = false; scene.add(rope);
  const my = new THREE.Group(); my.name = 'myTheatre'; const first = new THREE.Group(); first.name = 'firstTent'; scene.add(my, first); const made: string[] = [], look = new THREE.Vector3();
  const fm = new THREE.MeshBasicMaterial({ map: tex('/mars/bands.webp', { wrap: THREE.RepeatWrapping, aniso: 8 }), color: '#ffe3ea', side: THREE.DoubleSide }); fm.onBeforeCompile = (s) => { s.uniforms.uWave = wave; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWave;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat u = position.x / 2.5; transformed.z += sin(u * 5.5 - uWave) * 0.26 * u; transformed.y += sin(u * 4.0 - uWave * 0.8) * 0.12 * u;'); };
  const flag = new THREE.Mesh(flagGeo(), bendRigid(fm, 'mars-flag', 0, 3)); flag.name = 'flag'; flag.frustumCulled = false; scene.add(flag);
  // petals
  const pg = new THREE.BufferGeometry(), pp = new Float32Array(K.petals * 3), r = rng(3), seed = Array.from({ length: K.petals }, () => [r(), r(), r(), r()]); pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); const pc = document.createElement('canvas'); pc.width = pc.height = 48; { const g = pc.getContext('2d')!; g.translate(24, 24); g.rotate(0.8); g.fillStyle = '#f6a9bf'; g.beginPath(); g.moveTo(0, -19); g.bezierCurveTo(18, -12, 14, 14, 0, 19); g.bezierCurveTo(-14, 14, -18, -12, 0, -19); g.fill(); g.fillStyle = '#fccfdb'; g.beginPath(); g.ellipse(-4, -1, 5, 12, 0, 0, 7); g.fill(); }
  const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; const train = createRail([...MY_POSTS.map(([x, z]) => turned(x, z, GOLD(POST_H * 1.3), BAND.gold, 6)), ...SITE_POSTS.map(([x, z]) => turned(x, z, GOLD(POST_H), BAND.gold, 5))]); scene.add(train.group); const rim = new THREE.Mesh(arcRim(), curve(new THREE.MeshBasicMaterial({ map: tex('/mars/bands.webp', { wrap: THREE.RepeatWrapping, aniso: 8 }) }), 'mars-rim')); rim.name = 'rim'; rim.frustumCulled = false; scene.add(rim); const petals = new THREE.Points(pg, curve(new THREE.PointsMaterial({ map: pt, size: 0.34, alphaTest: 0.5 }), 'mars-petal')); petals.name = 'petals'; petals.frustumCulled = false; scene.add(petals);
  // the floating arc of picture screens: films of the last 88 hours
  const frames = cardSet(16, 'films', { value: 0 }, false); frames.mesh.count = 0; scene.add(frames.mesh); const pics: THREE.Mesh[] = [], picGeo = new THREE.PlaneGeometry(1, 1); { const uv = picGeo.attributes.uv, r = (SCREEN_IN[2] * aspect('screen')) / SCREEN_IN[3] / 1.5; for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + (uv.getY(i) - 0.5) / r); } let now = 0; // the wide screen shows the middle of the 3:2 still
  const w: MarsWorld = {
    scene, tier, stage: o.stage, ready: Promise.resolve(),
    setStage(n) {
      w.stage = Math.max(0, Math.min(8, Math.round(n))); const s = THEATRE_SCALE[w.stage];  my.visible = hasPiece(w.stage, 'theatre'); my.scale.setScalar(Math.max(s, 0.01)); first.visible = hasPiece(w.stage, 'pavilion');  flag.scale.setScalar(Math.max(s * 0.8, 0.01)); flag.position.set(0.18 * s, THEATRE.width * 0.645 * s, 0);
      const str = strings(w.stage); rope.geometry.dispose(); rope.geometry = ropes(str); const list: Card[] = cards(w.stage, K.scatter); let k = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(); for (const c of list) { if (k >= 1000) continue; const wd = c.h * aspect(c.n) * (/^(tree|green)/.test(c.n) ? 0.34 : 0.5); sh.setMatrixAt(k++, M.compose(new THREE.Vector3(c.x, groundHeight(c.x, c.z) + 0.05, c.z + 0.05), q, new THREE.Vector3(wd, 1, wd * 0.5))); } sh.count = k; sh.instanceMatrix.needsUpdate = true;
      for (const b of bulbs(str)) list.push({ n: 'lantern', x: b[0], y: b[1] - 0.6, z: b[2] + 0.03, h: 0.64 }); set.set(list, groundHeight);
    },
    setFloating(fl, mine) {
      rim.visible = mine && fl.length > 0;
      const list: Card[] = []; fl.forEach((f) => { let p = pics[f.slot]; if (!p) { p = new THREE.Mesh(picGeo, new THREE.MeshBasicMaterial()); curve(p.material as THREE.MeshBasicMaterial, 'mars-pic'); p.frustumCulled = false; p.name = 'film'; pics[f.slot] = p; scene.add(p); }
        const m = p.material as THREE.MeshBasicMaterial, t = tex(f.film.poster), ok = !!(t.image as HTMLImageElement | undefined)?.complete; if (ok && m.map !== t) { m.map = t; m.needsUpdate = true; } if (m.map) list.push({ n: 'screen', x: f.x, y: f.y, z: f.z, h: f.h, yaw: f.yaw }); /* no empty frame while its first picture loads */ p.userData.film = f.film; p.visible = !!m.map; const w0 = f.h * aspect('screen'), [ix, iy, iw, ih] = SCREEN_IN, dx = (ix + iw / 2 - 0.5) * w0; p.scale.set(iw * w0, ih * f.h, 1); p.rotation.y = f.yaw; p.position.set(f.x + Math.cos(f.yaw) * dx + Math.sin(f.yaw) * 0.04, f.y + (1 - iy - ih / 2) * f.h, f.z - Math.sin(f.yaw) * dx + Math.cos(f.yaw) * 0.04); });
      if (mine && fl.length) for (const [x, y, z, h] of BUBBLES) list.push({ n: 'bubble', x, y: y + Math.sin(now * 0.8 + x) * 0.15, z, h }); frames.set(list, () => 0); pics.forEach((p, i) => { if (!fl.some((f) => f.slot === i)) p.visible = false; });
    },
    onScreen(p, camera) { const f = PLANET.focus.value, q = new THREE.Vector3(p.x, p.y + planetDrop(p.x - f.x, p.z - f.y), p.z).project(camera); return { x: q.x * 0.5 + 0.5, y: 0.5 - q.y * 0.5, z: q.z }; },
    siteAtRay(ray, f) { let best: Site | null = null, bd = Infinity; const c = new THREE.Vector3(), hit = new THREE.Vector3(); for (const s of ALL_SITES) { const r = s.kind === 'my' ? 4.2 : 2.5; c.set(s.cx, planetDrop(s.cx - f.x, s.cz - f.z) + r * 0.95, s.cz); if (ray.intersectSphere(new THREE.Sphere(c, r), hit)) { const d = hit.distanceTo(ray.origin); if (d < bd) { bd = d; best = s; } } } return best; },
    films: () => pics.filter((p) => p?.visible),
    update(t, camera, reduced, f) {
      now = reduced ? 0 : t; flag.visible = my.visible && camera.position.z > 9; far.place(camera, camera.position.y); balls.place(camera); train.update(t, reduced);
      PLANET.focus.value.set(f.x, f.z); dome.position.copy(camera.position); { const c = camera as THREE.PerspectiveCamera, top = (Math.asin(Math.max(-1, Math.min(1, camera.getWorldDirection(look).y))) * 180) / Math.PI + c.fov / 2; skyHi.value = Math.max(-16, top + 1); } sway.value = reduced ? 0 : t * 1.5; wave.value = reduced ? 0 : t * 4; const v = reduced ? 0.25 : 1, H = 11; const wrap = (a: number, c: number, s: number) => c + ((((a - c + s / 2) % s) + s) % s) - s / 2;
      for (let i = 0; i < K.petals; i++) { const s = seed[i]; pp[i * 3] = wrap(s[0] * 44 + t * 0.5 * v + Math.sin(t * 0.7 * v + i) * 0.8, f.x, 44); pp[i * 3 + 1] = H - ((s[1] * H + t * (0.35 + s[3] * 0.4) * v) % H); pp[i * 3 + 2] = wrap(s[2] * 52 + Math.cos(t * 0.5 * v + i) * 0.6, f.z - 10, 52); } pg.attributes.position.needsUpdate = true;
    },
    info: () => ({ models: made.join(','), cards: set.mesh.count, stage: w.stage, tier }),
    dispose() { scene.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.MeshBasicMaterial | undefined; mt?.map?.dispose(); mt?.dispose?.(); }); picGeo.dispose(); freeTextures(); pt.dispose(); },
  };
  const load = async () => {
    await Promise.all([
      train.ready, loadModel('theatre').then((m) => { if (!m) return; const x = new THREE.Mesh(m.geo, building(m.map, 'theatre', 5, 3, undefined, [6, 9])); x.scale.setScalar(THEATRE.width); x.frustumCulled = false; x.name = 'theatre'; my.add(x); made.push('theatre'); }),
      ...(['pavilion', 'wagon', 'awning', 'tipi'] as const).map((b) => loadModel(b).then((m) => { if (!m) return; const at = OSHI_SITES.filter((s) => s.base === b).map((s) => ({ x: s.cx, y: 0, z: s.cz, yaw: -s.cx * 0.005, s: SIZE[b], tint: MARS_GENRES.find((g) => g.id === s.genre)!.hex })); scene.add(tintedSet(m, at, b, SKIP[b])); made.push(b); if (b === 'pavilion') { const x = new THREE.Mesh(m.geo, building(m.map, 'first', 3, 2)); x.scale.setScalar(6); x.frustumCulled = false; first.add(x); } })),
    ]);
  };
  w.setStage(o.stage); w.ready = load(); return w;
}
