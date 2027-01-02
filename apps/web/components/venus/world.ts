import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_HALLS, BOOTH, HOUSE, MY_HALL, OSHI_BOWL, OSHI_HALLS, OSHI_RING_R, SWEETS_OUT, VENUS_GENRES, type Hall } from '@/lib/venus/config';
import { groundHeight, hallLift, lumpAt } from '@/lib/venus/bowl';
import { buildBooth, buildSmallBooths, type Booth } from './booth';
import { buildHouse, type House } from './house';
import type { QualityTier } from '@/lib/perf/qualityTier';
import { venusSettings, venusTier } from '@/lib/venus/tier';
import { PLATFORM_SCALE } from '@/lib/venus/platformField';
import { glbMaterial, loadVenusGlb, type VenusGlb } from './glb';
import { buildSweets, NEAR_HALLS, type Sweets } from './sweets';

/** the chosen GLB models replace the procedural shells from this stage up (below it the procedural bud / cap / door kit grows); ?glb=0 = procedural only */
export const GLB_FROM = { house: 2, booth: 2 } as const;
const glbOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glb') !== '0';

/**
 * The world of Venus, procedural and matte (¥0): warm sunset cloud terraces with the 8+1 bowls cut in, a low cloud skyline, a ring of antenna poles with pennant strings, the booths.
 * Ground = ONE displaced grid (step from the quality tier) coloured by height / depth; no textures. Sky = a vertex-coloured dome that follows the camera. No glow, no post-process.
 * Draws: ground 1, outer plane 1, sky 1, puffs 1, poles 1, pennants 1, small booths 1, hall pennant words 1, My Hall booth 1-2.
 */
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { cream: new THREE.Color('#fffafa'), apricot: new THREE.Color('#fbe4ec'), peach: new THREE.Color('#f8dbe8'), rose: new THREE.Color('#f2c6dc'), shade: new THREE.Color('#ecd6f0'), cotton: new THREE.Color('#fff0f6'), pancake: new THREE.Color('#f7dcb4'), pancakeEdge: new THREE.Color('#d99a58'), tread: new THREE.Color('#fff8f8'), path: new THREE.Color('#ffeaf2'), pathEdge: new THREE.Color('#f6b3d0') };
/**
 * The Venus globe bend (owner 2027-01-01: the ground must READ as a small planet): the drop is flat inside a core of radius R0 round the focus (the rider) so the bowls, the house terrace and the halls the rider is in stay exactly as designed,
 * and beyond it the ground falls away quadratically: drop = K * max(0, |xz - focus| - R0)^2. Own uniforms (Saturn and the meadow keep their shared BEND). The horizon, for an eye 8 above the ground, is about 46 units away: the halls (r 52) show their tops, the sweets buildings beyond them and everything further sink under the curve.
 * Inside a hall the focus is the hall's centre (blended in over 12 units, `bendFocus`), so a whole bowl sits in the flat core and stays as designed.
 */
export const VBEND = { k: { value: 0.006 }, r0: { value: 22 }, focus: { value: new THREE.Vector2() } };
/** the bend focus: the rider, pulled to the centre of the hall it is in (or approaching) so the bowl is never bent */
export function bendFocus(x: number, z: number, halls: readonly { cx: number; cz: number; R: number }[]): { x: number; z: number } {
  let best = halls[0], bd = Infinity; for (const h of halls) { const d = Math.hypot(x - h.cx, z - h.cz); if (d < bd) { bd = d; best = h; } }
  const t = Math.max(0, Math.min(1, 1 - (bd - best.R) / 12)); const w = t * t * (3 - 2 * t); return { x: x + (best.cx - x) * w, z: z + (best.cz - z) * w };
}
export const venusBendY = (x: number, z: number): number => { const d = Math.max(0, Math.hypot(x - VBEND.focus.value.x, z - VBEND.focus.value.y) - VBEND.r0.value); return -VBEND.k.value * d * d; };
function vbend<M extends THREE.Material>(m: M, key: string): M {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r); sh.uniforms.uVK = VBEND.k; sh.uniforms.uVR0 = VBEND.r0; sh.uniforms.uVF = VBEND.focus;
    sh.vertexShader = 'uniform float uVK;\nuniform float uVR0;\nuniform vec2 uVF;\n' + sh.vertexShader.replace('#include <project_vertex>', `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 bw = modelMatrix * mvPosition;
float bdl = max(0.0, length(bw.xz - uVF) - uVR0);
bw.y -= uVK * bdl * bdl;
mvPosition = viewMatrix * bw;
gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'vbend' + key; return m;
}
/** bend every static world material under `root` (ground, puffs, buildings, booths, poles, flags ...): not the sky, not skinned meshes (riders / animals), not shader materials; a unique program key per material so the custom shaders never share a program */
export function bendScene(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh || m.name === 'sky' || (m as THREE.SkinnedMesh).isSkinnedMesh) return; const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mt of mats) { if ((mt as THREE.ShaderMaterial).isShaderMaterial || mt.userData.bent) continue; vbend(mt, m.uuid); mt.userData.bent = true; mt.needsUpdate = true; }
  });
}
/**
 * THE CLEAR LANE (recipe: nothing may stand between the camera and the animal): what stands nearer than the rider dissolves in a fine screen pattern in an ellipse round the rider on the screen. `LANE` = the rider's place on the screen in device px, the radius and the rider's distance; radius 0 = off.
 */
const LOOKD = new THREE.Vector3();
export const LANE = { value: new THREE.Vector4(0, 0, 0, 0) };
function clearLane<M extends THREE.Material>(m: M): M {
  const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r); sh.uniforms.uLane = LANE;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLane;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
 if (uLane.z > 0.0 && 1.0 / gl_FragCoord.w < uLane.w) { float ld = length((gl_FragCoord.xy - uLane.xy) * vec2(1.0, 0.8)) / uLane.z; vec2 lp = mod(floor(gl_FragCoord.xy), 4.0); float lt = mod(lp.x * 5.0 + lp.y * 7.0 + lp.x * lp.y * 2.0, 16.0) / 16.0; if (lt > smoothstep(0.62, 1.25, ld)) discard; }`);
  }; return m;
}
export type VenusWorld = {
  scene: THREE.Scene; fog: THREE.Fog; sky: THREE.Mesh; /** the 3 rings of cloud-bank cards (hidden in the high sky view) */ horizon: THREE.Object3D; /** the oshi hall the rider is arriving at / inside (null = none): its bed, swirls, posts and orbs are shown */ setOshi(h: Hall | null): void; booth: Booth | null; house: House | null; stage: number; tier: QualityTier;
  setStage(n: number): void; update(t: number, camera: THREE.Camera): void; tris(): number; dispose(): void;
};

/** the painted art (public/venus/*.webp, made from venusG1 / venusG2 / venusS1 by the free tiling script): loaded async, the procedural look stays until they arrive or if they fail */
const ART = { ground: '/venus/ground.webp', bowl: '/venus/bowl.webp' } as const;
const white = (): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
function meanLinear(img: CanvasImageSource & { width: number; height: number }): THREE.Vector3 {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; const m = [0, 0, 0];
  for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) m[k] += Math.pow(d[i * 4 + k] / 255, 2.2) / 256;
  return new THREE.Vector3(Math.max(0.05, m[0]), Math.max(0.05, m[1]), Math.max(0.05, m[2]));
}
function loadArt(url: string, wrap: THREE.Wrapping, done: (t: THREE.Texture) => void): void {
  new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = wrap; t.anisotropy = 4; done(t); }, undefined, () => undefined);
}

const SKYU = { pan: { value: new THREE.Texture() as THREE.Texture }, up: { value: new THREE.Texture() as THREE.Texture }, has: { value: 0 } };
function skyDome(): { mesh: THREE.Mesh; load(): void } {
  const g = new THREE.SphereGeometry(900, 24, 14); const pos = g.attributes.position, n = pos.count;
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }); const mesh = new THREE.Mesh(g, m); mesh.name = 'sky'; mesh.renderOrder = -1; mesh.frustumCulled = false;
  // the painted sky panel (venusS1: lilac at the top, apricot at the bottom): u = around the horizon (mirrored, no seam), v = the elevation (horizon at the bottom of the painting, zenith at the top)
  const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const y = pos.getY(i); uv[i * 2] = g.attributes.uv.getX(i) * 2; /* the sphere's own u runs 0..1 round with a duplicated seam column; x6 is an even count of mirrored tiles so the seam closes (atan2 per vertex tore a streaked column at the azimuth north) */ uv[i * 2 + 1] = (() => { const el = Math.asin(Math.max(-1, Math.min(1, y / 900))); return 0.02 + (Math.max(-0.35, el) + 0.35) / (Math.PI / 2 + 0.35) * 0.96; /* linear in elevation from -20 degrees: about 5 px per degree both ways with u x2, so the painted clouds are not stretched */ })(); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // the painted panel pinches into vertical streaks at the zenith (all the azimuths meet there): fade to the painted zenith tone above 0.72 of the elevation
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSkyD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkyD = normalize(position);');
    // the PAINTED sky (venusV1 panorama round the horizon, venusV2 overhead for lying down), with the procedural gradient as the fallback while they load
    sh.uniforms.uPan = SKYU.pan; sh.uniforms.uUp = SKYU.up; sh.uniforms.uHas = SKYU.has;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vSkyD;
uniform sampler2D uPan;
uniform sampler2D uUp;
uniform float uHas;`).replace('#include <map_fragment>', `#include <map_fragment>
 {
  vec3 d = normalize(vSkyD); float el = d.y;
  vec3 top = vec3(0.56, 0.78, 0.97), mid = vec3(0.78, 0.74, 0.97), hor = vec3(0.99, 0.84, 0.91);
  vec3 c = mix(hor, mid, smoothstep(-0.24, 0.0, el)); c = mix(c, top, smoothstep(0.0, 0.34, el));
  if (uHas > 0.5) {
   float u = atan(d.x, -d.z) * 0.15915494 + 0.5; float v = clamp((el + 0.6) / 1.8, 0.0, 1.0);
   vec3 pan = texture2D(uPan, vec2(u, v)).rgb;
   c = pan;
   if (el > 0.2) { vec2 q = d.xz * 1.35 / (d.y + 0.3) * 0.5 + 0.5; c = mix(pan, texture2D(uUp, q).rgb, smoothstep(0.22, 0.52, el)); }
  }
  diffuseColor.rgb = c;
 }`);
  };
  return { mesh, load() { let got = 0; const one = (url: string, set: (t: THREE.Texture) => void, wrap: THREE.Wrapping): void => loadArt(url, wrap, (t) => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; set(t); got++; if (got === 2) SKYU.has.value = 1; }); one('/venus/skyV1.webp', (t) => { SKYU.pan.value = t; }, THREE.RepeatWrapping); one('/venus/skyUp.webp', (t) => { SKYU.up.value = t; }, THREE.MirroredRepeatWrapping); } };
}
function groundMesh(step: number, half: number): { mesh: THREE.Mesh; load(): void } {
  const n = Math.round((half * 2) / step); const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position; const col = new Float32Array(pos.count * 3); const bowlA = new Float32Array(pos.count); const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z) - 0.75 * Math.min(1, hallLift(MY_HALL, x, z) / 0.8); pos.setY(i, y); /* under the platform the ground sits a little low so the model's own sides are never cut by the coarse mesh */
    let inside = 0; for (const h of ALL_HALLS) { const l = hallLift(h, x, z) / h.lift; if (l > inside) inside = l; }
    c.copy(C.cream); if (inside > 0) c.lerp(C.pancake, Math.min(1, inside * 1.4) * 0.12);
    const e = 0.4, sx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e), sz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e); c.lerp(inside > 0.02 ? C.cream : C.shade, Math.min(0.95, Math.hypot(sx, sz) * 2.3));
    { /* the broad steps on the arrival side read as pale treads and golden risers; a cream-pink path leads from the start to them (goal R1 / R3) */ const rr = Math.hypot(x, z); const ax = Math.abs(x); if (z > 30 && ax < 3.2) { c.lerp(ax < 2.3 ? C.path : C.pathEdge, 0.7 * Math.min(1, (z - 30) / 2)); } } // the pancake edges read golden, the cream slopes softly shaded
    c.lerp(C.cotton, Math.min(1, lumpAt(x, z) * 1.6) * 0.7 * (1 - inside)); // the lump tops read cotton-candy cream-pink, the valleys stay rosy
    const fleck = Math.sin(x * 1.7) * Math.sin(z * 1.3) * 0.015; c.offsetHSL(0, 0, fleck);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; bowlA[i] = Math.max(0, Math.min(1, inside * 4));
  }
  g.setAttribute('aBowl', new THREE.BufferAttribute(bowlA, 1));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  // the painted tiles ride on the vertex colours as DETAIL (tile / its mean colour, so the overall tone stays the procedural one): the cloud ground tile outside, the bowl tile inside the bowls (blend = aBowl)
  const U = { uG1: { value: white() as THREE.Texture }, uG2: { value: white() as THREE.Texture }, uM1: { value: new THREE.Vector3(1, 1, 1) }, uM2: { value: new THREE.Vector3(1, 1, 1) } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); mat.color.setRGB(1.14, 1.09, 1.17); /* bright whipped cream with lilac shade (the warm lights alone made it beige) */
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBowl;\nvarying float vBowl;\nvarying vec2 vWUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBowl = aBowl;\nvWUv = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uG1;\nuniform sampler2D uG2;\nuniform vec3 uM1;\nuniform vec3 uM2;\nvarying float vBowl;\nvarying vec2 vWUv;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 t1 = texture2D(uG1, vWUv / 21.0, 2.5).rgb / uM1;\nvec3 t2 = texture2D(uG2, vWUv / 12.0 + vec2(0.37, 0.11)).rgb / uM2;\nt1 = mix(vec3(dot(t1, vec3(0.3, 0.59, 0.11))), t1, 0.9); t2 = mix(vec3(dot(t2, vec3(0.3, 0.59, 0.11))), t2, 0.5); /* whipped cream: the painted tiles give the swirl structure, not their orange-peach hue */\ndiffuseColor.rgb *= mix(vec3(1.0), clamp(mix(t1, t2, vBowl), vec3(0.55), vec3(1.7)), 0.6);');
  };
  const mesh = new THREE.Mesh(g, mat); mesh.name = 'ground';
  return { mesh, load() {
    loadArt(ART.ground, THREE.RepeatWrapping, (t) => { U.uG1.value = t; U.uM1.value.copy(meanLinear(t.image as HTMLImageElement)); });
    loadArt(ART.bowl, THREE.RepeatWrapping, (t) => { U.uG2.value = t; U.uM2.value.copy(meanLinear(t.image as HTMLImageElement)); });
  } };
}
function puffs(count: number, rand: () => number, farOnly = false): THREE.InstancedMesh {
  const geo = new THREE.IcosahedronGeometry(1, 1); const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); const im = new THREE.InstancedMesh(geo, mat, count); im.name = 'puffs'; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(); const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const far = farOnly || i < count * 0.62; let x: number, z: number, sc: number;
    if (far) { const a = rand() * Math.PI * 2, r = 100 + rand() * 90; x = Math.sin(a) * r; z = Math.cos(a) * r; sc = 9 + rand() * 16; }
    else { for (;;) { const a = rand() * Math.PI * 2, r = 24 + rand() * 54; x = Math.sin(a) * r; z = Math.cos(a) * r; if (Math.abs(x) < 8 && z > 14) continue; if (ALL_HALLS.every((h) => Math.hypot(x - h.cx, z - h.cz) > h.R + 5)) break; } sc = 1.6 + rand() * 2.8; }
    p.set(x, far ? -1 + rand() * 4 : groundHeight(x, z) + sc * 0.18, z); q.setFromEuler(new THREE.Euler(0, rand() * 6, 0)); s.set(sc * (1 + rand() * 0.5), sc * (far ? 0.5 : 0.62), sc * (1 + rand() * 0.4)); m.compose(p, q, s); im.setMatrixAt(i, m);
    col.set(rand() < 0.5 ? '#fff6ea' : rand() < 0.5 ? '#fde3cc' : '#f9d4c4'); im.setColorAt(i, col);
  }
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; return im;
}
/**
 * Fluffy cloud-puff SPRITES (one InstancedMesh, ONE draw, 2 tris each): the 9 painted clumps of venusF3 (public/venus/puffs.webp, a 3 by 3 atlas with soft alpha, made by scripts/profileart/venus-puffs.mjs) as yaw billboards
 * on the bowl rims, round the house and scattered over the plain. Each grows in softly as the camera comes within `appear.full` and shrinks away to `appear.gone` (nothing pops); only the visible ones are drawn (packed at the front, `count`).
 * Low tier has none (ground texture only).
 */
export const PUFF_FIELD = { mid: 0, high: 0, low: 0, appear: { full: 70, gone: 120 } } as const;
type PuffInst = { p: THREE.Vector3; s: number; sy: number; cell: number };
export type PuffField = { mesh: THREE.InstancedMesh; inst: PuffInst[]; update(camera: THREE.Camera): void; tris: number };
function puffField(count: number, rand: () => number): PuffField | null {
  if (count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1); const cells = new Float32Array(count * 2); const cellAttr = new THREE.InstancedBufferAttribute(cells, 2); geo.setAttribute('aCell', cellAttr);
  const mat = new THREE.MeshBasicMaterial({ transparent: false, alphaTest: 0.4, side: THREE.DoubleSide }); mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.3333333, 0.3333333) + aCell;\n#endif');
  };
  const im = new THREE.InstancedMesh(geo, mat, count); im.name = 'puffSprites'; im.frustumCulled = false; im.visible = false; im.count = 0;
  loadArt('/venus/puffs.webp', THREE.ClampToEdgeWrapping, (t) => { mat.map = t; mat.needsUpdate = true; im.visible = true; });
  const inst: PuffInst[] = []; const col = new THREE.Color(); const fits = (x: number, z: number, margin: number) => ALL_HALLS.every((h) => Math.hypot(x - h.cx, z - h.cz) > h.R + margin) && Math.hypot(x - HOUSE.x, z - HOUSE.z) > HOUSE.padR + 2.5 && !(Math.abs(x) < 9 && z > 10 && z < 60);
  const add = (x: number, z: number, sc: number) => { if (inst.length >= count) return; inst.push({ p: new THREE.Vector3(x, groundHeight(x, z), z), s: sc, sy: 0.85 + rand() * 0.3, cell: Math.floor(rand() * 9) }); };
  // rims: a few on My Hall and one or two on every small bowl (out of the entrance sides)
  for (const h of ALL_HALLS) { const n = h.kind === 'oshi' ? 3 : 12; for (let k = 0; k < n; k++) { const a = rand() * 6.28; const x = h.cx + Math.sin(a) * (h.R + 3.5), z = h.cz + Math.cos(a) * (h.R + 3.5); if (!(Math.abs(x) < 9 && z > 10 && z < 60)) add(x, z, h.kind === 'oshi' ? 2.6 + rand() * 1.6 : 3.0 + rand() * 1.4); } }
  // behind and beside the house (the door side stays open)
  for (let k = -3; k <= 3; k++) { const a = k * 0.22 * Math.PI; add(HOUSE.x + Math.sin(a) * 7.6, HOUSE.z - Math.cos(a) * 7.6, 2.2 + rand() * 1.0); }
  // scattered over the plain between the halls
  for (let g = 0; g < 900 && inst.length < count; g++) { const a = rand() * 6.28, r = 28 + rand() * 66; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (fits(x, z, 4)) add(x, z, 2.4 + rand() * 3.0); }
  const tints = ['#ffffff', '#fff8fb', '#f8f4ff', '#f4f8ff'].map((h) => new THREE.Color(h)); const tintOf = inst.map(() => tints[Math.floor(rand() * tints.length)]); tintOf.forEach((c, i) => im.setColorAt(i, c));
  const M = new THREE.Matrix4(), S = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  const update = (camera: THREE.Camera): void => {
    const cx = camera.position.x, cz = camera.position.z; let n = 0;
    inst.forEach((it, i) => {
      const dx = cx - it.p.x, dz = cz - it.p.z, d = Math.hypot(dx, dz); const k = 1 - Math.min(1, Math.max(0, (d - PUFF_FIELD.appear.full) / (PUFF_FIELD.appear.gone - PUFF_FIELD.appear.full))); if (k <= 0.01) return;
      const e = k * k * (3 - 2 * k) * it.s; const w = e * 3.0, h = (w / 1.5) * it.sy; Q.setFromAxisAngle(Y, Math.atan2(dx, dz)); M.compose(P.set(it.p.x, it.p.y + h * 0.36, it.p.z), Q, S.set(w, h, 1)); im.setMatrixAt(n, M); im.setColorAt(n, tintOf[i]); cells[n * 2] = (it.cell % 3) / 3; cells[n * 2 + 1] = 1 - (Math.floor(it.cell / 3) + 1) / 3; n++;
    });
    im.count = n; im.instanceMatrix.needsUpdate = true; cellAttr.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };
  return { mesh: im, inst, update, tris: count * 2 };
}
/** a ring of antenna poles with pennant strings between them (the radio-town look): poles are one instanced mesh, the pennants one merged mesh */
/**
 * A bank of big painted cloud sprites on the horizon (not bent, follows the camera): the bent ground drops under the horizon, so the flat band that used to show there is now a soft cloud sea like the goal paintings.
 */
function horizonClouds(rand: () => number): { mesh: THREE.InstancedMesh; update(camera: THREE.Camera): void } {
  // 3 rings of painted cloud-bank cards (venusV3 cut out, a 2 by 3 atlas, soft alpha edges): between the platform and the horizon; the base of each card sits on the dropped ground
  const rings = [{ r: 100, n: 16, w: 95 }, { r: 145, n: 18, w: 135 }, { r: 195, n: 20, w: 180 }]; /* beyond the sweets halls (ring r 52 plus their buildings), so the halls stand in front of the cloud banks */ const N = rings.reduce((q, g) => q + g.n, 0);
  const geo = new THREE.PlaneGeometry(1, 1); const cells = new Float32Array(N * 2); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  const mat = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.01, depthWrite: false, side: THREE.DoubleSide, fog: false }); mat.userData.bent = true; mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.5, 0.3333333) + aCell;\n#endif'); };
  const im = new THREE.InstancedMesh(geo, mat, N); im.name = 'horizonClouds'; im.frustumCulled = false; im.visible = false; loadArt('/venus/clouds.webp', THREE.ClampToEdgeWrapping, (t) => { mat.map = t; mat.needsUpdate = true; im.visible = true; });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(); const col = new THREE.Color(); const tints = ['#ffffff', '#fff6fa', '#f6f2ff']; let i = 0;
  for (const g of rings) for (let k = 0; k < g.n; k++) { const a = (k / g.n) * Math.PI * 2 + rand() * 0.25, r = g.r + (rand() - 0.5) * g.r * 0.18, w = g.w * (0.75 + rand() * 0.5), h = (w / 2.25) * (0.9 + rand() * 0.2); const base = -0.25 * VBEND.k.value * Math.pow(Math.max(0, r - VBEND.r0.value), 2) - 2; /* banks float a little above the far edge of the bent ground */ Q.setFromAxisAngle(Y, Math.atan2(-Math.sin(a), -Math.cos(a))); M.compose(P.set(Math.sin(a) * r, base + h * 0.42, Math.cos(a) * r), Q, S.set(w, h, 1)); im.setMatrixAt(i, M); const c = Math.floor(rand() * 6); cells[i * 2] = (c % 2) / 2; cells[i * 2 + 1] = 1 - (Math.floor(c / 2) + 1) / 3; im.setColorAt(i, col.set(tints[i % 3])); i++; }
  return { mesh: im, update() { im.position.set(VBEND.focus.value.x, 0, VBEND.focus.value.y); } }; /* centred on the bend focus (the current hall), so the banks stay behind the halls */
}
/**
 * The pastel mushroom and cushion garden on the floor of My Hall (the goal paintings X8 / Z6 scatter soft mushrooms and cushions round the booth): two instanced meshes (16 mushrooms, 14 cushions, about 2.5k tris, 2 draws), not on the entrance side, the booth, the house terrace or the stair.
 */
function hallGarden(rand: () => number): THREE.Group {
  const g = new THREE.Group(); g.name = 'hallGarden'; const cap = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); const stem = new THREE.CylinderGeometry(0.32, 0.4, 0.9, 6).toNonIndexed();
  const parts: THREE.BufferGeometry[] = []; cap.scale(1, 0.62, 1); cap.translate(0, 0.78, 0); parts.push(cap, stem.translate(0, 0.4, 0)); const n = parts.reduce((a, q) => a + q.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0; parts.forEach((q, k) => { pos.set(q.attributes.position.array as Float32Array, o * 3); for (let i = 0; i < q.attributes.position.count; i++) { const px = q.attributes.position.getX(i), py = q.attributes.position.getY(i), pz = q.attributes.position.getZ(i); const spot = k === 0 && Math.sin(Math.atan2(px, pz) * 4) * Math.sin(py * 6 + 0.8) > 0.5; const c = k === 0 ? (spot ? [1, 1, 1] : [0.84, 0.8, 0.9 + py * 0.05]) : [1, 0.96, 0.92]; col.set(c, (o + i) * 3); } o += q.attributes.position.count; });
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); mg.setAttribute('color', new THREE.BufferAttribute(col, 3)); mg.computeVertexNormals();
  const mush = new THREE.InstancedMesh(mg, new THREE.MeshLambertMaterial({ vertexColors: true }), 6); mush.name = 'gardenMushrooms'; const cg = new THREE.SphereGeometry(1, 10, 6); cg.scale(1, 0.55, 1); const cush = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ color: 0xffffff }), 10); cush.name = 'gardenCushions';
  const pastel = ['#f5b3c1', '#c9b6e8', '#a9dcc6', '#f7d39a', '#9ccfe8', '#f6b9a6']; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  const MP = [[-8.0, -4.0], [0.8, -6.8], [8.3, -4.8], [-1.8, -7.6], [-8.3, 4.6], [7.4, 7.0]]; const RUG = { x: 2.4, z: 5.0 }; const CP = [[-1.8, -0.6], [-0.4, -1.2], [1.2, -0.5], [2.0, 0.8], [0.7, 1.4], [-1.0, 0.9], [-2.6, 0.5], [3.1, -0.2], [-0.2, 0.2], [1.6, -1.6]];
  for (let i = 0; i < 6; i++) { const sc = 0.95 + rand() * 0.5; Q.setFromEuler(E.set(0, rand() * 6, 0)); M.compose(P.set(MP[i][0], groundHeight(MP[i][0], MP[i][1]) - 0.05, MP[i][1]), Q, S.setScalar(sc)); mush.setMatrixAt(i, M); mush.setColorAt(i, C.set(pastel[i % 6])); }
  for (let i = 0; i < 10; i++) { const x = RUG.x + CP[i][0], z = RUG.z + CP[i][1]; const sc = i === 8 ? 1.5 : 0.95 + rand() * 0.4; M.compose(P.set(x, groundHeight(x, z) + sc * 0.3, z), Q.setFromEuler(E.set(0, rand() * 6, 0)), S.set(sc, sc, sc)); cush.setMatrixAt(i, M); cush.setColorAt(i, C.set(pastel[(i + 2) % 6])); }
  g.add(mush, cush); return g;
}
/**
 * The WHIPPED-CREAM ground details (owner 2027-01-01: the floor is whipped cream with soft-serve swirl peaks and jellybean candies): two instanced meshes, about 3k tris: swirl peaks (4 stacked squashed spheres that narrow and twist, a curled tip, pink / lilac shadow colours)
 * and jellybeans (pastel ellipsoids), scattered between the halls and off the riding start path. The painted sprites / a Tripo peak module can replace them.
 */
function whippedCream(rand: () => number, peaks: number, beans: number): THREE.Group {
  const g = new THREE.Group(); g.name = 'whippedCream'; if (peaks <= 0) return g;
  const parts: THREE.BufferGeometry[] = []; const cols: number[][] = []; const layer = (y: number, r: number, h: number, dx: number, col: number[]) => { const q = new THREE.SphereGeometry(1, 8, 5).toNonIndexed(); q.scale(r, h, r); q.translate(dx, y, dx * 0.5); parts.push(q); cols.push(col); };
  layer(0.35, 1.0, 0.5, 0, [1, 0.96, 0.98]); layer(0.95, 0.78, 0.42, 0.05, [1, 0.98, 0.99]); layer(1.45, 0.55, 0.36, 0.12, [1, 0.95, 0.99]); layer(1.85, 0.34, 0.3, 0.2, [0.98, 0.93, 1]); const tip = new THREE.ConeGeometry(0.2, 0.55, 7).toNonIndexed(); tip.rotateZ(-0.5); tip.translate(0.32, 2.2, 0.1); parts.push(tip); cols.push([1, 0.97, 0.99]);
  const n = parts.reduce((a, q) => a + q.attributes.position.count, 0); const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0; parts.forEach((q, k) => { pos.set(q.attributes.position.array as Float32Array, o * 3); for (let i = 0; i < q.attributes.position.count; i++) { const y = q.attributes.position.getY(i); const sh = Math.max(0, 1 - (y - (k === 0 ? 0 : 0)) * 0.0); col.set([cols[k][0] * (0.9 + 0.1 * sh), cols[k][1] * (0.86 + 0.14 * sh), cols[k][2]], (o + i) * 3); } o += q.attributes.position.count; });
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3)); pg.computeVertexNormals();
  const pk = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ vertexColors: true }), peaks); pk.name = 'creamPeaks'; const bg = new THREE.SphereGeometry(1, 6, 4); bg.scale(0.55, 0.3, 0.3); const bn = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: 0xffffff }), beans); bn.name = 'jellybeans';
  const pastel = ['#f7a8c4', '#b9a6e8', '#9fdcc6', '#f8de9a', '#9ccdf0', '#f7b9a8']; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  const free = (x: number, z: number, m: number) => ALL_HALLS.every((h) => Math.hypot(x - h.cx, z - h.cz) > h.R + m) && !(Math.abs(x) < 8 && z > 20 && z < 70);
  const spot = (m: number): { x: number; z: number } => { for (let t = 0; t < 80; t++) { const a = rand() * 6.283, r = 20 + rand() * 62; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (free(x, z, m)) return { x, z }; } return { x: 70, z: 70 }; };
  for (let i = 0; i < peaks; i++) { const p = spot(3); const sc = 1.3 + rand() * 2.0; Q.setFromEuler(E.set(0, rand() * 6.3, 0)); M.compose(P.set(p.x, groundHeight(p.x, p.z) - 0.05, p.z), Q, S.set(sc, sc * (0.9 + rand() * 0.5), sc)); pk.setMatrixAt(i, M); }
  for (let i = 0; i < beans; i++) { const p = spot(1.5); const sc = 0.5 + rand() * 0.6; Q.setFromEuler(E.set(rand() * 0.6, rand() * 6.3, rand() * 0.6)); M.compose(P.set(p.x, groundHeight(p.x, p.z) + 0.12, p.z), Q, S.setScalar(sc)); bn.setMatrixAt(i, M); bn.setColorAt(i, C.set(pastel[i % 6])); }
  g.add(pk, bn); return g;
}
/**
 * The stacked-PANCAKE look of the platforms (goal paintings R2 / R3): on every layer edge a skirt of hanging syrup drips (dark chocolate / maple, scalloped, varying length) that follows the ground, and on My Hall's three edges a whipped-cream rope on the rim.
 * One merged vertex-coloured mesh, about 2.7k tris. The steps side (+z) stays clean.
 */
function pancakeEdges(rand: () => number): THREE.Mesh {
  const pos: number[] = [], col: number[] = [], idx: number[] = []; let vi = 0; const syrup = new THREE.Color('#a8673f'), syrupL = new THREE.Color('#cf9258'), cream = new THREE.Color('#fff7ef'), c = new THREE.Color();
  const edges: { h: (typeof ALL_HALLS)[number]; rTop: number; len: number; n: number; rope: boolean; skipSteps: boolean }[] = [];
  for (const h of ALL_HALLS) { if (h.layers) for (const [r] of h.layers) edges.push({ h, rTop: r - 2.4, len: 1.1, n: 120, rope: true, skipSteps: true }); else edges.push({ h, rTop: h.pedestalR, len: 0.9, n: 56, rope: false, skipSteps: false }); }
  for (const e of edges) {
    const { h } = e; const dth = (Math.PI * 2) / e.n;
    for (let k = 0; k < e.n; k++) {
      const a0 = k * dth, a1 = a0 + dth * 0.82; const mid = (a0 + a1) / 2; const ang = Math.atan2(Math.sin(mid), Math.cos(mid)); const skip = e.skipSteps && h.steps && Math.abs(Math.atan2(Math.sin(mid), Math.cos(mid)) - Math.PI / 2 * 0) > -1 && Math.abs(((mid + Math.PI) % (Math.PI * 2)) - Math.PI) < 0; void ang; void skip;
      // angle measured from +z like the height function: a = 0 is +z
      const aa = mid; const fromZ = Math.abs(Math.atan2(Math.sin(aa), Math.cos(aa))); if (e.skipSteps && h.steps && fromZ < h.steps + 0.05) continue;
      const len = e.len * (0.45 + rand() * 0.9);
      const pt = (a: number, d: number): [number, number, number] => { const x = h.cx + Math.sin(a) * d, z = h.cz + Math.cos(a) * d; return [x, groundHeight(x, z) + 0.07, z]; };
      const ma = (a0 + a1) / 2; const t0 = pt(a0, e.rTop), t1 = pt(a1, e.rTop), m0 = pt(ma - dth * 0.5, e.rTop + len * 0.62), m1 = pt(ma + dth * 0.5, e.rTop + len * 0.62), tip = pt(ma, e.rTop + len);
      for (const [q, cc] of [[t0, syrup], [t1, syrup], [m1, syrup], [m0, syrup], [tip, syrupL]] as const) { pos.push(q[0], q[1], q[2]); col.push(cc.r, cc.g, cc.b); }
      idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3, vi + 3, vi + 2, vi + 4, vi, vi + 2, vi + 1, vi, vi + 3, vi + 2, vi + 3, vi + 4, vi + 2); vi += 5;
    }
    if (e.rope) { const n = 72, tube = 0.55; for (let k = 0; k < n; k++) for (const j of [0, 1]) { const a = (k / n) * Math.PI * 2; const fz = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (h.steps && fz < h.steps + 0.05) continue; const x = h.cx + Math.sin(a) * (e.rTop - 0.1), z = h.cz + Math.cos(a) * (e.rTop - 0.1); const y = groundHeight(x, z) + tube * 0.6; const r = tube * (0.85 + ((k + j) % 3) * 0.12); /* a fluffy bead of cream every step */ const sx = Math.sin(a), sz = Math.cos(a); void sx; void sz; if (j === 1) continue; const seg = 5; const base = vi; for (let u = 0; u < seg; u++) { const ua = (u / seg) * Math.PI * 2; pos.push(x + Math.cos(ua) * r * 0.9, y + Math.sin(ua) * r * 0.8, z); col.push(cream.r, cream.g * 0.98, cream.b * 0.97); vi++; } pos.push(x, y + r * 1.1, z); col.push(1, 1, 1); vi++; for (let u = 0; u < seg; u++) idx.push(base + u, base + ((u + 1) % seg), base + seg); } }
  }
  void c; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'pancakeEdges'; return m;
}
/** scattered cream stars on the platform tops (goal paintings: gold and cream stars on the stage): one instanced quad mesh, lying on the ground */
function stars(rand: () => number): THREE.InstancedMesh {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; g.fillStyle = '#ffe8a8'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 6 : 14; g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c); const N = 26; const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, N); im.name = 'stars'; im.frustumCulled = false;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  for (let i = 0; i < N; i++) { let x = 0, z = 0; for (let t = 0; t < 40; t++) { const a = rand() * 6.283, r = 5 + rand() * 11; x = Math.sin(a) * r; z = Math.cos(a) * r; if (Math.hypot(x - HOUSE.x, z - HOUSE.z) > 5 && !(Math.abs(x) < 4 && z > 8 && z < 14)) break; } Q.setFromEuler(E.set(0, rand() * 6.3, 0)); const sc = 0.7 + rand() * 0.6; M.compose(P.set(x, groundHeight(x, z) + 0.06, z), Q, S.set(sc, 1, sc)); im.setMatrixAt(i, M); } return im;
}
/** soft contact shadows: ONE instanced mesh of flat quads with a radial-gradient canvas (lilac-rose, not black), under the buildings, the booth and the donut halls */
function contactShadows(): THREE.InstancedMesh {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(120,90,160,0.38)'); gr.addColorStop(0.6, 'rgba(120,90,160,0.18)'); gr.addColorStop(1, 'rgba(120,90,160,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c); const items: { x: number; z: number; r: number }[] = [{ x: HOUSE.x, z: HOUSE.z + 0.4, r: 6.4 }, { x: MY_HALL.cx, z: MY_HALL.cz, r: 5.4 }];
  for (const h of OSHI_HALLS) { const out = Math.hypot(h.cx, h.cz); items.push({ x: h.cx + (h.cx / out) * SWEETS_OUT, z: h.cz + (h.cz / out) * SWEETS_OUT, r: 6 }); }
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, items.length); im.name = 'contactShadows'; im.renderOrder = 1; im.frustumCulled = false;
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(); items.forEach((it, i) => { M.compose(P.set(it.x, groundHeight(it.x, it.z) + 0.05, it.z), Q, S.set(it.r * 2, 1, it.r * 2)); im.setMatrixAt(i, M); }); return im;
}
/** a few slow cream sparkles / tiny stars floating over My Hall (goal paintings: stars and bubbles in the air): one instanced mesh of camera-facing quads */
function sparkles(rand: () => number): { mesh: THREE.InstancedMesh; update(t: number, camera: THREE.Camera): void } {
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!; g.fillStyle = '#fffaf0'; g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, r = k % 2 ? 5 : 14; g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); } g.closePath(); g.fill();
  const tex = new THREE.CanvasTexture(c); const N = 36; const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, fog: true }); const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, N); im.name = 'sparkles'; im.frustumCulled = false; mat.userData.bent = true;
  const seeds = Array.from({ length: N }, () => ({ a: rand() * 6.28, r: 4 + rand() * 24, h: 3 + rand() * 8, s: 0.3 + rand() * 0.4, ph: rand() * 6.28, sp: 0.04 + rand() * 0.05 }));
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  return { mesh: im, update(t, camera) { seeds.forEach((q, i) => { const a = q.a + t * q.sp; const x = Math.sin(a) * q.r, z = Math.cos(a) * q.r; const y = groundHeight(x, z) + q.h + Math.sin(t * 0.8 + q.ph) * 0.5; const sc = q.s * (0.75 + 0.25 * Math.sin(t * 1.6 + q.ph)); const yaw = Math.atan2(camera.position.x - x, camera.position.z - z); Q.setFromEuler(E.set(0, yaw, 0)); M.compose(P.set(x, y, z), Q, S.set(sc, sc, 1)); im.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; } };
}
/** The 8 broad STEPS of My Hall (the ground under them is the same 8 treads, `hallLift`): pale treads and rose-gold risers as ONE small vertex-coloured mesh (about 330 tris), sitting 0.04 above the height field */
function stairsMesh(): THREE.Mesh {
  const h = MY_HALL; const n = 8, run = h.R - h.pedestalR, dr = run / n; const A = (h.steps ?? 0.3) - 0.05; const SEG = 6; const pos: number[] = [], col: number[] = [], idx: number[] = []; let vi = 0;
  const tread = new THREE.Color('#fff7f8'), riser = new THREE.Color('#f6c0d4'), edge = new THREE.Color('#ffffff');
  const P = (a: number, d: number, y: number) => [h.cx + Math.sin(a) * d, y, h.cz + Math.cos(a) * d] as const;
  const quad = (a: readonly number[], b: readonly number[], c: readonly number[], e: readonly number[], color: THREE.Color) => { for (const q of [a, b, c, e]) { pos.push(q[0], q[1], q[2]); col.push(color.r, color.g, color.b); } idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4; };
  for (let j = 1; j <= n; j++) {
    const dj = h.R - (j - 0.3) * dr, dn = j < n ? h.R - (j + 1 - 0.3) * dr : h.R - (n - 0.3) * dr - 0.01, yPrev = (h.lift * (j - 1)) / n + 0.04, yj = (h.lift * j) / n + 0.04;
    for (let k = 0; k < SEG; k++) { const a0 = -A + (2 * A * k) / SEG, a1 = -A + (2 * A * (k + 1)) / SEG; quad(P(a0, dj, yPrev), P(a1, dj, yPrev), P(a1, dj, yj), P(a0, dj, yj), riser); /* riser */ if (j < n) quad(P(a0, dj, yj), P(a1, dj, yj), P(a1, dn, yj), P(a0, dn, yj), k % 2 ? tread : edge); /* tread */ }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'stairs'; return m;
}
/**
 * Bake instanced and vertex-coloured meshes into ONE static mesh (one draw): every instance matrix is applied, the instance colour is multiplied into the vertex colours. Used to cut the draw count (garden, cream, posts and garlands, pancake edges and steps).
 */
function bakeStatic(parts: (THREE.Mesh | THREE.InstancedMesh)[], name: string): THREE.Mesh {
  const out: THREE.BufferGeometry[] = []; const m = new THREE.Matrix4(), c = new THREE.Color();
  for (const part of parts) {
    const base = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone(); base.deleteAttribute('uv'); if (!base.attributes.normal) base.computeVertexNormals();
    const inst = part as THREE.InstancedMesh; const count = inst.isInstancedMesh ? inst.count : 1; const bc = base.attributes.color; const mat = (part.material as THREE.MeshLambertMaterial | THREE.MeshBasicMaterial); const flat = !bc ? (mat.color ? mat.color : new THREE.Color(1, 1, 1)) : new THREE.Color(1, 1, 1);
    for (let i = 0; i < count; i++) {
      const g = base.clone(); if (inst.isInstancedMesh) { inst.getMatrixAt(i, m); g.applyMatrix4(m); if (inst.instanceColor) inst.getColorAt(i, c); else c.set(1, 1, 1); } else { c.set(1, 1, 1); }
      const n = g.attributes.position.count; const col = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const r = bc ? bc.getX(k) : 1, gg = bc ? bc.getY(k) : 1, b = bc ? bc.getZ(k) : 1; col[k * 3] = r * c.r * flat.r; col[k * 3 + 1] = gg * c.g * flat.g; col[k * 3 + 2] = b * c.b * flat.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); out.push(g);
    }
  }
  const merged = mergeGeometries(out, false)!; out.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); mesh.name = name; return mesh;
}
/**
 * PROP SPRITES (venusP1, cut out by scripts/profileart/venus-cutout.mjs into public/venus/props.webp, a 3 by 3 atlas): candy-striped flag post, macaron speaker, cupcake, macaron, strawberry cake slice, spotted mushroom, tufted cushion, lollipop, lantern with bunting.
 * ONE instanced mesh of upright billboards (yaw to the camera, bottom on the ground), placed on My Hall's tiers: speakers and lanterns beside the steps, sweets and mushrooms along the inner rims, cushions and lollipops on the top. Low tier has none.
 */
const PROP_H = [3.4, 2.7, 2.1, 1.7, 1.9, 2.4, 1.5, 2.8, 2.3]; // world heights of the 9 props (post, speaker, cupcake, macaron, cake, mushroom, cushion, lollipop, lantern)
function propSprites(rand: () => number, count: number): { mesh: THREE.InstancedMesh; update(camera: THREE.Camera): void } | null {
  if (count <= 0) return null;
  const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0); const cells = new Float32Array(count * 2); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2));
  const mat = new THREE.MeshBasicMaterial({ alphaTest: 0.72, side: THREE.DoubleSide }); clearLane(mat); /* 0.72: without the pale paper shadow under each cut-out */ mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.3333333, 0.3333333) + aCell;\n#endif'); };
  const im = new THREE.InstancedMesh(geo, mat, count); im.name = 'propSprites'; im.frustumCulled = false; im.visible = false; loadArt('/venus/props.webp', THREE.ClampToEdgeWrapping, (t) => { mat.map = t; mat.needsUpdate = true; im.visible = true; });
  const items: { x: number; z: number; k: number; sc: number }[] = []; const add = (x: number, z: number, k: number, sc = 1) => { if (items.length < count) items.push({ x, z, k, sc }); };
  const ring = (r: number, k: number, n: number, a0: number, a1: number, sc = 1) => { for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * (i + 0.5)) / n + (rand() - 0.5) * 0.08; add(Math.sin(a) * r, Math.cos(a) * r, k, sc * (0.85 + rand() * 0.3)); } };
  // only where the owner goal has them, all on the TOP tier (r < 8.6): two speakers flanking the booth side and the rug, a cupcake, a cake slice, two macarons
  add(-2.9, 6.2, 6, 1.0); add(3.1, 6.6, 6, 0.95); add(-1.6, 3.2, 3, 0.8); add(2.2, 3.0, 3, 0.8); add(-4.2, 2.2, 4, 0.8); add(-6.4, -3.8, 3, 0.9); add(4.6, 7.0, 3, 0.8);
  // small sweets on the cloud plain between the start and the steps (lower half of the start picture, as in the goal painting), beside the way, never before or behind the rider
  for (const [x, z, k, sc] of [[-3.2, 16.6, 3, 0.55], [3.2, 17.2, 3, 0.55], [-2.7, 20.3, 3, 0.55], [2.8, 21.0, 4, 0.55], [3.5, 24.0, 2, 0.72], [-3.3, 23.6, 7, 0.72], [-3.5, 26.0, 4, 0.5], [3.4, 27.0, 3, 0.55], [-5.0, 14.0, 0, 0.9], [5.3, 13.9, 0, 0.9]] as const) add(x, z, k, sc);
  void ring;
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const update = (camera: THREE.Camera): void => { items.forEach((it, i) => { const h = PROP_H[it.k] * it.sc / 0.82; const w = h * 1.5; Q.setFromAxisAngle(Y, Math.atan2(camera.position.x - it.x, camera.position.z - it.z)); M.compose(P.set(it.x, groundHeight(it.x, it.z) - 0.05, it.z), Q, S.set(w, h, 1)); im.setMatrixAt(i, M); cells[i * 2] = (it.k % 3) / 3; cells[i * 2 + 1] = 1 - (Math.floor(it.k / 3) + 1) / 3; }); im.count = items.length; im.instanceMatrix.needsUpdate = true; (geo.attributes.aCell as THREE.InstancedBufferAttribute).needsUpdate = true; };
  return { mesh: im, update };
}
/** the fluffy CLOUD WALL round the lowest tier (goal painting venusP2 / X8): two rings of big cream cotton balls (pink and lilac tinted), opening at the steps; baked with the pancake edges (no extra draw), about 2.7k tris */
function cloudWall(rand: () => number): THREE.InstancedMesh {
  const g = new THREE.SphereGeometry(1, 12, 8); const rings: { r: number; n: number; s0: number; s1: number; up: number }[] = [{ r: 19.0, n: 30, s0: 2.3, s1: 3.1, up: 0.5 }, { r: 17.2, n: 24, s0: 1.5, s1: 2.1, up: 0.55 }]; const total = rings.reduce((a, q) => a + q.n, 0);
  const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff }), total); im.name = 'cloudWall'; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color(); const tints = ['#ffffff', '#fff1f6', '#f6eeff', '#fff8ef']; let i = 0;
  for (const rg of rings) for (let k = 0; k < rg.n; k++) { const a = (k / rg.n) * Math.PI * 2 + rand() * 0.04; const fz = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); const sc = rg.s0 + rand() * (rg.s1 - rg.s0); if (fz < (MY_HALL.steps ?? 0.3) + 0.2) { M.compose(P.set(0, -50, 0), Q.identity(), S.setScalar(0.001)); im.setMatrixAt(i, M); im.setColorAt(i, C.set('#ffffff')); i++; continue; } const r = rg.r + (rand() - 0.5) * 0.6; const x = Math.sin(a) * r, z = Math.cos(a) * r; Q.setFromEuler(E.set(0, rand() * 6, 0)); M.compose(P.set(x, groundHeight(x, z) + sc * rg.up, z), Q, S.set(sc, sc * 0.85, sc)); im.setMatrixAt(i, M); im.setColorAt(i, C.set(tints[Math.floor(rand() * 4)])); i++; }
  return im;
}
/**
 * The pancake STACK of My Hall as ONE smooth lathe-style mesh (about 4.5k tris): three fat golden tiers, each with a cream rim, glossy chocolate syrup flowing down in round drips (the drip length follows the angle smoothly, so the colour boundary is round, not spiky) and golden pancake below; creamy tops.
 * It is the procedural stand-in for the Tripo platform (venusT13); it follows the same tier profile as `hallLift` (without the steps: the stair wedge is left open for `stairsMesh`).
 */
function pancakeSkin(): THREE.Mesh {
  const h = MY_HALL; const layers = h.layers!; const SEG = 96; const ds: number[] = []; const nearEdge = (d: number) => layers.some(([r]) => d > r - 2.6 && d < r + 0.3); for (let d = h.R; d > 0.01; d -= nearEdge(d) ? 0.2 : 1.6) ds.push(d); ds.push(0); const ND = ds.length;
  const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
  const prof = (d: number) => { let y = 0, prev = 0; for (const [r, hh] of layers) { y += (hh - prev) * sm((r - d) / 2.4); prev = hh; } return y; };
  const cream = new THREE.Color('#fff4ea'), choc = new THREE.Color('#7a4429'), chocL = new THREE.Color('#9a5a36'), gold = new THREE.Color('#e9ab57'), goldL = new THREE.Color('#f3c77e'), c = new THREE.Color();
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let k = 0; k <= SEG; k++) {
    const a = (k / SEG) * Math.PI * 2; const sx = Math.sin(a), cz = Math.cos(a);
    for (let j = 0; j < ND; j++) {
      const d = ds[j]; const x = h.cx + sx * d, z = h.cz + cz * d; pos.push(x, prof(d) + 0.3, z);
      let done = false; c.copy(cream);
      for (let i = 0; i < layers.length; i++) { const r = layers[i][0]; if (d >= r - 2.4 && d <= r + 0.01) { const sT = (d - (r - 2.4)) / 2.4; const drip = 0.3 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(a * 9 + i * 2.3 + Math.sin(a * 3 + i) * 1.1), 1.6); if (sT < 0.13) c.copy(cream); else if (sT < drip) c.copy(choc).lerp(chocL, sm((sT - 0.13) / 0.4)); else c.copy(gold).lerp(goldL, sm(1 - sT)); const edge = 0.06; if (Math.abs(sT - drip) < edge && sT > 0.13) c.lerp(gold, 0.35); done = true; break; } }
      if (!done) c.copy(cream);
      col.push(c.r, c.g, c.b);
    }
  }
  const stairHalf = (h.steps ?? 0.3) - 0.03;
  for (let k = 0; k < SEG; k++) { const am = ((k + 0.5) / SEG) * Math.PI * 2; const fz = Math.abs(Math.atan2(Math.sin(am), Math.cos(am))); if (fz < stairHalf) continue; for (let j = 0; j < ND - 1; j++) { const i0 = k * ND + j, i1 = (k + 1) * ND + j; idx.push(i0, i1, i0 + 1, i1, i1 + 1, i0 + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'pancakeSkin'; return m;
}
/** the gingham picnic RUG (pink and white check, 12 by 7 cells, thin, rounded by a cream border) as vertex-coloured quads, baked with the stack (about 170 tris) */
function picnicRug(): THREE.Mesh {
  const cx = 2.4, cz = 5.0, W = 6.4, D = 3.8, NX = 12, NZ = 7; const pos: number[] = [], col: number[] = [], idx: number[] = []; let vi = 0; const pink = new THREE.Color('#f7b4cc'), white = new THREE.Color('#fff7fa'), band = new THREE.Color('#fbd0e0');
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x0 = cx - W / 2 + (W * i) / NX, x1 = cx - W / 2 + (W * (i + 1)) / NX, z0 = cz - D / 2 + (D * j) / NZ, z1 = cz - D / 2 + (D * (j + 1)) / NZ; const cc = (i + j) % 2 === 0 ? pink : ((i % 2) && (j % 2) ? band : white);
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) { pos.push(x, groundHeight(x, z) + 0.07, z); col.push(cc.r, cc.g, cc.b); } idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}
const CANDY = ['#f7a8b8', '#b9a6dd', '#9fd6c0', '#f6cf8a', '#8ec9e8', '#f4b9a0'];
function polesAndPennants(N = 18, R = 7.4, H = 2.7, inner = true): { poles: THREE.InstancedMesh; pennants: THREE.Mesh } {
  const keep = (i: number) => { const a = (i / N) * Math.PI * 2; return !(Math.abs(Math.sin(a) * R) < 3.6 && -Math.cos(a) * R > 0) && (!inner || (Math.hypot(Math.sin(a) * R - HOUSE.x, -Math.cos(a) * R - HOUSE.z) > 4.4 && Math.hypot(Math.sin(a) * R - BOOTH.x, -Math.cos(a) * R - BOOTH.z) > 3.9)); }; // on the edge of the top tier; clear of the steps (+z), the tower and the booth // the posts stand on the second pancake terrace; the broad steps (+z side) stay open
  const kept = Array.from({ length: N }, (_, i) => i).filter(keep); const poleGeo = (() => { const pts = [[0.001, 0], [0.3, 0], [0.32, 0.05], [0.27, 0.13], [0.22, 0.2], [0.24, 0.27], [0.2, 0.33]].map(([r, y]) => new THREE.Vector2(r, y)); for (let k = 1; k <= 8; k++) pts.push(new THREE.Vector2(0.17, 0.33 + ((H - 0.33) * k) / 8)); const lg = new THREE.LatheGeometry(pts, 8); lg.translate(0, -H / 2, 0); const pc = new Float32Array(lg.attributes.position.count * 3); const c1 = new THREE.Color('#f6aac2'), c2 = new THREE.Color('#fff3ee'), br = new THREE.Color('#d9a94f'), cc = new THREE.Color(); for (let i = 0; i < lg.attributes.position.count; i++) { const y = lg.attributes.position.getY(i) + H / 2; if (y < 0.36) cc.copy(br); else cc.copy(c1).lerp(c2, Math.min(1, Math.max(0, 0.5 + 0.9 * Math.sin(y * 7.5)))); pc.set([cc.r, cc.g, cc.b], i * 3); } lg.setAttribute('color', new THREE.BufferAttribute(pc, 3)); return lg; })(); /* brass-footed post, soft hand-painted candy stripe */ const poleMat = new THREE.MeshLambertMaterial({ vertexColors: true }); /* candy-striped posts */ const poles = new THREE.InstancedMesh(poleGeo, poleMat, kept.length); poles.name = 'poles'; const m = new THREE.Matrix4();
  const tops: THREE.Vector3[] = []; let pi = 0;
  for (const i of kept) { const a = (i / N) * Math.PI * 2; const x = Math.sin(a) * R, z = -Math.cos(a) * R; const y = groundHeight(x, z); m.makeTranslation(x, y + H / 2, z); poles.setMatrixAt(pi++, m); tops.push(new THREE.Vector3(x, y + H - 0.2, z)); }
  const ballGeo = new THREE.SphereGeometry(0.42, 8, 5); const balls = new THREE.InstancedMesh(ballGeo, new THREE.MeshLambertMaterial({ color: '#f59bb8' }), kept.length); balls.name = 'poleBalls'; kept.forEach((i, k) => { const a = (i / N) * Math.PI * 2; const x = Math.sin(a) * R, z = -Math.cos(a) * R; m.makeTranslation(x, groundHeight(x, z) + H + 0.1, z); balls.setMatrixAt(k, m); }); poles.userData.balls = balls;
  const pos: number[] = [], colr: number[] = []; const c = new THREE.Color();
  for (let i = 0; i < kept.length; i++) {
    if (kept[(i + 1) % kept.length] !== (kept[i] + 1) % N) continue; // no string across the open start path
    const a = tops[i], b = tops[(i + 1) % kept.length]; const K = 7;
    for (let k = 0; k < K; k++) {
      const t0 = (k + 0.15) / K, t1 = (k + 0.85) / K; const at = (t: number) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -Math.sin(Math.PI * t) * 0.45, 0));
      const p0 = at(t0), p1 = at(t1), mid = at((t0 + t1) / 2); mid.y -= 0.55;
      pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, mid.x, mid.y, mid.z); c.set(CANDY[(i * 3 + k) % CANDY.length]); for (let j = 0; j < 3; j++) colr.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.computeVertexNormals();
  const pennants = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); pennants.name = 'pennants'; poles.instanceMatrix.needsUpdate = true; return { poles, pennants };
}
/**
 * The oshi halls' NAME PLATES and PATHS (oshi arrival round): a little standing sign (cream board, brown rim, the genre word and a colour dot, on two brass-topped posts) at the entrance of each donut hall on the My Hall side,
 * and a soft cream path from the foot of My Hall to each hall's gate. 2 draws for the 8 signs, 1 draw for the 8 paths (about 400 triangles).
 */
function oshiSigns(): { board: THREE.Mesh; posts: THREE.Mesh; path: THREE.InstancedMesh } {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d')!; g.clearRect(0, 0, 512, 512);
  VENUS_GENRES.forEach((v, i) => { const x = (i % 2) * 256, y = Math.floor(i / 2) * 128; const rr = (px: number, py: number, w: number, h: number, r: number) => { g.beginPath(); g.moveTo(px + r, py); g.arcTo(px + w, py, px + w, py + h, r); g.arcTo(px + w, py + h, px, py + h, r); g.arcTo(px, py + h, px, py, r); g.arcTo(px, py, px + w, py, r); g.closePath(); };
    g.fillStyle = '#c99762'; rr(x + 4, y + 6, 248, 116, 26); g.fill(); g.fillStyle = '#fff4e2'; rr(x + 12, y + 14, 232, 100, 20); g.fill(); g.fillStyle = v.hex; g.beginPath(); g.arc(x + 42, y + 64, 15, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#6a4a46'; g.font = '700 38px "Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v.word, x + 150, y + 66, 170); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const stones: [number, number, number, number][] = []; const bp: number[] = [], bu: number[] = [], pp: number[] = [], pc: number[] = [], ph: number[] = [], pcol: number[] = [], pidx: number[] = []; const brass = new THREE.Color('#d9a94f'), wood = new THREE.Color('#c99762');
  const box = (cx: number, cy: number, cz: number, w: number, h: number, d: number, col: THREE.Color) => { const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy, y1 = cy + h, z0 = cz - d / 2, z1 = cz + d / 2; const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; const b = pp.length / 3; v.forEach((q) => { pp.push(q[0], q[1], q[2]); pc.push(col.r, col.g, col.b); }); [[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [3, 2, 6], [3, 6, 7], [1, 5, 6], [1, 6, 2], [0, 3, 7], [0, 7, 4]].forEach((t) => ph.push(b + t[0], b + t[1], b + t[2])); };
  OSHI_HALLS.forEach((h, i) => {
    const out = Math.hypot(h.cx, h.cz), ux = h.cx / out, uz = h.cz / out; const px = -uz, pz = ux; let sg = 1; { const sx = h.cx - ux * 18 + px * 2.2, sz = h.cz - uz * 18 + pz * 2.2; if (Math.hypot(sx - -15, sz - 27) < 10) sg = -1; /* the big hand-placed start swirl (-15, 27) would cover the plate: put it on the other side of the path */ } const bx = h.cx - ux * 18 + px * 2.2 * sg, bz = h.cz - uz * 18 + pz * 2.2 * sg; const y = groundHeight(bx, bz); const yaw = Math.atan2(-ux, -uz); const sx = Math.sin(yaw), cz2 = Math.cos(yaw);
    // board (1.9 units up, 3.0 wide, 1.5 high), facing My Hall; two posts behind it
    const bw = 2.2, bh = 1.15, by0 = y + 1.45; const rx = cz2, rz = -sx; // the board's right vector
    const ax = bx - rx * bw / 2, az = bz - rz * bw / 2, cx2 = bx + rx * bw / 2, cz3 = bz + rz * bw / 2; const u0 = (i % 2) * 0.5, u1 = u0 + 0.5, v1 = 1 - Math.floor(i / 2) * 0.25, v0 = v1 - 0.25;
    bp.push(ax, by0 + bh, az, cx2, by0 + bh, cz3, cx2, by0, cz3, ax, by0 + bh, az, cx2, by0, cz3, ax, by0, az); bu.push(u0, v1, u1, v1, u1, v0, u0, v1, u1, v0, u0, v0);
    for (const sd of [-1, 1]) { const qx = bx + rx * sd * 0.85 - sx * 0.12, qz = bz + rz * sd * 0.85 - cz2 * 0.12; box(qx, y, qz, 0.2, 1.45 + bh * 0.9, 0.2, wood); box(qx, y + 1.45 + bh * 0.9, qz, 0.3, 0.14, 0.3, brass); }
    // the path: cream-pink STEPPING BISCUITS (flat round cookies) from the foot of My Hall to the gate of this hall
    { const r0 = 16.4, r1 = out - 13.6, n = Math.max(2, Math.round((r1 - r0) / 3.1)); for (let k = 0; k <= n; k++) { const r = r0 + ((r1 - r0) * k) / n; const jx = (k % 2 ? 0.22 : -0.22); const qx = ux * r + px * jx, qz = uz * r + pz * jx; stones.push([qx, groundHeight(qx, qz) + 0.05, qz, k]); } }
  });
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2));
  const board = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide })); board.name = 'oshiSigns';
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(pc, 3)); pg.setIndex(ph); pg.computeVertexNormals(); const posts = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ vertexColors: true })); posts.name = 'oshiSignPosts';
  /* painted macaron stones: two plump shells with a cream band between (the tint of each stone is the shell colour) */
  const mk = (g: THREE.BufferGeometry, y: number, rgb: [number, number, number]): THREE.BufferGeometry => { const n = g.toNonIndexed(); n.translate(0, y, 0); const c = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) c.set(rgb, i); n.setAttribute('color', new THREE.BufferAttribute(c, 3)); return n; };
  const shellA = new THREE.SphereGeometry(0.95, 16, 2, 0, Math.PI * 2, 0, Math.PI / 2); shellA.scale(1, 0.3, 1); const shellB = shellA.clone(); shellB.rotateX(Math.PI);
  const parts = [mk(shellB, 0.3, [1, 1, 1]), mk(new THREE.CylinderGeometry(0.86, 0.86, 0.16, 16, 1, true), 0.3, [1.0, 0.97, 0.92]), mk(shellA, 0.3 + 0.16, [1, 1, 1])]; const sgPos: number[] = [], sgCol: number[] = [], sgN: number[] = []; for (const p of parts) { sgN.push(...(p.attributes.normal.array as Float32Array)); sgPos.push(...(p.attributes.position.array as Float32Array)); sgCol.push(...(p.attributes.color.array as Float32Array)); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sgPos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sgCol, 3)); sg.setAttribute('normal', new THREE.Float32BufferAttribute(sgN, 3)); /* the spheres' own round normals: recomputed ones made the stones faceted like gems */ sg.translate(0, -0.18, 0);
  const path = new THREE.InstancedMesh(sg, new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true, emissive: '#ffe8e0', emissiveIntensity: 0.3 }), stones.length); path.name = 'oshiPaths'; const sm = new THREE.Matrix4(), sc = new THREE.Color(); const tone = ['#ffd9c7', '#f9c2d6', '#c9eedb', '#d9cbf6']; stones.forEach(([x, y, z, k], i) => { sm.makeTranslation(x, y, z); path.setMatrixAt(i, sm); path.setColorAt(i, sc.set(tone[k % 4])); });
  return { board, posts, path };
}
/** a smooth, plump cream-pink CUSHION lying in each donut hole (the lying bed): it covers the angular white lumps of the donut model's inner cloud and gives the rider a soft round seat (8 domes, one draw, about 1.3k triangles) */
function holeCushions(): THREE.Mesh {
  const prof = [[0.001, 0.5], [1.8, 0.47], [3.3, 0.4], [4.4, 0.3], [5.0, 0.18], [5.5, -0.1], [5.7, -0.7]].map(([r, y]) => new THREE.Vector2(r, y)); const lg = new THREE.LatheGeometry(prof, 10); const pos = lg.attributes.position; const col = new Float32Array(pos.count * 3); const c = new THREE.Color(), a = new THREE.Color('#f6e2d6'), b = new THREE.Color('#ecbfcf');
  for (let i = 0; i < pos.count; i++) { const r = Math.hypot(pos.getX(i), pos.getZ(i)); c.copy(a).lerp(b, Math.min(1, Math.max(0, (r - 3.0) / 2.1))); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const parts: THREE.BufferGeometry[] = OSHI_HALLS.map((h) => { const g = lg.clone(); g.translate(h.cx, groundHeight(h.cx, h.cz) + 0.05, h.cz); return g; });
  const out = mergeGeometries(parts, false)!; parts.forEach((g) => g.dispose()); const m = new THREE.Mesh(out, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'holeCushions'; return m;
}
/** candy posts with bunting round the front of an oshi donut (the goal picture): 4 posts and 2 pennant strings in a local frame (+z = toward My Hall), moved to the hall nearest the camera each frame; about 1.2k triangles */
function hallDeco(): THREE.Group {
  const g = new THREE.Group(); g.name = 'hallDeco'; g.visible = false; const H = 3.0;
  const pts = [[0.001, 0], [0.3, 0], [0.32, 0.05], [0.27, 0.13], [0.22, 0.2], [0.24, 0.27], [0.2, 0.33]].map(([r, y]) => new THREE.Vector2(r, y)); for (let k = 1; k <= 6; k++) pts.push(new THREE.Vector2(0.17, 0.33 + ((H - 0.33) * k) / 6));
  const lg = new THREE.LatheGeometry(pts, 8); const pc = new Float32Array(lg.attributes.position.count * 3); const c1 = new THREE.Color('#f6aac2'), c2 = new THREE.Color('#fff3ee'), br = new THREE.Color('#d9a94f'), cc = new THREE.Color();
  for (let i = 0; i < lg.attributes.position.count; i++) { const y = lg.attributes.position.getY(i); if (y < 0.36) cc.copy(br); else cc.copy(c1).lerp(c2, Math.min(1, Math.max(0, 0.5 + 0.9 * Math.sin(y * 7.5)))); pc.set([cc.r, cc.g, cc.b], i * 3); } lg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const at: [number, number][] = [[-9.5, 17.5], [9.5, 17.5], [-16.5, 8], [16.5, 8]]; const poles = new THREE.InstancedMesh(lg, new THREE.MeshLambertMaterial({ vertexColors: true }), 4); const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 8, 6), new THREE.MeshLambertMaterial({ color: '#f59bb8' }), 4); const M = new THREE.Matrix4();
  at.forEach(([x, z], i) => { M.makeTranslation(x, 0, z); poles.setMatrixAt(i, M); M.makeTranslation(x, H + 0.1, z); balls.setMatrixAt(i, M); }); poles.frustumCulled = false; balls.frustumCulled = false; g.add(poles, balls);
  const pos: number[] = [], col: number[] = []; const colr = new THREE.Color(); const CAND = ['#f7b4cc', '#bfeadf', '#fff0c8', '#d9c8f5', '#f8c9a8'];
  for (const [a, b] of [[0, 2], [1, 3]] as const) { const p0 = new THREE.Vector3(at[a][0], H - 0.2, at[a][1]), p1 = new THREE.Vector3(at[b][0], H - 0.2, at[b][1]); const K = 9; for (let k = 0; k < K; k++) { const t0 = (k + 0.15) / K, t1 = (k + 0.85) / K; const f = (t: number) => new THREE.Vector3().lerpVectors(p0, p1, t).add(new THREE.Vector3(0, -Math.sin(Math.PI * t) * 0.6, 0)); const q0 = f(t0), q1 = f(t1), qm = f((t0 + t1) / 2); qm.y -= 0.55; pos.push(q0.x, q0.y, q0.z, q1.x, q1.y, q1.z, qm.x, qm.y, qm.z); colr.set(CAND[k % 5]); for (let j = 0; j < 3; j++) col.push(colr.r, colr.g, colr.b); } }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); { const bm = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); bm.frustumCulled = false; g.add(bm); }
  return g;
}
/** the favourite halls' words on small cloth flags in ONE mesh (an 8-cell atlas) */
function wordFlags(): { mesh: THREE.Mesh; tex: THREE.CanvasTexture } {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#fff3e0'; g.fillRect(0, 0, 512, 512);
  VENUS_GENRES.forEach((v, i) => { const x = (i % 2) * 256, y = Math.floor(i / 2) * 128; g.fillStyle = v.hex; g.fillRect(x + 6, y + 10, 244, 108); g.fillStyle = '#fffaf0'; g.font = '700 46px "Hiragino Maru Gothic ProN","Yu Gothic","IPAGothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(v.word, x + 128, y + 66, 224); });
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const pos: number[] = [], uv: number[] = [];
  OSHI_HALLS.forEach((h, i) => {
    const y0 = groundHeight(h.cx, h.cz) + 3.0 + 0.4, w = 2.3, hh = 1.15, x = h.cx + 1.4, z = h.cz - 0.1; const u0 = (i % 2) * 0.5, v1 = 1 - Math.floor(i / 2) * 0.25, u1 = u0 + 0.5, v0 = v1 - 0.25;
    pos.push(x, y0, z, x + w, y0, z, x + w, y0 - hh, z, x, y0, z, x + w, y0 - hh, z, x, y0 - hh, z); uv.push(u0, v1, u1, v1, u1, v0, u0, v1, u1, v0, u0, v0);
  });
  const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const mesh = new THREE.Mesh(gm, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })); mesh.name = 'hallWords'; return { mesh, tex };
}

export function createWorld(o: { stage?: number; tier?: QualityTier } = {}): VenusWorld {
  const tier = o.tier ?? venusTier(); const S = venusSettings(tier); const scene = new THREE.Scene(); const fog = new THREE.Fog('#f1def3', 48, 170); scene.fog = fog;
  const rand = mul(20261230);
  const skyD = skyDome(); const sky = skyD.mesh; scene.add(sky);
  const hemi = new THREE.HemisphereLight('#fff6ee', '#e3cdee', 0.95); scene.add(hemi); scene.add(new THREE.AmbientLight('#fff1e8', 0.85)); const sun = new THREE.DirectionalLight('#ffe9d2', 1.5); sun.position.set(-70, 22, 40); scene.add(sun);
  const outer = new THREE.Mesh(new THREE.RingGeometry(70, 520, 72, 16).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#efe4fb' })); outer.position.y = -0.06; outer.name = 'outer'; /* the outer ring is gone: the bent ground sinks into the painted cloud sea of the sky */ outer.visible = false;
  const groundD = groundMesh(S.groundStep, OSHI_RING_R + 26); scene.add(groundD.mesh); if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('art') !== '0') { groundD.load(); skyD.load(); } // ?art=0 = the procedural look only
  const pf = puffs(tier === 'low' ? 16 : 22, rand, true); if (tier === 'low') scene.add(pf); /* the flat violet skyline lumps are replaced by the painted cloud banks (mid / high) */ /* the far skyline puffs only; the near ones are the clusters below */
  const hz = horizonClouds(rand); scene.add(hz.mesh); /* the 3 rings of painted cloud banks (soft-edged cards) */
  let nearHall: Hall | null = null; const deco = hallDeco();
 let fallbackStack: THREE.Mesh | null = null; let hallSw: THREE.InstancedMesh | null = null; let orbMesh: THREE.InstancedMesh | null = null; let orbRings: THREE.InstancedMesh | null = null; let hallBed: { rug: THREE.Mesh; puffs: THREE.InstancedMesh } | null = null;
  void hallGarden; void picnicRug; /* the props below are the Tripo pieces (rug + cushions, speakers, cake stand) */ if (MY_HALL.layers) { fallbackStack = bakeStatic([pancakeSkin(), stairsMesh(), cloudWall(rand)], 'pancakeStack'); scene.add(fallbackStack); } /* only when My Hall is the stacked-disc stand-in; the Tripo platform needs none */ if (tier === 'high') scene.add(stars(rand)); scene.add(contactShadows()); const props = propSprites(rand, tier === 'low' ? 0 : tier === 'mid' ? 44 : 60); if (props) scene.add(props.mesh); const spark = tier === 'low' ? null : sparkles(rand); if (spark) scene.add(spark.mesh); void whippedCream; /* the faceted cream peaks and beans are replaced by the swirl GLB (placed after the models load) */
  const pfield = puffField(PUFF_FIELD[tier], rand); if (pfield) scene.add(pfield.mesh);
  const pp = polesAndPennants(); const p2 = polesAndPennants(8, 11.6, 2.4, false); scene.add(bakeStatic([pp.poles, pp.poles.userData.balls as THREE.InstancedMesh, pp.pennants, p2.poles, p2.poles.userData.balls as THREE.InstancedMesh, p2.pennants], 'postsAndGarlands'));
  const useGlb = glbOn();
  const smalls = buildSmallBooths(OSHI_HALLS.map((h) => ({ x: h.cx, y: groundHeight(h.cx, h.cz), z: h.cz, hex: VENUS_GENRES.find((g) => g.id === h.genre)!.hex, face: 0 }))); if (tier === 'low') scene.add(smalls.mesh); /* the pink radio boxes only on the low tier; the sweets buildings replace them elsewhere */
  { const os = oshiSigns(); scene.add(deco);  scene.add(os.board, os.posts, os.path); void holeCushions; }
  const flags = wordFlags(); /* the floating word flag is gone (it read as a leftover blue sign); the halls carry their words on the buildings */
  let glbHouse: VenusGlb | null = null, glbBooth: VenusGlb | null = null; let sweets: Sweets | null = null;
  const glbShell = <T extends House | Booth>(g: VenusGlb, x: number, z: number, st: number, k = 1): T => { const grp = new THREE.Group(); grp.scale.setScalar(k); const mesh = new THREE.Mesh(g.geometry, glbMaterial(g.map)); mesh.name = 'glb'; grp.add(mesh); grp.position.set(x, groundHeight(x, z), z); return { group: grp, stage: st, tris: g.tris, draws: 1, dispose() { (mesh.material as THREE.Material).dispose(); } } as T; };
  const w: VenusWorld = {
    scene, fog, sky, horizon: hz.mesh, setOshi(h) { nearHall = h; },
    booth: null, house: null, stage: -1, tier,
    setStage(n) {
      const st = Math.max(0, Math.min(8, Math.round(n))); if (st === w.stage) return; w.stage = st;
      if (w.booth) { scene.remove(w.booth.group); w.booth.dispose(); }
      if (w.house) { scene.remove(w.house.group); w.house.dispose(); }
      if (useGlb && glbHouse && st >= GLB_FROM.house) { w.house = glbShell<House>(glbHouse, HOUSE.x, HOUSE.z, st, 0.4 + 0.6 * (st - GLB_FROM.house) / (8 - GLB_FROM.house)); } else { w.house = buildHouse(st); w.house.group.position.set(HOUSE.x, groundHeight(HOUSE.x, HOUSE.z), HOUSE.z); }
      scene.add(w.house.group);
      if (useGlb && glbBooth && st >= GLB_FROM.booth) { w.booth = glbShell<Booth>(glbBooth, BOOTH.x, BOOTH.z, st, 0.55 + 0.45 * (st - GLB_FROM.booth) / (8 - GLB_FROM.booth)); } else { w.booth = buildBooth(st); w.booth.group.position.set(MY_HALL.cx, groundHeight(MY_HALL.cx, MY_HALL.cz), MY_HALL.cz); }
      scene.add(w.booth.group); bendScene(w.house.group); bendScene(w.booth.group);
    },
    update(_t, camera) { spark?.update(_t, camera); props?.update(camera); sky.position.copy(camera.position); pfield?.update(camera); sweets?.update(camera, nearHall); hz.update(camera);
      { const isOshi = !!nearHall; if (orbMesh && orbRings) { orbMesh.visible = orbRings.visible = !isOshi; camera.getWorldDirection(LOOKD); for (const c of orbMesh.children) c.visible = LOOKD.y < 0.1; /* looking up from the rug the strings would run together in the sky */ } /* My Hall's pearl orbs stay at My Hall; every oshi hall has its own 3 in its local frame (hallDeco) */
        deco.visible = isOshi; if (nearHall) { const out = Math.hypot(nearHall.cx, nearHall.cz); deco.position.set(nearHall.cx, groundHeight(nearHall.cx, nearHall.cz) - OSHI_BOWL.lift, nearHall.cz); deco.rotation.y = Math.atan2(-nearHall.cx / out, -nearHall.cz / out); } }
      if (hallBed) { const bh = nearHall ?? OSHI_HALLS[0]; const on = !!nearHall; hallBed.rug.visible = on; hallBed.puffs.count = on ? 10 : 0;
        if (on) { const gy = groundHeight(bh.cx, bh.cz); const out = Math.hypot(bh.cx, bh.cz); hallBed.rug.position.set(bh.cx, gy + 0.32, bh.cz); hallBed.rug.rotation.y = Math.atan2(-bh.cx, -bh.cz); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(); const yawF = Math.atan2(-bh.cx, -bh.cz); Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawF); const L = new THREE.Vector3();
          /* painted cloud cards round the foot and sides (the cards of the start view), in the hall's frame: +z = toward My Hall */
          const CARDS: [number, number, number][] = [[-12, -2, 9], [12, -3, 9], [-15, 7, 8], [15, 6, 8], [-9, 12, 6.5], [9, 12, 6.5], [-19, -9, 9], [19, -10, 9], [-5, -12, 7], [5, -13, 7], [-11.5, -33, 12], [12, -34, 12], [-21, -24, 12], [21, -25, 12]]; /* the last four stand on the far edge, so the ground does not end in a straight line */ CARDS.forEach(([lx, lz, w], i) => { L.set(lx, 0, lz).applyQuaternion(Q); const x = bh.cx + L.x, z = bh.cz + L.z; M.compose(P.set(x, gy - OSHI_BOWL.lift - 0.9 + w * 0.2, z), Q, S.set(w, w / 2.25, 1)); hallBed!.puffs.setMatrixAt(i, M); }); hallBed.puffs.count = CARDS.length; hallBed.puffs.instanceMatrix.needsUpdate = true;
          void out; } }
      if (hallSw) { /* two big swirls at each side of the hall the camera is nearest to (the others are far) */ const bh = nearHall ?? OSHI_HALLS[0]; const out = Math.hypot(bh.cx, bh.cz), ux = bh.cx / out, uz = bh.cz / out, px = -uz, pz = ux; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(); const sp: [number, number, number, number][] = [[-1, 11, 19, 2.7], [1, 12, 15, 2.4], [-1, 6.6, -17, 1.6], [1, 6.8, -18, 1.5]]; sp.forEach(([sd, side, fwd, k], i) => { const x = bh.cx + px * sd * side + ux * fwd, z = bh.cz + pz * sd * side + uz * fwd; Q.setFromEuler(E.set(0, i * 1.9, 0)); M.compose(P.set(x, groundHeight(x, z) - 0.05, z), Q, S.setScalar(k)); hallSw!.setMatrixAt(i, M); }); hallSw.count = nearHall ? 3 : 0; hallSw.instanceMatrix.needsUpdate = true; } },
    tris() { let n = 0; scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3 * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); } }); return Math.round(n); },
    dispose() {
      w.booth?.dispose(); w.house?.dispose(); smalls.dispose(); flags.tex.dispose();
      scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const mt = m.material; if (Array.isArray(mt)) mt.forEach((q) => q.dispose()); else mt.dispose(); } });
    },
  };
  bendScene(scene); // the static world (the booth / house are bent again on every stage change)
  w.setStage(o.stage ?? 8);
  if (useGlb) {
    { /* caramel heart of the pancakes: closes the slits between the model's tiers, where the sky shone through */ const a = new THREE.CylinderGeometry(10.4, 10.6, 2.1, 28, 1, true).translate(0, 1.0, 0), b = new THREE.CylinderGeometry(7.7, 7.9, 2.4, 28, 1, true).translate(0, 3.2, 0), m = new THREE.Mesh(mergeGeometries([a, b])!, new THREE.MeshBasicMaterial({ color: '#dba467' })); m.name = 'pancakeHeart'; m.position.set(MY_HALL.cx, 0, MY_HALL.cz); scene.add(m); bendScene(m); }
    loadVenusGlb('platform').then((g) => { const m = new THREE.Mesh(g.geometry, glbMaterial(g.map)); m.name = 'platformGlb'; m.scale.set(PLATFORM_SCALE.xz, PLATFORM_SCALE.y, PLATFORM_SCALE.xz); m.position.set(MY_HALL.cx, 0, MY_HALL.cz); scene.add(m); bendScene(m); if (fallbackStack) { scene.remove(fallbackStack); fallbackStack.geometry.dispose(); fallbackStack = null; } }).catch(() => undefined);
    if (tier !== 'low') loadVenusGlb('swirl').then((g) => { // the swirl GLB simplified to about 730 tris (meshopt), 24 instances (14 on mid) with pearls: the whipped-cream swirls of the goal
      const n = 6; const im = new THREE.InstancedMesh(g.geometry, clearLane(glbMaterial(g.map)), n); im.name = 'swirls'; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler(); const rnd = mul(777); const at: [number, number, number][] = [[-15, 27, 1.7], [15, 32, 1.5], [-22, 11, 1.9], [23, 6, 1.9], [27, -13, 1.8], [-27, -9, 1.8]]; /* composed by hand: big swirls with pearls at the left and right of the lower start view (goal picture), the rest are scattered */
      for (let t = 0; at.length < n && t < 400; t++) { const a = rnd() * Math.PI * 2, r = 17 + rnd() * 40; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.abs(x) < 7 && z > 8) continue; if (OSHI_HALLS.some((h) => Math.hypot(x - h.cx, z - h.cz) < h.R + 4)) continue; if (at.some(([ax, az]) => Math.hypot(ax - x, az - z) < 6)) continue; at.push([x, z, 1.1 + rnd() * 1.1]); }
      hallSw = new THREE.InstancedMesh(g.geometry, clearLane(glbMaterial(g.map)), 4); hallSw.name = 'hallSwirls'; hallSw.frustumCulled = false; hallSw.count = 0; scene.add(hallSw); bendScene(hallSw);
      for (let i = 0; i < at.length; i++) { const [x, z, k] = at[i]; Q.setFromEuler(E.set(0, rnd() * 6.3, 0)); M.compose(P.set(x, groundHeight(x, z) - 0.05, z), Q, S.setScalar(k)); im.setMatrixAt(i, M); } im.count = at.length; scene.add(im); bendScene(im);
      const pr = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), at.length * 2); const cols = ['#f9b8d0', '#bfeadf', '#d9c8f5', '#fff0c8']; const C = new THREE.Color(); for (let i = 0; i < at.length; i++) for (let q = 0; q < 2; q++) { const [x, z, k] = at[i]; const a = rnd() * 6.3; const px = x + Math.sin(a) * k * 1.5, pz = z + Math.cos(a) * k * 1.5; M.compose(P.set(px, groundHeight(px, pz) + 0.25, pz), Q.identity(), S.setScalar(0.7 + rnd() * 0.6)); pr.setMatrixAt(i * 2 + q, M); pr.setColorAt(i * 2 + q, C.set(cols[(i + q) % 4])); } scene.add(pr); bendScene(pr); }).catch(() => undefined);
    { /* pearl orbs with brass rings drifting in the sky (goal picture) */
      const tm = new THREE.Matrix4(), tq = new THREE.Quaternion(), tp = new THREE.Vector3(), ts = new THREE.Vector3();
      const oc = document.createElement('canvas'); oc.width = oc.height = 64; const og = oc.getContext('2d')!; const gr = og.createRadialGradient(22, 20, 4, 32, 32, 32); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#fde9f3'); gr.addColorStop(0.7, '#dcd2f6'); gr.addColorStop(1, '#bfe6ee'); og.fillStyle = gr; og.fillRect(0, 0, 64, 64); const ot = new THREE.CanvasTexture(oc); ot.colorSpace = THREE.SRGBColorSpace;
      const orbAt: [number, number, number, number][] = [[-1.2, 14.2, -9, 0.95], [1.6, 12.4, -16, 0.7], [-12.5, 17, -10, 1.3], [12.5, 19, -8, 1.4], [-6.4, 10.6, -18, 0.8]] /* the start camera looks steeply down, so the sky pearls hang at platform height beside and behind it */;
      const om = orbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), new THREE.MeshBasicMaterial({ map: ot }), orbAt.length); om.name = 'pearlOrbs'; const rm = orbRings = new THREE.InstancedMesh(new THREE.TorusGeometry(1.45, 0.07, 4, 18), new THREE.MeshLambertMaterial({ color: '#d9a94f' }), orbAt.length); rm.name = 'orbRings'; const te = new THREE.Euler();
      orbAt.forEach(([x, y, z, k], i) => { tm.compose(tp.set(x, y, z), tq.identity(), ts.setScalar(k)); om.setMatrixAt(i, tm); tq.setFromEuler(te.set(1.1 + i * 0.25, i * 0.7, 0.3)); tm.compose(tp, tq, ts); rm.setMatrixAt(i, tm); });       { const ho = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ map: ot }), 3), hr = new THREE.InstancedMesh(new THREE.TorusGeometry(1.45, 0.07, 4, 16), new THREE.MeshLambertMaterial({ color: '#d9a94f' }), 3); const lo: [number, number, number, number][] = [[-11, 15.5, -4, 1.5], [11.5, 19, -9, 1.7], [-3.5, 25, -18, 2.1]]; const te2 = new THREE.Euler();
        lo.forEach(([x, y, z, k], i) => { tm.compose(tp.set(x, y, z), tq.identity(), ts.setScalar(k)); ho.setMatrixAt(i, tm); tq.setFromEuler(te2.set(1.1 + i * 0.3, i * 0.8, 0.3)); tm.compose(tp, tq, ts); hr.setMatrixAt(i, tm); }); ho.frustumCulled = false; hr.frustumCulled = false; deco.add(ho, hr); }
      { /* the thin brass strings they hang on (goal picture) */ const sg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 70, 4, 1, true).translate(0, 35, 0), new THREE.MeshBasicMaterial({ color: '#d9b06a' }), orbAt.length); sg.name = 'orbStrings'; orbAt.forEach(([x, y, z, k], i) => { sg.setMatrixAt(i, tm.makeTranslation(x, y + k, z)); }); om.add(sg); }
      scene.add(om, rm);
    }
    if (tier !== 'low') loadVenusGlb('swirlHi').then((g) => { // the two NEAR swirls of the start view use the full model with round pearls
      const near: [number, number, number, number][] = [[-5.2, 19.6, 1.35, 0.6], [5.3, 19.0, 1.3, 2.4]]; /* beside the way */ const im = new THREE.InstancedMesh(g.geometry, clearLane(glbMaterial(g.map)), near.length); im.name = 'swirlsNear'; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
      near.forEach(([x, z, k, yaw], i) => { Q.setFromEuler(E.set(0, yaw, 0)); M.compose(P.set(x, groundHeight(x, z) - 0.05, z), Q, S.setScalar(k)); im.setMatrixAt(i, M); }); scene.add(im); bendScene(im);
      const pr = new THREE.InstancedMesh(new THREE.SphereGeometry(0.36, 14, 9), new THREE.MeshLambertMaterial({ color: 0xffffff }), near.length * 2); const cols = ['#f9b8d0', '#bfeadf', '#d9c8f5', '#fff0c8']; const C = new THREE.Color();
      near.forEach(([x, z, k], i) => { for (let q = 0; q < 2; q++) { const a = (q ? 2.4 : -0.7) + i; const px = x + Math.sin(a) * k * 1.55, pz = z + Math.cos(a) * k * 1.55; M.compose(P.set(px, groundHeight(px, pz) + 0.3, pz), Q.identity(), S.setScalar(0.95)); pr.setMatrixAt(i * 2 + q, M); pr.setColorAt(i * 2 + q, C.set(cols[(i + q * 2) % 4])); } }); scene.add(pr); bendScene(pr); }).catch(() => undefined);
    { /* soft painted cloud cards that close the small gaps between the lower steps and the platform's cloud rim (static, facing the start camera) */
      const cg = new THREE.PlaneGeometry(1, 1); const spots: [number, number, number, number, number?][] = [[-4.3, 12.4, 6.5, 1], [4.4, 12.2, 6.5, 2], [-5.6, 10.6, 5.5, 3], [5.7, 10.4, 5.5, 4], [-7.4, -6.4, 5.5, 2], [-3.2, -7.4, 5, 5], [0.9, -7.8, 4.6, 0], [-4.4, 27.2, 3.8, 4, 0.1], [4.5, 27.9, 3.6, 1, 0.1], [-5.5, 22.2, 4.2, 0, 0], [5.6, 22.6, 4.0, 3, 0], [-4.0, 15.3, 3.6, 5, -0.1], [4.1, 15.2, 3.6, 0, -0.1], [-2.0, 16.1, 2.2, 1, -0.1], [2.3, 16.2, 2.4, 4, -0.1], [-4.2, 18.0, 3.0, 2, -0.1], [4.5, 20.4, 2.8, 5, -0.1], [-3.9, 24.9, 2.4, 3, 0], [3.6, 25.5, 2.2, 2, 0]]; const cells = new Float32Array(spots.length * 2); cg.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells, 2)); const cm = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.01, depthWrite: false, side: THREE.DoubleSide, fog: false });
      cm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.5, 0.3333333) + aCell;\n#endif'); };
      clearLane(cm); const ci = new THREE.InstancedMesh(cg, cm, spots.length); ci.name = 'stairClouds'; ci.frustumCulled = false; ci.visible = false; loadArt('/venus/clouds.webp', THREE.ClampToEdgeWrapping, (t) => { cm.map = t; cm.needsUpdate = true; ci.visible = true; });
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
      spots.forEach(([x, z, w, c, dy = 0], i) => { M.compose(P.set(x, groundHeight(x, z) + w * 0.18 + dy, z), Q.identity(), S.set(w, w / 2.25, 1)); ci.setMatrixAt(i, M); cells[i * 2] = (c % 2) / 2; cells[i * 2 + 1] = 1 - (Math.floor(c / 2) + 1) / 3; }); scene.add(ci); }
    if (tier !== 'low') loadVenusGlb('rug').then((g) => { // the lying bed of the hall the camera is nearest to: the painted rug with its cushions, ringed by plump cloud puffs that hide the donut's inner edge
      const rug = new THREE.Mesh(g.geometry, glbMaterial(g.map)); rug.name = 'hallRug'; rug.scale.setScalar(1.55); rug.visible = false; scene.add(rug); bendScene(rug);
      const cg2 = new THREE.PlaneGeometry(1, 1); const cells2 = new Float32Array(16 * 2); cg2.setAttribute('aCell', new THREE.InstancedBufferAttribute(cells2, 2)); const cm2 = new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.01, depthWrite: false, side: THREE.DoubleSide, fog: false });
      cm2.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCell;').replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv = vMapUv * vec2(0.5, 0.3333333) + aCell;\n#endif'); };
      const puffs = new THREE.InstancedMesh(cg2, cm2, 16); puffs.name = 'hallCards'; puffs.frustumCulled = false; puffs.count = 0; loadArt('/venus/clouds.webp', THREE.ClampToEdgeWrapping, (t) => { cm2.map = t; cm2.needsUpdate = true; });
      [0, 1, 2, 3, 4, 5, 1, 4, 5, 2, 3, 0, 4, 1, 2, 5].forEach((c, i) => { cells2[i * 2] = (c % 2) / 2; cells2[i * 2 + 1] = 1 - (Math.floor(c / 2) + 1) / 3; }); scene.add(puffs);
      hallBed = { rug, puffs }; }).catch(() => undefined);    const place = (kind: 'speaker' | 'speakerMint' | 'rug' | 'cakestand' | 'swirl', x: number, z: number, yaw: number, k: number): void => { loadVenusGlb(kind).then((g) => { const m = new THREE.Mesh(g.geometry, glbMaterial(g.map)); m.name = kind + 'Glb'; m.scale.setScalar(k); m.rotation.y = yaw; m.position.set(x, groundHeight(x, z), z); scene.add(m); bendScene(m); }).catch(() => undefined); };
    { const SEG = 64, ring: number[] = [], col: number[] = [], idx: number[] = []; const top = MY_HALL.lift + 0.05; const c0 = new THREE.Color('#fff4ea'), c1 = new THREE.Color('#f8dcea'), c = new THREE.Color(); ring.push(0, top, 0); col.push(c0.r, c0.g, c0.b); for (let k = 0; k <= SEG; k++) { const a = (k / SEG) * Math.PI * 2; for (const [rr, t] of [[0.55, 0.0], [1.0, 1.0]] as const) { const R = (6.3 + 0.45 * Math.sin(a * 7 + 1) + 0.25 * Math.sin(a * 13)) * rr; ring.push(MY_HALL.cx + Math.sin(a) * R, top, MY_HALL.cz + Math.cos(a) * R); c.copy(c0).lerp(c1, t * 0.7); col.push(c.r, c.g, c.b); } } for (let k = 0; k < SEG; k++) { const a = 1 + k * 2, b = 1 + (k + 1) * 2; idx.push(0, a, b, a, a + 1, b + 1, a, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.name = 'topCloud'; scene.add(m); bendScene(m); } /* cream-pink cloud cover over the brown top */
    place('rug', 0, 4.9, 0, 1.7); place('speaker', -6.3, 3.9, 0.55, 1.05); place('speakerMint', 6.3, 3.5, -0.55, 1.05); place('cakestand', -0.4, -3.4, 0.2, 0.85);
    loadVenusGlb('cone').then((g) => { glbHouse = g; const st = w.stage; w.stage = -1; w.setStage(st); }).catch(() => undefined);
    loadVenusGlb('donutbooth').then((g) => { glbBooth = g; const st = w.stage; w.stage = -1; w.setStage(st); }).catch(() => undefined);
    if (tier !== 'low') buildSweets(NEAR_HALLS[tier]).then((sw) => { /* low tier keeps the cheap radio-shaped halls */
      scene.remove(smalls.mesh); smalls.dispose(); flags.mesh.position.set(-2.55, 7.6, 0); sweets = sw; scene.add(sw.group); bendScene(sw.group);
    }).catch(() => undefined);
  }
  return w;
}
