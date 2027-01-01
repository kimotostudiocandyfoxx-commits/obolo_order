import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ALL_HALLS, HOUSE, MY_HALL, OSHI_HALLS, OSHI_RING_R, VENUS_GENRES } from '@/lib/venus/config';
import { bowlDepthAt, groundHeight, lumpAt } from '@/lib/venus/bowl';
import { buildBooth, buildSmallBooths, type Booth } from './booth';
import { buildHouse, type House } from './house';
import type { QualityTier } from '@/lib/perf/qualityTier';
import { venusSettings, venusTier } from '@/lib/venus/tier';
import { donutHalls, glbMaterial, loadVenusGlb, type VenusGlb } from './glb';

/** the chosen GLB models replace the procedural shells from this stage up (below it the procedural bud / cap / door kit grows); ?glb=0 = procedural only */
export const GLB_FROM = { house: 4, booth: 5 } as const;
const glbOn = (): boolean => typeof window === 'undefined' || new URLSearchParams(window.location.search).get('glb') !== '0';

/**
 * The world of Venus, procedural and matte (¥0): warm sunset cloud terraces with the 8+1 bowls cut in, a low cloud skyline, a ring of antenna poles with pennant strings, the booths.
 * Ground = ONE displaced grid (step from the quality tier) coloured by height / depth; no textures. Sky = a vertex-coloured dome that follows the camera. No glow, no post-process.
 * Draws: ground 1, outer plane 1, sky 1, puffs 1, poles 1, pennants 1, small booths 1, hall pennant words 1, My Hall booth 1-2.
 */
const mul = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const C = { cream: new THREE.Color('#fbeedb'), apricot: new THREE.Color('#f7cfa6'), peach: new THREE.Color('#f6c6b2'), rose: new THREE.Color('#f3b0a6'), shade: new THREE.Color('#efc6b4'), cotton: new THREE.Color('#fde2e6') };
export type VenusWorld = {
  scene: THREE.Scene; fog: THREE.Fog; sky: THREE.Mesh; booth: Booth | null; house: House | null; stage: number; tier: QualityTier;
  setStage(n: number): void; update(t: number, camera: THREE.Camera): void; tris(): number; dispose(): void;
};

/** the painted art (public/venus/*.webp, made from venusG1 / venusG2 / venusS1 by the free tiling script): loaded async, the procedural look stays until they arrive or if they fail */
const ART = { ground: '/venus/ground.webp', bowl: '/venus/bowl.webp', sky: '/venus/sky.webp' } as const;
const white = (): THREE.DataTexture => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
function meanLinear(img: CanvasImageSource & { width: number; height: number }): THREE.Vector3 {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; const m = [0, 0, 0];
  for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) m[k] += Math.pow(d[i * 4 + k] / 255, 2.2) / 256;
  return new THREE.Vector3(Math.max(0.05, m[0]), Math.max(0.05, m[1]), Math.max(0.05, m[2]));
}
function loadArt(url: string, wrap: THREE.Wrapping, done: (t: THREE.Texture) => void): void {
  new THREE.TextureLoader().load(url, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = wrap; t.anisotropy = 4; done(t); }, undefined, () => undefined);
}

function skyDome(): { mesh: THREE.Mesh; load(): void } {
  const g = new THREE.SphereGeometry(900, 24, 14); const pos = g.attributes.position, n = pos.count; const a = new Float32Array(n * 3);
  const top = new THREE.Color('#c9b3e6'), mid = new THREE.Color('#f6c4b0'), hor = new THREE.Color('#fbdcb8'); const c = new THREE.Color();
  for (let i = 0; i < n; i++) { const y = pos.getY(i) / 900; if (y > 0.25) c.copy(mid).lerp(top, Math.min(1, (y - 0.25) / 0.7)); else c.copy(hor).lerp(mid, Math.max(0, y) / 0.25); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }); const mesh = new THREE.Mesh(g, m); mesh.name = 'sky'; mesh.renderOrder = -1; mesh.frustumCulled = false;
  // the painted sky panel (venusS1: lilac at the top, apricot at the bottom): u = around the horizon (mirrored, no seam), v = the elevation (horizon at the bottom of the painting, zenith at the top)
  const uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const y = pos.getY(i); uv[i * 2] = g.attributes.uv.getX(i) * 6; /* the sphere's own u runs 0..1 round with a duplicated seam column; x6 is an even count of mirrored tiles so the seam closes (atan2 per vertex tore a streaked column at the azimuth north) */ uv[i * 2 + 1] = Math.max(0, Math.asin(Math.max(-1, Math.min(1, y / 900))) / (Math.PI / 2)) * 0.96 + 0.02; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // the painted panel pinches into vertical streaks at the zenith (all the azimuths meet there): fade to the painted zenith tone above 0.72 of the elevation
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSkyY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkyY = normalize(position).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSkyY;').replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.34, 0.44), smoothstep(0.72, 0.93, vSkyY));\n#endif');
  };
  return { mesh, load() { loadArt(ART.sky, THREE.MirroredRepeatWrapping, (t) => { m.vertexColors = false; m.map = t; m.needsUpdate = true; }); } };
}
function groundMesh(step: number, half: number): { mesh: THREE.Mesh; load(): void } {
  const n = Math.round((half * 2) / step); const g = new THREE.PlaneGeometry(half * 2, half * 2, n, n); g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position; const col = new Float32Array(pos.count * 3); const bowlA = new Float32Array(pos.count); const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = groundHeight(x, z); pos.setY(i, y);
    let depth = 0, inside = 0; for (const h of ALL_HALLS) { const d = bowlDepthAt(h, Math.hypot(x - h.cx, z - h.cz)); if (d > depth) { depth = d; inside = d / h.depth; } }
    c.copy(C.cream).lerp(C.apricot, Math.max(0, Math.min(1, (0.3 - y) * 0.5)) * 0.35); if (inside > 0) c.lerp(C.peach, inside * 0.55).lerp(C.rose, Math.max(0, inside - 0.8) * 0.8);
    const e = 0.4, sx = (groundHeight(x + e, z) - groundHeight(x - e, z)) / (2 * e), sz = (groundHeight(x, z + e) - groundHeight(x, z - e)) / (2 * e); c.lerp(C.shade, Math.min(0.4, Math.hypot(sx, sz) * 1.1)); // the bowl's wall reads as a softly shaded band
    c.lerp(C.cotton, Math.min(1, lumpAt(x, z) * 1.6) * 0.7 * (1 - inside)); // the lump tops read cotton-candy cream-pink, the valleys stay rosy
    const fleck = Math.sin(x * 1.7) * Math.sin(z * 1.3) * 0.015; c.offsetHSL(0, 0, fleck);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; bowlA[i] = Math.max(0, Math.min(1, inside * 4));
  }
  g.setAttribute('aBowl', new THREE.BufferAttribute(bowlA, 1));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  // the painted tiles ride on the vertex colours as DETAIL (tile / its mean colour, so the overall tone stays the procedural one): the cloud ground tile outside, the bowl tile inside the bowls (blend = aBowl)
  const U = { uG1: { value: white() as THREE.Texture }, uG2: { value: white() as THREE.Texture }, uM1: { value: new THREE.Vector3(1, 1, 1) }, uM2: { value: new THREE.Vector3(1, 1, 1) } };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aBowl;\nvarying float vBowl;\nvarying vec2 vWUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBowl = aBowl;\nvWUv = position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uG1;\nuniform sampler2D uG2;\nuniform vec3 uM1;\nuniform vec3 uM2;\nvarying float vBowl;\nvarying vec2 vWUv;').replace('#include <color_fragment>', '#include <color_fragment>\nvec3 t1 = texture2D(uG1, vWUv / 21.0).rgb / uM1;\nvec3 t2 = texture2D(uG2, vWUv / 12.0 + vec2(0.37, 0.11)).rgb / uM2;\ndiffuseColor.rgb *= mix(vec3(1.0), clamp(mix(t1, t2, vBowl), vec3(0.55), vec3(1.7)), 0.9);');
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
 * Fluffy cloud-puff CLUSTERS (one InstancedMesh, one draw): each instance is a clump of three soft spheres; they sit along the bowl rims, round the house and the booth, and scattered over the plain.
 * Every instance grows in softly as the camera comes within `appear.full` and shrinks away to `appear.gone`, so nothing pops. Low tier has none (ground texture only).
 * Stand-in look (soft Lambert spheres tinted cotton-candy cream / pink / lilac / peach); the painted sprites of venusF3 replace them when generated.
 */
export const PUFF_FIELD = { mid: 24, high: 40, low: 0, appear: { full: 70, gone: 115 } } as const;
type PuffInst = { p: THREE.Vector3; q: THREE.Quaternion; s: number; sy: number };
export type PuffField = { mesh: THREE.InstancedMesh; inst: PuffInst[]; update(camera: THREE.Camera): void; tris: number };
function clusterGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []; const put = (x: number, y: number, z: number, r: number) => { const g = new THREE.SphereGeometry(1, 7, 5); g.scale(r, r * 0.8, r); g.translate(x, y, z); parts.push(g); };
  put(0, 0.7, 0, 1.0); put(1.05, 0.5, 0.25, 0.75); put(-0.9, 0.45, -0.3, 0.7);
  const m = mergeGeometries(parts)!; parts.forEach((g) => g.dispose()); return m;
}
function puffField(count: number, rand: () => number): PuffField | null {
  if (count <= 0) return null;
  const geo = clusterGeometry(); const mat = new THREE.MeshLambertMaterial({ color: 0xffffff }); const im = new THREE.InstancedMesh(geo, mat, count); im.name = 'puffClusters'; im.frustumCulled = false;
  const inst: PuffInst[] = []; const col = new THREE.Color(); const fits = (x: number, z: number, margin: number) => ALL_HALLS.every((h) => Math.hypot(x - h.cx, z - h.cz) > h.R - 1 + margin) && Math.hypot(x - HOUSE.x, z - HOUSE.z) > HOUSE.padR + 1.5 && !(Math.abs(x) < 7 && z > 12 && z < 60);
  const add = (x: number, z: number, sc: number) => { if (inst.length >= count) return; inst.push({ p: new THREE.Vector3(x, groundHeight(x, z) - 0.15, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * 6.28, 0)), s: sc, sy: 0.85 + rand() * 0.3 }); };
  // rims: two clusters on every small bowl, a few on My Hall
  for (const h of ALL_HALLS) { const n = h.kind === 'oshi' ? 2 : 6; for (let k = 0; k < n; k++) { const a = rand() * 6.28; const x = h.cx + Math.sin(a) * (h.R + 2.2), z = h.cz + Math.cos(a) * (h.R + 2.2); if (!(Math.abs(x) < 7 && z > 12 && z < 60)) add(x, z, 1.5 + rand() * 1.0); } }
  // round the house: behind and beside it (the door side stays open)
  for (let k = 0; k < 4; k++) { const a = Math.PI * (0.55 + k * 0.3) + 0.2; add(HOUSE.x + Math.sin(a) * 6.4, HOUSE.z - Math.cos(a) * 6.4 * 0.9 - 1.5, 1.3 + rand() * 0.7); }
  // scattered over the plain between the halls
  for (let g = 0; g < 400 && inst.length < count; g++) { const a = rand() * 6.28, r = 26 + rand() * 62; const x = Math.sin(a) * r, z = Math.cos(a) * r; if (fits(x, z, 3)) add(x, z, 1.6 + rand() * 2.2); }
  const tints = ['#fff1f0', '#fbd6df', '#f4dcf0', '#ffe6d2'].map((h) => new THREE.Color(h)); const tintOf = inst.map(() => tints[Math.floor(rand() * tints.length)]); tintOf.forEach((c, i) => im.setColorAt(i, c));
  const M = new THREE.Matrix4(), S = new THREE.Vector3();
  const update = (camera: THREE.Camera): void => {
    const cx = camera.position.x, cz = camera.position.z;
    let n = 0; // only the visible ones are packed at the front and drawn (im.count), colours follow
    inst.forEach((it, i) => { const d = Math.hypot(it.p.x - cx, it.p.z - cz); const k = 1 - Math.min(1, Math.max(0, (d - PUFF_FIELD.appear.full) / (PUFF_FIELD.appear.gone - PUFF_FIELD.appear.full))); if (k <= 0.01) return; const e = k * k * (3 - 2 * k) * it.s; S.set(e, e * it.sy, e); M.compose(it.p, it.q, S); im.setMatrixAt(n, M); im.setColorAt(n, tintOf[i]); n++; });
    im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };
  return { mesh: im, inst, update, tris: inst.length * (geo.index ? geo.index.count : geo.attributes.position.count) / 3 };
}
/** a ring of antenna poles with pennant strings between them (the radio-town look): poles are one instanced mesh, the pennants one merged mesh */
function polesAndPennants(): { poles: THREE.InstancedMesh; pennants: THREE.Mesh } {
  const N = 16, R = 33, H = 7; const keep = (i: number) => { const a = (i / N) * Math.PI * 2; return !(Math.abs(Math.sin(a) * R) < 8 && -Math.cos(a) * R > 0); }; // the start path (x 0, z > 0) stays open
  const kept = Array.from({ length: N }, (_, i) => i).filter(keep); const poleGeo = new THREE.CylinderGeometry(0.1, 0.16, H, 6); const poleMat = new THREE.MeshLambertMaterial({ color: '#d8b98f' }); const poles = new THREE.InstancedMesh(poleGeo, poleMat, kept.length); poles.name = 'poles'; const m = new THREE.Matrix4();
  const tops: THREE.Vector3[] = []; let pi = 0;
  for (const i of kept) { const a = (i / N) * Math.PI * 2; const x = Math.sin(a) * R, z = -Math.cos(a) * R; const y = groundHeight(x, z); m.makeTranslation(x, y + H / 2, z); poles.setMatrixAt(pi++, m); tops.push(new THREE.Vector3(x, y + H - 0.2, z)); }
  const pos: number[] = [], colr: number[] = []; const c = new THREE.Color();
  for (let i = 0; i < kept.length; i++) {
    if (kept[(i + 1) % kept.length] !== (kept[i] + 1) % N) continue; // no string across the open start path
    const a = tops[i], b = tops[(i + 1) % kept.length]; const K = 7;
    for (let k = 0; k < K; k++) {
      const t0 = (k + 0.15) / K, t1 = (k + 0.85) / K; const at = (t: number) => new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -Math.sin(Math.PI * t) * 0.9, 0));
      const p0 = at(t0), p1 = at(t1), mid = at((t0 + t1) / 2); mid.y -= 0.95;
      pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, mid.x, mid.y, mid.z); c.set(VENUS_GENRES[(i + k) % 8].hex); for (let j = 0; j < 3; j++) colr.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); g.computeVertexNormals();
  const pennants = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); pennants.name = 'pennants'; poles.instanceMatrix.needsUpdate = true; return { poles, pennants };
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
  const tier = o.tier ?? venusTier(); const S = venusSettings(tier); const scene = new THREE.Scene(); const fog = new THREE.Fog('#f8d5bc', 70, 300); scene.fog = fog;
  const rand = mul(20261230);
  const skyD = skyDome(); const sky = skyD.mesh; scene.add(sky);
  const hemi = new THREE.HemisphereLight('#fff3e6', '#d7a891', 1.25); scene.add(hemi); scene.add(new THREE.AmbientLight('#fff0e4', 0.95)); const sun = new THREE.DirectionalLight('#fff0d4', 3.3); sun.position.set(-70, 22, 40); scene.add(sun);
  const outer = new THREE.Mesh(new THREE.RingGeometry(70, 1300, 72, 1).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#f6d8bd' })); outer.position.y = -0.06; outer.name = 'outer'; scene.add(outer);
  const groundD = groundMesh(S.groundStep, OSHI_RING_R + 26); scene.add(groundD.mesh); if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('art') !== '0') { groundD.load(); skyD.load(); } // ?art=0 = the procedural look only
  const pf = puffs(tier === 'low' ? 16 : 22, rand, true); scene.add(pf); /* the far skyline puffs only; the near ones are the clusters below */
  const pfield = puffField(PUFF_FIELD[tier], rand); if (pfield) scene.add(pfield.mesh);
  const pp = polesAndPennants(); scene.add(pp.poles, pp.pennants);
  const useGlb = glbOn();
  const smalls = buildSmallBooths(OSHI_HALLS.map((h) => ({ x: h.cx, y: groundHeight(h.cx, h.cz), z: h.cz, hex: VENUS_GENRES.find((g) => g.id === h.genre)!.hex, face: 0 }))); scene.add(smalls.mesh);
  const flags = wordFlags(); scene.add(flags.mesh);
  let glbHouse: VenusGlb | null = null, glbBooth: VenusGlb | null = null; let donuts: THREE.InstancedMesh | null = null;
  const glbShell = <T extends House | Booth>(g: VenusGlb, x: number, z: number, st: number): T => { const grp = new THREE.Group(); const mesh = new THREE.Mesh(g.geometry, glbMaterial(g.map)); mesh.name = 'glb'; grp.add(mesh); grp.position.set(x, groundHeight(x, z), z); return { group: grp, stage: st, tris: g.tris, draws: 1, dispose() { (mesh.material as THREE.Material).dispose(); } } as T; };
  const w: VenusWorld = {
    scene, fog, sky, booth: null, house: null, stage: -1, tier,
    setStage(n) {
      const st = Math.max(0, Math.min(8, Math.round(n))); if (st === w.stage) return; w.stage = st;
      if (w.booth) { scene.remove(w.booth.group); w.booth.dispose(); }
      if (w.house) { scene.remove(w.house.group); w.house.dispose(); }
      if (useGlb && glbHouse && st >= GLB_FROM.house) { w.house = glbShell<House>(glbHouse, HOUSE.x, HOUSE.z, st); } else { w.house = buildHouse(st); w.house.group.position.set(HOUSE.x, groundHeight(HOUSE.x, HOUSE.z), HOUSE.z); }
      scene.add(w.house.group);
      if (useGlb && glbBooth && st >= GLB_FROM.booth) { w.booth = glbShell<Booth>(glbBooth, MY_HALL.cx, MY_HALL.cz, st); } else { w.booth = buildBooth(st); w.booth.group.position.set(MY_HALL.cx, groundHeight(MY_HALL.cx, MY_HALL.cz), MY_HALL.cz); }
      scene.add(w.booth.group);
    },
    update(_t, camera) { sky.position.copy(camera.position); pfield?.update(camera); },
    tris() { let n = 0; scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m.visible) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3 * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1); } }); return Math.round(n); },
    dispose() {
      w.booth?.dispose(); w.house?.dispose(); smalls.dispose(); flags.tex.dispose();
      scene.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const mt = m.material; if (Array.isArray(mt)) mt.forEach((q) => q.dispose()); else mt.dispose(); } });
    },
  };
  w.setStage(o.stage ?? 8);
  if (useGlb) {
    loadVenusGlb('house').then((g) => { glbHouse = g; const st = w.stage; w.stage = -1; w.setStage(st); }).catch(() => undefined);
    loadVenusGlb('booth').then((g) => { glbBooth = g; const st = w.stage; w.stage = -1; w.setStage(st); }).catch(() => undefined);
    if (tier !== 'low') loadVenusGlb('donut').then((g) => { /* low tier keeps the cheap radio-shaped halls (the 8 donuts are about 23k tris) */
      scene.remove(smalls.mesh); smalls.dispose(); flags.mesh.position.set(-2.55, 7.6, 0); /* the word banners float above the donut ring (about 20 wide, sunk 1.4 into the bowl) */
      donuts = donutHalls(g, OSHI_HALLS.map((h) => ({ x: h.cx, y: groundHeight(h.cx, h.cz) - 1.9, z: h.cz, hex: VENUS_GENRES.find((q) => q.id === h.genre)!.hex, yaw: Math.atan2(-h.cx, -h.cz) }))); scene.add(donuts);
    }).catch(() => undefined);
  }
  return w;
}
