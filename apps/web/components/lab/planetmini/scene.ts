/**
 * Planet mini 3D (design/spec/planet-mini-3d.md): ONE shared robe body (Tripo, 8k tris) skinned at load time with a
 * 15-bone chibi skeleton, the member's own 3D chibi head on the neck socket, one of 5 code ears, and a planet prop
 * (Jupiter butterfly wings + scroll, Uranus balloons) driven by code clips. Framework-free (three only) so the lab page
 * and the capture harness share it. Painted look: unlit colour map, soft 2-tone shade, ink hull, no glow.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHIN_IO, measureHead, seatOnBody, seatQa, ROBE_BODY, type BodyFrame, type HeadMeasure, type Seat } from '@obolo/shared';
import { buildEar, earSpec, type EarKind } from '../member3d/ears';
import { createContentDiscs, type DiscAct } from './contentDisc';
import { FAVS, PALETTE_UNIFORM, faceTexture, loadUchiwaFont, paletteMaterial, setPalette, tintMaterial, uchiwaTexture, type Expr } from './partner';

export type Planet = 'jupiter' | 'uranus' | 'mars' | 'pluto' | 'mercury' | 'venus' | 'neptune' | 'saturn' | 'none';
export type BallEars = 'match' | 'cat' | 'none';
export type Clip = 'idle' | 'walk' | 'fly' | 'swim' | 'sit' | 'cheer' | 'wave' | 'planet';
export type View = 'front' | 'q3' | 'side' | 'behind' | 'behind-side' | 'top' | 'free';
export type State = { member: string; ear: EarKind; planet: Planet; clip: Clip; view: View; speed: number; ink: boolean; t?: number; dist?: number; n?: number; ballEars?: BallEars; hue?: number; bookFace?: boolean; hairCap?: number; yaw?: number; pitch?: number; ty?: number; partner?: boolean; palette?: string; fav?: string; expr?: Expr; solo?: boolean; addon?: 'none' | 'moon' | 'sun' | 'ears' | 'nubs'; content?: 'none' | 'disc'; act?: DiscAct; actP?: number; plain?: boolean; nofan?: boolean; uchiwa?: boolean; /** lab tuning of the head seat (packages/shared head3dSeat): -1 = the old box-centre placement */ seatBack?: number; neckShown?: number; /** lab: show the robe body's own placeholder head (calibration) */ nativeHead?: boolean; /** lab: seat candidate overrides (body units) */ seatTry?: { faceFront?: number; chinLift?: number; eyeH?: number; plane?: number; chinMin?: number; drop?: number; slope?: number; stub?: number; cranium?: number }; /** render with a transparent background and no ground disc (the trip's live 3D avatar) */ transparent?: boolean };
/** fitFrom: a smaller tier of another member's head (same coordinates, derived from it): placed with THAT head's fit
 *  (neck, size, hair squeeze measured once on the rich head), so R / M / S of one person line up exactly */
export type MemberDef = { id: string; label: string; head: string; yaw?: number; cut?: number; scale?: number; lift?: number; fitFrom?: string };
/** round 4: the no-neck cut (head units): `drop` under the jaw at the chin, rising `slope` per unit toward the back */
// picked by eye (seat4/cut-variants.jpg): 0.015 cut d03 / e09 chins (the jaw mark sits up the chin curve). Round 5 (owner: the
// slope cut the nape / back of the head): the cut is FLAT at the chin's level, so the whole back of the head and the nape stay
const NO_NECK = { drop: 0.05, slope: 0, stub: 1 };
/** head units under the no-neck cut below which anything that is not hair is removed */
const UNDER_CUT = 0.06;
/** islands of at most this many triangles left wholly under the no-neck cut, skin- or light-coloured, are removed */
const CRUMB = 300;
/** round 4: the least mesh clearance of the face's skin over the collar / shoulders (body units); less lifts the head */
const CLEAR_MIN = 0.004;
type HeadFit = { minY: number; cx: number; cz: number; H: number; wmax: number; ref: [number, number, number]; neckY: number; k: number; cu: number; cd: number; seat: { x: number; y: number; z: number }; cutY: number; neckTrim: { y0: number; cut: number; cx: number; cz: number; r: number; plane?: { zF: number; drop: number; slope: number } } | null };

const BASE = '/lab/planet-mini';
export const MEMBERS: MemberDef[] = [
  { id: 'p1', label: 'p1', head: `${BASE}/heads/p1.glb`, cut: -0.04 }, // flagged: a black shirt below the neck line (cut there only, then capped)
  { id: 'p2', label: 'p2', head: `${BASE}/heads/p2.glb` },
  { id: 'p7', label: 'p7', head: `${BASE}/heads/p7.glb` },
  { id: 's03p', label: 'beard', head: `${BASE}/heads/s03p.glb` },
  { id: 's06', label: 'afro', head: `${BASE}/heads/s06.glb` },
  { id: 's13', label: 'braids', head: `${BASE}/heads/s13.glb` },
  { id: 'hijab', label: 'hijab', head: `${BASE}/heads/hijab.glb` },
  { id: 'none', label: '-', head: '' },
];

// ---------- skeleton (figure is 1 high, feet at y=0, front +z, character's left = +x) ----------
type BoneDef = { name: string; parent: string | null; j: [number, number, number]; tail?: [number, number, number]; sg?: number };
const BONES: BoneDef[] = [
  { name: 'root', parent: null, j: [0, 0, 0] },
  { name: 'hips', parent: 'root', j: [0, 0.2, 0], tail: [0, 0.3, 0], sg: 0.11 },
  { name: 'spine', parent: 'hips', j: [0, 0.3, 0], tail: [0, 0.42, 0], sg: 0.1 },
  { name: 'chest', parent: 'spine', j: [0, 0.42, 0], tail: [0, 0.56, 0], sg: 0.1 },
  { name: 'neck', parent: 'chest', j: [0, 0.57, 0], tail: [0, 0.63, 0], sg: 0.06 },
  { name: 'head', parent: 'neck', j: [0, 0.62, 0], tail: [0, 0.9, 0], sg: 0.12 },
  { name: 'uarm_L', parent: 'chest', j: [0.09, 0.54, 0], tail: [0.16, 0.45, 0], sg: 0.05 },
  { name: 'farm_L', parent: 'uarm_L', j: [0.16, 0.45, 0], tail: [0.225, 0.34, 0], sg: 0.06 },
  { name: 'uarm_R', parent: 'chest', j: [-0.09, 0.54, 0], tail: [-0.16, 0.45, 0], sg: 0.05 },
  { name: 'farm_R', parent: 'uarm_R', j: [-0.16, 0.45, 0], tail: [-0.225, 0.34, 0], sg: 0.06 },
  { name: 'thigh_L', parent: 'hips', j: [0.05, 0.2, 0], tail: [0.055, 0.08, 0], sg: 0.07 },
  { name: 'foot_L', parent: 'thigh_L', j: [0.055, 0.08, 0], tail: [0.055, 0.0, 0.04], sg: 0.06 },
  { name: 'thigh_R', parent: 'hips', j: [-0.05, 0.2, 0], tail: [-0.055, 0.08, 0], sg: 0.07 },
  { name: 'foot_R', parent: 'thigh_R', j: [-0.055, 0.08, 0], tail: [-0.055, 0.0, 0.04], sg: 0.06 },
  { name: 'hem', parent: 'hips', j: [0, 0.2, 0] },
];
const NECK_Y = 0.6;
/** the robe body's collar ring (measured at build: top, centre, inner radius) and chest front, in figure units */
const COLLAR = { top: NECK_Y, cx: 0, cz: 0, rIn: 0.05, chest: 0.1 };
/** the body's vertices round the collar and shoulders (rest pose, body frame): the head seat's clearance check (round 3) */
let COLLAR_PTS: Float32Array | null = null;
/** interocular / eye-to-feet of the approved 2D robe chibi (measured with YuNet, size_check.py); the gate allows +-5% */
export const R_TARGET = 0.183;
type HeadMeta = Record<string, { eyeFrac: number; eyeY: number; score: number; fit?: number; flag?: string; neckY?: number; measure?: HeadMeasure }>;
const headMeta: Promise<HeadMeta> = typeof window === 'undefined' ? Promise.resolve({}) : fetch('/lab/planet-mini/heads/meta.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
/** extra heads registered at run time (the per-user head pipeline's e2e test, design/spec/user-head-pipeline.md): their
 *  defs join MEMBERS and their eye measures join the meta (no edit of the sample list) */
const extraMeta: HeadMeta = {};
export function registerMembers(defs: MemberDef[], meta: HeadMeta = {}) {
  for (const d of defs) if (!MEMBERS.some((m) => m.id === d.id)) MEMBERS.push(d);
  Object.assign(extraMeta, meta);
}

const sm = (e0: number, e1: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const segDist = (p: THREE.Vector3, a: number[], b: number[]) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), ab = B.clone().sub(A);
  const t = Math.min(1, Math.max(0, p.clone().sub(A).dot(ab) / ab.dot(ab)));
  return p.distanceTo(A.add(ab.multiplyScalar(t)));
};

/** head units above the jaw over which the nape tapers into the body-sized neck */
const NECK_REACH = 0.38; // head units from the neck axis: further out a skin-hued vertex is hair, never pulled into the neck
const NAPE_RISE = 0.25; // head units above the jaw the nape cone is applied
const NAPE_SLOPE = 1.2; // the cone's widening per head unit up (a natural nape: neck -> back of the skull)
const NECK_KEEP = 0.02; // head units below the neck's narrowest slice kept
/** per-vertex weights (capsule distance + regional gates), 4 influences */
function skinWeights(geo: THREE.BufferGeometry) {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const n = pos.count, nb = BONES.length;
  const ix = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
  const idx = new Uint16Array(n * 4), wt = new Float32Array(n * 4);
  const p = new THREE.Vector3(), w = new Float64Array(nb);
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(pos, v);
    w.fill(0);
    BONES.forEach((b, i) => {
      if (!b.tail) return;
      const d = segDist(p, b.j, b.tail);
      w[i] = Math.exp(-((d / b.sg!) ** 2));
    });
    const x = p.x, y = p.y;
    const armGate = sm(0.085, 0.14, Math.abs(x)) * sm(0.28, 0.4, y) * (1 - sm(0.6, 0.66, y));
    w[ix.uarm_L] *= armGate * (x > 0 ? 1 : 0); w[ix.farm_L] *= armGate * (x > 0 ? 1 : 0);
    w[ix.uarm_R] *= armGate * (x < 0 ? 1 : 0); w[ix.farm_R] *= armGate * (x < 0 ? 1 : 0);
    const boots = 1 - sm(0.07, 0.11, y);
    w[ix.foot_L] *= boots * (x >= 0 ? 1 : 0); w[ix.foot_R] *= boots * (x < 0 ? 1 : 0);
    // the robe skirt: hips at the waist, the hem bone toward the bottom, a little thigh share (legs under the robe)
    const skirt = sm(0.34, 0.1, y) * (1 - boots) * (1 - armGate);
    const side = sm(-0.06, 0.06, x);
    w[ix.thigh_L] = skirt * side * 0.5; w[ix.thigh_R] = skirt * (1 - side) * 0.5;
    w[ix.hem] = skirt * 0.9;
    w[ix.head] *= sm(NECK_Y - 0.02, NECK_Y + 0.03, y);
    w[ix.neck] *= sm(0.52, 0.56, y);
    // top 4
    const order = Array.from(w.keys()).sort((a, b) => w[b] - w[a]).slice(0, 4);
    let s = order.reduce((a, k) => a + w[k], 0);
    if (s < 1e-6) { order[0] = ix.hips; w[ix.hips] = 1; s = 1; }
    order.forEach((k, j) => { idx[v * 4 + j] = k; wt[v * 4 + j] = w[k] / s; });
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
}

// ---------- painted material (unlit map, soft 2-tone by a fixed light, optional tint of hands to the head's skin) ----------
const SKIN_U = { value: new THREE.Color(1, 1, 1) }; // member skin / the body's own hand tone (ratio), set per member
function paintMat(map: THREE.Texture | null, color = 0xffffff, opts: { side?: THREE.Side; skin?: boolean } = {}) {
  const m = new THREE.MeshLambertMaterial({ map, color, side: opts.side ?? THREE.FrontSide });
  m.onBeforeCompile = (sh) => {
    if (opts.skin) {
      sh.uniforms.uSkin = SKIN_U;
      sh.fragmentShader = 'uniform vec3 uSkin;\n' + sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         { vec3 c = diffuseColor.rgb; // linear; the body's skin (hands) is a warm light tan
           float sk = step(0.25, c.r) * step(c.g, 0.85 * c.r) * step(0.28 * c.r, c.g) * step(c.b, 0.75 * c.g) * step(0.12, c.r - c.b);
           float l = dot(c, vec3(0.299, 0.587, 0.114)) / 0.52; diffuseColor.rgb = mix(c, uSkin * clamp(l, 0.55, 1.25), sk); }`,
      );
    }
    // soften the lambert term into a painted 2-tone: 0.82 in shade, 1.0 lit (no specular, no glow)
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float lum = dot(outgoingLight, vec3(0.299,0.587,0.114)); float base = dot(diffuseColor.rgb, vec3(0.299,0.587,0.114)) + 1e-4;
       float k = clamp(lum / base, 0.0, 1.4); k = mix(0.8, 1.04, smoothstep(0.55, 0.85, k));
       outgoingLight = diffuseColor.rgb * k;
       #include <opaque_fragment>`,
    );
  };
  return m;
}
/** ink outline: back faces pushed out along the normal (after skinning), brown-black */
function inkMat(width: number, color: THREE.ColorRepresentation = 0x2a1d17) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.userData.inkPush = width; // the plaza folds it into its sibling's draw (components/meadow/inkMerge.ts)
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>\n transformed += normalize(normal) * ${width.toFixed(4)};`);
  };
  // the width is baked into the shader: one program per width (they all shared the first one compiled before)
  m.customProgramCacheKey = () => 'ink' + width.toFixed(4);
  return m;
}
/** the Bati body's outline (owner 12/19: the same, a little thicker, in a soft warm tone of the body instead of near-black); per form: inkW / inkCol */
const BATI_INK_W = 0.009;
const BATI_INK_COL = '#8a5867';

// ---------- painted canvas textures for code props ----------
function brushTex(base: string, light: string, dark: string, size = 256, seed = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  x.fillStyle = base; x.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i++) {
    x.strokeStyle = rnd() < 0.5 ? light : dark;
    x.globalAlpha = 0.08 + rnd() * 0.12;
    x.lineWidth = 2 + rnd() * 7;
    const px = rnd() * size, py = rnd() * size, a = rnd() * Math.PI, l = 10 + rnd() * 40;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * l * 0.5 + rnd() * 6, py + Math.sin(a) * l * 0.5, px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke();
  }
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function balloonTex(base: string, light: string, dark: string, seed: number) {
  const size = 256, c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!;
  // u around, v top(0)..bottom(1): darker at the bottom, a soft painted highlight band near the top-left
  const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, light); g.addColorStop(0.45, base); g.addColorStop(1, dark);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const b = brushTex(base, light, dark, size, seed).image as HTMLCanvasElement;
  x.globalAlpha = 0.55; x.drawImage(b, 0, 0); x.globalAlpha = 1;
  x.fillStyle = 'rgba(255,250,235,0.55)';
  x.beginPath(); x.ellipse(size * 0.62, size * 0.27, size * 0.05, size * 0.08, -0.3, 0, Math.PI * 2); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** a soft painted sky (paper colour top, warm bottom), no glow */
function skyTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const x = c.getContext('2d')!; const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#cfdbe6'); g.addColorStop(0.6, '#efe6d2'); g.addColorStop(1, '#e6d6b8');
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** one vertex-coloured mesh from a group of plain-coloured meshes (ears, antennae, scroll): one draw call instead of many */
function bake(g: THREE.Object3D): THREE.Mesh {
  g.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
  const parts: THREE.BufferGeometry[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
    const c = ((m.material as THREE.MeshLambertMaterial).color ?? new THREE.Color(1, 1, 1)).clone();
    const col = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(geo);
  });
  const merged = mergeGeometries(parts)!;
  return new THREE.Mesh(merged, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

/** the member's skin for the code hands (set per member, linear) */
/** the idol uchiwa's radius (about the head's size: the head is fitted to R_TARGET) */
const FAN_R = 0.2;
const HAND_MAT = new THREE.MeshLambertMaterial({ color: new THREE.Color(0.93, 0.62, 0.45) });
const HAND_INK = new THREE.MeshBasicMaterial({ color: 0x2a1d17, side: THREE.BackSide });
HAND_INK.userData.inkPush = 0; // a 1.12x scaled copy (the mesh's scale); the plaza folds it into the hand's draw (components/meadow/inkMerge.ts)
/**
 * A clean chibi hand (client 2026-12-16): a soft rounded palm, a thumb and four short fingers that touch but read
 * separately (soft "mitten with lines"), about the size the 2D minis draw; two poses: open and a soft fist (holding).
 * One merged mesh + an ink shell; rigid on the wrist socket, so it never stretches.
 */
/** the plaza's player and friends (embed) use the lighter Bati and hands (owner 12/19: the plaza under 65k triangles); ?playerlod=0 keeps them as built */
const PLAYER_LITE = typeof window === 'undefined' || new URLSearchParams(window.location.search).get('playerlod') !== '0';
const LITE_BATI: Record<string, string> = { 'mercury-slime.glb': 'mercury-slime-lite.glb', 'bati-jupiter-v5.glb': 'bati-jupiter-v5-lite.glb' };
function buildHand(side: number, grip = false, lite = false): THREE.Group {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, m: THREE.Matrix4) => { const x = g.toNonIndexed(); x.applyMatrix4(m); for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); parts.push(x); };
  const M = (px: number, py: number, pz: number, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz));
  // lite (the plaza: a hand a few pixels big): about a quarter of the triangles, the same shape
  const cs = lite ? 2 : 4, cr = lite ? 6 : 8;
  add(new THREE.SphereGeometry(0.03, lite ? 10 : 16, lite ? 7 : 12), M(0, -0.012, 0, 0, 0, 1, 1.05, 0.7)); // palm
  if (!grip) {
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0135; add(new THREE.CapsuleGeometry(0.0072, 0.016 - Math.abs(i - 1.5) * 0.003, cs, cr), M(x, -0.046 + Math.abs(i - 1.5) * 0.002, 0.002, 0.15, -x * 3)); }
    add(new THREE.CapsuleGeometry(0.0085, 0.016, cs, cr), M(side * 0.03, -0.014, 0.012, 0.3, side * 0.9)); // thumb, to the front
  } else {
    // holding a stick: the four fingers curl over to the front of the palm (a row of knuckles), the thumb wraps across
    for (let i = 0; i < 4; i++) { const x = (i - 1.5) * 0.0135; add(new THREE.CapsuleGeometry(0.0078, 0.012, cs, cr), M(x, -0.036, 0.02, Math.PI / 2 - 0.3, 0)); }
    add(new THREE.CapsuleGeometry(0.0085, 0.018, cs, cr), M(side * 0.008, -0.028, 0.03, Math.PI / 2, side * 1.3)); // thumb over the fingers
  }
  const geo = mergeGeometries(parts)!; geo.computeVertexNormals();
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(geo, HAND_MAT); const ink = new THREE.Mesh(geo, HAND_INK); ink.scale.setScalar(1.12);
  g.add(mesh, ink);
  return g;
}

/** welded (by position) vertex ids, for boundary analysis across UV seams */
function weldIds(geo: THREE.BufferGeometry) {
  const pa = geo.attributes.position as THREE.BufferAttribute, map = new Map<string, number>(), ids = new Int32Array(pa.count);
  for (let i = 0; i < pa.count; i++) { const k = `${Math.round(pa.getX(i) * 2e4)},${Math.round(pa.getY(i) * 2e4)},${Math.round(pa.getZ(i) * 2e4)}`; let v = map.get(k); if (v === undefined) { v = i; map.set(k, i); } ids[i] = v; }
  return ids;
}
function boundaryEdges(geo: THREE.BufferGeometry) {
  const ids = weldIds(geo), idx = geo.index!, cnt = new Map<string, [number, number, number]>();
  for (let t = 0; t < idx.count; t += 3) for (let e = 0; e < 3; e++) {
    const a = ids[idx.getX(t + e)], b = ids[idx.getX(t + ((e + 1) % 3))]; const k = a < b ? `${a}_${b}` : `${b}_${a}`;
    const c = cnt.get(k); if (c) c[2]++; else cnt.set(k, [a, b, 1]);
  }
  return [...cnt.values()].filter((c) => c[2] === 1).map((c) => [c[0], c[1]] as [number, number]);
}
/** QA: open boundary edges left (0 = closed head) */
function openEdges(geo: THREE.BufferGeometry) { return boundaryEdges(geo).length; }
/** Taubin smoothing (lambda/mu, keeps the volume and silhouette) on welded positions + seam-free normals */
function softenGeo(geo: THREE.BufferGeometry, passes: number) {
  const pa = geo.attributes.position as THREE.BufferAttribute, key = (i: number) => `${pa.getX(i).toFixed(4)},${pa.getY(i).toFixed(4)},${pa.getZ(i).toFixed(4)}`;
  const ids = new Map<string, number>(), wid = new Int32Array(pa.count); let nW = 0;
  for (let i = 0; i < pa.count; i++) { const k = key(i); let w = ids.get(k); if (w === undefined) { w = nW++; ids.set(k, w); } wid[i] = w; }
  const nb: Set<number>[] = Array.from({ length: nW }, () => new Set()); const idx = geo.index;
  const tri = (t: number) => (idx ? idx.getX(t) : t), nT = idx ? idx.count : pa.count;
  for (let t3 = 0; t3 < nT; t3 += 3) { const a = wid[tri(t3)], b = wid[tri(t3 + 1)], c = wid[tri(t3 + 2)]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); }
  const P = new Float32Array(nW * 3); for (let i = 0; i < pa.count; i++) { P[wid[i] * 3] = pa.getX(i); P[wid[i] * 3 + 1] = pa.getY(i); P[wid[i] * 3 + 2] = pa.getZ(i); }
  for (let pass = 0; pass < passes * 2; pass++) {
    const f = pass % 2 ? -0.53 : 0.5, Q = P.slice();
    for (let w = 0; w < nW; w++) { const n = nb[w].size; if (!n) continue; let ax = 0, ay = 0, az = 0; for (const j of nb[w]) { ax += Q[j * 3]; ay += Q[j * 3 + 1]; az += Q[j * 3 + 2]; } P[w * 3] = Q[w * 3] + f * (ax / n - Q[w * 3]); P[w * 3 + 1] = Q[w * 3 + 1] + f * (ay / n - Q[w * 3 + 1]); P[w * 3 + 2] = Q[w * 3 + 2] + f * (az / n - Q[w * 3 + 2]); }
  }
  for (let i = 0; i < pa.count; i++) pa.setXYZ(i, P[wid[i] * 3], P[wid[i] * 3 + 1], P[wid[i] * 3 + 2]);
  pa.needsUpdate = true; geo.computeVertexNormals();
  // average the normals of vertices that share a position (UV seams): no shading crease along the seams
  const na = geo.attributes.normal as THREE.BufferAttribute, N = new Float32Array(nW * 3);
  for (let i = 0; i < pa.count; i++) { N[wid[i] * 3] += na.getX(i); N[wid[i] * 3 + 1] += na.getY(i); N[wid[i] * 3 + 2] += na.getZ(i); }
  for (let i = 0; i < pa.count; i++) { const w = wid[i]; const l = Math.hypot(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]) || 1; na.setXYZ(i, N[w * 3] / l, N[w * 3 + 1] / l, N[w * 3 + 2] / l); }
  na.needsUpdate = true; geo.computeBoundingBox();
}

/** cap every boundary loop with a centre fan; the new vertices take one skin texel; returns the number of loops capped */
/**
 * Cut the qualifying triangles along the surface f = 0 (keep f >= 0): triangles wholly under it go, straddling ones are CLIPPED
 * (new vertices on the cut, position and uv interpolated), so the cut edge is clean instead of a stair of whole triangles
 * (round 5: the no-neck cut left jagged skin spikes under d01's nape).
 */
function clipTris(geo: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number, qualify: (c: THREE.Vector3, col: [number, number, number]) => boolean, sample: (u: number, v: number) => [number, number, number]) {
  const pa = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const P: number[] = Array.from(pa.array as ArrayLike<number>), U: number[] = Array.from(uv.array as ArrayLike<number>);
  const ix = geo.index!.array as ArrayLike<number>, out: number[] = [], c = new THREE.Vector3();
  const fv = (i: number) => f(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
  const cache = new Map<string, number>();
  const mid = (a: number, b: number) => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`; const hit = cache.get(key); if (hit !== undefined) return hit;
    const fa = fv(a), fb = fv(b), t = fa / (fa - fb), n = P.length / 3;
    for (let q = 0; q < 3; q++) P.push(P[a * 3 + q] + t * (P[b * 3 + q] - P[a * 3 + q]));
    for (let q = 0; q < 2; q++) U.push(U[a * 2 + q] + t * (U[b * 2 + q] - U[a * 2 + q]));
    cache.set(key, n); return n;
  };
  let clipped = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const tri = [ix[t], ix[t + 1], ix[t + 2]], fs = tri.map(fv), below = fs.filter((x) => x < 0).length;
    if (below === 0) { out.push(...tri); continue; }
    c.set((P[tri[0] * 3] + P[tri[1] * 3] + P[tri[2] * 3]) / 3, (P[tri[0] * 3 + 1] + P[tri[1] * 3 + 1] + P[tri[2] * 3 + 1]) / 3, (P[tri[0] * 3 + 2] + P[tri[1] * 3 + 2] + P[tri[2] * 3 + 2]) / 3);
    const col = sample((U[tri[0] * 2] + U[tri[1] * 2] + U[tri[2] * 2]) / 3, (U[tri[0] * 2 + 1] + U[tri[1] * 2 + 1] + U[tri[2] * 2 + 1]) / 3);
    if (!qualify(c, col)) { out.push(...tri); continue; }
    if (below === 3) continue;
    clipped++;
    // rotate so tri[0] is the odd one out
    let k = 0; for (let q = 0; q < 3; q++) if ((fs[q] < 0) === (below === 1)) k = q;
    const a = tri[k], b = tri[(k + 1) % 3], d = tri[(k + 2) % 3];
    const ab = mid(a, b), ad = mid(a, d);
    if (below === 1) out.push(ab, b, d, ab, d, ad); // a is under: keep the quad b d ad ab
    else out.push(a, ab, ad); // a is the only one above
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (geo.attributes.normal) geo.deleteAttribute('normal');
  geo.setIndex(out);
  return clipped;
}
/** a short open cylinder (the body-sized neck stub, round 5) appended to an indexed geometry, every vertex on one skin texel */
function addNeckStub(geo: THREE.BufferGeometry, cx: number, cz: number, r: number, yBot: number, yTop: number, su: number, sv: number) {
  const pa = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const P: number[] = Array.from(pa.array as ArrayLike<number>), U: number[] = Array.from(uv.array as ArrayLike<number>);
  const I: number[] = Array.from(geo.index!.array as ArrayLike<number>);
  const SEG = 24, ROWS = 4, base = P.length / 3;
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2; P.push(cx + r * Math.cos(a), yBot + ((yTop - yBot) * j) / ROWS, cz + r * Math.sin(a)); U.push(su, sv); }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < SEG; i++) { const a = base + j * SEG + i, b = base + j * SEG + ((i + 1) % SEG), c = a + SEG, d = b + SEG; I.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (geo.attributes.normal) geo.deleteAttribute('normal');
  geo.setIndex(I);
}
function capHoles(geo: THREE.BufferGeometry, su: number, sv: number, lift = -0.002, rMax = Infinity, onEdge?: (x: number, y: number, z: number) => boolean) {
  const edges = boundaryEdges(geo);
  if (!edges.length) return 0;
  const adj = new Map<number, number[]>();
  for (const [a, b] of edges) { (adj.get(a) ?? adj.set(a, []).get(a)!).push(b); (adj.get(b) ?? adj.set(b, []).get(b)!).push(a); }
  const seen = new Set<number>(), loops: number[][] = [];
  for (const [a0] of edges) {
    if (seen.has(a0)) continue;
    const loop = [a0]; seen.add(a0); let prev = -1, cur = a0;
    for (let guard = 0; guard < 20000; guard++) { const nx = (adj.get(cur) ?? []).find((n) => n !== prev && !seen.has(n)); if (nx === undefined) break; loop.push(nx); seen.add(nx); prev = cur; cur = nx; }
    // round 3 (d05: flat shards fanned across the back of the head): only CLOSED loops are capped; an open chain (a cut that
    // breaks into fragments) fanned from its centroid made big flat triangles under the hair
    if (loop.length >= 3 && (adj.get(cur) ?? []).includes(a0)) loops.push(loop);
  }
  const pa = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
  const P: number[] = Array.from(pa.array as ArrayLike<number>), U: number[] = Array.from(uv.array as ArrayLike<number>);
  const I: number[] = Array.from(geo.index!.array as ArrayLike<number>);
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  for (const loop of loops) {
    c.set(0, 0, 0); for (const i of loop) c.add(v.fromBufferAttribute(pa, i)); c.multiplyScalar(1 / loop.length);
    let rm = 0; for (const i of loop) rm += Math.hypot(pa.getX(i) - c.x, pa.getZ(i) - c.z); rm /= loop.length;
    // a hole of a few vertices spanning far is a big triangle the skin cut took away on purpose: never refilled flat
    if (loop.length <= 6 && rm > 0.04) continue;
    // the loop's own vertices again, with the skin texel (so the cap is flat skin, not stretched hair)
    const base = P.length / 3;
    for (const i of loop) { P.push(pa.getX(i), pa.getY(i), pa.getZ(i)); U.push(su, sv); }
    // the fan centre goes UP inside the neck (lift): a jagged garment-cut loop then closes into the head, not as flat
    // skin shards fanning out over the collar (client 2026-12-17: 'the neck is a crushed blob')
    // round 3 (d05: a big flat ledge under the curls at the back): the fan centre rises into the head by 0.6x the loop's
    // mean radius, so a wide loop closes as a cone tucked up inside, never as a flat shelf seen from the side
    const ci = P.length / 3; P.push(c.x, c.y + lift + 0.6 * rm, c.z); U.push(su, sv);
    // rMax: only the part of the loop round the neck is closed; a fan out to far loop points (a jagged garment cut running
    // out to the hair) made flat skin shards over the collar
    const far = (q: number) => Math.hypot(P[q * 3] - c.x, P[q * 3 + 2] - c.z) > rMax;
    const off = (q: number) => !!onEdge && !onEdge(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
    for (let k = 0; k < loop.length; k++) { const a = base + k, b = base + ((k + 1) % loop.length); if (far(a) || far(b) || off(a) || off(b)) continue; I.push(ci, b, a); }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  if (geo.attributes.normal) geo.deleteAttribute('normal');
  geo.setIndex(I);
  return loops.length;
}

/**
 * Plain round top (client 2026-12-17: no tuft): vertices in the top `share` of the height are pressed under a smooth
 * dome fitted to the body below, then that region is smoothed (welded across UV seams, so no cracks). Works on the
 * painted Tripo forms and on the code-painted base.
 */
function roundTop(geo: THREE.BufferGeometry, share: number) {
  if (!share) return;
  geo.computeBoundingBox(); const bb = geo.boundingBox!; const H = bb.max.y - bb.min.y;
  const pa = geo.attributes.position as THREE.BufferAttribute;
  const cut = bb.max.y - share * H, cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  let R = 0; for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (Math.abs(y - cut) < H * 0.03) R = Math.max(R, Math.hypot(pa.getX(i) - cx, pa.getZ(i) - cz)); }
  if (R <= 0) return;
  const hcap = Math.min(share * H * 0.7, R * 0.42);
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i); if (y <= cut) continue;
    const d = Math.hypot(pa.getX(i) - cx, pa.getZ(i) - cz), dome = cut + hcap * Math.sqrt(Math.max(0, 1 - (d / R) ** 2));
    if (y > dome) pa.setY(i, dome);
  }
  const ids = weldIds(geo), idx = geo.index!, nb = new Map<number, Set<number>>();
  for (let t = 0; t < idx.count; t += 3) { const a = ids[idx.getX(t)], b2 = ids[idx.getX(t + 1)], c = ids[idx.getX(t + 2)]; for (const [u, v, w] of [[a, b2, c], [b2, a, c], [c, a, b2]]) { const n = nb.get(u) ?? new Set<number>(); n.add(v); n.add(w); nb.set(u, n); } }
  const zone = cut - H * 0.06;
  for (let pass = 0; pass < 5; pass++) {
    const cur = Float32Array.from(pa.array as ArrayLike<number>), next = new Map<number, [number, number, number]>();
    for (const [u, n] of nb) { if (cur[u * 3 + 1] < zone) continue; let ax = 0, ay = 0, az = 0; for (const v of n) { ax += cur[v * 3]; ay += cur[v * 3 + 1]; az += cur[v * 3 + 2]; } const k = n.size; next.set(u, [cur[u * 3] * 0.5 + (ax / k) * 0.5, cur[u * 3 + 1] * 0.5 + (ay / k) * 0.5, cur[u * 3 + 2] * 0.5 + (az / k) * 0.5]); }
    for (let i = 0; i < pa.count; i++) { const v = next.get(ids[i]); if (v) pa.setXYZ(i, v[0], v[1], v[2]); }
  }
  pa.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingBox();
}

// ---------- loading ----------
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder as never);
const load = (u: string) => new Promise<THREE.Group>((ok, no) => loader.load(u, (g) => ok(g.scene), undefined, no));

/** all meshes of a glTF scene merged into one indexed geometry in world space (+ the first colour map) */
function flatten(root: THREE.Object3D, yawDeg: number) {
  root.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  let map: THREE.Texture | null = null;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry.clone();
    // meshopt-quantised attributes (normalised int16) would clamp once scaled past +-1: make them float first
    for (const k of Object.keys(g.attributes)) {
      const at = g.attributes[k] as THREE.BufferAttribute;
      if (at.array instanceof Float32Array) continue;
      const f = new Float32Array(at.count * at.itemSize);
      for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
      g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
    }
    g.applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(g.attributes)) if (!['position', 'uv', 'normal'].includes(k)) g.deleteAttribute(k);
    geos.push(g);
    map ??= ((m.material as THREE.MeshStandardMaterial).map ?? null);
  });
  const g = geos[0];
  g.rotateY(THREE.MathUtils.degToRad(yawDeg));
  g.computeBoundingBox();
  return { geo: g, map: map as THREE.Texture | null };
}

function texSampler(map: THREE.Texture) {
  const img = map.image as HTMLImageElement | ImageBitmap;
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d')!; x.drawImage(img as CanvasImageSource, 0, 0);
  const px = x.getImageData(0, 0, c.width, c.height).data;
  return (u: number, v: number) => {
    const vv = map.flipY ? 1 - v : v;
    const i = (Math.min(c.height - 1, Math.max(0, Math.floor(vv * c.height))) * c.width + Math.min(c.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * c.width)))) * 4;
    return [px[i], px[i + 1], px[i + 2]] as [number, number, number];
  };
}
const isSkin = ([r, g, b]: number[]) => r > 150 && g > 0.5 * r && g < 0.9 * r && b < 0.8 * g + 25 && r - b > 40;

/** keep only triangles for which keep(centroid, colour) */
function filterTris(geo: THREE.BufferGeometry, keep: (c: THREE.Vector3, col: [number, number, number]) => boolean, sample: ((u: number, v: number) => [number, number, number]) | null) {
  const idx = geo.index!, pos = geo.attributes.position, uv = geo.attributes.uv;
  const out: number[] = [];
  const c = new THREE.Vector3(), v = new THREE.Vector3();
  for (let t = 0; t < idx.count; t += 3) {
    c.set(0, 0, 0); let u = 0, w = 0;
    for (let k = 0; k < 3; k++) { const i = idx.getX(t + k); c.add(v.fromBufferAttribute(pos, i)); if (uv) { u += uv.getX(i) / 3; w += uv.getY(i) / 3; } }
    c.multiplyScalar(1 / 3);
    const col = sample ? sample(u, w) : ([128, 128, 128] as [number, number, number]);
    if (keep(c, col)) out.push(idx.getX(t), idx.getX(t + 1), idx.getX(t + 2));
  }
  geo.setIndex(out);
}

type Built = {
  root: THREE.Group; fig: THREE.Group; bones: Record<string, THREE.Bone>; body: THREE.SkinnedMesh; ink: THREE.SkinnedMesh;
  headSock: THREE.Object3D; head: THREE.Group | null; headInfo: { top: number; skin: THREE.Color; hair: THREE.Color; r: number } | null;
  ears: THREE.Group; prop: THREE.Group; propTick: ((t: number, dt: number) => void) | null; handTint: THREE.Color; hands: THREE.Group[]; grip: THREE.Group; fan: THREE.Group;
};

export type Api = { /** embed mode: the built figure (member + partner) to add to another scene, and one animation step */ root?: () => THREE.Group | null; tick?: (dt: number) => void; play: () => void; headShot: () => { data: string; x0: number; y1: number; upp: number }; bench: (frames: number) => number; set: (s: Partial<State>) => Promise<void>; state: () => State; info: () => Record<string, number | string>; shot: () => string; dispose: () => void; ready: Promise<void> };

export function createPlanetMini(canvas: HTMLCanvasElement, init: Partial<State> & { /** build only (no renderer, no loop, no WebGL context): the caller adds root() to its own scene and calls tick(dt) (the meadow, ?world=meadow) */ embed?: boolean; /** the plaza: the lighter Bati and hands (LITE_BATI, buildHand lite); ?playerlod=0 ignores it */ lite?: boolean } = {}): Api {
  const { embed, lite: lite0, ...init0 } = init;
  const LITE = !!lite0 && PLAYER_LITE;
  const S: State = { member: 'p1', ear: 'fox', planet: 'jupiter', clip: 'planet', view: 'q3', speed: 1, ink: true, ...init0 };
  const stub = { setSize() {}, setPixelRatio() {}, render() {}, dispose() {}, getPixelRatio: () => 1, getSize: (v: THREE.Vector2) => v, getContext: () => ({ finish() {} }), info: { render: { calls: 0, triangles: 0 } }, outputColorSpace: '', toneMapping: 0 };
  const renderer = embed ? (stub as unknown as THREE.WebGLRenderer) : new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: !!init.transparent });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(init.transparent ? 1 : Math.min(2, window.devicePixelRatio || 1)); // the trip's live avatar: 1x (a 512x384 canvas is enough)
  const scene = new THREE.Scene();
  const skyBg = skyTex(); scene.background = init.transparent ? null : skyBg;
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(0.6, 1.4, 1.0); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
  const controls = new OrbitControls(cam, canvas);
  controls.target.set(0, 0.45, 0); controls.enableDamping = true;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshBasicMaterial({ color: 0x5a4632, transparent: true, opacity: 0.16, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.001; scene.add(ground);

  let B: Built | null = null;
  let lastDt = 1 / 60;
  const heads = new Map<string, { g: THREE.Group; info: NonNullable<Built['headInfo']>; fit?: HeadFit }>();
  const info: Record<string, number | string> = {};

  async function buildBody() {
    const g = await load(`${BASE}/body-robe.glb`);
    const { geo, map } = flatten(g, -90); // Tripo front is +x -> +z
    const bb = geo.boundingBox!;
    const h = bb.max.y - bb.min.y;
    geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    geo.scale(1 / h, 1 / h, 1 / h);
    const sample = map ? texSampler(map) : null;
    // the body's OWN (placeholder) head, measured before it is cut: the native proportions user heads are calibrated against
    // (owner 2026-12-19 round 3: "calibrate against the body's own native head")
    if (sample) {
      const P = geo.attributes.position as THREE.BufferAttribute, uvN = geo.attributes.uv as THREE.BufferAttribute;
      let top = 0, chin = 9, ffront = -9, nf = 0, nb = 0;
      const rs: number[] = [];
      for (let i = 0; i < P.count; i++) top = Math.max(top, P.getY(i));
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), x = P.getX(i); if (y > 0.6 && Math.abs(x) < 0.04 && z > 0.02 && isSkin(sample(uvN.getX(i), uvN.getY(i)))) chin = Math.min(chin, y); }
      for (let i = 0; i < P.count; i++) { const y = P.getY(i), z = P.getZ(i), x = P.getX(i); if (y > chin && y < chin + 0.12 && Math.abs(x) < 0.08) ffront = Math.max(ffront, z); if (y > 0.585 && y < chin - 0.003 && isSkin(sample(uvN.getX(i), uvN.getY(i)))) { rs.push(Math.hypot(x, z + 0.015)); if (Math.abs(x) < 0.02) (z > 0 ? (nf = Math.max(nf, z)) : (nb = Math.min(nb, z))); } }
      rs.sort((a, b) => a - b);
      info.nativeHead = JSON.stringify({ top: +top.toFixed(4), chin: +chin.toFixed(4), faceFront: +ffront.toFixed(4), neckR: +(rs[rs.length >> 1] ?? 0).toFixed(4), neckFront: +nf.toFixed(4), neckBack: +nb.toFixed(4), headH: +(top - chin).toFixed(4) });
    }
    if (S.nativeHead) { /* lab: keep the placeholder head to compare */ } else
    // cut the blank placeholder head (and its neck): everything above the collar that is skin coloured, plus all above NECK_Y+0.02
    filterTris(geo, (c, col) => !(c.y > NECK_Y + 0.025 || (c.y > NECK_Y - 0.045 && Math.abs(c.x) < 0.075 && isSkin(col) && c.z > -0.07)), sample);
    // the collar stays whole (round 3: round 2's open front collar let the jaw sink into the shoulders; the chin now rises
    // clear of the collar on a short body-thick neck, head3dSeat ROBE_BODY)
    // HANDS (client 2026-12-16: fingers crushed / stretched): the baked Tripo hands (skin-coloured, outside the torso,
    // below the cuffs) are removed and replaced by clean code hands on rigid wrist sockets (no skin weights, no stretch)
    const handSum = { L: new THREE.Vector3(), R: new THREE.Vector3() }, handN = { L: 0, R: 0 };
    filterTris(geo, (c, col) => {
      const hand = Math.abs(c.x) > 0.15 && c.y > 0.24 && c.y < 0.43 && isSkin(col) && (col[1] < 0.82 * col[0] || col[0] - col[2] > 85);
      if (hand) { const k = c.x > 0 ? 'L' : 'R'; handSum[k].add(c); handN[k]++; }
      return !hand;
    }, sample);
    const handAt = { L: handN.L ? handSum.L.multiplyScalar(1 / handN.L) : new THREE.Vector3(0.22, 0.33, 0), R: handN.R ? handSum.R.multiplyScalar(1 / handN.R) : new THREE.Vector3(-0.22, 0.33, 0) };
    info.handTrisRemoved = handN.L + handN.R;
    // the body's collar and chest (head seat, user-head-pipeline.md §3a): the collar ring's top, centre and inner radius, the chest front
    {
      const P = geo.attributes.position as THREE.BufferAttribute; let top = 0;
      for (let i = 0; i < P.count; i++) if (Math.hypot(P.getX(i), P.getZ(i)) < 0.14 && P.getY(i) < NECK_Y + 0.03) top = Math.max(top, P.getY(i));
      let cx = 0, cz = 0, n = 0;
      for (let i = 0; i < P.count; i++) if (P.getY(i) > top - 0.02 && Math.hypot(P.getX(i), P.getZ(i)) < 0.14) { cx += P.getX(i); cz += P.getZ(i); n++; }
      cx /= Math.max(1, n); cz /= Math.max(1, n);
      let rIn = 9; for (let i = 0; i < P.count; i++) if (P.getY(i) > top - 0.02) rIn = Math.min(rIn, Math.hypot(P.getX(i) - cx, P.getZ(i) - cz));
      let chest = -9; for (let i = 0; i < P.count; i++) if (P.getY(i) > 0.45 && P.getY(i) < 0.56 && Math.abs(P.getX(i)) < 0.06) chest = Math.max(chest, P.getZ(i));
      COLLAR.top = top; COLLAR.cx = cx; COLLAR.cz = cz; COLLAR.rIn = rIn; COLLAR.chest = chest;
      info.collar = JSON.stringify({ top: +top.toFixed(4), cx: +cx.toFixed(4), cz: +cz.toFixed(4), rIn: +rIn.toFixed(4), chest: +chest.toFixed(4) });
      // the collar / hood rim's front by height at the sides (head seat calibration, ROBE_BODY.rim)
      const rim: [number, number][] = [];
      for (let y = 0.55; y < 0.701; y += 0.01) { let z = -9; for (let i = 0; i < P.count; i++) { const ax = Math.abs(P.getX(i)); if (ax > 0.08 && ax < 0.14 && Math.abs(P.getY(i) - y) < 0.005) z = Math.max(z, P.getZ(i)); } rim.push([+y.toFixed(2), +z.toFixed(3)]); }
      info.rimFront = JSON.stringify(rim);
      geo.computeVertexNormals();
      const Nn = geo.attributes.normal as THREE.BufferAttribute, cp: number[] = [];
      for (let i = 0; i < P.count; i++) { const y = P.getY(i); if (y > 0.55 && y < 0.69 && P.getZ(i) > -0.03 && Math.abs(P.getX(i)) < 0.2) cp.push(P.getX(i), y, P.getZ(i), Nn.getX(i), Nn.getY(i), Nn.getZ(i)); }
      COLLAR_PTS = new Float32Array(cp);
      if (sample) { const uvB = geo.attributes.uv as THREE.BufferAttribute; let by = 0, bz = -9, bl = 9; for (let i = 0; i < P.count; i++) { if (Math.abs(P.getX(i)) > 0.06 || P.getY(i) < 0.45) continue; const c = sample(uvB.getX(i), uvB.getY(i)); if (c[2] > c[0] + 25) { by = Math.max(by, P.getY(i)); bz = Math.max(bz, P.getZ(i)); bl = Math.min(bl, P.getY(i)); } } info.brooch = JSON.stringify({ top: +by.toFixed(4), front: +bz.toFixed(4), low: +bl.toFixed(4) }); }
    }
    geo.computeVertexNormals();
    skinWeights(geo);
    const bones: Record<string, THREE.Bone> = {};
    const list: THREE.Bone[] = [];
    for (const b of BONES) {
      const bone = new THREE.Bone(); bone.name = b.name;
      const pj = b.parent ? BONES.find((x) => x.name === b.parent)!.j : [0, 0, 0];
      bone.position.set(b.j[0] - pj[0], b.j[1] - pj[1], b.j[2] - pj[2]);
      if (b.parent) bones[b.parent].add(bone);
      bones[b.name] = bone; list.push(bone);
    }
    const skel = new THREE.Skeleton(list);
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const body = new THREE.SkinnedMesh(geo, paintMat(map, 0xffffff, { side: THREE.DoubleSide }) /* no skin recolour: the hands are code meshes now, and the recolour painted the robe's light lining as flat skin (user iPad, 2026-12-17) */);
    body.add(bones.root); body.bind(skel);
    const ink = new THREE.SkinnedMesh(geo, inkMat(0.0045));
    ink.bind(skel); body.add(ink);
    const fig = new THREE.Group(); fig.add(body);
    const root = new THREE.Group(); root.add(fig); scene.add(root);
    const headSock = new THREE.Object3D(); headSock.position.set(0, NECK_Y - 0.62 + 0.0, 0); bones.head.add(headSock);
    const hands: THREE.Group[] = []; let gripH = new THREE.Group();
    for (const side of ['L', 'R'] as const) {
      const fb = BONES.find((x) => x.name === `farm_${side}`)!;
      const h = buildHand(side === 'L' ? 1 : -1, false, LITE);
      // out of the cuff along the forearm (joint -> hand centre), so the whole mitten shows below the sleeve
      const dir = new THREE.Vector3(handAt[side].x - fb.j[0], handAt[side].y - fb.j[1], handAt[side].z - fb.j[2]);
      h.position.copy(dir).addScaledVector(dir.clone().normalize(), 0.03); h.scale.setScalar(1.15);
      h.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
      bones[`farm_${side}`].add(h); hands.push(h);
      if (side === 'L') { gripH = buildHand(1, true, LITE); gripH.position.copy(h.position); gripH.quaternion.copy(h.quaternion); gripH.scale.copy(h.scale); gripH.visible = false; bones.farm_L.add(gripH); }
    }
    // the member's idol uchiwa (client 2026-12-17: the MEMBER holds it, not Bati); filled by partnerProp
    const fan = new THREE.Group(); fan.visible = false; fan.rotation.order = 'ZYX'; fig.add(fan); // turn about the stick first, then tilt
    const ears = new THREE.Group(); headSock.add(ears);
    const prop = new THREE.Group(); root.add(prop);
    info.bodyTris = geo.index!.count / 3;
    return { root, fig, bones, body, ink, headSock, head: null, headInfo: null, ears, prop, propTick: null, handTint: new THREE.Color(1, 1, 1), hands, grip: gripH, fan } as Built;
  }

  /** a member's Tripo head: front to +z, the neck (narrowest slice in the lower third) put on the socket, scaled so the skull is the body's head size */
  async function headOf(m: MemberDef): Promise<{ g: THREE.Group; info: { top: number; skin: THREE.Color; hair: THREE.Color; r: number }; fit?: HeadFit }> {
    const hk = `${m.id}:${S.hairCap ?? 0.1}:${S.seatBack ?? ""}:${S.neckShown ?? ""}:${JSON.stringify(S.seatTry ?? null)}`;
    if (heads.has(hk)) return heads.get(hk)!;
    const baseDef = m.fitFrom ? MEMBERS.find((x) => x.id === m.fitFrom) : undefined;
    const bf = baseDef ? (await headOf(baseDef)).fit : undefined;
    const g = await load(m.head);
    const { geo, map } = flatten(g, m.yaw ?? -90);
    const bb = geo.boundingBox!;
    const cx0 = bf?.cx ?? (bb.min.x + bb.max.x) / 2, cz0 = bf?.cz ?? (bb.min.z + bb.max.z) / 2, minY0 = bf?.minY ?? bb.min.y;
    geo.translate(-cx0, -minY0, -cz0);
    const H = bf?.H ?? bb.max.y - bb.min.y;
    geo.scale(1 / H, 1 / H, 1 / H); // 0..1 tall
    // find the neck: narrowest x-extent slice between 0.02 and 0.35 of the height
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const N = 40, ext = Array.from({ length: N }, () => [9, -9]);
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), s = Math.max(0, Math.min(N - 1, Math.floor(y * N))); ext[s][0] = Math.min(ext[s][0], pos.getX(i)); ext[s][1] = Math.max(ext[s][1], pos.getX(i)); }
    // skull width = widest slice in the upper half
    let wmax = 0; for (let s = Math.floor(N * 0.45); s < N; s++) wmax = Math.max(wmax, ext[s][1] - ext[s][0]);
    if (bf) wmax = bf.wmax;
    const sample = map ? texSampler(map) : null;
    // the member's own skin colour (front-most vertices at mid face height, median): skin tests are relative to it,
    // never a fixed light tone (a fixed rule failed dark skin in round h6)
    let ref: [number, number, number] = [200, 150, 120];
    if (bf) ref = bf.ref;
    else if (sample) {
      const uvA = geo.attributes.uv; let zMax = -9; for (let i = 0; i < pos.count; i++) zMax = Math.max(zMax, pos.getZ(i));
      const cand: [number, number, number][] = [];
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y > 0.3 && y < 0.55 && pos.getZ(i) > zMax - 0.12) cand.push(sample(uvA.getX(i), uvA.getY(i))); }
      // round 5: glasses frames (the front-most thing round the eyes) pulled the median dark (e12: skin read as not-skin, its
      // nape stayed in pale shards): the darkest 35 % of the candidates are left out
      if (cand.length) { const Ls = cand.map((c) => c[0] + c[1] + c[2]).sort((x, y) => x - y), lo = Ls[Math.floor(Ls.length * 0.35)]; const cc = cand.filter((c) => c[0] + c[1] + c[2] >= lo); const med = (k: number) => cc.map((c) => c[k]).sort((x, y) => x - y)[Math.floor(cc.length / 2)]; ref = [med(0), med(1), med(2)]; }
    }
    const isSkinM = ([r, g, b]: number[]) => Math.hypot(r - ref[0], g - ref[1], b - ref[2]) < 48 && r >= g && g >= b - 10;
    // the neck's skin is often lit much brighter (or shaded) than the face: same hue, any brightness from 0.6x to 3x
    // (round 3, e08: a bright skin shelf under the hair at the back was neither cut nor trimmed)
    const refL = ref[0] + ref[1] + ref[2] || 1, refC = [ref[0] / refL, ref[1] / refL, ref[2] / refL];
    const isSkinN = (c: number[]) => { if (isSkinM(c)) return true; const L = c[0] + c[1] + c[2]; if (L < 0.6 * refL || L > 3 * refL) return false; return Math.hypot(c[0] / L - refC[0], c[1] / L - refC[1], c[2] / L - refC[2]) < 0.06 && c[0] >= c[1]; };
    // the neck: the narrowest SKIN slice below the cheeks (long hair around the neck does not count; same rule as qa_head.mjs)
    const sk = Array.from({ length: N }, () => [9, -9]);
    if (sample) {
      const uvA = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) { if (!isSkinM(sample(uvA.getX(i), uvA.getY(i)))) continue; const s = Math.max(0, Math.min(N - 1, Math.floor(pos.getY(i) * N))); sk[s][0] = Math.min(sk[s][0], pos.getX(i)); sk[s][1] = Math.max(sk[s][1], pos.getX(i)); }
    }
    let cheekS = 0, cheek = 0;
    for (let s = 0; s < Math.floor(N * 0.7); s++) { const w = sk[s][1] - sk[s][0]; if (w > cheek) { cheek = w; cheekS = s; } }
    // never above the mouth when the eyes are known (R132 hero p2: the slice finder took a slice at the eyes' level, 0.39, for its
    // neck, and the skin cut under it took the whole lower face away: the hair's inside showed through)
    const eyeM = (await headMeta)[m.id] ?? extraMeta[m.id];
    let mouthBefore = 0;
    if (eyeM && !eyeM.flag && sample) { const uvA = geo.attributes.uv; let zMax = -9; for (let i = 0; i < pos.count; i++) zMax = Math.max(zMax, pos.getZ(i)); for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < eyeM.eyeY - 1.0 * eyeM.eyeFrac || y > eyeM.eyeY - 0.6 * eyeM.eyeFrac || pos.getZ(i) < zMax - 0.25) continue; if (isSkinN(sample(uvA.getX(i), uvA.getY(i)))) mouthBefore++; } }
    const sMax = eyeM && !eyeM.flag ? Math.floor((eyeM.eyeY - 0.9 * eyeM.eyeFrac) * N) : cheekS;
    let neckS = eyeM && !eyeM.flag ? Math.max(1, Math.floor((eyeM.eyeY - 1.4 * eyeM.eyeFrac) * N)) : 1, wmin = 9;
    for (let s = 0; s < Math.min(cheekS, sMax); s++) { const w = sk[s][1] - sk[s][0]; if (w > 0 && w < wmin) { wmin = w; neckS = s; } }
    // the neck line: the R head's (a smaller tier), else the one measured by the job and stored with the head (meta.neckY,
    // scripts/head3d/neck.mjs: from the eye line, e2e 2026-12-19 — the skin-slice finder floated hijab / locs / ponytail
    // heads), else the narrowest skin slice below the cheeks (the lab's sample heads)
    const meta0 = (await headMeta)[m.id] ?? extraMeta[m.id];
    const neckY = bf?.neckY ?? meta0?.neckY ?? (neckS + 0.5) / N;
    info[`head_${m.id}_neckFound`] = +((neckS + 0.5) / N).toFixed(3);
    // THE SEAT (owner 2026-12-19, packages/shared head3dSeat.ts): anchored on the head's own neck, skull and jaw, never on
    // the hair box; the R head's seat for its smaller tiers
    // THE SEAT (owner 2026-12-19 round 2, packages/shared head3dSeat.ts): the head's own jaw / face / neck are measured once
    // (the job stores the measure with the head: meta.measure); the placement on the body follows from them and the scale k
    let hm: HeadMeasure | null = meta0?.measure ?? null;
    if (!bf && !hm && S.seatBack !== -1) {
      const skinF = new Uint8Array(pos.count);
      if (sample) { const uvA = geo.attributes.uv; for (let i = 0; i < pos.count; i++) skinF[i] = isSkinM(sample(uvA.getX(i), uvA.getY(i))) ? 1 : 0; }
      const em = (await headMeta)[m.id] ?? extraMeta[m.id];
      hm = measureHead({ pos: pos.array as Float32Array, skin: skinF, neckY, ...(em && !em.flag ? { eyeY: em.eyeY, eyeFrac: em.eyeFrac } : {}) });
    }
    const oldSeat = S.seatBack === -1;
    const cutY = bf?.cutY ?? neckY - NECK_KEEP;
    // drop garment remnants under the chin (non-skin, non-hair-dark at the front below the neck line)
    const cut = (m.cut ?? 0) + neckY + 0.03;
    // garment remnants under the chin: cut ONLY for a head that is flagged (m.cut); cutting by colour took away
    // beards and hijab fabric and opened holes (round 2026-12-16). In production a flagged head is re-drawn instead.
    if (m.cut !== undefined) filterTris(geo, (c, col) => !(c.y < cut && c.z > -0.02 && Math.abs(c.x) < 0.13 && !isSkinM(col)), sample);
    // a short neck (client 2026-12-17: 'the neck/collar is a crushed blob'): the head's own long neck stump hung over the
    // robe's collar as flat skin wedges; keep only a short neck below the narrowest slice, the collar does the rest
    // the head's own neck never shows (round 2): skin below the jaw is cut; the collar and the body's short neck make the join
    filterTris(geo, (c, col) => !(c.y < cutY && isSkinM(col)), sample);
    // CLOSE THE HEAD (client 2026-12-16: from below the chin was see-through): every open boundary loop left by the
    // garment cut (or by Tripo) is capped with a fan of triangles painted with the member's own skin texel
    if (sample) {
      const uvA = geo.attributes.uv as THREE.BufferAttribute; let su = 0.5, sv = 0.5, best = 1e9;
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); const col = sample(uvA.getX(i), uvA.getY(i)); if (!isSkinM(col)) continue; const dd = Math.abs(y - (neckY + 0.06)) + Math.abs(pos.getX(i)); if (dd < best) { best = dd; su = uvA.getX(i); sv = uvA.getY(i); } }
      // round 4: with no neck the only cap is the no-neck cut's own (this early flat cap of the garment cut lay as a pale plate
      // under the head, e13)
      const noNeckLater = !oldSeat && !!hm?.eye && (S.seatTry?.eyeH ?? ROBE_BODY.eyeH) != null;
      info[`head_${m.id}_capped`] = noNeckLater ? 0 : capHoles(geo, su, sv, -0.002, wmin * 0.75);
      info[`head_${m.id}_open`] = openEdges(geo);
    }
    // colours: skin = face front middle; hair = top
    let skin = new THREE.Color(0.95, 0.75, 0.6), hair = new THREE.Color(0.25, 0.18, 0.12);
    if (sample) {
      const uv = geo.attributes.uv, P = geo.attributes.position as THREE.BufferAttribute;
      const sk: number[][] = [], hr: number[][] = [];
      for (let i = 0; i < P.count; i++) {
        const y = P.getY(i), z = P.getZ(i), x = P.getX(i);
        const col = sample(uv.getX(i), uv.getY(i));
        if (y > neckY + 0.12 && y < neckY + 0.3 && z > 0 && Math.abs(x) < 0.08 && isSkinM(col)) sk.push(col);
        if (y > 0.93) hr.push(col);
      }
      const avg = (a: number[][]) => (a.length ? a.reduce((s, c) => [s[0] + c[0], s[1] + c[1], s[2] + c[2]], [0, 0, 0]).map((v) => v / a.length / 255) : null);
      const a = avg(sk), b = avg(hr);
      if (a) skin = new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
      if (b) hair = new THREE.Color().setRGB(b[0], b[1], b[2], THREE.SRGBColorSpace);
    }
    // target: skull width = 0.37 of the figure height (the chibi 2-head look), neck at the socket
    // HEAD SIZE GATE: size by the FACE (interocular distance measured on the clean front view, heads/meta.json from
    // head_meta.py), never by the hair box (an afro/hijab/braids box made faces 37% apart). Solve k so that
    // interocular / eye-to-feet = R_TARGET (the approved 2D robe chibi, d2 i2-uranus-gpt: 0.183) when standing.
    const meta = (await headMeta)[m.id] ?? extraMeta[m.id];
    const lift = m.lift ?? 0.005, S0 = NECK_Y + lift;
    // the body frame the seat uses (lab: S.seatTry overrides any of its numbers)
    const BODY: BodyFrame = { ...ROBE_BODY, ...Object.fromEntries(Object.entries(S.seatTry ?? {}).filter(([, v]) => typeof v === 'number')) };
    const byEye = !!(hm?.eye && BODY.eyeH != null) && !oldSeat;
    let k = (0.41 / wmax) * (m.scale ?? 1);
    if (meta && !meta.flag) {
      // eye height above the feet = (new seat) the chin's height (collar top − overlap) + (eyeY − jawY)·k; (old) S0 + (eyeY − neckY)·k
      // round 4 (by the eyes): the eye line is at BODY.eyeH, so the face-size rule is simply interocular = R_TARGET * eyeH
      const kk = byEye ? (R_TARGET * BODY.eyeH!) / meta.eyeFrac : hm && !oldSeat ? (R_TARGET * (ROBE_BODY.collarTop + ROBE_BODY.chinLift)) / (meta.eyeFrac - R_TARGET * (meta.eyeY - hm.jawY)) : (R_TARGET * S0) / (meta.eyeFrac - R_TARGET * (meta.eyeY - neckY));
      // out of range (a hijab drape or long locs below the chin: the eye-to-bottom rule does not hold): the skull width,
      // still corrected by the closed-loop render fit (scripts/head3d/fit.mjs; e2e test 2026-12-19: e04 hijab, e09 locs)
      if (kk > 0.2 && kk < 1.2) k = kk * (meta.fit ?? 1) * (m.scale ?? 1); else ((k *= meta.fit ?? 1), (info[`head_${m.id}_flag`] = 'size fallback'));
    } else info[`head_${m.id}_flag`] = meta?.flag ?? 'no eye measure';
    if (bf) k = bf.k;
    info[`head_${m.id}_k`] = +k.toFixed(3);
    let seat: { x: number; y: number; z: number } = bf?.seat ?? { x: 0, y: neckY, z: 0 };
    let neckTrim: HeadFit['neckTrim'] = bf?.neckTrim ?? null;
    if (!bf && hm && !oldSeat) {
      const st: Seat = seatOnBody(hm, k, BODY);
      seat = { x: st.x, y: st.y, z: st.z };
      // the cut's level: the skin chin, never a beard's bottom (round 5, e08: cut under its beard, the head's own thick neck stayed
      // behind it): no lower than CHIN_IO[1] interoculars under the eyes, as the seat's chin point
      // a jaw the profile did not find, or one the eye-line clamp held at its HIGH end (the mouth), is not trusted: the cut then goes
      // at the lowest plausible chin (CHIN_IO[1] interoculars under the eyes). R132 hero (p2, an old lab head with no clear jaw
      // step): its cut went through the mouth, the hair's inside showed where the lower face had been
      const jawLow = hm.eye ? hm.eye.y - CHIN_IO[1] * hm.eye.frac : hm.jawY;
      const jawTrusted = hm.jawFound && !(hm.jawClamped && hm.eye && hm.jawY >= hm.eye.y - CHIN_IO[0] * hm.eye.frac - 1e-6);
      const jawCut = byEye && hm.eye ? (jawTrusted ? Math.max(hm.jawY, jawLow) : jawLow) : hm.jawY;
      info[`head_${m.id}_jawTrusted`] = jawTrusted ? 1 : 0;
      neckTrim = { y0: jawCut, cut: st.cutY, cx: st.neckAxis.x, cz: st.neckAxis.z, r: st.neckRMax, ...(byEye ? { plane: { zF: hm.face.front, drop: S.seatTry?.drop ?? NO_NECK.drop, slope: S.seatTry?.slope ?? NO_NECK.slope } } : {}) };
      const q = seatQa(st);
      info[`head_${m.id}_seat`] = JSON.stringify({ clamp: hm.jawClamped, push: +st.world.rimPush.toFixed(4), face: +st.world.faceOverChest.toFixed(4), chin: +st.world.chinGap.toFixed(4), neck: +st.world.neckFrac.toFixed(3), rim: +st.world.rimClear.toFixed(4), jaw: hm.jawFound, eyeH: +st.world.eyeH.toFixed(4), plane: +st.world.plane.toFixed(4), cranium: +st.world.cranium.toFixed(4), ears: !!hm.eye?.earsFound, raise: +st.world.chinRaise.toFixed(4), qa: q.fails.join('; ') || 'ok' });
    }
    // the neck trimmed to the BODY's neck: skin under the jaw squeezed to the body's neck radius, cut just inside the collar
    // ROUND 4, NO NECK (owner 2026-12-19: "no neck at all: cut the head cleanly, close the hole, seat it right on the body"):
    // every skin triangle under a smooth cut surface is removed: just under the chin in front, rising toward the back of
    // the head along the jaw line to under the ears (a beard, a hijab, hair stay: they are not skin); the opening is closed by
    // a dished cap (its centre tucked up into the head) painted with the jaw's own skin
    if (neckTrim?.plane && sample) {
      const nt = neckTrim, pl = nt.plane!;
      let uvB = geo.attributes.uv as THREE.BufferAttribute, pa = geo.attributes.position as THREE.BufferAttribute;
      const yc = (z: number) => nt.y0 - pl.drop + pl.slope * Math.max(0, pl.zF - z);
      // skin by hue at ANY brightness near the neck (a brightly lit neck-back stood as a plate under e13's ponytail)
      const isSkinL = (c: number[]) => { const L = c[0] + c[1] + c[2]; if (L < 0.9 * refL || c[0] < c[1]) return false; return Math.hypot(c[0] / L - refC[0], c[1] / L - refC[1], c[2] / L - refC[2]) < 0.05; };
      const hc: number[][] = []; for (let i = 0; i < pa.count; i++) if (pa.getY(i) > 0.9) hc.push(sample(uvB.getX(i), uvB.getY(i)));
      const hmed = (q: number) => (hc.length ? hc.map((c) => c[q]).sort((a, b) => a - b)[hc.length >> 1] : -999);
      const hRef = [hmed(0), hmed(1), hmed(2)];
      const hairLike = (c: number[]) => c[0] + c[1] + c[2] < 0.6 * refL || Math.hypot(c[0] - hRef[0], c[1] - hRef[1], c[2] - hRef[2]) < 110 || c[1] > c[0] || c[2] > c[0];
      // skin under the cut goes, within NECK_REACH of the neck (further out a skin-hued texel is hair: e10's blonde ponytail)
      info[`head_${m.id}_clipped`] = clipTris(geo, (x, y, z) => y - yc(z), (c, col) => (isSkinN(col) || isSkinL(col)) && Math.hypot(c.x - nt.cx, c.z - nt.cz) < NECK_REACH, sample);
      uvB = geo.attributes.uv as THREE.BufferAttribute; pa = geo.attributes.position as THREE.BufferAttribute;
      // well under the cut, whatever is not hair goes too: Tripo's shirt / shoulder remnants (a pale plate under e13's ponytail,
      // a white crumb behind e02, orange bits behind e05) were hidden inside the robe while the head sat low, and stood out
      // once it sat right. Hair = darker than the skin, or the crown's own colour (blonde / ginger curls stay), or a cool drape
      filterTris(geo, (c, col) => !(c.y < yc(c.z) - UNDER_CUT && !hairLike(col)), sample);
      // and the crumbs: small islands left wholly under the cut (bits of collar / neck the colour rules missed: e05, e11)
      {
        const ix = geo.index!.array as ArrayLike<number>, par = new Int32Array(pa.count).map((_, i) => i);
        const f = (i: number): number => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
        for (let t = 0; t < ix.length; t += 3) { const a = f(ix[t]), b = f(ix[t + 1]), c = f(ix[t + 2]); par[b] = a; par[f(c)] = a; }
        const cnt = new Map<number, number>(), above = new Set<number>(), notSkin = new Set<number>(), uvC = geo.attributes.uv as THREE.BufferAttribute;
        for (let t = 0; t < ix.length; t += 3) {
          const r = f(ix[t]); cnt.set(r, (cnt.get(r) ?? 0) + 1);
          for (let q = 0; q < 3; q++) { const i = ix[t + q]; if (pa.getY(i) > yc(pa.getZ(i)) + 0.03) above.add(r); }
          const col = sample((uvC.getX(ix[t]) + uvC.getX(ix[t + 1]) + uvC.getX(ix[t + 2])) / 3, (uvC.getY(ix[t]) + uvC.getY(ix[t + 1]) + uvC.getY(ix[t + 2])) / 3);
          const L = col[0] + col[1] + col[2];
          if (!(isSkinN(col) || isSkinL(col) || L > 1.8 * refL)) notSkin.add(r); // hair curls / beard islands stay
        }
        const out: number[] = []; let crumbs = 0;
        for (let t = 0; t < ix.length; t += 3) { const r = f(ix[t]); if ((cnt.get(r) ?? 0) <= CRUMB && !above.has(r) && !notSkin.has(r)) { crumbs++; continue; } out.push(ix[t], ix[t + 1], ix[t + 2]); }
        geo.setIndex(out); info[`head_${m.id}_crumbs`] = crumbs;
      }
      let su = 0.5, sv = 0.5, best = 1e9;
      // the cap / stub texel: the lit front of the chin (round 5: a texel under the jaw was in shadow, e12's stub read brown)
      for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y < nt.y0 + 0.04 || y > nt.y0 + 0.14 || Math.abs(pa.getX(i) - nt.cx) > 0.06) continue; const col = sample(uvB.getX(i), uvB.getY(i)); if (!isSkinN(col)) continue; const dd = -pa.getZ(i); if (dd < best) { best = dd; su = uvB.getX(i); sv = uvB.getY(i); } }
      // only the cut's own rim is closed (a loop also running along a hair edge fanned skin shards out behind: e13, e05)
      info[`head_${m.id}_noNeckCaps`] = capHoles(geo, su, sv, 0.01, 0.3, (x, y, z) => Math.abs(y - yc(z)) < 0.04);
      info[`head_${m.id}_open`] = openEdges(geo);
      // AGAINST FLOATING (owner round 5): a short neck of the BODY's size (never the head's own thick one) from inside the collar
      // up into the head, painted with the face's own skin texel, so the head is visibly seated from the front / side / 3-4
      if ((S.seatTry?.stub ?? NO_NECK.stub) && hm) {
        const toHead = (W: number) => (W - NECK_Y - lift) / k + seat.y;
        const yTop = nt.y0 - pl.drop + 0.03, yBot = toHead(ROBE_BODY.collarTop - 0.035);
        if (yBot < yTop) addNeckStub(geo, nt.cx, nt.cz, nt.r, yBot, yTop, su, sv);
      }
      // QA (round 5): the head's lowest point over the collar (world, before the stub; > 0 = would float without it), the cut's
      // highest point behind the neck centre over the chin cut (> 0 = the nape is cut)
      {
        info[`head_${m.id}_float`] = +(((nt.y0 - pl.drop - seat.y) * k + lift + NECK_Y) - ROBE_BODY.collarTop).toFixed(4);
        info[`head_${m.id}_napeCut`] = +(yc(nt.cz - 0.3) - yc(nt.cz)).toFixed(4); }
    } else if (neckTrim && sample) {
      const nt = neckTrim, uvA = geo.attributes.uv, pa = geo.attributes.position as THREE.BufferAttribute;
      filterTris(geo, (c, col) => !(c.y < nt.cut && isSkinN(col)), sample);
      const ok = new Uint8Array(pa.count);
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i);
        if (y >= nt.y0 + NAPE_RISE) continue;
        const col = sample(uvA.getX(i), uvA.getY(i));
        if (!isSkinN(col)) continue;
        // far out from the neck it is hair, never the neck (a blonde ponytail hanging at the back has the skin's own hue:
        // pulled into the neck it tore into long spikes, e10); a head's own neck-back / shoulder skin stays within NECK_REACH
        // (head units), eased out over the next 0.04 (no torn edge, d01)
        const rr = Math.hypot(pa.getX(i) - nt.cx, pa.getZ(i) - nt.cz);
        if (rr > NECK_REACH + 0.04) continue;
        ok[i] = rr <= NECK_REACH ? 255 : Math.round(255 * (1 - (rr - NECK_REACH) / 0.04));
      }
      for (let i = 0; i < pa.count; i++) {
        if (!ok[i]) continue;
        const y = pa.getY(i), wR = ok[i] / 255;
        const dx = pa.getX(i) - nt.cx, dz = pa.getZ(i) - nt.cz, r = Math.hypot(dx, dz);
        // full below the jaw line, blended over the first 0.03 (no step at the chin)
        // round 3 (e08: a wide skin shelf stood out under the hair at the back): above the jaw the nape follows a CONE that
        // opens upward from the body's neck (radius nt.r at the jaw, + NAPE_SLOPE per head unit up), straight behind the
        // neck centre fully, easing off toward the sides (ears and cheeks are never pulled)
        if (y < nt.y0) {
          const w = wR * Math.min(1, (nt.y0 - y) / 0.03 + 0.5);
          if (r > nt.r) { const f = 1 - w * (1 - nt.r / r); pa.setX(i, nt.cx + dx * f); pa.setZ(i, nt.cz + dz * f); }
        } else if (dz < 0) {
          const b = -dz / Math.max(r, 1e-6), rT = nt.r + (y - nt.y0) * NAPE_SLOPE + (1 - b) * 0.3;
          if (r > rT) { const f = 1 - wR * (1 - rT / r); pa.setX(i, nt.cx + dx * f); pa.setZ(i, nt.cz + dz * f); }
        }
      }
      pa.needsUpdate = true;
      if (sample) { const uvB = geo.attributes.uv as THREE.BufferAttribute; let su = 0.5, sv = 0.5, best = 1e9; for (let i = 0; i < pa.count; i++) { const col = sample(uvB.getX(i), uvB.getY(i)); if (!isSkinM(col)) continue; const dd = Math.abs(pa.getY(i) - nt.y0); if (dd < best) { best = dd; su = uvB.getX(i); sv = uvB.getY(i); } } capHoles(geo, su, sv, -0.002, nt.r * 2); }
    }
    // QA (R132 hero fix): how much of the MOUTH band (0.6-1.0 interoculars under the eyes, the front half) is still there after the
    // head's processing; the hero check (scripts/head3d/hero-check.mjs) fails under 0.9. A cut through the face shows here first.
    if (eyeM && !eyeM.flag && sample) {
      const band = (g: THREE.BufferGeometry) => {
        const P = g.attributes.position as THREE.BufferAttribute, U = g.attributes.uv as THREE.BufferAttribute, ix = g.index ? (g.index.array as ArrayLike<number>) : null;
        const used = new Uint8Array(P.count); if (ix) for (let t = 0; t < ix.length; t++) used[ix[t]] = 1; else used.fill(1);
        let zMax = -9; for (let i = 0; i < P.count; i++) if (used[i]) zMax = Math.max(zMax, P.getZ(i));
        let n = 0; for (let i = 0; i < P.count; i++) { if (!used[i]) continue; const y = P.getY(i); if (y < eyeM.eyeY - 1.0 * eyeM.eyeFrac || y > eyeM.eyeY - 0.6 * eyeM.eyeFrac || P.getZ(i) < zMax - 0.25) continue; if (isSkinN(sample(U.getX(i), U.getY(i)))) n++; }
        return n;
      };
      info[`head_${m.id}_mouthKept`] = mouthBefore > 0 ? +(band(geo) / mouthBefore).toFixed(3) : 1;
    }
    geo.translate(-seat.x, -seat.y, -seat.z);
    geo.scale(k, k, k);
    geo.translate(0, lift, 0.0);
    // CLEARANCE (owner round 3: "the jaw never inside the shoulders / collar"; round 4: the mesh clamp): the least signed
    // distance from the face's SKIN (from the no-neck cut up; a beard may rest on the collar, as e03's does) ahead of the neck to
    // the body's collar / shoulder vertices; under CLEAR_MIN the head is lifted until it clears (the lift is part of the seat,
    // so every tier gets it; the job flags a lift over SEAT_LIMITS.chinRaise)
    if (hm && !oldSeat && !bf && COLLAR_PTS && sample) {
      const pa = geo.attributes.position as THREE.BufferAttribute, uvD = geo.attributes.uv as THREE.BufferAttribute, C = COLLAR_PTS;
      const yJ = (hm.jawY - (byEye ? NO_NECK.drop : 0) - seat.y) * k + lift;
      const pts: number[] = [];
      for (let i = 0; i < pa.count; i += 2) {
        const y = pa.getY(i); if (y < yJ - 1e-4 || y > yJ + 0.12) continue;
        if (pa.getZ(i) < ROBE_BODY.collarZ + ROBE_BODY.neckR * 1.15) continue; // the face ahead of the neck and of the neck stub (the nape may rest on the hood)
        if (!isSkinN(sample(uvD.getX(i), uvD.getY(i)))) continue;
        pts.push(pa.getX(i), y, pa.getZ(i));
      }
      const clear = (dy: number) => {
        let dmin = 9;
        for (let q = 0; q < pts.length; q += 3) {
          const x = pts[q], wy = pts[q + 1] + dy + NECK_Y, z = pts[q + 2];
          let best = 9, bj = 0;
          for (let j = 0; j < C.length; j += 6) { const d = Math.hypot(C[j] - x, C[j + 1] - wy, C[j + 2] - z); if (d < best) { best = d; bj = j; } }
          const side = (x - C[bj]) * C[bj + 3] + (wy - C[bj + 1]) * C[bj + 4] + (z - C[bj + 2]) * C[bj + 5];
          dmin = Math.min(dmin, side < 0 && best < 0.03 ? -best : best);
        }
        return dmin;
      };
      let dy = 0, c0 = clear(0), c = c0;
      for (let it = 0; it < 4 && byEye && c < CLEAR_MIN; it++) { dy += CLEAR_MIN - c; c = clear(dy); }
      if (dy > 0) { geo.translate(0, dy, 0); seat = { ...seat, y: seat.y - dy / k }; }
      info[`head_${m.id}_clear`] = +c.toFixed(4);
      info[`head_${m.id}_clear0`] = +c0.toFixed(4);
      info[`head_${m.id}_clearLift`] = +dy.toFixed(4);
      info.collarPts = C.length / 6;
    }
    // PERCEPTUAL GATE (client 2026-12-16): people read the whole head silhouette, not only the face. The face keeps its
    // size; hair volume beyond the skull is squeezed radially toward the skull so the silhouette is at most HAIR_CAP over
    // the standard (a short-hair head: half-width 2.1 x interocular). Long hair / braids below the chin get a longer cap.
    let top = (1 - seat.y) * k;
    let squeeze: [number, number] = [1, 1];
    if (meta && !meta.flag && S.hairCap !== 0) {
      const io = meta.eyeFrac * k, eyeL = (meta.eyeY - seat.y) * k + lift;
      const C = new THREE.Vector3(0, eyeL + 0.25 * io, 0);
      const R0 = 1.75 * io, Rcap = 2.1 * io * (1 + (S.hairCap ?? 0.1)), Rdown = 3.0 * io;
      const pa = geo.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
      let up = 0, dn = 0;
      for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).sub(C); const r = v.length(); if (v.y > -0.6 * R0) up = Math.max(up, r); else dn = Math.max(dn, r); }
      const cu = bf ? bf.cu : up > Rcap ? (Rcap - R0) / (up - R0) : 1, cd = bf ? bf.cd : dn > Rdown ? (Rdown - R0) / (dn - R0) : 1;
      squeeze = [cu, cd];
      if (cu < 1 || cd < 1) {
        for (let i = 0; i < pa.count; i++) {
          v.fromBufferAttribute(pa, i).sub(C); const r = v.length(); if (r <= R0) continue;
          const w = Math.min(1, Math.max(0, (-v.y / R0 - 0.3) / 0.6)); // 0 on the head, 1 below the chin
          const c = cu * (1 - w) + cd * w;
          v.multiplyScalar((R0 + (r - R0) * c) / r).add(C); pa.setXYZ(i, v.x, v.y, v.z);
        }
        pa.needsUpdate = true;
        info[`head_${m.id}_hairSqueeze`] = `${cu.toFixed(2)}/${cd.toFixed(2)}`;
      }
      geo.computeBoundingBox(); const bb2 = geo.boundingBox!;
      top = bb2.max.y;
      info[`head_${m.id}_silW_io`] = +((bb2.max.x - bb2.min.x) / io).toFixed(2);
    }
    geo.computeVertexNormals();
    if (map) map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(geo, paintMat(map, 0xffffff, { side: THREE.DoubleSide }));
    const inkM = new THREE.Mesh(geo, inkMat(0.004));
    const grp = new THREE.Group(); grp.add(mesh, inkM);
    // closed smiling eyes (the lying Jupiter pose, client pick 2026-12-17): two painted patches in the member's own skin
    // colour with a happy closed-eye arc, put on the face by rays at the measured eye positions (heads/meta.json)
    if (meta && !meta.flag) {
      const io = meta.eyeFrac * k, ey = (meta.eyeY - seat.y) * k + lift;
      const c = document.createElement('canvas'); c.width = 128; c.height = 96; const x = c.getContext('2d')!;
      const sk = skin.clone().convertLinearToSRGB(); const g = x.createRadialGradient(64, 50, 8, 64, 50, 60);
      g.addColorStop(0, `rgba(${Math.round(sk.r * 255)},${Math.round(sk.g * 255)},${Math.round(sk.b * 255)},1)`); g.addColorStop(0.78, `rgba(${Math.round(sk.r * 255)},${Math.round(sk.g * 255)},${Math.round(sk.b * 255)},1)`); g.addColorStop(1, `rgba(${Math.round(sk.r * 255)},${Math.round(sk.g * 255)},${Math.round(sk.b * 255)},0)`);
      x.fillStyle = g; x.beginPath(); x.ellipse(64, 50, 60, 44, 0, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#3a2118'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.arc(64, 66, 30, 1.18 * Math.PI, 1.82 * Math.PI); x.stroke();
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const shut = new THREE.Group(); shut.name = 'closedEyes'; shut.visible = false;
      const rc = new THREE.Raycaster();
      for (const sd of [1, -1]) {
        const ex = sd * io / 2; rc.set(new THREE.Vector3(ex, ey, 5), new THREE.Vector3(0, 0, -1)); const hit = rc.intersectObject(mesh)[0];
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(io * 0.98, io * 0.74), new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
        pl.position.set(ex, ey, (hit ? hit.point.z : 0) + 0.004); if (hit?.face) pl.lookAt(pl.position.clone().add(hit.face.normal.clone().setZ(Math.max(0.6, hit.face.normal.z)).normalize()));
        shut.add(pl);
      }
      grp.add(shut);
    }
    const res = { g: grp, info: { top, skin, hair, r: (wmax * k) / 2 }, fit: { minY: minY0, cx: cx0, cz: cz0, H, wmax, ref, neckY, k, cu: squeeze[0], cd: squeeze[1], seat, cutY, neckTrim } as HeadFit };
    heads.set(hk, res);
    info[`head_${m.id}_tris`] = geo.index!.count / 3;
    return res;
  }

  function setEars(kind: EarKind) {
    if (!B) return;
    B.ears.clear();
    const hi = B.headInfo;
    if (!hi) return;
    const fur = new THREE.MeshLambertMaterial({ color: hi.hair.clone().multiplyScalar(1.05) });
    const inner = new THREE.MeshLambertMaterial({ color: new THREE.Color(0xf2b9b0) });
    const s = earSpec(kind);
    const tmp = new THREE.Group();
    const scale = ({ fox: 1.7, cat: 1.8, rabbit: 1.35, bear: 1.9, hamster: 2.2 } as Record<EarKind, number>)[kind]; // ears sized for the chibi head
    for (const side of [1, -1]) {
      const e = buildEar(kind, fur, inner);
      e.scale.setScalar(scale);
      const ang = (side * (s.spread / 0.07) * 0.55);
      // on the head's dome: from the socket, up to the top, tilted out
      const r = hi.r * 0.92;
      e.position.set(Math.sin(ang) * r, hi.top - r + Math.cos(ang) * r - s.sink * scale - 0.01, -0.02);
      e.rotation.z = -ang * 1.05 - side * s.tilt * 0.35;
      e.rotation.x = -0.12;
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(s.w * 0.62, 12, 8), fur); tuft.scale.set(1.25, 0.55, 0.9); tuft.position.y = 0.004; e.add(tuft);
      e.position.y -= 0.008;
      e.userData.side = side;
      tmp.add(e);
    }
    B.ears.add(bake(tmp));
  }

  // ---------- props ----------
  function clearProp() {
    if (!B) return;
    B.prop.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    B.prop.clear();
    B.bones.farm_L.children.filter((c) => c.userData.prop).forEach((c) => B!.bones.farm_L.remove(c));
    B.bones.farm_R.children.filter((c) => c.userData.prop).forEach((c) => B!.bones.farm_R.remove(c));
    B.bones.chest.children.filter((c) => c.userData.prop).forEach((c) => B!.bones.chest.remove(c));
    B.headSock.children.filter((c) => c.userData.prop).forEach((c) => B!.headSock.remove(c));
    B.fig.children.filter((c) => c.userData.prop).forEach((c) => B!.fig.remove(c));
    B.root.children.filter((c) => c.userData.prop).forEach((c) => B!.root.remove(c));
    sat = null;
    B.propTick = null;
    B.fan.visible = false; B.grip.visible = false; B.hands[0].visible = true;
  }

  const wingTexP = new THREE.TextureLoader().loadAsync(`${BASE}/wings.webp`).then((t) => { t.colorSpace = THREE.SRGBColorSpace; return t; }).catch(() => null);

  async function jupiterProp() {
    const b = B!;
    const tex = await wingTexP;
    // wings: the painted pair cut in two halves, each a slightly curved plane hinged at the spine (chest bone)
    const back = new THREE.Group(); back.userData.prop = 1; back.position.set(0, 0.02, -0.11); b.bones.chest.add(back);
    const mkWing = (side: number) => {
      const h = 0.92, w = h * 0.727;
      const geo = new THREE.PlaneGeometry(w, h, 8, 6);
      geo.translate(w / 2 - 0.01, 0.13, 0);
      const p = geo.attributes.position as THREE.BufferAttribute, uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i); p.setZ(i, -0.12 * (x / w) ** 2);
        // the texture's right half for side=+1 (seen from behind, the character's left is on the right of the back view)
        uv.setX(i, 0.5 - uv.getX(i) * 0.5);
      }
      geo.computeVertexNormals();
      const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.92, alphaTest: 0.4, side: THREE.DoubleSide, depthWrite: false, color: tex ? 0xffffff : 0xb3423a });
      const m = new THREE.Mesh(geo, mat);
      const hinge = new THREE.Group(); hinge.add(m);
      hinge.scale.x = side; // mirror the left wing
      hinge.rotation.z = side * 0.05;
      return hinge;
    };
    const L = mkWing(1), R = mkWing(-1);
    back.add(L, R);
    // antennae: two curly painted tubes from the head top
    const antMat = new THREE.MeshLambertMaterial({ color: 0x3a2a22 });
    const tip = new THREE.MeshLambertMaterial({ color: 0xd9a93a }); // gold tips (soft Jupiter mood, client 2026-12-16)
    const hi = b.headInfo;
    const antG = new THREE.Group();
    for (const side of [1, -1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector3(side * (0.02 + 0.05 * t + (t > 0.7 ? 0.03 * Math.sin((t - 0.7) * 14) : 0)), 0.17 * t, 0.02 + 0.02 * t + (t > 0.7 ? -0.025 * (1 - Math.cos((t - 0.7) * 14)) : 0))); }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.006, 6), antMat);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), tip); ball.position.copy(pts[pts.length - 1]);
      const a = new THREE.Group(); a.add(tube, ball);
      a.position.set(side * 0.04, (hi?.top ?? 0.35) - 0.035, 0.03);
      antG.add(a);
    }
    const ant = bake(antG); ant.userData.prop = 1; b.headSock.add(ant);
    // scroll hugged in both arms (on the chest, in front)
    const paper = new THREE.MeshLambertMaterial({ color: 0xe9dcbc });
    const cord = new THREE.MeshLambertMaterial({ color: 0xa7322a });
    const sc = new THREE.Group(); sc.userData.prop = 1;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 16), paper);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.006, 6, 16), cord); band.rotation.x = Math.PI / 2;
    const end1 = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshLambertMaterial({ color: 0xc9b48a })); end1.position.y = 0.1; end1.rotation.x = -Math.PI / 2;
    sc.add(roll, band, end1);
    const scm = bake(sc); scm.userData.prop = 1;
    scm.position.set(0.0, 0.04, 0.12); scm.rotation.z = 0.55; scm.rotation.x = 0.15;
    b.bones.chest.add(scm);
    b.propTick = (t) => {
      // flap: 3 strokes then a glide (the 2D Jupiter rhythm), 2.4 s cycle
      const c = (t % 2.4) / 2.4;
      const flap = c < 0.6 ? Math.sin(c / 0.6 * Math.PI * 3) : 0.15 * Math.sin((c - 0.6) / 0.4 * Math.PI);
      const open = 0.35 + 0.55 * flap; // rotation about y: 0 = flat back, + = folding toward the back
      L.rotation.y = -open; R.rotation.y = open;
    };
  }

  async function uranusProp() {
    const b = B!;
    // one InstancedMesh (one painted cream texture tinted per balloon) + one ink + one LineSegments for all strings
    const cols = ['#b8372f', '#f1e6c9', '#2f56a6', '#c9443a', '#eadbb2'];
    const hand = new THREE.Object3D(); hand.userData.prop = 1; hand.position.set(-0.075, -0.115, 0.0);
    b.bones.farm_R.add(hand);
    const rests = [[-0.08, 0.5, 0], [-0.25, 0.42, 0.04], [0.06, 0.45, -0.05], [-0.17, 0.64, -0.06], [-0.01, 0.66, 0.05]];
    const N = rests.length;
    let geo: THREE.BufferGeometry = new THREE.SphereGeometry(0.115, 24, 18);
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) { const y = p.getY(k); const pinch = 1 - 0.18 * Math.max(0, -y / 0.1) ** 3; p.setY(k, y * 1.15 - (y < 0 ? 0.012 * (y / 0.1) ** 2 : 0)); p.setX(k, p.getX(k) * pinch); p.setZ(k, p.getZ(k) * pinch); }
    const knot = new THREE.ConeGeometry(0.014, 0.022, 8); knot.rotateX(Math.PI); knot.translate(0, -0.132, 0);
    geo = mergeGeometries([geo.toNonIndexed(), knot.toNonIndexed()])!;
    geo.computeVertexNormals();
    const mat = paintMat(balloonTex('#d8d0c0', '#ffffff', '#8a8070', 7));
    const inst = new THREE.InstancedMesh(geo, mat, N);
    const ink = new THREE.InstancedMesh(geo, inkMat(0.004), N);
    cols.forEach((c, i) => inst.setColorAt(i, new THREE.Color(c).multiplyScalar(1.25)));
    inst.frustumCulled = false; ink.frustumCulled = false;
    b.prop.add(inst, ink);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    const strings = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x4a3a30 })); strings.frustumCulled = false; b.prop.add(strings);
    const st = rests.map((r) => ({ rest: new THREE.Vector3(...r), vel: new THREE.Vector3(), pos: new THREE.Vector3() }));
    const hp = new THREE.Vector3(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
    let first = true;
    b.propTick = (t, dt) => {
      hand.getWorldPosition(hp);
      b.prop.worldToLocal(hp);
      const sp = sg.attributes.position as THREE.BufferAttribute;
      st.forEach((bl, i) => {
        // spring toward (hand + rest) with a buoyant sway; the string runs from the hand to the knot
        const target = hp.clone().add(bl.rest).add(new THREE.Vector3(Math.sin(t * 1.3 + i) * 0.02, Math.sin(t * 0.9 + i * 2) * 0.012, Math.cos(t * 1.1 + i) * 0.02));
        if (first) bl.pos.copy(target);
        const acc = target.clone().sub(bl.pos).multiplyScalar(28).sub(bl.vel.clone().multiplyScalar(5));
        bl.vel.addScaledVector(acc, Math.min(dt, 0.05)); bl.pos.addScaledVector(bl.vel, Math.min(dt, 0.05));
        const d = bl.pos.clone().sub(hp);
        e.set(Math.atan2(d.z, d.y) * 0.8, 0, -Math.atan2(d.x, d.y) * 0.8); q.setFromEuler(e);
        M.compose(bl.pos, q, one); inst.setMatrixAt(i, M); ink.setMatrixAt(i, M);
        const knotW = new THREE.Vector3(0, -0.14, 0).applyQuaternion(q).add(bl.pos);
        sp.setXYZ(i * 2, hp.x, hp.y, hp.z); sp.setXYZ(i * 2 + 1, knotW.x, knotW.y, knotW.z);
      });
      inst.instanceMatrix.needsUpdate = true; ink.instanceMatrix.needsUpdate = true; sp.needsUpdate = true;
      first = false;
    };
  }


  /** the folded hood flap: red wool with the cream lattice band along its lower edge */
  function flapCloth() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d')!;
    x.drawImage(brushTex('#9b2d25', '#c4503f', '#5e1a15', 256, 61).image as HTMLCanvasElement, 0, 0, 256, 128);
    x.drawImage(latticeTex().image as HTMLCanvasElement, 0, 86, 256, 42);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  /** a painted lattice trim strip (cream lattice on red), tiling along u */
  function latticeTex(bg = '#9e2f27', line = '#f0dfc0') {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = line; x.fillRect(0, 0, 256, 64);
    x.fillStyle = bg; x.fillRect(0, 9, 256, 46);
    x.strokeStyle = line; x.lineWidth = 3.2;
    for (let i = -64; i < 320; i += 22) { x.beginPath(); x.moveTo(i, 10); x.lineTo(i + 44, 54); x.stroke(); x.beginPath(); x.moveTo(i + 44, 10); x.lineTo(i, 54); x.stroke(); }
    const b = brushTex('#000', '#fff', '#000', 64, 5).image as HTMLCanvasElement; x.globalAlpha = 0.12; x.drawImage(b, 0, 0, 256, 64); x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
  }

  /** the vehicle group follows the rider's fig (bob/tilt) but sits under the seat */
  function vehicle(): THREE.Group { const g = new THREE.Group(); g.userData.prop = 1; B!.fig.add(g); return g; }

  function marsProp() {
    const g = vehicle();
    // saucer: a lathe hull with an open cockpit ring; the rider sits in it up to the waist
    const prof = [[0.0, -0.26], [0.12, -0.25], [0.24, -0.2], [0.36, -0.1], [0.46, -0.02], [0.5, 0.03], [0.48, 0.07], [0.36, 0.1], [0.25, 0.13], [0.24, 0.12], [0.23, 0.0]].map(([r, y]) => new THREE.Vector2(r, y));
    const hull = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), paintMat(brushTex('#a4342b', '#c9564a', '#6c1d17', 256, 11)));
    const ink = new THREE.Mesh(hull.geometry, inkMat(0.005));
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.485, 0.075, 48, 1, true), paintMat(latticeTex(), 0xffffff, { side: THREE.DoubleSide }));
    (band.material as THREE.MeshLambertMaterial).map!.repeat.set(8, 1); band.position.y = 0.025;
    const gems = new THREE.Group();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; const m = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 8), new THREE.MeshLambertMaterial({ color: 0x2f56c0 })); m.position.set(Math.sin(a) * 0.5, 0.025, Math.cos(a) * 0.5); m.scale.set(1, 1, 0.6); m.lookAt(0, 0.025, 0); gems.add(m); const s2 = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.008, 6, 16), new THREE.MeshLambertMaterial({ color: 0xd8c08a })); s2.position.copy(m.position); s2.lookAt(0, 0.025, 0); gems.add(s2); }
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.02, 8, 32), new THREE.MeshLambertMaterial({ color: 0xe9d8b4 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.125; gems.add(rim);
    const det = bake(gems);
    // a low glass windscreen in front of the chest (painted pale blue, see-through enough to read the robe)
    const ws = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 8, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.32, Math.PI * 0.18), new THREE.MeshLambertMaterial({ color: 0xcfe3ee, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    ws.position.y = 0.05;
    g.add(hull, ink, band, det, ws);
    g.position.y = 0.2; // the hull rim at the rider's chest: the lower body is inside the saucer (client 2026-12-16)
  }

  function plutoProp() {
    const g = vehicle();
    // an open book under the rider: two covers hinged at the spine (running front to back), page blocks on them
    const coverTex = brushTex('#9b2d25', '#c4503f', '#5e1a15', 256, 21);
    const cover = (side: number) => {
      const hinge = new THREE.Group();
      const w = 0.5, d = 0.62;
      const c = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), [paintMat(coverTex), paintMat(coverTex), paintMat(coverTex), paintMat(coverTex), paintMat(coverTex), paintMat(coverTex)]);
      c.position.set(side * w / 2, -0.012, 0);
      const trim = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, d * 0.92), paintMat(latticeFrame()));
      trim.rotation.x = Math.PI / 2; trim.position.set(side * w / 2, -0.026, 0);
      const pages = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.07, d * 0.94), paintMat(pageTex()));
      pages.position.set(side * w * 0.48, 0.035, 0);
      const ink = new THREE.Mesh(c.geometry, inkMat(0.004)); ink.position.copy(c.position);
      hinge.add(c, trim, pages, ink);
      return hinge;
    };
    const L = cover(1), R = cover(-1);
    const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), new THREE.MeshLambertMaterial({ color: 0x2f56c0 })); clasp.position.set(0.4, -0.01, 0.28); L.add(clasp);
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 12), paintMat(brushTex('#7e231d', '#a8433a', '#4e1410', 64, 8))); spine.rotation.x = Math.PI / 2; spine.position.y = -0.03;
    g.add(L, R, spine);
    if (S.bookFace) {
      // the book bird: a little round face on the front end of the spine (client 2026-12-16 variant; no-face kept)
      const R0 = 0.12;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(R0, 24, 16), new THREE.MeshLambertMaterial({ color: 0xf4e8cf }));
      const face = new THREE.Mesh(new THREE.CircleGeometry(R0 * 0.92, 32), new THREE.MeshBasicMaterial({ map: mascotFaceTex(true), transparent: true, alphaMap: faceAlpha() }));
      face.position.z = R0 * 1.01; const fh = new THREE.Group(); fh.add(ball, face); fh.position.set(0, 0.03, 0.36); fh.rotation.x = -0.25;
      const fhi = new THREE.Mesh(ball.geometry, inkMat(0.004)); fh.add(fhi);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 8), new THREE.MeshLambertMaterial({ color: 0x9b2d25 })); tuft.position.set(0, 0.1, 0.36); tuft.rotation.x = -0.4;
      g.add(fh, tuft);
    }
    g.position.y = 0.0; g.position.z = -0.04;
    B!.propTick = (t) => {
      // the covers flap like slow wings (the pages stay open under the rider)
      const f = Math.sin(t * 2.2);
      L.rotation.z = 0.16 + 0.22 * f; R.rotation.z = -(0.16 + 0.22 * f);
    };
  }
  /** the jelly bell: pale glassy pink, lighter crown, rosy rim bands, painted streaks (opaque: no dither, no glow) */
  function jellyTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#fdeeee'); g.addColorStop(0.55, '#f3c3c3'); g.addColorStop(1, '#d98a8f');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 3; for (let i = 0; i < 256; i += 21) { x.beginPath(); x.moveTo(i, 0); x.quadraticCurveTo(i + 8, 128, i - 4, 256); x.stroke(); }
    const b = brushTex('#000', '#fff', '#000', 128, 9).image as HTMLCanvasElement; x.globalAlpha = 0.1; x.drawImage(b, 0, 0, 256, 256); x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
  }
  /** the mascot family face (dot eyes with a catch-light, a small smile, blush), painted on a canvas; beak for the book bird */
  function mascotFaceTex(beak = false) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d')!;
    x.fillStyle = '#f4e8cf'; x.fillRect(0, 0, 256, 256);
    const b = brushTex('#000', '#fff', '#000', 128, 13).image as HTMLCanvasElement; x.globalAlpha = 0.08; x.drawImage(b, 0, 0, 256, 256); x.globalAlpha = 1;
    x.fillStyle = 'rgba(240,140,140,0.55)'; for (const cx of [52, 204]) { x.beginPath(); x.ellipse(cx, 160, 34, 22, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#2a1d17'; for (const cx of [80, 176]) { x.beginPath(); x.ellipse(cx, 118, 24, 30, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#fff'; for (const cx of [88, 184]) { x.beginPath(); x.arc(cx, 106, 8, 0, Math.PI * 2); x.fill(); }
    if (beak) { x.fillStyle = '#e8a23a'; x.strokeStyle = '#7a4a1a'; x.lineWidth = 3; x.beginPath(); x.moveTo(106, 158); x.lineTo(150, 158); x.lineTo(128, 190); x.closePath(); x.fill(); x.stroke(); }
    else { x.strokeStyle = '#2a1d17'; x.lineWidth = 5; x.beginPath(); x.arc(128, 160, 22, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  /** soft round alpha for a face disc (the painted face fades into the creature) */
  function faceAlpha() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 20, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  }
  /** page block: cream with fine page lines on the edges */
  function pageTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d')!; x.fillStyle = '#f3e9d0'; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = 'rgba(150,120,80,0.35)'; x.lineWidth = 1; for (let i = 4; i < 128; i += 5) { x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  /** cream lattice border frame for the book covers */
  function latticeFrame() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d')!; x.clearRect(0, 0, 256, 256);
    x.strokeStyle = '#efdcb8'; x.lineWidth = 6; x.strokeRect(10, 10, 236, 236); x.lineWidth = 2; x.strokeRect(24, 24, 208, 208);
    x.lineWidth = 2;
    for (let i = 10; i < 246; i += 12) { x.beginPath(); x.moveTo(i, 10); x.lineTo(i + 12, 24); x.moveTo(i + 12, 10); x.lineTo(i, 24); x.moveTo(i, 232); x.lineTo(i + 12, 246); x.moveTo(i + 12, 232); x.lineTo(i, 246); x.moveTo(10, i); x.lineTo(24, i + 12); x.moveTo(10, i + 12); x.lineTo(24, i); x.moveTo(232, i); x.lineTo(246, i + 12); x.moveTo(232, i + 12); x.lineTo(246, i); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }


  function mercuryProp() {
    const g = vehicle();
    // jellyfish: an opaque painted bell (no dither), a lattice rim with blue gems, ribbon tentacles waved in code
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; prof.push(new THREE.Vector2(Math.sin(a) * 0.4, Math.cos(a) * 0.26 - 0.02)); }
    prof.push(new THREE.Vector2(0.38, -0.05), new THREE.Vector2(0.3, -0.04));
    const bell = new THREE.Mesh(new THREE.LatheGeometry(prof.reverse(), 40), paintMat(jellyTex(), 0xffffff, { side: THREE.DoubleSide }));
    const ink = new THREE.Mesh(bell.geometry, inkMat(0.004));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.405, 0.39, 0.05, 48, 1, true), paintMat(latticeTex('#c9605c', '#f6e6cc'), 0xffffff, { side: THREE.DoubleSide }));
    (rim.material as THREE.MeshLambertMaterial).map!.repeat.set(9, 1); rim.position.y = -0.02; rim.scale.y = 1.4;
    const gems = new THREE.Group();
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const m = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshLambertMaterial({ color: 0x2f56c0 })); m.position.set(Math.sin(a) * 0.33, 0.13, Math.cos(a) * 0.33); gems.add(m); }
    const fr: THREE.Vector2[] = []; for (let i = 0; i <= 6; i++) fr.push(new THREE.Vector2(0.37 - i * 0.004, -0.04 - i * 0.012));
    const frillG = new THREE.LatheGeometry(fr, 48); const fp = frillG.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) { const a = Math.atan2(fp.getX(i), fp.getZ(i)); const k = 1 + 0.08 * Math.sin(a * 12) * (-fp.getY(i) / 0.16); fp.setX(i, fp.getX(i) * k); fp.setZ(i, fp.getZ(i) * k); }
    frillG.computeVertexNormals();
    const frill = new THREE.Mesh(frillG, new THREE.MeshLambertMaterial({ color: 0xfbe6e2, side: THREE.DoubleSide }));
    g.add(bell, ink, rim, frill, bake(gems));
    // tentacles: 8 ribbons (one merged strip geometry, waved per vertex each frame)
    const N = 12, SEG = 14, L = 0.6;
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < N; k++) { const oral = k % 2 === 0; const pg = new THREE.PlaneGeometry(oral ? 0.11 : 0.045, L * (oral ? 0.8 : 0.75 + 0.5 * ((k * 37) % 7) / 7), 1, SEG); pg.translate(0, -L / 2, 0); const a = (k / N) * Math.PI * 2; pg.rotateY(a); pg.translate(Math.sin(a) * 0.26, -0.04, Math.cos(a) * 0.26); parts.push(pg); }
    const tg = mergeGeometries(parts)!;
    const base = (tg.attributes.position as THREE.BufferAttribute).array.slice();
    const tent = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ color: 0xf6d3cf, side: THREE.DoubleSide }));
    g.add(tent);
    g.position.y = -0.2;
    B!.propTick = (t) => {
      const pa = tg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1], z = base[i * 3 + 2], d = -y - 0.04;
        const ph = Math.atan2(x, z) * 2, w = 0.09 * d * Math.sin(t * 3 - d * 11 + ph), w2 = 0.06 * d * Math.cos(t * 2.3 - d * 8 + ph);
        pa.setXYZ(i, x * (1 + 0.1 * d) + w, y + 0.03 * d * Math.sin(t * 3 + ph), z * (1 + 0.1 * d) + w2);
      }
      pa.needsUpdate = true;
      bell.scale.set(1 + 0.04 * Math.sin(t * 3), 1 - 0.05 * Math.sin(t * 3), 1 + 0.04 * Math.sin(t * 3)); ink.scale.copy(bell.scale);
    };
  }

  function venusProp() {
    const g = new THREE.Group(); g.userData.prop = 1; B!.root.add(g);
    // a fluffy cloud surfboard: merged painted puffs + a lattice trim strip + a blue gem at the nose; it carries the rider
    const puffs: THREE.BufferGeometry[] = [];
    const pts = [[0, 0, 0, 0.13], [0.16, 0.0, 0.02, 0.11], [-0.16, 0.0, -0.02, 0.11], [0.3, -0.01, 0, 0.08], [-0.29, -0.01, 0, 0.09], [0.07, 0.03, -0.06, 0.1], [-0.08, 0.03, 0.06, 0.1], [0.4, -0.02, 0, 0.05]];
    for (const [x, y, z, r] of pts) { const sg = new THREE.SphereGeometry(r, 16, 12); sg.scale(1, 0.55, 1.1); sg.translate(x, y, z); puffs.push(sg.toNonIndexed()); }
    const cg = mergeGeometries(puffs)!; cg.computeVertexNormals();
    const cloud = new THREE.Mesh(cg, paintMat(brushTex('#f4f1ea', '#ffffff', '#c9cfd8', 256, 41)));
    const ink = new THREE.Mesh(cg, inkMat(0.004));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.02, 0.05), paintMat(latticeTex()));
    (strip.material as THREE.MeshLambertMaterial).map!.repeat.set(4, 1); strip.position.set(0, -0.035, 0.11);
    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), new THREE.MeshLambertMaterial({ color: 0x2f56c0 })); gem.position.set(0.44, 0.0, 0);
    void strip; g.add(cloud, ink, gem);
    B!.propTick = (t) => {
      const f = Math.sin(t * 1.7);
      g.position.set(0, 0.25 + 0.04 * f, 0); g.rotation.set(0.04 * Math.sin(t * 1.1), 0.5, 0.08 * f);
    };
  }


  let subGeo: Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null }> | null = null;
  async function neptuneProp() {
    // the shell submarine is a Tripo model (4 painted views of the locked icon, 47 yen): too curved for code
    subGeo ??= load(`${BASE}/shellsub.glb`).then((g) => {
      const { geo, map } = flatten(g, -90);
      const bb = geo.boundingBox!; const L = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.max.y, -(bb.min.z + bb.max.z) / 2); // top at 0
      geo.scale(1.3 / L, 1.3 / L, 1.3 / L);
      geo.computeVertexNormals();
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      return { geo, map };
    });
    const { geo, map } = await subGeo;
    const g = vehicle();
    const m = new THREE.Mesh(geo, paintMat(map));
    const ink = new THREE.Mesh(geo, inkMat(0.004));
    g.add(m, ink);
    g.position.set(0, 0.43, -0.04); // the hatch rim at the rider's waist (lid and periscope stand above)
  }


  // ---------- Saturn: the kororin ball body (the user's design, saturn-user-design.png) with the member's head peeking ----------
  const satTexP = Promise.all([`${BASE}/saturn-front.webp`, `${BASE}/saturn-back.webp`].map((u) => new THREE.TextureLoader().loadAsync(u).then((t) => { t.colorSpace = THREE.SRGBColorSpace; return t; }).catch(() => null)));
  const HUE = { value: 0 };
  let sat: { ball: THREE.Group; r: number } | null = null;
  async function saturnProp() {
    const b = B!;
    const [front, back] = await satTexP;
    const r = 0.45;
    // the painted front (face, blush, brooch) and back (swirl only) projected flat onto the two halves: no seams on the face
    const sg = new THREE.SphereGeometry(r, 48, 32).toNonIndexed();
    const pos = sg.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    const k = 0.5 / r; // the painted ball is cropped to its edge (s9/out/sat-*)
    sg.clearGroups();
    let start = 0, side = pos.getZ(0) >= 0;
    const tris: { f: boolean; i: number }[] = [];
    for (let t = 0; t < pos.count; t += 3) { const z = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3; tris.push({ f: z >= 0, i: t }); }
    // reorder: front triangles first, then back (two groups, two materials, still one mesh)
    const P = pos.array as Float32Array, NP = new Float32Array(P.length);
    let o = 0; const order = [...tris.filter((x) => x.f), ...tris.filter((x) => !x.f)];
    for (const x of order) { NP.set(P.subarray(x.i * 3, x.i * 3 + 9), o * 3); o += 3; }
    sg.setAttribute('position', new THREE.BufferAttribute(NP, 3));
    for (let i = 0; i < o; i++) { const X = NP[i * 3], Y = NP[i * 3 + 1], f = i < tris.filter((x) => x.f).length * 3; uv[i * 2] = 0.5 + (f ? X : -X) * k; uv[i * 2 + 1] = 0.5 + Y * k; }
    sg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    sg.computeVertexNormals();
    const nf = tris.filter((x) => x.f).length * 3;
    sg.addGroup(0, nf, 0); sg.addGroup(nf, o - nf, 1);
    void start; void side;
    const mk = (map: THREE.Texture | null) => {
      const m = paintMat(map ?? brushTex('#9b2d25', '#e7c79c', '#5e1a15', 256, 51));
      const old = m.onBeforeCompile;
      m.onBeforeCompile = (sh, rr) => {
        old(sh, rr);
        // per-member colour: rotate the hue of the saturated (red) swirl, cream/blue/black keep (brooch, face)
        sh.uniforms.uHue = HUE;
        sh.fragmentShader = 'uniform float uHue;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)); float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
            float red = step(c.b * 1.3, c.r) * step(c.g * 1.25, c.r) * smoothstep(0.35, 0.6, sat);
            float a = uHue; vec3 k3 = vec3(0.57735); float ca = cos(a);
            vec3 rot = c * ca + cross(k3, c) * sin(a) + k3 * dot(k3, c) * (1.0 - ca);
            diffuseColor.rgb = mix(c, max(rot, 0.0), red); }`);
      };
      return m;
    };
    const ballMesh = new THREE.Mesh(sg, [mk(front), mk(back)]);
    const ink = new THREE.Mesh(sg, inkMat(0.005));
    const ball = new THREE.Group(); ball.userData.prop = 1;
    const sq = new THREE.Group(); sq.add(ballMesh, ink); ball.add(sq);
    // the folded robe hood as two cloth flaps with the lattice trim, on both sides of the top (as in the design)
    const flapTex = flapCloth();
    // the folded hood as a collar band around the back and both sides of the ball's top (lattice edge at its lower rim)
    const cg = new THREE.SphereGeometry(r * 1.035, 40, 6, Math.PI / 2 + 1.25, Math.PI * 2 - 2.5, Math.PI * 0.17, Math.PI * 0.16);
    const collar = new THREE.Mesh(cg, paintMat(flapTex, 0xffffff, { side: THREE.DoubleSide }));
    flapTex.wrapS = THREE.RepeatWrapping; flapTex.repeat.set(5, 1);
    sq.add(collar, new THREE.Mesh(cg, inkMat(0.004)));
    // the ball's own ears (choice: follow the member's ear type in robe red / the design's cat ears / none)
    const be = S.ballEars ?? 'match';
    if (be !== 'none') {
      const g = new THREE.Group();
      const kind: EarKind = be === 'cat' ? 'cat' : S.ear;
      const fur = new THREE.MeshLambertMaterial({ color: 0x9b2d25 }), inn = new THREE.MeshLambertMaterial({ color: 0xf0d8b8 });
      for (const sd of [1, -1]) { const e = buildEar(kind, fur, inn); e.scale.setScalar(({ fox: 2.4, cat: 2.6, rabbit: 1.8, bear: 2.6, hamster: 3.0 } as Record<EarKind, number>)[kind]); const a = sd * 0.62; e.position.set(Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95 - 0.02, 0.04); e.rotation.z = -a; g.add(e); }
      sq.add(bake(g));
    }
    b.root.add(ball);
    sat = { ball, r };
    void back;
  }
  /** Saturn motion: a slime hop (anticipation squash, stretch up, land squash, wobble) and a rocking roll; the head rides the top */
  let headLag = 0, headVel = 0;
  function saturnPose(t: number, dt: number) {
    if (!B || !sat) return;
    const { ball, r } = sat;
    const sq = ball.children[0];
    const T = 1.5, c = (t % T) / T;
    let y = 0, sy = 1;
    if (c < 0.18) { sy = 1 - 0.18 * Math.sin((c / 0.18) * Math.PI / 2); } // anticipation
    else if (c < 0.62) { const u = (c - 0.18) / 0.44; y = 0.22 * Math.sin(u * Math.PI); sy = 1 + 0.12 * Math.cos(u * Math.PI) * (u < 0.5 ? 1 : 0.4); }
    else if (c < 0.74) { const u = (c - 0.62) / 0.12; sy = 1 - 0.2 * Math.sin(u * Math.PI); }
    else { const u = (c - 0.74) / 0.26; sy = 1 + 0.06 * Math.sin(u * Math.PI * 3) * (1 - u); }
    const sx = 1 / Math.sqrt(sy);
    sq.scale.set(sx, sy, sx);
    sq.position.y = r * sy; ball.position.y = y;
    const rock = 0.12 * Math.sin(t * 1.6);
    ball.rotation.set(0, 0, rock);
    // head: sits on the ball top, a little behind (peeking over), with a springy lag
    const top = y + 2 * r * sy;
    // the head rides ON the top (glued; only a tiny follow-through so it never floats off)
    headVel += ((top - headLag) * 400 - headVel * 30) * Math.min(dt, 0.02); headLag += headVel * Math.min(dt, 0.02);
    headLag = Math.min(top + 0.015, Math.max(top - 0.015, headLag));
    const bn = B.bones;
    B.fig.position.set(-Math.sin(rock) * 0.6 * r, headLag - NECK_Y - 0.035, -0.12);
    B.fig.rotation.set(0, 0, rock * 0.6);
    bn.head.rotation.set(-0.05 + 0.08 * (top - headLag) * 10, 0.15 * Math.sin(t * 0.7), 0.06 * Math.sin(t * 1.1));
  }


  // ---------- the mascot creatures as Tripo models from the locked icons (client 2026-12-16: slime jelly, cloud creature) ----------
  const creatureCache = new Map<string, Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>>();
  function creatureGeo(file: string, width: number, yaw = -90) {
    // the plaza's player (embed): the offline-reduced Bati where one exists (meshopt simplify: uv seams kept, no cracks; ?playerlod=0 = as built)
    const lite = LITE && LITE_BATI[file];
    const key = `${file}@${width}@${yaw}${lite ? '@lite' : ''}`; // one geometry per size (the base form is used at two sizes: Moon and Saturn)
    if (!creatureCache.has(key)) creatureCache.set(key, (lite ? load(`${BASE}/${lite}`).catch(() => load(`${BASE}/${file}`)) : load(`${BASE}/${file}`)).then((g) => {
      const { geo, map } = flatten(g, yaw); // Tripo's facing differs per build: yaw per form
      const bb = geo.boundingBox!; const W = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z);
      geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.max.y, -(bb.min.z + bb.max.z) / 2); // top at 0
      geo.scale(width / W, width / W, width / W);
      geo.computeVertexNormals();
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      return { geo, map };
    }).catch(() => null));
    return creatureCache.get(key)!;
  }
  async function creatureProp(file: string, width: number, sink: number, breathe: number): Promise<boolean> {
    const c = await creatureGeo(file, width);
    if (!c) return false;
    const g = vehicle();
    const sq = new THREE.Group();
    sq.add(new THREE.Mesh(c.geo, paintMat(c.map)), new THREE.Mesh(c.geo, inkMat(0.004)));
    g.add(sq); g.position.set(0, sink, 0.0);
    B!.propTick = (t) => { const k = Math.sin(t * 2.4); sq.scale.set(1 + breathe * k, 1 - breathe * 1.3 * k, 1 + breathe * k); };
    return true;
  }


  // ---------- Bati, the shape-shifting partner (client 2026-12-16: Bati IS the partner) ----------
  // per form: the Tripo model (neutral rose paint, no face), width, where it sits relative to the rider, the face
  // height (fraction of the model height from its top), and and how it is painted
  type Form = { file: string; width: number; sink: number; face: number; faceW: number; mode: 'seat' | 'float' | 'beside' | 'cradle' | 'hugged'; codePaint?: boolean; ring?: boolean; airy?: number; tuft?: number; belt?: number; smooth?: number; soft?: number; inkToPalette?: boolean; beak?: boolean; asIs?: boolean; dome?: boolean; yaw?: number; faceDecal?: boolean; tint?: number; flatFront?: number; wings?: string; /** colour the painted wing outline is pushed to (the dark brown rim of the wing picture): default = the ink colour; Jupiter uses a soft rose so the wing edge is pastel, not a black frame */ wingInkCol?: string; seatZ?: number; lowBack?: number; faceTilt?: number; smoothGeo?: number; tallBack?: number; tipStar?: boolean; sx?: number; widen?: number; hornUp?: number; puff?: number; feelers?: boolean; smoothFront?: number; softPasses?: number; sz?: number; well?: [number, number, number]; handlebar?: boolean; flankWings?: boolean; feelerStretch?: number; faceMouth?: 'smile' | 'open' | 'cat' | 'catbig'; faceSmile?: number; inkW?: number; inkCol?: string };
  // vehicle shapes after the user's two references (user-ref-vehicle-cloud.png / -jelly.png): the member sits IN the body up
  // to the chest with both hands on the front rim, and the big front surface carries Bati's face (faceW = decal width).
  // tuft: share of the height at the top where the old split tuft is pressed back into a plain round top (client 2026-12-17)
  // image-first forms (client 2026-12-17): a cute 2D design approved first (b31), then a 4-view Tripo build with its own
  // painted face (asIs): Moon (also Saturn's ball) and Pluto
  const FORMS: Partial<Record<Planet, Form>> = {
    // Moon = the client's pick (user-pick-moon-trike.png, b40): the crescent TRIKE (one front wheel, two rear, pink seat, tiny handlebar)
    none: { file: 'bati-moon-trike.glb', width: 1.8, sink: 1.22, face: 0.7, faceW: 0.4, mode: 'seat', asIs: true, seatZ: -0.38, handlebar: true },
    uranus: { file: 'bati-uranus-v2.glb', width: 0.8, sink: 2.05, face: 0.342, faceW: 0.445, mode: 'cradle', asIs: true, faceDecal: true, smoothGeo: 10, smoothFront: 0.3 },
    // Neptune = the client's pick (user-pick-neptune.png, b37): a soft plump star Bati, the member chest-up in the round opening on top
    // Neptune = a flat plush starfish (five arms) lying flat, the member in the opening on top (client 2026-12-17: the r43 top row; b42)
    neptune: { file: 'bati-neptune-up4.glb', width: 1.3, sink: 0.42, sz: 1.5, well: [0.32, 0.3, 0.3], softPasses: 16, face: 0.42, faceW: 0.819, mode: 'seat', asIs: true, faceDecal: true, smoothGeo: 20, smoothFront: 0.3 },
    // Jupiter: the member HUGS the winged Bati in front of the chest (client 2026-12-17), both fly together
    // Jupiter = the client's pick (user-pick-jupiter.png): the member LIES on round Bati's back, arms round it, cheek on it
    // Jupiter = jup2-a (r47 top, client 2026-12-17): built from the cleaned pick alone (b46), separate flapping wings
    jupiter: { file: 'bati-jupiter-v5.glb', width: 1.6, sink: 0.31, face: 0.642, faceW: 0.96, mode: 'seat', asIs: true, faceDecal: true, smoothGeo: 10, smoothFront: 0.3, wings: 'jupiter-wing2.webp', wingInkCol: '#e2b4c6', flankWings: true }, // v5: its own feelers made longer and upright (stretchtufts.py); the code feelers are off
    // Pluto = the client's pick (user-pick-pluto.png, b36): a soft crescent-moon Bati with a tiny star on its tip, the member in the hollow
    // Pluto = the pick rebuilt faithfully (b44: the pick itself, member removed, as a single-image build; fidelity gate)
    pluto: { file: 'bati-pluto-single.glb', width: 1.1, sink: 0.84, face: 0.74, faceW: 0.64, mode: 'seat', asIs: true, yaw: -90, widen: 1.3, hornUp: 1.25, faceDecal: true, smoothGeo: 10, smoothFront: 0.3 }, // ONE face: the painted face is cleared from the texture (faceclear.py) and its sculpted dents smoothed (the ink hull showed them as a ghost face); the crisp code face in the pick's place
    // the jelly and the cloud the client LIKED (user-ref-liked-mercury-venus.png, 2026-12-17): those exact models and paint,
    // their own painted faces (asIs: no code face, no palette, no reshaping)
    mercury: { softPasses: 0, file: 'mercury-slime.glb', width: 0.95, sink: 0.34, face: 0.31, faceW: 0.594, mode: 'seat', asIs: true, faceDecal: true, smoothGeo: 10, smoothFront: 0.3, inkCol: '#7a6680' },
    venus: { softPasses: 0, file: 'venus-cloud.glb', width: 1.35, sink: 0.36, face: 0.45, faceW: 0.55, mode: 'seat', asIs: true, tint: 0.85, inkCol: '#9a7058' }, // its face is sculpted into the cloud (eye sockets, the open mouth), so it keeps its own painted face // the cream/orange cloud takes the family's soft pastel (client 2026-12-17)
    saturn: { file: 'bati-moon-v2.glb', width: 1.0, sink: 0.3, face: 0.569, faceW: 0.726, mode: 'seat', ring: true, asIs: true, well: [0.22, 0.32, 0.32], softPasses: 10, faceDecal: true, smoothGeo: 20, smoothFront: 0.3 },
    // Mars = the client's pick (user-pick-mars.png, b35): soft jelly-saucer body, its own painted face, a clear glass dome in code
    mars: { file: 'bati-mars-v3.glb', width: 1.05, sink: 0.36, face: 0.42, faceW: 0.6, mode: 'seat', asIs: true, faceDecal: true }, // no glass dome (client 2026-12-17): a plain round opening; Tripo dropped the painted face, the code calm face goes on
  };

  const LIE_Y = 0.1, LIE_Z = -0.6; // Jupiter: where the lying member's feet rest on Bati's back
  const LIE_REACH = 0.62;
  const RIDE_BACK = 0.2, RIDE_Z = 0.06; // Moon trike: reclined along the seat back, hips back in the seat // no uchiwa: she lies a little further forward so both hands hold the feelers up the stalk
  const HUG_Z = 0.5; // Jupiter: Bati's centre in front of the member's chest
  const CARRY_Y = 0.58; // Moon: Bati held against the member's right hip (client: not a pet walking beside)
  const partnerOn = () => S.partner !== false && !!FORMS[S.planet];
  let morph = { t: -1, ribbons: null as THREE.Group | null };
  let morphNext = false;
  async function partnerProp(p: Planet): Promise<boolean> {
    const f = FORMS[p]; if (!f) return false;
    const c = await creatureGeo(f.file, f.width, f.yaw ?? -90); if (!c) return false;
    if ((f.widen || f.hornUp || f.puff) && !c.geo.userData.shaped) {
      // shape fixes measured against the pick (fidelity gate): widen only the outer parts (the face in the middle keeps
      // its round shape), raise the right-hand horn (Pluto), puff the body up into a soft dome (Neptune)
      c.geo.computeBoundingBox(); const b0 = c.geo.boundingBox!, H0 = b0.max.y - b0.min.y, hx = (b0.max.x - b0.min.x) / 2, cx = (b0.max.x + b0.min.x) / 2, cz = (b0.max.z + b0.min.z) / 2, hz = (b0.max.z - b0.min.z) / 2, midY = b0.min.y + 0.5 * H0;
      const pa = c.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        let x = pa.getX(i), y = pa.getY(i); const z = pa.getZ(i), u = (x - cx) / hx;
        if (f.widen) x = cx + (x - cx) * (1 + (f.widen - 1) * Math.min(1, Math.abs(u) * 1.4) ** 2);
        if (f.hornUp && u > 0 && y > midY) y = midY + (y - midY) * (1 + (f.hornUp - 1) * u);
        if (f.puff && y > b0.min.y + 0.35 * H0) { const r = Math.min(1, Math.hypot(u, (z - cz) / hz)); y += f.puff * H0 * (1 - r * r) * Math.min(1, Math.max(0, (r - 0.2) / 0.15)); } // not inside the seat opening
        pa.setX(i, x); pa.setY(i, y);
      }
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.computeBoundingBox(); c.geo.userData.shaped = true;
    }
    if ((f.sz || f.well) && !c.geo.userData.welled) {
      // Neptune upright star (client 2026-12-17: 'she must sit INSIDE the dent in its head'): a thicker cushion (sz) and a
      // deeper well in the top dip (well = [depth, rx, rz] in figure units) so the rider's body is in the star, not behind it
      const pa = c.geo.attributes.position as THREE.BufferAttribute;
      if (f.sz) for (let i = 0; i < pa.count; i++) pa.setZ(i, pa.getZ(i) * f.sz);
      c.geo.computeBoundingBox(); const b0 = c.geo.boundingBox!, H0 = b0.max.y - b0.min.y;
      if (f.well) {
        const [d, rx, rz] = f.well;
        // the bowl REPLACES whatever dip the build had (a stepped ledge): every top vertex inside the ellipse goes onto one
        // clean surface = the rim height minus a cosine bowl (round bottom, rolled rim), blended out toward the rim
        const ring: number[] = [];
        for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y < b0.max.y - 0.35 * H0) continue; const e = (pa.getX(i) / rx) ** 2 + (pa.getZ(i) / rz) ** 2; if (e > 1 && e < 1.4) ring.push(y); }
        ring.sort((a, b) => a - b); const yRim = ring.length ? ring[Math.floor(ring.length * 0.5)] : b0.max.y;
        for (let i = 0; i < pa.count; i++) {
          const y = pa.getY(i); if (y < b0.max.y - 0.35 * H0) continue;
          const e = (pa.getX(i) / rx) ** 2 + (pa.getZ(i) / rz) ** 2; if (e >= 1.2) continue;
          const r = Math.sqrt(e), bowl = r < 1 ? 0.5 + 0.5 * Math.cos(Math.PI * r) : 0;
          const w = 1 - Math.min(1, Math.max(0, (r - 0.85) / 0.25)) ** 2; // 1 inside, easing out over the rim
          pa.setY(i, y + ((yRim - d * bowl) - y) * w);
        }
      }
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.computeBoundingBox(); c.geo.userData.welled = true;
    }
    if (f.tallBack && !c.geo.userData.tall) {
      // the Moon trike's crescent should rise tall behind the seat and curl over it (the pick; Tripo made it low):
      // stretch everything above the seat line upward, more toward the back
      c.geo.computeBoundingBox(); const b0 = c.geo.boundingBox!, H0 = b0.max.y - b0.min.y, D0 = b0.max.z - b0.min.z, seatY = b0.min.y + 0.5 * H0;
      const pa = c.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y <= seatY) continue; const back = Math.min(1, Math.max(0, (b0.max.z - pa.getZ(i)) / D0)); pa.setY(i, seatY + (y - seatY) * (1 + (f.tallBack - 1) * (0.4 + 0.6 * back))); }
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.computeBoundingBox(); c.geo.userData.tall = true;
    }
    if (f.smoothGeo && !c.geo.userData.smoothed) {
      // Tripo sculpted the painted face into the surface (eye dents, a smile groove): smooth them out (positions only,
      // neighbours found by welded position so UV seams move together)
      const pa = c.geo.attributes.position as THREE.BufferAttribute, key = (i: number) => `${pa.getX(i).toFixed(4)},${pa.getY(i).toFixed(4)},${pa.getZ(i).toFixed(4)}`;
      const ids = new Map<string, number>(), wid = new Int32Array(pa.count); let nW = 0;
      for (let i = 0; i < pa.count; i++) { const k = key(i); let w = ids.get(k); if (w === undefined) { w = nW++; ids.set(k, w); } wid[i] = w; }
      const nb: Set<number>[] = Array.from({ length: nW }, () => new Set()); const idx = c.geo.index!;
      for (let t3 = 0; t3 < idx.count; t3 += 3) { const a1 = wid[idx.getX(t3)], b1 = wid[idx.getX(t3 + 1)], c1 = wid[idx.getX(t3 + 2)]; nb[a1].add(b1).add(c1); nb[b1].add(a1).add(c1); nb[c1].add(a1).add(b1); }
      const P = new Float32Array(nW * 3); for (let i = 0; i < pa.count; i++) { P[wid[i] * 3] = pa.getX(i); P[wid[i] * 3 + 1] = pa.getY(i); P[wid[i] * 3 + 2] = pa.getZ(i); }
      c.geo.computeBoundingBox(); const zF = f.smoothFront ? c.geo.boundingBox!.max.z - f.smoothFront * (c.geo.boundingBox!.max.z - c.geo.boundingBox!.min.z) : -1e9; // smoothFront: only the front band (the face), the rest keeps its shape
      for (let pass = 0; pass < f.smoothGeo; pass++) { const Q = P.slice(); for (let w = 0; w < nW; w++) { if (!nb[w].size || Q[w * 3 + 2] < zF) continue; let ax = 0, ay = 0, az = 0; for (const j of nb[w]) { ax += Q[j * 3]; ay += Q[j * 3 + 1]; az += Q[j * 3 + 2]; } const n = nb[w].size; P[w * 3] = Q[w * 3] * 0.5 + ax / n * 0.5; P[w * 3 + 1] = Q[w * 3 + 1] * 0.5 + ay / n * 0.5; P[w * 3 + 2] = Q[w * 3 + 2] * 0.5 + az / n * 0.5; } }
      for (let i = 0; i < pa.count; i++) pa.setXYZ(i, P[wid[i] * 3], P[wid[i] * 3 + 1], P[wid[i] * 3 + 2]);
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.computeBoundingBox(); c.geo.userData.smoothed = true;
    }
    if (f.lowBack && !c.geo.userData.lowBack) {
      // a lower back (client 2026-12-17): the top hump is pressed down so the lying member's face, arms and body show
      c.geo.computeBoundingBox(); const b0 = c.geo.boundingBox!, H0 = b0.max.y - b0.min.y, cut = b0.max.y - 0.45 * H0;
      const pa = c.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) { const y = pa.getY(i); if (y > cut) pa.setY(i, cut + (y - cut) * f.lowBack); }
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.computeBoundingBox(); c.geo.userData.lowBack = true;
    }
    if (f.flatFront && !c.geo.userData.flat) {
      // press the front bulge into a gentle plane round the face area (the 2D design's flat starfish front)
      c.geo.computeBoundingBox(); const b0 = c.geo.boundingBox!, H0 = b0.max.y - b0.min.y, D0 = b0.max.z - b0.min.z;
      const zc = b0.max.z - f.flatFront * D0, yc = b0.max.y - f.face * H0, pa = c.geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pa.count; i++) {
        const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i); if (z <= zc) continue;
        const w = Math.max(0, 1 - Math.hypot(x / (f.faceW * 0.95), (y - yc) / (f.faceW * 0.7))) ; // 1 at the face centre, 0 at its rim
        pa.setZ(i, z - (z - zc) * 0.8 * Math.min(1, w * 2));
      }
      pa.needsUpdate = true; c.geo.computeVertexNormals(); c.geo.userData.flat = true;
    }
    if (!f.asIs && !c.geo.userData.rounded) { roundTop(c.geo, f.tuft ?? 0); c.geo.userData.rounded = true; }
    const b = B!;
    const g = f.mode === 'seat' || f.mode === 'cradle' || f.mode === 'hugged' ? vehicle() : (() => { const x = new THREE.Group(); x.userData.prop = 1; b.root.add(x); return x; })();
    const sq = new THREE.Group(); g.add(sq);
    // codePaint: Tripo baked the painted outlines of the 4 views into seam stripes on this simple blob (round b20):
    // paint the slime in code instead (a soft belly gradient + brush marks, spherical UVs); the palette maps it anyway
    let bodyMap = c.map;
    if (f.codePaint && c.geo.userData.painted) bodyMap = slimeTex();
    else if (f.codePaint) {
      const g2 = c.geo; const pa = g2.attributes.position as THREE.BufferAttribute; g2.computeBoundingBox(); const b2 = g2.boundingBox!;
      const cy = (b2.max.y + b2.min.y) / 2, uvs = new Float32Array(pa.count * 2);
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i) - cy, z = pa.getZ(i); uvs[i * 2] = 0.5 + Math.atan2(x, z) / (2 * Math.PI); uvs[i * 2 + 1] = 0.5 + Math.atan2(y, Math.hypot(x, z)) / Math.PI; }
      g2.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      bodyMap = slimeTex();
      // weld the UV-seam splits and smooth the normals: the ink shell no longer cracks into vertical lines
      const w = mergeVertices(g2.deleteAttribute('normal') && g2, 1e-4);
      // Laplacian smoothing (4 passes): the 4-view fusion left soft vertical lobes (pumpkin look); the slime is smooth
      const wp = w.attributes.position as THREE.BufferAttribute, wi = w.index!, nb: Set<number>[] = Array.from({ length: wp.count }, () => new Set());
      for (let t3 = 0; t3 < wi.count; t3 += 3) { const a1 = wi.getX(t3), b1 = wi.getX(t3 + 1), c1 = wi.getX(t3 + 2); nb[a1].add(b1).add(c1); nb[b1].add(a1).add(c1); nb[c1].add(a1).add(b1); }
      w.computeBoundingBox(); const topCut = w.boundingBox!.max.y - 0.22 * (w.boundingBox!.max.y - w.boundingBox!.min.y); // keep the split tuft crisp
      for (let pass = 0; pass < (f.smooth ?? 4); pass++) {
        const cur = Float32Array.from(wp.array as ArrayLike<number>);
        for (let i = 0; i < wp.count; i++) { if (!nb[i].size) continue; void topCut; let ax = 0, ay = 0, az = 0; for (const j of nb[i]) { ax += cur[j * 3]; ay += cur[j * 3 + 1]; az += cur[j * 3 + 2]; } const n = nb[i].size; wp.setXYZ(i, cur[i * 3] * 0.5 + (ax / n) * 0.5, cur[i * 3 + 1] * 0.5 + (ay / n) * 0.5, cur[i * 3 + 2] * 0.5 + (az / n) * 0.5); }
      }
      w.computeVertexNormals(); w.userData.painted = true; w.userData.rounded = true; c.geo = w; // once per cached geometry
    }
    const bodyMat = (f.asIs ? (f.tint ? tintMaterial(paintMat(bodyMap), f.tint, 0.5, 0.72, 1.0) : paintMat(bodyMap)) : paletteMaterial(paintMat(bodyMap), f.soft ?? 0, !f.inkToPalette)) as THREE.MeshLambertMaterial;
    if (f.airy) bodyMat.emissive = new THREE.Color(f.airy, f.airy, f.airy); // the cloud: lighter, airier (critic: "doughy")
    // SOFT (client 2026-12-17: 'Bati looks faceted; it is a soft creature'): Taubin smoothing (shrink-free) on welded
    // positions, then normals averaged across UV seams so no hard creases show; the painted texture stays (UVs untouched)
    if (!c.geo.userData.soft) { softenGeo(c.geo, f.softPasses ?? 6); c.geo.userData.soft = true; }
    const body = new THREE.Mesh(c.geo, bodyMat);
    sq.add(body, new THREE.Mesh(c.geo, inkMat(f.inkW ?? BATI_INK_W, f.inkCol ?? BATI_INK_COL)));
    // the face decal: find the front surface by a ray at the face height, a plane hugging it
    c.geo.computeBoundingBox(); const bb = c.geo.boundingBox!; const H = bb.max.y - bb.min.y;
    const ray = new THREE.Raycaster(new THREE.Vector3(0, bb.max.y - f.face * H, 5), new THREE.Vector3(0, 0, -1));
    const hit = ray.intersectObject(body)[0];
    const fz = hit ? hit.point.z : bb.max.z;
    const darkPal = PALETTE_UNIFORM.value[1].r * 0.3 + PALETTE_UNIFORM.value[1].g * 0.59 + PALETTE_UNIFORM.value[1].b * 0.11 < 0.12;
    const fm = new THREE.MeshBasicMaterial({ map: faceTexture(S.expr ?? 'normal', darkPal, f.faceMouth, f.faceSmile), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    // a decal that HUGS the body: each vertex of a small grid is put on the surface by a ray (no part sinks inside)
    const fwAbs = f.faceW; // the face decal width (figure units)
    const fg = new THREE.PlaneGeometry(fwAbs, fwAbs * 0.625, 20, 12); fg.translate(0, bb.max.y - f.face * H, 0); // a fine grid: the decal follows a rounded belly without the surface poking through between its points
    const fp = fg.attributes.position as THREE.BufferAttribute, rc = new THREE.Raycaster();
    if (f.faceTilt) {
      // a lying form (the flat starfish): the face goes on the top-front surface, projected from above-front
      const tl = f.faceTilt, dir = new THREE.Vector3(0, -Math.sin(tl), -Math.cos(tl)), v = new THREE.Vector3(0, Math.cos(tl), -Math.sin(tl));
      const c0 = new THREE.Vector3(0, bb.max.y, (bb.min.z + bb.max.z) / 2 + (bb.max.z - bb.min.z) * f.face * 0.5);
      for (let i = 0; i < fp.count; i++) {
        const gx = fp.getX(i), gy = fp.getY(i) - (bb.max.y - f.face * H);
        const o = c0.clone().addScaledVector(new THREE.Vector3(1, 0, 0), gx).addScaledVector(v, gy).addScaledVector(dir, -5);
        rc.set(o, dir); const h2 = rc.intersectObject(body)[0];
        if (h2) { const pn = h2.point.clone().addScaledVector(dir, -0.006); fp.setXYZ(i, pn.x, pn.y, pn.z); }
      }
    } else
    for (let i = 0; i < fp.count; i++) { rc.set(new THREE.Vector3(fp.getX(i), fp.getY(i), 5), new THREE.Vector3(0, 0, -1)); const h2 = rc.intersectObject(body)[0]; fp.setZ(i, (h2 ? h2.point.z : fz) + 0.008); }
    const face = new THREE.Mesh(fg, fm); if (!f.asIs || f.faceDecal) sq.add(face); // Mars: Tripo dropped the painted face, the code face (same calm style) goes on
    if (f.beak) {
      // Pluto ink bird: a small soft beak where the mouth is (critic c29: the bird did not read as a bird)
      const by = bb.max.y - f.face * H - f.faceW * 0.625 * 0.1;
      const rb2 = new THREE.Raycaster(new THREE.Vector3(0, by, 5), new THREE.Vector3(0, 0, -1)); const hb = rb2.intersectObject(body)[0];
      const beak = new THREE.Mesh(new THREE.ConeGeometry(f.faceW * 0.1, f.faceW * 0.2, 12), new THREE.MeshLambertMaterial({ color: 0xf2b23a }));
      const bg = new THREE.Group(); bg.add(beak, new THREE.Mesh(beak.geometry, inkMat(0.004)));
      bg.rotation.x = Math.PI / 2; bg.scale.set(1, 1, 0.75); bg.position.set(0, by, (hb ? hb.point.z : fz) + f.faceW * 0.08); sq.add(bg);
    }
    // OPTIONAL add-ons (client 2026-12-17; default none = plain round): sockets found on each form by rays from above
    // (top: ears / nubs) and on the face plane's upper corner (moon / sun mark)
    const addon = S.addon ?? 'none';
    if (addon !== 'none') {
      const topAt = (x: number, z: number) => { const r2 = new THREE.Raycaster(new THREE.Vector3(x, 5, z), new THREE.Vector3(0, -1, 0)); const h3 = r2.intersectObject(body)[0]; return h3 ? h3.point : new THREE.Vector3(x, bb.max.y, z); };
      const midCol = PALETTE_UNIFORM.value[1].clone().convertLinearToSRGB(), darkCol = PALETTE_UNIFORM.value[0].clone().convertLinearToSRGB();
      const W2 = (bb.max.x - bb.min.x) / 2;
      if (addon === 'ears' || addon === 'nubs') {
        const grp = new THREE.Group();
        for (const sd of [1, -1]) {
          const D2 = (bb.max.z - bb.min.z) / 2, seat = f.mode === 'seat'; // seat forms: sockets forward of the rider so they stay visible
          const at = topAt(sd * W2 * (seat ? 0.56 : 0.42), seat ? bb.min.z + D2 * 1.45 : 0);
          let m: THREE.Object3D;
          if (addon === 'ears') { m = buildEar(S.ear, new THREE.MeshLambertMaterial({ color: midCol }), new THREE.MeshLambertMaterial({ color: 0xf2b9b0 })); m.scale.setScalar(2.4 * Math.max(0.8, f.width / 0.8)); m.rotation.z = -sd * 0.35; }
          else { m = new THREE.Mesh(new THREE.SphereGeometry(0.085 * Math.max(0.8, f.width / 0.8), 14, 10), new THREE.MeshLambertMaterial({ color: midCol })); m.scale.y = 0.8; }
          m.position.copy(at).add(new THREE.Vector3(0, -0.01, 0)); grp.add(m);
        }
        sq.add(bake(grp));
      } else {
        // a small painted moon or sun mark on the forehead, above the right eye
        const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const x2 = c2.getContext('2d')!;
        x2.fillStyle = addon === 'moon' ? '#ffd94a' : '#ffb93a'; x2.strokeStyle = '#5a3a2a'; x2.lineWidth = 8;
        if (addon === 'moon') { x2.beginPath(); x2.arc(64, 64, 44, 0.3 * Math.PI, 1.7 * Math.PI, false); x2.arc(84, 54, 36, 1.62 * Math.PI, 0.38 * Math.PI, true); x2.closePath(); x2.fill(); x2.stroke(); }
        else { for (let k = 0; k < 8; k++) { const a2 = (k / 8) * Math.PI * 2; x2.beginPath(); x2.moveTo(64 + Math.cos(a2) * 34, 64 + Math.sin(a2) * 34); x2.lineTo(64 + Math.cos(a2 + 0.2) * 54, 64 + Math.sin(a2 + 0.2) * 54); x2.lineTo(64 + Math.cos(a2 - 0.2) * 54, 64 + Math.sin(a2 - 0.2) * 54); x2.closePath(); x2.fill(); x2.stroke(); } x2.beginPath(); x2.arc(64, 64, 30, 0, Math.PI * 2); x2.fill(); x2.stroke(); }
        const mt = new THREE.CanvasTexture(c2); mt.colorSpace = THREE.SRGBColorSpace;
        const mk = new THREE.Mesh(new THREE.PlaneGeometry(f.faceW * 0.4, f.faceW * 0.4), new THREE.MeshBasicMaterial({ map: mt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 }));
        const my = bb.max.y - (f.face - 0.2) * H, mx = (f.mode === 'beside' ? 1 : -1) * f.faceW * 0.3;
        const rr = new THREE.Raycaster(new THREE.Vector3(mx, my, 5), new THREE.Vector3(0, 0, -1)); const hh = rr.intersectObject(body)[0];
        mk.position.set(mx, my, (hh ? hh.point.z : fz) + 0.007); sq.add(mk);
      }
    }
    if (f.belt != null) {
      // a braided band hugging the body at one height (critic c27 + the client's cloud reference: a framing belt with a gem)
      const yB = bb.max.y - f.belt * H, cx = (bb.max.x + bb.min.x) / 2, cz = (bb.max.z + bb.min.z) / 2, pts: THREE.Vector3[] = [];
      const rb = new THREE.Raycaster();
      for (let k = 0; k < 48; k++) {
        const a2 = (k / 48) * Math.PI * 2, d = new THREE.Vector3(Math.sin(a2), 0, Math.cos(a2));
        rb.set(new THREE.Vector3(cx, yB, cz).addScaledVector(d, 5), d.clone().negate());
        const h4 = rb.intersectObject(body)[0];
        pts.push(h4 ? h4.point.clone().addScaledVector(d, 0.012) : new THREE.Vector3(cx, yB, cz).addScaledVector(d, f.width * 0.4));
      }
      const tex = latticeTex('#d98f7a', '#f7dccb'); tex.repeat.set(24, 1);
      const band = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.026 * f.width, 8, true), paintMat(tex));
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.05 * f.width, 16, 12), new THREE.MeshLambertMaterial({ color: 0x3c6fc0, emissive: 0x0d1d3a }));
      gem.scale.z = 0.6; gem.position.copy(pts[5]).add(new THREE.Vector3(0, 0, 0.02));
      sq.add(band, new THREE.Mesh(band.geometry, inkMat(0.004)), gem);
    }
    if (f.dome) {
      // Mars: the clear glass dome over the seat (client's pick): faint tint, an ink rim, one painted highlight stroke and
      // a band of tiny pink dots round its base inside (as in the picked design)
      const R = f.width * 0.47, y0 = bb.max.y - H * 0.06;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(R, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
      dome.position.y = y0; dome.scale.y = 1.45;
      const edge = new THREE.Mesh(new THREE.SphereGeometry(R * 1.01, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6a5a7a, side: THREE.BackSide, transparent: true, opacity: 0.18 }));
      edge.position.copy(dome.position); edge.scale.copy(dome.scale);
      const hl = new THREE.Mesh(new THREE.TorusGeometry(R * 0.82, 0.012, 6, 24, 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
      hl.position.set(0, y0 + R * 0.25, R * 0.35); hl.rotation.set(-0.5, 0.5, 1.6);
      const dots = new THREE.Group();
      for (let k = 0; k < 26; k++) { const a = (k / 26) * Math.PI * 2; const d = new THREE.Mesh(new THREE.SphereGeometry(0.014 + (k % 3) * 0.004, 8, 6), new THREE.MeshLambertMaterial({ color: k % 2 ? 0xe88aa0 : 0xf4b0c0 })); d.position.set(Math.cos(a) * R * 0.93, y0 + 0.02 + (k % 2) * 0.015, Math.sin(a) * R * 0.93); dots.add(d); }
      const rimD = new THREE.Mesh(new THREE.TorusGeometry(R, 0.012, 8, 48), new THREE.MeshBasicMaterial({ color: 0x5a4a6a })); rimD.rotation.x = Math.PI / 2; rimD.position.y = y0;
      sq.add(edge, dome, hl, bake(dots), rimD);
    }
    let wingL: THREE.Object3D | null = null, wingR: THREE.Object3D | null = null;
    if (f.wings) {
      // separate painted wing pair (b39: one generated wing, mirrored), hinged at the back so they can flap
      const wt = await new Promise<THREE.Texture | null>((ok) => new THREE.TextureLoader().load(`${BASE}/${f.wings}`, (t) => { t.colorSpace = THREE.SRGBColorSpace; ok(t); }, undefined, () => ok(null)));
      if (wt) {
        // the painted wing rim takes the body's outline colour (owner 12/19: the wings' heavier dark rim matched to the body)
        {
          const im0 = wt.image as HTMLImageElement, cv = document.createElement('canvas'); cv.width = im0.width; cv.height = im0.height;
          const g2 = cv.getContext('2d')!; g2.drawImage(im0, 0, 0); const id = g2.getImageData(0, 0, cv.width, cv.height), d = id.data;
          const ic = new THREE.Color((typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('wingink') === 'old' ? undefined : f.wingInkCol) ?? f.inkCol ?? BATI_INK_COL); // ?wingink=old = before / after in the lab
          const ir = ic.r * 255, ig = ic.g * 255, ib = ic.b * 255;
          for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) { if (f.wingInkCol) { d[i] = ir; d[i + 1] = ig; d[i + 2] = ib; } continue; } const l = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255; let k = Math.min(1, Math.max(0, (0.5 - l) / 0.3)); /* the transparent texels carry the soft colour (above) so linear sampling at the edge does not pull the old dark rgb in */ if (k > 0) { d[i] = d[i] + (ir - d[i]) * k; d[i + 1] = d[i + 1] + (ig - d[i + 1]) * k; d[i + 2] = d[i + 2] + (ib - d[i + 2]) * k; } }
          g2.putImageData(id, 0, 0); wt.image = cv; wt.needsUpdate = true;
        }
        const img = wt.image as { width: number; height: number }, wh = f.flankWings ? f.width * 0.95 : H * 1.6, ww = wh * (img.width / img.height);
        const geo = new THREE.PlaneGeometry(ww, wh); geo.translate(ww / 2, wh * 0.1, 0);
        const mat = new THREE.MeshLambertMaterial({ map: wt, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, emissiveMap: wt, emissive: new THREE.Color(0.35, 0.35, 0.35) }); // self-lit a little: the far/back side of a thin wing stays pastel, not grey
        for (const sd of [1, -1]) {
          // hinged at the shoulder line just behind the head, either side of the spine, on the top surface (like a butterfly's thorax)
          const hinge = new THREE.Group();
          // flankWings (client 2026-12-17, corrected): a butterfly pair growing from the LEFT and RIGHT FLANKS of the body, lower down
          if (f.flankWings) hinge.position.set(sd * bb.max.x * 0.8, bb.min.y + f.width * 0.37, (bb.min.z + bb.max.z) / 2 + (bb.max.z - bb.min.z) * 0.06);
          else hinge.position.set(sd * f.width * 0.1, bb.max.y - H * 0.06, (bb.min.z + bb.max.z) / 2 + (bb.max.z - bb.min.z) * 0.12);
          const w = new THREE.Mesh(geo, mat); w.scale.x = sd; hinge.add(w); sq.add(hinge);
          if (sd > 0) wingR = hinge; else wingL = hinge;
        }
      }
    }
    if (f.tipStar) {
      // a tiny pale-yellow star hanging on a thread from the crescent's tip (the pick)
      const pa = c.geo.attributes.position as THREE.BufferAttribute; let ti = 0; for (let i = 1; i < pa.count; i++) if (pa.getY(i) > pa.getY(ti)) ti = i;
      const tip = new THREE.Vector3(pa.getX(ti), pa.getY(ti), pa.getZ(ti));
      const sh = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.032 : 0.075; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (k) sh.lineTo(x, y); else sh.moveTo(x, y); }
      const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }); sg.center();
      const star = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0xfbe3a0 })); const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5), new THREE.MeshLambertMaterial({ color: 0x8a6a4a }));
      const hang = new THREE.Group(); hang.position.copy(tip).add(new THREE.Vector3(0, -0.02, 0.06)); thread.position.y = -0.06; star.position.y = -0.15; hang.add(thread, star, new THREE.Mesh(sg, inkMat(0.004)).translateY(-0.15)); sq.add(hang);
    }
    // full fluffy feelers (the build squashed them): soft stalks rising from the top front, passing through the lying
    // member's two hands (she holds them), each with a fluffy puff tip; fitted to the posed hands on the first frames
    const feelG = new THREE.Group(); sq.add(feelG); let feelFit = 0;
    const buildFeelers = (hs: THREE.Vector3[]) => {
      feelG.clear();
      const stalkM = new THREE.MeshLambertMaterial({ color: 0xf6e4ec }), tipM = new THREE.MeshLambertMaterial({ color: 0xfff3f0 }), tipM2 = new THREE.MeshLambertMaterial({ color: 0xf8d8e6 });
      const zc = (bb.min.z + bb.max.z) / 2, dz = bb.max.z - bb.min.z;
      for (let i = 0; i < 2; i++) {
        const sd = i ? -1 : 1, h = hs[i];
        const base = new THREE.Vector3(sd * f.width * 0.12, bb.max.y - H * 0.14, zc + dz * 0.36);
        // always a tall upright stalk; it bends through the hand when the hand is along its way (between base and tip)
        const top = base.clone().add(new THREE.Vector3(sd * 0.1, H * 0.62, 0.1));
        const mid = base.clone().lerp(top, 0.45);
        const grip = h && h.y > base.y + H * 0.08 && h.y < top.y - H * 0.12 && h.distanceTo(mid) < H * 0.5 ? h.clone().add(new THREE.Vector3(0, 0, 0.03)) : mid;
        const curve = new THREE.CatmullRomCurve3([base, base.clone().lerp(grip, 0.5), grip, top]);
        const stalk = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.024 * f.width, 8, false), stalkM);
        const puff = new THREE.Group(); puff.position.copy(top);
        const r = 0.06 * f.width;
        puff.add(new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), tipM));
        for (let k = 0; k < 14; k++) { const yy = 1 - (2 * (k + 0.5)) / 14, rr = Math.sqrt(1 - yy * yy), a = k * 2.39996; const m = new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 10, 8), k % 3 ? tipM : tipM2); m.position.set(Math.cos(a) * rr * r * 0.8, yy * r * 0.95 + r * 0.2, Math.sin(a) * rr * r * 0.8); puff.add(m); } // a round fluffy pompom
        const fg = new THREE.Group(); fg.add(stalk, puff); feelG.add(bake(fg));
        const ink = new THREE.Mesh(stalk.geometry, inkMat(0.004)); feelG.add(ink);
        for (const m of puff.children as THREE.Mesh[]) { const im = new THREE.Mesh(m.geometry, inkMat(0.004)); im.position.copy(m.position).add(puff.position); feelG.add(im); }
      }
    };
    if (f.feelers) buildFeelers([]);
    // a small soft handlebar (Moon trike: the build has none): a pastel bar where the rider's hands are, on a short stem down
    // into the body; placed on the posed hands once the pose has settled (like the feelers)
    const barG = new THREE.Group(); sq.add(barG); let barFit = 0;
    const buildBar = (hs: THREE.Vector3[]) => {
      barG.clear(); if (hs.length < 2) return;
      const mid = hs[0].clone().add(hs[1]).multiplyScalar(0.5), half = Math.max(0.1, hs[0].distanceTo(hs[1]) / 2 + 0.03);
      // a soft steering wheel like the pick (the rider holds its rim at both sides), on a short column down into the body
      const barM = new THREE.MeshLambertMaterial({ color: 0xf7d6e2 }), hubM = new THREE.MeshLambertMaterial({ color: 0xfff1e6 });
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(half - 0.03, 0.032, 12, 32), barM); wheel.position.copy(mid).add(new THREE.Vector3(0, -0.03, 0.03)); wheel.rotation.x = -1.3; // inside the cockpit, nearly flat: never over Bati's face
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 14), hubM); hub.position.copy(wheel.position); hub.rotation.x = -1.3 + Math.PI / 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry((half - 0.03) * 2, 0.018, 0.018), barM); spoke.position.copy(wheel.position); spoke.rotation.x = -1.3;
      const colH = 0.3, col = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.05, colH, 12), barM); col.rotation.x = 0.5; col.position.copy(wheel.position).add(new THREE.Vector3(0, -Math.cos(0.5) * colH / 2, Math.sin(0.5) * colH / 2));
      const parts: THREE.Mesh[] = [wheel, hub, spoke, col];
      const grp = new THREE.Group(); parts.forEach((m) => grp.add(m)); barG.add(bake(grp));
      for (const m of parts) { const ink = new THREE.Mesh(m.geometry, inkMat(0.004)); ink.position.copy(m.position); ink.rotation.copy(m.rotation); barG.add(ink); }
    };
    if (f.ring) {
      // Saturn: Bati becomes a kororin-like ball with a painted ring (the story's kororin stays its own thing)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(f.width * 0.62, 0.035, 10, 64), paintMat(latticeTex('#e9d3a8', '#fff6e0')));
      ring.rotation.set(Math.PI / 2 - 0.45, 0, 0.2); ring.position.y = (bb.max.y + bb.min.y) / 2 - H * 0.05; sq.add(ring);
      // the ring's outline, the body's (owner 12/19)
      const ringInk = new THREE.Mesh(ring.geometry, inkMat((f.inkW ?? BATI_INK_W) * 0.6, f.inkCol ?? BATI_INK_COL)); ringInk.rotation.copy(ring.rotation); ringInk.position.copy(ring.position); sq.add(ringInk);
    }
    // the idol uchiwa, held up by the MEMBER beside the face (client 2026-12-17); Bati's body stays simple (no arm)
    const fav = FAVS.find((x) => x.id === (S.fav ?? 'takoyaki')) ?? FAVS[0];
    await loadUchiwaFont('/lab/planet-mini/uchiwa-word.ttf');
    const fanTex = await uchiwaTexture(fav.icon, fav.word, fav.rim);
    const fan = b.fan; fan.clear();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 8), new THREE.MeshLambertMaterial({ color: 0xd9a066 })); stick.position.y = 0.06;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(FAN_R, 48), new THREE.MeshBasicMaterial({ map: fanTex, side: THREE.DoubleSide })); disc.scale.y = 0.96; disc.position.y = 0.16 + FAN_R;
    const back = new THREE.Mesh(new THREE.CircleGeometry(FAN_R + 0.006, 48), new THREE.MeshBasicMaterial({ color: 0x4a2a22, side: THREE.DoubleSide })); back.scale.y = 0.96; back.position.set(0, disc.position.y, -0.003);
    disc.userData.level = back.userData.level = 1; fan.add(stick, disc, back); fan.visible = !!S.uchiwa; b.grip.visible = fan.visible; b.hands[0].visible = !fan.visible;
    if (f.mode === 'seat' || f.mode === 'cradle') g.position.set(0, f.sink, f.seatZ ?? 0); // seatZ: the seat is not at the model's centre (Moon trike)
    if (f.mode === 'hugged') { g.position.set(0, f.sink, HUG_Z); g.rotation.x = -0.12; }
    if (f.mode === 'cradle') {
      // Uranus: the member rides in a little woven basket hung under balloon-Bati (four ropes): one vehicle, not a balloon on a string
      const v = new THREE.Group(); v.userData.prop = 1; b.fig.add(v);
      const prof = [[0.0, -0.06], [0.16, -0.06], [0.22, 0.02], [0.25, 0.16], [0.235, 0.17], [0.2, 0.05], [0.0, 0.04]].map(([r, y]) => new THREE.Vector2(r, y));
      const bt = latticeTex('#a8743f', '#e8c890'); bt.repeat.set(6, 2);
      const basket = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), paintMat(bt, 0xffffff, { side: THREE.DoubleSide }));
      basket.position.y = 0.12; basket.scale.set(1.45, 1.1, 1.45); v.add(basket, new THREE.Mesh(basket.geometry, inkMat(0.004)));
      const rp: number[] = [];
      // no new arms (client 2026-12-17): the ropes go up and are HOOKED on balloon-Bati's own short wavy tentacles at its
      // bottom (a small loop at each tentacle tip), so Bati carries the member by its little legs
      const yb = f.sink + bb.min.y, loopMat = new THREE.MeshLambertMaterial({ color: 0x8a6038 });
      for (const a of [0, Math.PI, -Math.PI / 3, (-2 * Math.PI) / 3]) {
        const tip = new THREE.Vector3(Math.cos(a) * f.width * 0.11, yb + H * 0.03, Math.sin(a) * f.width * 0.11);
        rp.push(Math.cos(a) * 0.36, 0.33, Math.sin(a) * 0.36, tip.x, tip.y, tip.z);
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 16), loopMat); loop.position.copy(tip).add(new THREE.Vector3(0, 0.02, 0)); loop.rotation.y = -a; v.add(loop);
      }
      const ropeMat = new THREE.MeshLambertMaterial({ color: 0x8a6038 });
      for (let k = 0; k < rp.length; k += 6) { const a3 = new THREE.Vector3(rp[k], rp[k + 1], rp[k + 2]), b3 = new THREE.Vector3(rp[k + 3], rp[k + 4], rp[k + 5]); const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, a3.distanceTo(b3), 6), ropeMat); rope.position.copy(a3).lerp(b3, 0.5); rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b3.clone().sub(a3).normalize()); v.add(rope); }
    }
    const handW = new THREE.Vector3(), tmp = new THREE.Vector3(), vel = new THREE.Vector3();
    let first = true;
    const lineG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    if (f.mode === 'float') { const ln = new THREE.Line(lineG, new THREE.LineBasicMaterial({ color: 0x7a3a3a })); ln.userData.prop = 1; b.root.add(ln); }
    let blinkT = 0;
    b.propTick = (t, dt) => {
      const k = Math.sin(t * 2.4);
      sq.scale.set((1 + 0.03 * k) * (f.sx ?? 1), 1 - 0.04 * k, 1 + 0.03 * k);
      // the face blinks now and then (the uchiwa follows the member's hand in pose())
      // open like the pick (spread out to the sides, facing front), raised and tilted back a little; a soft flap about the hinge
      if (wingL && wingR) { const fl = 0.18 + 0.22 * Math.sin(t * 6.5); if (f.flankWings) { wingR.rotation.set(-0.2, 0.35 + fl, 0.25); wingL.rotation.set(-0.2, -0.35 - fl, -0.25); } else { wingR.rotation.set(-0.3, 0.2 + fl, 0.3); wingL.rotation.set(-0.3, -0.2 - fl, -0.3); } }
      // handlebar under the hands / feelers pass through the member's hands once the pose has settled (a few frames)
      if (f.handlebar && barFit < 3 && !S.solo) { barFit++; if (barFit === 3) { sq.updateMatrixWorld(true); buildBar(b.hands.map((h) => sq.worldToLocal(h.getWorldPosition(new THREE.Vector3())))); } }
      if (f.feelers && feelFit < 3 && !S.solo) { feelFit++; if (feelFit === 3) { sq.updateMatrixWorld(true); const hs = b.hands.map((h) => sq.worldToLocal(h.getWorldPosition(new THREE.Vector3()))); buildFeelers(hs); } }
      blinkT += dt; const blink = !frozen && (blinkT % 3.2) < 0.13;
      fm.map = faceTexture(blink ? 'sleepy' : (S.expr ?? (S.clip === 'cheer' ? 'cheer' : 'normal')), darkPal, f.faceMouth, f.faceSmile);
      if (f.mode === 'beside') { if (S.solo) { g.position.set(0, H, 0); g.rotation.y = 0; g.scale.setScalar(1); } else { g.position.set(-0.06, CARRY_Y + 0.01 * Math.sin(t * 2.2), 0.2); g.rotation.y = 0.15; g.scale.setScalar(0.68); } }
      // solo (fidelity gate): Bati alone; a riding form keeps its figure group (Bati rides in it) but hides the member
      if (f.mode === 'beside') b.fig.visible = !S.solo; else { b.fig.visible = true; b.body.visible = !S.solo; }
      // the uchiwa is OFF for now (client 2026-12-17); ?uchiwa=1 brings it back
      b.fan.visible = !S.solo && !S.nofan && !!S.uchiwa; b.grip.visible = b.fan.visible; b.hands[0].visible = !b.fan.visible;
      if (f.mode === 'float') {
        // the balloon form floats above the member's raised hand, on a ribbon
        b.bones.farm_R.localToWorld(handW.set(-0.075, -0.115, 0)); b.root.worldToLocal(handW);
        tmp.copy(handW).add(new THREE.Vector3(-0.12 + 0.03 * Math.sin(t * 1.3), H + 0.12 + 0.02 * Math.sin(t * 0.9), 0));
        if (first) g.position.copy(tmp);
        vel.addScaledVector(tmp.clone().sub(g.position).multiplyScalar(26).sub(vel.clone().multiplyScalar(5)), Math.min(dt, 0.05)); g.position.addScaledVector(vel, Math.min(dt, 0.05));
        g.rotation.z = 0.15 * Math.sin(t * 1.1);
        const a = lineG.attributes.position as THREE.BufferAttribute; a.setXYZ(0, handW.x, handW.y, handW.z); a.setXYZ(1, g.position.x, g.position.y + bb.min.y + H * 0.35, g.position.z); a.needsUpdate = true;
        first = false;
      }
      // the morph: the new form unrolls from a swirl of ink ribbons (0.7 s, no glow)
      if (morph.t >= 0) {
        morph.t += dt; const u = Math.min(1, morph.t / 0.7), e = 1 - Math.pow(1 - u, 3);
        sq.scale.multiplyScalar(Math.max(0.01, e * (1 + 0.15 * Math.sin(u * Math.PI))));
        if (morph.ribbons) { morph.ribbons.position.copy(g.position).add(new THREE.Vector3(0, H * 0.5, 0)); morph.ribbons.rotation.y = u * 9; morph.ribbons.scale.setScalar(0.6 + u * 0.8); morph.ribbons.children.forEach((r) => ((r as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - u); }
        if (u >= 1) { morph.t = -1; if (morph.ribbons) { b.root.remove(morph.ribbons); morph.ribbons = null; } }
      }
    };
    return true;
  }
  /** the slime paint for the code-painted base form: light belly, darker crown, soft brush marks (palette-mapped) */
  function slimeTex() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, '#e9a0a0'); g.addColorStop(0.35, '#f0b0ac'); g.addColorStop(0.55, '#fbe0d8'); g.addColorStop(1, '#fbe6dc');
    x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    const b = brushTex('#000', '#fff', '#000', 128, 91).image as HTMLCanvasElement; x.globalAlpha = 0.1; x.drawImage(b, 0, 0, 256, 256); x.globalAlpha = 1;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
  }
  /** start the ink-swirl morph (when the partner changes form) */
  function startMorph() {
    const b = B!; const g = new THREE.Group();
    const tex = brushTex('#ffffff', '#ffffff', '#cccccc', 128, 77);
    // thick painted ink ribbons in the member's palette (shadow / body / light), swirling up around the new form
    const pal = PALETTE_UNIFORM.value;
    for (let i = 0; i < 14; i++) {
      const pts: THREE.Vector3[] = []; const a0 = (i / 14) * Math.PI * 2;
      for (let k = 0; k <= 20; k++) { const u = k / 20, a = a0 + u * 3.2, r = 0.32 + 0.22 * Math.sin(u * Math.PI); pts.push(new THREE.Vector3(Math.cos(a) * r, (u - 0.5) * 0.8, Math.sin(a) * r)); }
      const col = pal[i % 3].clone().convertLinearToSRGB();
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.022 + 0.014 * (i % 3), 6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1, color: col }));
      g.add(m);
    }
    g.userData.prop = 1; b.root.add(g); morph = { t: 0, ribbons: g };
  }

  async function setPlanet(p: Planet) {
    if (!B) return;
    clearProp();
    setPalette(S.palette ?? 'rose');
    if (partnerOn() && (await partnerProp(p))) { if (morphNext) startMorph(); morphNext = false; (B.body.material as THREE.Material).visible = true; B.ink.visible = S.ink; return; }
    if (p === 'jupiter') await jupiterProp();
    if (p === 'uranus') await uranusProp();
    if (p === 'mars') marsProp();
    if (p === 'pluto') plutoProp();
    if (p === 'mercury' && !(await creatureProp('mercury-slime.glb', 0.95, 0.34, 0.03))) mercuryProp();
    if (p === 'venus' && !(await creatureProp('venus-cloud.glb', 1.35, 0.3, 0.02))) venusProp();
    if (p === 'neptune') await neptuneProp();
    if (p === 'saturn') await saturnProp();
    (B.body.material as THREE.Material).visible = p !== 'saturn'; B.ink.visible = p !== 'saturn' && S.ink;
  }

  // ---------- clips (bone eulers from code; the planet clip = the planet's pose set) ----------
  const E = (b: THREE.Bone, x = 0, y = 0, z = 0) => b.rotation.set(x, y, z);
  let shutEyes = false;
  function pose(clip: Clip, t: number) {
    if (!B) return;
    shutEyes = false;
    const bn = B.bones;
    for (const k of Object.keys(bn)) bn[k].rotation.set(0, 0, 0);
    bn.root.position.set(0, 0, 0);
    B.fig.rotation.set(0, 0, 0); B.fig.position.set(0, 0, 0);
    if (S.planet === 'saturn' && !partnerOn()) { saturnPose(t, lastDt); return; }
    const pc = clip === 'planet' && partnerOn() ? (({ none: 'ride', jupiter: 'lie', pluto: 'rim', saturn: 'ride', mercury: 'rim', venus: 'ride', mars: 'rim', neptune: 'rim', uranus: 'rim' } as Partial<Record<Planet, string>>)[S.planet] ?? null) : null;
    const c = pc ?? (clip === 'planet' ? ({ jupiter: 'fly', uranus: 'walkBalloon', mars: 'sitWave', pluto: 'sitPoint', mercury: 'sitReins', venus: 'sitCheer', neptune: 'sitWave', saturn: 'idle', none: 'idle' } as Record<Planet, string>)[S.planet] : clip);
    const br = Math.sin(t * 2.2);
    // arms: rest A-pose in the model; z rotation lowers (+ for left? left arm is +x: rotate -z lowers it)
    const armsDown = (a = 0.35) => { E(bn.uarm_L, 0, 0, -a); E(bn.uarm_R, 0, 0, a); };
    switch (c) {
      case 'idle': {
        armsDown(0.3 + 0.03 * br); E(bn.farm_L, -0.25, 0, 0.1); E(bn.farm_R, -0.25, 0, -0.1);
        E(bn.chest, 0.02 * br, 0, 0); E(bn.head, 0.03 * Math.sin(t * 1.1), 0.12 * Math.sin(t * 0.5), 0.05 * Math.sin(t * 0.7));
        bn.root.position.y = 0.004 * (br + 1);
        break;
      }
      case 'walk':
      case 'walkBalloon': {
        const w = t * 7.5, s = Math.sin(w), skip = c === 'walkBalloon';
        E(bn.thigh_L, -0.55 * s - (skip ? 0.35 * Math.max(0, s) : 0), 0, 0); E(bn.thigh_R, 0.55 * s - (skip ? 0.35 * Math.max(0, -s) : 0), 0, 0);
        E(bn.foot_L, Math.max(0, 0.5 * Math.sin(w + 1.2)), 0, 0); E(bn.foot_R, Math.max(0, -0.5 * Math.sin(w + 1.2)), 0, 0);
        E(bn.hem, 0.08 * Math.sin(w * 2) - 0.06, 0, 0.05 * s);
        E(bn.hips, 0, 0.12 * s, 0.04 * s); E(bn.chest, 0.06, -0.15 * s, -0.03 * s);
        bn.root.position.y = skip ? 0.07 * Math.abs(Math.sin(w)) ** 1.5 : 0.018 * Math.abs(Math.cos(w));
        E(bn.head, -0.05 + 0.04 * Math.cos(w * 2), 0.1 * s, 0.06 * Math.sin(w));
        E(bn.uarm_L, 0.5 * s, 0, -0.45); E(bn.farm_L, -0.2, 0, 0);
        if (c === 'walkBalloon') { E(bn.uarm_R, -0.1, 0, -0.95 - 0.05 * s); E(bn.farm_R, 0, 0, -0.95); E(bn.chest, 0.04, -0.12 * s, 0.08); const look = Math.max(0, Math.sin(t * 0.8)) ** 4; E(bn.head, -0.1 - 0.35 * look, 0.2 + 0.2 * look, 0.1 + 0.05 * Math.sin(w)); B.fig.rotation.z = 0.06; }
        else { E(bn.uarm_R, -0.5 * s, 0, 0.45); E(bn.farm_R, -0.2, 0, 0); }
        break;
      }
      case 'fly': {
        // body leaning into the flight, legs tucked back and kicking, arms hugging (the scroll)
        const f = Math.sin(t * 2.6);
        // lean into the flight, a lazy banking roll and a bob in time with the wing strokes (the 2D mini's tilt)
        B.fig.rotation.set(0.36 + 0.04 * Math.sin(t * 2.6), 0.18 * Math.sin(t * 0.45), 0.12 * Math.sin(t * 0.7)); B.fig.position.set(0.05 * Math.sin(t * 0.45), 0.42 + 0.035 * Math.sin(t * 2.6 * 1.25), 0);
        E(bn.thigh_L, 0.55 + 0.25 * f, 0, 0.05); E(bn.thigh_R, 0.7 - 0.25 * f, 0, -0.05);
        E(bn.foot_L, 0.7, 0, 0); E(bn.foot_R, 0.9, 0, 0);
        E(bn.hem, 0.45 + 0.08 * Math.sin(t * 5), 0, 0.04 * f);
        E(bn.uarm_L, -1.0, 0, -0.25); E(bn.farm_L, -0.6, 0, -0.5); E(bn.uarm_R, -1.0, 0, 0.25); E(bn.farm_R, -0.6, 0, 0.5);
        E(bn.head, -0.42 + 0.05 * f, 0.1 * Math.sin(t * 0.6), 0.14 + 0.06 * Math.sin(t * 0.9));
        break;
      }
      case 'swim': {
        const f = Math.sin(t * 3);
        B.fig.rotation.x = 1.05; B.fig.position.set(0, 0.35 + 0.02 * f, 0);
        E(bn.thigh_L, 0.35 * f, 0, 0.05); E(bn.thigh_R, -0.35 * f, 0, -0.05);
        E(bn.hem, 0.3 + 0.1 * f, 0, 0);
        E(bn.uarm_L, -1.4 - 0.6 * Math.sin(t * 1.5), 0, -0.2 - 0.5 * Math.sin(t * 1.5)); E(bn.uarm_R, -1.4 - 0.6 * Math.sin(t * 1.5), 0, 0.2 + 0.5 * Math.sin(t * 1.5));
        E(bn.head, -1.2, 0, 0);
        break;
      }
      case 'lie': {
        shutEyes = false; // the regular face for now (client 2026-12-17)
        // lying prone on Bati's round back: cheek on it (head turned to the camera side), arms round its sides, legs
        // trailing behind; the left hand still holds the uchiwa up (client pick 2026-12-17)
        const f2 = Math.sin(t * 2.2);
        // the body lies (root bone), Bati (in the figure group) stays level under it
        B.fig.position.set(0, 0.62 + 0.05 * f2, 0); E(bn.root, 1.32 + 0.02 * f2, 0, 0); bn.root.position.set(0, LIE_Y, LIE_Z + (B.fan.visible ? 0 : LIE_REACH));
        E(bn.thigh_L, 0.15, 0, 0.12); E(bn.thigh_R, 0.25 + 0.1 * Math.max(0, f2), 0, -0.12); E(bn.foot_L, 0.5, 0, 0); E(bn.foot_R, 0.7, 0, 0); E(bn.hem, 0.2, 0, 0);
        if (B.fan.visible) { E(bn.uarm_L, 1.25, 0, 0.75); E(bn.farm_L, 0.2, 0, 0.6); } else { E(bn.uarm_L, -2.45, 0, 0.25); E(bn.farm_L, 0, 0, 0.1); } // no uchiwa: both hands forward to the feelers
        E(bn.uarm_R, B.fan.visible ? -0.2 : -2.45, 0, B.fan.visible ? 0.95 : -0.25); E(bn.farm_R, B.fan.visible ? -0.6 : 0, 0, B.fan.visible ? -0.6 : -0.1);
        E(bn.chest, -0.1, 0, 0); E(bn.head, -0.9, 0.85, 0.2);
        break;
      }
      case 'hugFront': {
        // both arms round Bati held in front of the chest, cheek against its top, legs dangling: they fly together
        const f2 = Math.sin(t * 2.6);
        B.fig.position.set(0, 0.55 + 0.06 * f2, 0); B.fig.rotation.set(0.12 + 0.03 * f2, 0, 0.06 * Math.sin(t * 0.9));
        E(bn.thigh_L, 0.25 + 0.15 * f2, 0, 0.08); E(bn.thigh_R, 0.35 - 0.15 * f2, 0, -0.08); E(bn.foot_L, 0.5, 0, 0); E(bn.foot_R, 0.6, 0, 0); E(bn.hem, 0.25, 0, 0);
        E(bn.uarm_L, -1.25, 0, -0.45); E(bn.farm_L, -0.35, 0, 1.0); E(bn.uarm_R, -1.25, 0, 0.45); E(bn.farm_R, -0.35, 0, -1.0); // arms spread round the bigger Bati
        E(bn.chest, 0.15, 0, 0); E(bn.head, 0.05, 0.3, 0.2); // cheek tilted onto Bati's head, face still to the camera
        break;
      }
      case 'sitWave':
      case 'sitPoint':
      case 'sitReins':
      case 'sitCheer':
      case 'hug':
      case 'rim':
      case 'ride':
      case 'sit': {
        E(bn.thigh_L, -1.35, 0, 0.12); E(bn.thigh_R, -1.35, 0, -0.12);
        E(bn.foot_L, 1.2 + 0.25 * Math.max(0, Math.sin(t * 2)), 0, 0); E(bn.foot_R, 1.2 + 0.25 * Math.max(0, Math.sin(t * 2 + 2)), 0, 0);
        E(bn.hem, -0.9, 0, 0);
        bn.root.position.y = -0.1;
        E(bn.uarm_L, -0.7, 0, -0.35); E(bn.farm_L, -0.4, 0, 0); E(bn.uarm_R, -0.7, 0, 0.35); E(bn.farm_R, -0.4, 0, 0);
        E(bn.head, 0.04 * Math.sin(t * 1.2), 0.15 * Math.sin(t * 0.6), 0.05);
        if (c === 'sitWave') { E(bn.uarm_R, 0.25, 0, -1.25); E(bn.farm_R, 0, 0, -1.0 + 0.45 * Math.sin(t * 7)); E(bn.uarm_L, -0.3, 0, -0.75); E(bn.farm_L, -0.3, 0, 0); E(bn.head, 0.02, 0.15, 0.14 + 0.04 * Math.sin(t * 3.5)); }
        if (c === 'sitPoint') { E(bn.uarm_L, -1.35, 0, -0.35); E(bn.farm_L, -0.1, 0, 0); E(bn.uarm_R, -0.2, 0, 0.6); E(bn.farm_R, -0.6, 0, 0); E(bn.head, -0.05, 0.25, -0.08); }
        if (c === 'sitCheer') { const j = Math.sin(t * 2.4); E(bn.uarm_L, 0.1, 0, 1.0 + 0.15 * j); E(bn.uarm_R, 0.1, 0, -1.0 - 0.15 * j); E(bn.farm_L, 0, 0, 0.5); E(bn.farm_R, 0, 0, -0.5); E(bn.head, -0.06, 0.15 * Math.sin(t * 0.7), 0.12 * Math.sin(t * 1.2)); }
        if (c === 'rim') { // both hands resting on the vehicle's front rim, a little lean forward (the user's reference: the cloud and jelly vehicles)
          E(bn.uarm_L, -1.05, 0, -0.32); E(bn.farm_L, -0.45, 0, 0.35); E(bn.uarm_R, -1.05, 0, 0.32); E(bn.farm_R, -0.45, 0, -0.35); E(bn.chest, 0.12, 0, 0); E(bn.head, -0.06, 0.12 * Math.sin(t * 0.7), 0.08 * Math.sin(t * 1.1)); }
        if (c === 'ride') { // Moon trike: sitting deep in the sofa-like seat, leaning back along it, thighs forward and the legs
          // folded down inside the body (not seen), both hands forward on the handlebar
          E(bn.thigh_L, -1.5, 0, 0.1); E(bn.thigh_R, -1.5, 0, -0.1); E(bn.foot_L, 1.75, 0, 0); E(bn.foot_R, 1.75, 0, 0); E(bn.hem, -1.1, 0, 0);
          E(bn.chest, -0.06, 0, 0); E(bn.head, 0.1 + 0.03 * Math.sin(t * 1.2), 0.1 * Math.sin(t * 0.6), 0.04 * Math.sin(t * 0.9));
          E(bn.uarm_L, -0.5, 0, -0.1); E(bn.farm_L, -0.8, 0, 0.1); E(bn.uarm_R, -0.5, 0, 0.1); E(bn.farm_R, -0.8, 0, -0.1); } // hands low, inside the hollow
        if (c === 'hug') { // hugging Bati's body from on top (Jupiter moth, Pluto ink bird): lying forward, arms around it
          B.fig.rotation.x = 0.55; E(bn.thigh_L, 0.35, 0, 0.3); E(bn.thigh_R, 0.45, 0, -0.3); E(bn.foot_L, 0.6, 0, 0); E(bn.foot_R, 0.7, 0, 0); E(bn.hem, 0.4, 0, 0);
          E(bn.uarm_L, -1.55, 0, -0.55); E(bn.farm_L, -0.3, 0, 0.9); E(bn.uarm_R, -1.55, 0, 0.55); E(bn.farm_R, -0.3, 0, -0.9); E(bn.head, -0.5, 0.15 * Math.sin(t * 0.6), 0.1); }
        if (c === 'sitReins') { E(bn.thigh_L, -1.2, 0, 0.45); E(bn.thigh_R, -1.2, 0, -0.45); E(bn.uarm_L, -0.9, 0, -0.2); E(bn.farm_L, -0.5, 0, 0.2); E(bn.uarm_R, -0.9, 0, 0.2); E(bn.farm_R, -0.5, 0, -0.2); E(bn.head, -0.12, 0.1 * Math.sin(t * 0.7), 0.1); }
        if (['mars', 'pluto', 'mercury', 'neptune', 'venus'].includes(S.planet) || (['jupiter', 'saturn', 'uranus', 'none'].includes(S.planet) && partnerOn())) {
          // ride: the vehicle's bob and tilt carry the rider (the seat socket is the vehicle top)
          const ride = S.planet === 'none' ? { y: 0.15, bob: 0.008, f: 4, tilt: 0.02 } : S.planet === 'mars' ? { y: 0.6, bob: 0.03, f: 1.6, tilt: 0.06 } : S.planet === 'neptune' ? { y: 0.66, bob: 0.03, f: 1.3, tilt: 0.05 } : S.planet === 'mercury' ? { y: 0.74, bob: 0.05, f: 1.8, tilt: 0.05 } : S.planet === 'jupiter' ? { y: 0.7, bob: 0.06, f: 2.6, tilt: 0.1 } : S.planet === 'saturn' ? { y: 0.62, bob: 0.06, f: 3.0, tilt: 0.08 } : S.planet === 'venus' ? { y: 0.62, bob: 0.05, f: 1.4, tilt: 0.06 } : S.planet === 'uranus' ? { y: 0.55, bob: 0.05, f: 1.1, tilt: 0.06 } : { y: 0.6, bob: 0.04, f: 2.2, tilt: 0.08 };
          B.fig.position.y = ride.y - (c === 'hug' ? 0.14 : 0) + ride.bob * Math.sin(t * ride.f); if (c === 'hug') B.fig.position.z = S.planet === 'pluto' ? -0.16 : 0.08; // Pluto: sit on the bird's back, its head stays in front B.fig.rotation.z = ride.tilt * Math.sin(t * ride.f * 0.5); B.fig.rotation.x = (c === 'hug' ? 0.75 : 0) + 0.05 * Math.sin(t * ride.f * 0.7);
          bn.root.position.y = -0.1;
          if (c === 'ride') { E(bn.root, -RIDE_BACK, 0, 0); bn.root.position.z = -RIDE_Z; }
        }
        break;
      }
      case 'surf': {
        // standing sideways on the cloud board, knees bent, arms out for balance, the board carries the rider
        const f = Math.sin(t * 1.7);
        B.fig.position.y = 0.32 + 0.04 * f; B.fig.rotation.set(0.04 * Math.sin(t * 1.1), 0.5, 0.08 * f);
        E(bn.thigh_L, -0.45, 0, 0.3); E(bn.thigh_R, 0.15, 0, -0.3); E(bn.foot_L, 0.5, 0, 0); E(bn.foot_R, 0.25, 0, 0);
        bn.root.position.y = -0.03; E(bn.hips, 0, -0.2, 0); E(bn.chest, 0.15, -0.25, 0.05 * f);
        E(bn.uarm_L, 0, 0.3, 0.55 + 0.15 * f); E(bn.uarm_R, 0, -0.3, -0.55 + 0.15 * f); E(bn.farm_L, 0, 0, 0.3); E(bn.farm_R, 0, 0, -0.3);
        E(bn.hem, -0.25, 0, 0.1 * f); E(bn.head, -0.1, -0.35, 0.1);
        break;
      }
      case 'cheer': {
        const j = Math.abs(Math.sin(t * 4));
        bn.root.position.y = 0.07 * j;
        E(bn.uarm_L, 0.35, 0, 1.5 + 0.2 * j); E(bn.uarm_R, 0.35, 0, -1.5 - 0.2 * j); E(bn.farm_L, 0, 0, 0.3); E(bn.farm_R, 0, 0, -0.3);
        E(bn.thigh_L, -0.2 * j, 0, 0.12 * j); E(bn.thigh_R, -0.2 * j, 0, -0.12 * j); E(bn.hem, -0.1 * j, 0, 0);
        E(bn.head, -0.15 * j, 0, 0.08 * Math.sin(t * 2));
        break;
      }
      case 'carry': {
        // the right arm round Bati at the hip (a hug-carry), a little lean toward it
        armsDown(0.3 + 0.03 * br); E(bn.uarm_R, -0.75, 0, 0.45); E(bn.farm_R, -1.1, 0, -1.05);
        E(bn.chest, 0.02 * br, 0, -0.05); E(bn.head, 0.03 * Math.sin(t * 1.1), 0.12 * Math.sin(t * 0.5), -0.06);
        bn.root.position.y = 0.004 * (br + 1);
        break;
      }
      case 'wave': {
        armsDown(0.32);
        E(bn.uarm_R, 0.25, 0, -1.25); E(bn.farm_R, 0, 0, -1.0 + 0.45 * Math.sin(t * 7));
        E(bn.chest, 0, 0, 0.06); E(bn.head, 0.02, 0.1, 0.14 + 0.04 * Math.sin(t * 3.5));
        bn.root.position.y = 0.004 * (br + 1);
        break;
      }
    }
    // the member holds the idol uchiwa up beside the face (right hand, a fist round the stick); cheer/wave wave it
    if (B.fan.visible) {
      // the LEFT hand (the side toward the 3/4 camera, so the head never hides the fan)
      const waving = c === 'cheer' || c === 'wave';
      if (c !== 'cheer' && c !== 'hug' && c !== 'hugFront' && c !== 'lie') { E(bn.uarm_L, -0.4, 0, 1.1); E(bn.farm_L, -0.1, 0, 0.95 + 0.05 * Math.sin(t * 1.7)); } // the arm a little forward: the fan stays in front of the head plane
      B.root.updateMatrixWorld(true);
      const hp = B.grip.localToWorld(new THREE.Vector3(0, -0.03, 0.02)); B.fig.worldToLocal(hp);
      B.fan.position.copy(hp); // the stick runs through the fist
      const tilt = (waving ? 0.5 + 0.4 * Math.sin(t * 6) : (c === 'hug' ? 0.8 : c === 'hugFront' ? 1.3 : 0.7) + 0.05 * Math.sin(t * 2.3)) + B.fig.rotation.z;
      B.fan.rotation.set(-B.fig.rotation.x + 0.05, 0.6, -tilt); // leaning out and turned toward the 3/4 camera: clear of the head
      for (const ch of B.fan.children) if (ch.userData.level) ch.rotation.z = tilt * 0.85; // the word stays level (readable)
    }
    { const sh = B.head?.getObjectByName('closedEyes'); if (sh) sh.visible = shutEyes; }
    // ear twitch: the whole pair (one baked mesh)
    B.ears.rotation.x = Math.sin(t * 1.7) > 0.985 ? 0.08 : 0;
  }

  // ---------- crowd (perf check): n-1 clones of the mini, each its own skeleton copying the main pose ----------
  let crowd: { root: THREE.Object3D; bones: THREE.Bone[]; src: THREE.Bone[] }[] = [];
  function setCrowd(n: number) {
    if (!B) return;
    for (const c of crowd) scene.remove(c.root);
    crowd = [];
    const src: THREE.Bone[] = []; B.root.traverse((o) => { if ((o as THREE.Bone).isBone) src.push(o as THREE.Bone); });
    for (let i = 1; i < n; i++) {
      const r = skClone(B.root);
      const ring = Math.ceil(i / 6), a = (i % 6) / 6 * Math.PI * 2 + ring;
      r.position.set(Math.sin(a) * 0.75 * ring, 0, -Math.abs(Math.cos(a)) * 0.9 * ring);
      const bones: THREE.Bone[] = []; r.traverse((o) => { if ((o as THREE.Bone).isBone) bones.push(o as THREE.Bone); });
      scene.add(r); crowd.push({ root: r, bones, src });
    }
  }
  function syncCrowd() {
    for (const c of crowd) c.bones.forEach((b, i) => { const s0 = c.src[i]; if (s0) { b.quaternion.copy(s0.quaternion); b.position.copy(s0.position); } });
  }

  // ---------- camera ----------
  function placeCam(v: View) {
    const flying = (S.clip === 'planet' && S.planet === 'jupiter') || S.clip === 'fly' || S.clip === 'swim';
    const d = S.dist ?? (S.planet === 'none' && partnerOn() ? 6.0 : S.planet === 'uranus' && partnerOn() ? 4.6 : S.planet === 'jupiter' && partnerOn() ? 5.0 : S.planet === 'uranus' || flying || (S.clip === 'planet' && ['mercury', 'neptune', 'pluto', 'venus', 'mars', 'saturn'].includes(S.planet)) ? 3.8 : 3.0);
    const riding = S.clip === 'planet' && ['mars', 'pluto', 'mercury', 'venus', 'neptune'].includes(S.planet);
    const ty = S.planet === 'none' && partnerOn() ? 0.85 : S.planet === 'uranus' && partnerOn() ? 1.45 : S.planet === 'jupiter' && partnerOn() ? 0.75 : S.planet === 'saturn' ? 0.75 : flying ? 0.85 : S.planet === 'uranus' ? 0.85 : riding ? (S.planet === 'mercury' ? 0.92 : 0.78) : 0.58;
    const deg: Record<View, [number, number]> = { front: [0, 6], q3: [35, 10], side: [90, 6], behind: [180, 14], 'behind-side': [140, 16], top: [30, 55], free: [35, 10] };
    const [yaw0, pitch0] = deg[v];
    const yaw = S.yaw ?? yaw0, pitch = S.pitch ?? pitch0;
    const a = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
    const tx = partnerOn() && !S.solo ? 0.12 : 0; // keep the member's uchiwa (left hand) in frame
    // the content disc sits behind-above the pair: frame both (a little higher and further)
    const dd = d + (S.content === 'disc' && S.dist === undefined ? 1.6 : 0), tyy = (S.ty ?? ty) + (S.content === 'disc' && S.ty === undefined ? 0.8 : 0);
    controls.target.set(tx, tyy, 0);
    cam.position.set(tx + Math.sin(a) * Math.cos(p) * dd, tyy + Math.sin(p) * dd, Math.cos(a) * Math.cos(p) * dd);
    cam.lookAt(controls.target);
    controls.update();
  }

  function resize() {
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }

  async function apply(prev: State | null) {
    if (!B) return;
    if (!prev || prev.member !== S.member || prev.hairCap !== S.hairCap || prev.seatBack !== S.seatBack || prev.neckShown !== S.neckShown || JSON.stringify(prev.seatTry ?? null) !== JSON.stringify(S.seatTry ?? null)) {
      if (B.head) B.headSock.remove(B.head);
      B.head = null; B.headInfo = null;
      const m = MEMBERS.find((x) => x.id === S.member);
      if (m && m.head) {
        const h = await headOf(m);
        B.head = h.g; B.headInfo = h.info; B.headSock.add(h.g);
        // hands to the member's skin (the body's hands are a generic tone): multiply-tint in the body material
        if (h.info) {
        B.handTint.copy(h.info.skin);
        const ref = new THREE.Color().setRGB(0.93, 0.72, 0.55, THREE.SRGBColorSpace); // the body's painted hand tone
        void ref; SKIN_U.value.copy(h.info.skin); // linear member skin; the shader keeps the hand's painted shading
        HAND_MAT.color.copy(h.info.skin);
        }
      }
    }
    if (!prev || prev.member !== S.member || prev.ear !== S.ear) setEars(S.ear);
    if (prev && prev.planet !== S.planet && !frozen) morphNext = true; // still shots (frozen t) never morph
    if (prev && (prev.palette !== S.palette || prev.fav !== S.fav || prev.partner !== S.partner || prev.solo !== S.solo || prev.addon !== S.addon || (prev.ear !== S.ear && S.addon === 'ears'))) await setPlanet(S.planet);
    if (B && !S.solo) B.fig.visible = true;
    if (!prev || prev.planet !== S.planet || prev.member !== S.member || (S.planet === 'saturn' && (prev.ear !== S.ear || prev.ballEars !== S.ballEars)) || prev.bookFace !== S.bookFace) await setPlanet(S.planet);
    HUE.value = S.hue ?? 0;
    scene.background = S.transparent ? null : S.plain ? new THREE.Color(0xffffff) : skyBg; ground.visible = !S.plain && !S.transparent; // plain: the fidelity gate renders on white
    if ((S.n ?? 1) !== (prev?.n ?? 1) || (crowd.length && (prev?.member !== S.member || prev?.planet !== S.planet))) setCrowd(S.n ?? 1);
    B.ink.visible = S.ink && S.planet !== 'saturn';
    if (B.head) B.head.children[1].visible = S.ink;
    if (S.view !== 'free' && (!prev || prev.view !== S.view || prev.clip !== S.clip || prev.planet !== S.planet || prev.dist !== S.dist || prev.yaw !== S.yaw || prev.pitch !== S.pitch || prev.ty !== S.ty || prev.content !== S.content)) placeCam(S.view);
  }

  // the content shown by magic: a round thumbnail disc behind-above each person (contentDisc.ts; ?content=disc)
  const discs = createContentDiscs(scene, cam);
  let actT = 0, lastAct: DiscAct = 'idle';
  const headW = new THREE.Vector3();
  function tickDiscs(dt: number) {
    if (!B || S.content !== 'disc' || S.planet === 'none') { discs.update(t, [], 'idle', 0); return; } // the Moon shows no content (client 2026-12-17: works in progress can be many)
    discs.setPlanet(S.planet);
    const act = S.act ?? 'idle';
    if (act !== lastAct) { actT = 0; lastAct = act; }
    actT += dt / (act === 'keep' ? 1.3 : 0.8);
    B.root.updateMatrixWorld(true); B.headSock.getWorldPosition(headW); headW.y += 0.25;
    const people = [headW.clone(), ...crowd.map((c) => headW.clone().sub(B!.root.position).add(c.root.position))];
    const face = new THREE.Vector3(0, 0, 1).applyQuaternion(B.fig.getWorldQuaternion(new THREE.Quaternion())); // the member's facing
    discs.update(t, people, act, S.actP ?? Math.min(1, actT), frozen, people.map(() => face));
  }
  let t = S.t ?? 0, last = performance.now(), raf = 0, frozen = S.t !== undefined;
  // (lastDt is declared near the top of the scene)
  let skip = false;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (init.transparent && (skip = !skip)) return; // the trip's live avatar renders at about half the display rate
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; lastDt = dt;
    if (!frozen) t += dt * S.speed;
    pose(S.clip, t);
    B?.propTick?.(t, dt);
    if (crowd.length) syncCrowd();
    tickDiscs(dt);
    controls.update();
    renderer.render(scene, cam);
  };

  const ready = (async () => {
    resize();
    B = await buildBody();
    await apply(null);
    if (embed) return;
    window.addEventListener('resize', resize);
    loop();
  })();

  return {
    ready,
    root: () => B?.root ?? null,
    tick(dt: number) {
      lastDt = dt;
      if (!frozen) t += dt * S.speed;
      pose(S.clip, t);
      B?.propTick?.(t, dt);
    },
    state: () => ({ ...S }),
    info: () => ({ ...info, calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    async set(s) {
      const prev = { ...S };
      Object.assign(S, s);
      if (s.t !== undefined) { t = s.t; frozen = true; } else if ('t' in s) frozen = false;
      await ready;
      await apply(prev);
      // settle springs for still shots
      if (frozen && B?.propTick && morph.t < 0) for (let i = 0; i < 60; i++) { pose(S.clip, t); B.root.updateMatrixWorld(true); B.propTick(t, 1 / 60); }
    },
    play() { frozen = false; },
    /** the current head alone, front, orthographic, at rest (bones zeroed), 800 px: for the exact eye measure (size gate) */
    headShot() {
      const b = B!; const hd = b.head!;
      for (const k of Object.keys(b.bones)) b.bones[k].rotation.set(0, 0, 0);
      b.bones.root.position.set(0, 0, 0); b.fig.position.set(0, 0, 0); b.fig.rotation.set(0, 0, 0); b.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(hd.children[0]);
      const cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, half = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y) * 0.55;
      const oc = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 20); oc.position.set(cx, cy, 5); oc.lookAt(cx, cy, 0);
      const keep = new Set<THREE.Object3D>(); hd.traverse((o) => keep.add(o));
      const hidden: THREE.Object3D[] = [];
      // the head hangs under the body's bones: hide other meshes by material, never an ancestor of the head
      const hiddenM: THREE.Material[] = [];
      scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !keep.has(o)) { for (const mt of [m.material].flat() as THREE.Material[]) if (mt.visible) { mt.visible = false; hiddenM.push(mt); } } });
      hd.children[1].visible = false;
      const sz = new THREE.Vector2(); renderer.getSize(sz); const pr = renderer.getPixelRatio();
      renderer.setPixelRatio(1); renderer.setSize(800, 800, false);
      const bgk = scene.background; scene.background = new THREE.Color(0xffffff);
      renderer.render(scene, oc);
      const data = canvas.toDataURL('image/png');
      scene.background = bgk; hidden.forEach((o) => (o.visible = true)); hiddenM.forEach((mt) => (mt.visible = true)); hd.children[1].visible = S.ink;
      renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false);
      return { data, x0: cx - half, y1: cy + half, upp: (2 * half) / 800 };
    },
    bench(frames) {
      const t0 = performance.now();
      for (let i = 0; i < frames; i++) { t += 1 / 60; pose(S.clip, t); B?.propTick?.(t, 1 / 60); if (crowd.length) syncCrowd(); renderer.render(scene, cam); }
      renderer.getContext().finish();
      return (performance.now() - t0) / frames;
    },
    shot() {
      pose(S.clip, t); B?.root.updateMatrixWorld(true); B?.propTick?.(t, 0.001);
      renderer.render(scene, cam);
      // PNG keeps the alpha of a transparent render (the head cards of the per-user pipeline, scripts/head3d/cards)
      return init.transparent ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
    },
    dispose() {
      cancelAnimationFrame(raf); window.removeEventListener('resize', resize); controls.dispose(); renderer.dispose();
    },
  };
}
