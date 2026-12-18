import * as THREE from 'three';
import { MAX_FLOORS } from '@/lib/interior/model';
import { FLOOR_H, RING_R, frontIndex, layoutFor, slotPose, snapRot, turnTarget, visibleIndices, type Layout } from '@/lib/interior/ring';
import { C, PROP, barkTex, canvas, tex, ceilTex, floorTex, lanternTex, propUv, propsTex, wallTex, wingTex } from './paint';

/**
 * The My Tree room (design/spec/mytree-interior.md, v3 carousel): plain three.js, one WebGL context (the meadow is unmounted while the
 * room is open). A round wooden room; a lantern column in the middle; per floor (a user-made folder) a carousel of winged frames: a closed
 * ring for up to 12 works, a cover-flow window of ~7 for more (lib/interior/ring.ts layoutFor). One InstancedMesh of 16 per floor (only
 * the visible works are written each frame), one 1024 px thumbnail atlas of 16 cells of 256 per floor: a ring buffer (cell = index % 16)
 * painted as the window moves, for the current floor +- 1 only, released two floors away. The frames' pose (turn, front +15 %, back
 * faded, wing flap) is computed in the vertex shader; ring.ts mirrors it for picking. The building is as tall as the number of floors
 * (one set of meshes, parts switched on, no reload); each floor has a small painted name plate.
 * No real light on the room (painted light in the textures, no bloom); two lights only for the 3D hero (member on winged Bati).
 */
export type FrameItem = { id: string; image: string };
export type Rect = { x: number; y: number; w: number; h: number };
export type RoomStats = { calls: number; tris: number; fps: number; dpr: number; atlases: number };
export type RoomApi = {
  setWorks: (floors: { name: string; items: FrameItem[] }[], opts?: { hide?: string[]; stage?: number }) => void;
  turnBy: (dSlots: number) => void;
  releaseTurn: (vel: number) => void;
  turnTo: (slot: number, instant?: boolean) => void;
  jumpFloor: (f: number) => void;
  liftBy: (dFloors: number) => void;
  goFloor: (f: number) => void;
  setPull: (px: number) => void;
  floor: () => number;
  /** the work at the front of the current floor once the ring rests (null while it turns or on an empty floor) */
  front: () => { floor: number; slot: number } | null;
  slotRect: (floor: number, slot: number) => Rect | null;
  pick: (x: number, y: number) => { floor: number; slot: number } | null;
  flyIn: (ids: string[]) => Promise<void>;
  recallFx: (id: string) => Promise<void>;
  stats: () => RoomStats;
  dispose: () => void;
};

const ROOM_R = 10.5;
const FRAME_Y = 1.32;
const CAM = { y: 2.05, z: 8.3, lookY: 1.55, fov: 44 };
const WINDOW = { a: -0.42, y: 2.3, r: 1.25 };
const DOOR = { a: 0.5, w: 2.4, h: 2.4 };
const HERO = { x: -0.56, y: -0.16, z: 4.4, h: 0.9 };
const ATLAS = { cols: 4, rows: 4, cell: 256 };
const CAP = 16;
const HAZE = new THREE.Color(C.haze);
const QS = (k: string) => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null);

const frameVS = /* glsl */ `
attribute float part;
attribute float aSlot;
attribute float aCell;
attribute float aVis;
attribute float aPhase;
attribute vec4 aFly;
uniform float uRot;
uniform float uTime;
uniform float uY;
uniform float uR;
uniform float uS;
uniform float uStep;
uniform float uWin;
varying vec2 vUv;
varying float vPart;
varying float vFade;
varying float vCell;
varying float vFront;
void main() {
  float d = mod(aSlot - uRot + uS * 0.5, uS) - uS * 0.5;
  float th = d * uStep;
  float c = cos(th);
  float front = smoothstep(0.8, 1.0, c);
  // the window layout: works beyond +-uWin fade and shrink away (a closed ring has uWin = 99)
  float show = smoothstep(uWin + 0.75, uWin - 0.25, abs(d));
  float sc = (1.0 + 0.15 * front) * (0.8 + 0.2 * (c * 0.5 + 0.5)) * (0.55 + 0.45 * show);
  float yaw = th * 0.55;
  float bob = 0.05 * sin(uTime * 1.3 + aPhase);
  vec3 base = vec3(sin(th) * uR, uY + bob, cos(th) * uR);
  float fade = min(1.0, (1.0 - c) * 0.3 + (1.0 - show) * 0.6);
  sc *= step(0.01, show + aFly.w);
  float fw = aFly.w;
  base = mix(base, aFly.xyz, fw);
  yaw = mix(yaw, 0.0, fw);
  sc = mix(sc, 0.62, fw) * aVis;
  fade *= 1.0 - fw;
  vec3 p = position;
  if (part > 0.5) {
    float side = part < 1.5 ? -1.0 : 1.0;
    float hx = side * 0.5;
    float u = p.x - hx;
    float flap = 0.5 + 0.5 * sin(uTime * (2.2 + 7.0 * fw) + aPhase);
    float a = 0.2 + 0.8 * flap;
    p.x = hx + u * cos(a);
    p.z = -abs(u) * sin(a) - 0.02;
    p.y += abs(u) * 0.16 * (flap - 0.5);
  }
  p *= sc;
  float cy = cos(yaw), sy = sin(yaw);
  p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z) + base;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vUv = uv;
  vPart = part;
  vFade = fade;
  vCell = aCell;
  vFront = front * (1.0 - fw);
}`;
const frameFS = /* glsl */ `
uniform sampler2D uAtlas;
uniform sampler2D uWing;
uniform vec3 uHaze;
uniform float uHasAtlas;
uniform float uDim;
varying vec2 vUv;
varying float vPart;
varying float vFade;
varying float vCell;
varying float vFront;
vec3 s2l(vec3 c) { return pow(c, vec3(2.2)); }
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 col;
  float a = 1.0;
  if (vPart < 0.5) {
    vec2 q = (vUv - 0.5) * vec2(1.0, 1.22);
    float wob = (noise(q * 9.0 + vCell * 3.1) - 0.5) * 0.02;
    float d = sdRR(q, vec2(0.488, 0.598), 0.17) + wob;
    a = 1.0 - smoothstep(-0.006, 0.006, d);
    if (a < 0.02) discard;
    // the painted wood-gold rim: lit from the top-left, an ink edge, a brushy grain
    float lit = clamp(0.5 + (-q.x + q.y) * 0.7, 0.0, 1.0);
    vec3 rim = mix(s2l(vec3(0.66, 0.40, 0.20)), s2l(vec3(0.95, 0.72, 0.40)), lit);
    rim *= 0.9 + 0.16 * noise(vec2(atan(q.y, q.x) * 7.0, length(q) * 26.0));
    rim = mix(rim, s2l(vec3(1.0, 0.86, 0.6)), vFront * 0.25 * lit);
    rim = mix(rim, s2l(vec3(0.40, 0.24, 0.12)), smoothstep(-0.024, -0.004, d));
    col = rim;
    // the cream mat
    float dm = sdRR(q, vec2(0.415, 0.525), 0.13) + wob * 0.5;
    vec3 mat = s2l(vec3(0.99, 0.945, 0.85)) * (0.95 + 0.07 * noise(q * 42.0));
    mat *= 1.0 - 0.08 * smoothstep(0.0, 0.6, -q.y);
    col = mix(col, mat, smoothstep(0.004, -0.004, dm));
    // the aperture: a thin gold line, the work (an atlas cell, rounded corners), a soft inner shadow
    vec2 hb = vec2(0.345, 0.452);
    float di = sdRR(q, hb, 0.075);
    col = mix(col, s2l(vec3(0.85, 0.64, 0.28)), smoothstep(0.016, 0.009, di) * step(dm, 0.0));
    if (di < 0.004) {
      vec2 iuv = clamp(q / (hb * 2.0) + 0.5, 0.002, 0.998);
      vec2 cuv = (vec2(mod(vCell, 4.0), 3.0 - floor(vCell / 4.0)) + iuv) / vec2(4.0, 4.0);
      vec3 img = mix(s2l(vec3(0.93, 0.87, 0.76)), texture2D(uAtlas, cuv).rgb, uHasAtlas);
      img *= 0.8 + 0.2 * smoothstep(0.0, -0.06, di);
      col = mix(col, img, smoothstep(0.004, -0.002, di));
    }
  } else {
    vec4 t = texture2D(uWing, vUv);
    a = smoothstep(0.3, 0.6, t.a);
    if (a < 0.02) discard;
    col = t.rgb;
  }
  col = mix(col, uHaze, min(1.0, vFade + uDim));
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

/** one frame = the mat quad + two wing quads (part 0 / 1 / 2); the wings hinge at the mat's sides, upper half */
function frameGeo() {
  const pos: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [];
  const quad = (x0: number, y0: number, x1: number, y1: number, u0: number, u1: number, p: number) => {
    const b = pos.length / 3;
    pos.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
    part.push(p, p, p, p);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  quad(-0.5, -0.61, 0.5, 0.61, 0, 1, 0);
  quad(-0.5, -0.02, -1.18, 0.66, 0, 1, 1);
  quad(0.5, -0.02, 1.18, 0.66, 0, 1, 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

/** fake painted shading baked into vertex colours (the room has no lights): lit from the front-left-top */
function shade(g: THREE.BufferGeometry, col: string, lo = 0.62, hi = 1.08, light = new THREE.Vector3(-0.5, 0.75, 0.8).normalize(), topCol?: string) {
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  const out = new Float32Array(n.count * 3);
  const base = new THREE.Color(col), top = topCol ? new THREE.Color(topCol) : null;
  const v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i);
    const k = lo + (hi - lo) * Math.max(0, v.dot(light) * 0.5 + 0.5);
    c.copy(top && v.y > 0.6 ? top : base).multiplyScalar(k);
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** image cache (shared by the atlases and the card) */
const imgCache = new Map<string, Promise<HTMLImageElement | null>>();
export function loadImg(src: string) {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
    imgCache.set(src, p);
  }
  return p;
}

export function createRoomScene(host: HTMLDivElement, init: { member: string; onFront?: (f: { floor: number; slot: number } | null) => void; onFloor?: (f: number) => void }): RoomApi {
  const qdpr = Number(QS('dpr'));
  const dpr = qdpr > 0 ? qdpr : Math.min(window.devicePixelRatio || 1, 1.75);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.info.autoReset = false;
  host.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#5d3b1f');
  scene.fog = new THREE.Fog(HAZE.clone().multiplyScalar(0.92), 11, 26);
  const cam = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 60);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  let gone = false;

  // ---- the room shell -------------------------------------------------------------------------------------------------------
  const wallT = keep(wallTex());
  const wallMat = keep(new THREE.MeshBasicMaterial({ map: wallT, side: THREE.BackSide }));
  const wall = new THREE.Mesh(new THREE.BufferGeometry(), wallMat);
  scene.add(wall);
  const floorMesh = new THREE.Mesh(keep(new THREE.CircleGeometry(ROOM_R, 64).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: keep(floorTex()) })));
  scene.add(floorMesh);
  // a low painted dome over the top floor (rafters converge at the crown)
  const domeGeo = (() => {
    const prof = [0, 0.18, 0.4, 0.62, 0.8, 0.92, 1].map((t) => new THREE.Vector2(ROOM_R * Math.cos((t * Math.PI) / 2), 3.4 * Math.sin((t * Math.PI) / 2)));
    const g = new THREE.LatheGeometry(prof, 48);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i));
    return g;
  })();
  const ceilT = keep(ceilTex());
  const ceil = new THREE.Mesh(keep(domeGeo), keep(new THREE.MeshBasicMaterial({ map: ceilT, side: THREE.BackSide })));
  scene.add(ceil);
  const barkT = keep(barkTex());
  const column = new THREE.Mesh(new THREE.BufferGeometry(), keep(new THREE.MeshBasicMaterial({ map: barkT, vertexColors: true })));
  scene.add(column);
  // per floor: a round mossy dais under the ring, a thin gold-wood rail, the paper lantern on the column (+ its wooden caps)
  const daisGeo = keep(shade(new THREE.LatheGeometry([new THREE.Vector2(0, -0.2), new THREE.Vector2(1.25, -0.2), new THREE.Vector2(1.42, -0.06), new THREE.Vector2(1.45, 0.06), new THREE.Vector2(1.32, 0.16), new THREE.Vector2(0, 0.16)], 40), '#a8693a', 0.6, 1.1, undefined, '#86c25a'));
  const dais = new THREE.InstancedMesh(daisGeo, keep(new THREE.MeshBasicMaterial({ vertexColors: true })), MAX_FLOORS);
  scene.add(dais);
  const rail = new THREE.InstancedMesh(keep(shade(new THREE.TorusGeometry(RING_R, 0.04, 5, 56).rotateX(Math.PI / 2), C.gold, 0.7, 1.15)), keep(new THREE.MeshBasicMaterial({ vertexColors: true })), MAX_FLOORS);
  scene.add(rail);
  const lanternProfile: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const a = -Math.PI / 2 + t * Math.PI;
    lanternProfile.push(new THREE.Vector2(Math.max(0.16, Math.cos(a) * 0.78), Math.sin(a) * 0.58));
  }
  const lanternGeo = keep(new THREE.LatheGeometry(lanternProfile, 24));
  {
    // lit from inside: brighter where it faces the camera, warmer toward the top and bottom rims
    const n = lanternGeo.attributes.normal as THREE.BufferAttribute;
    const out = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      const nz = n.getZ(i), ny = Math.abs(n.getY(i));
      const k = 0.8 + 0.28 * Math.max(0, nz) - 0.18 * ny;
      out.set([k, k * (0.97 - 0.05 * ny), k * (0.9 - 0.12 * ny)], i * 3);
    }
    lanternGeo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  }
  const lanternT = keep(lanternTex());
  lanternT.repeat.set(1, 1);
  const lanterns = new THREE.InstancedMesh(lanternGeo, keep(new THREE.MeshBasicMaterial({ map: lanternT, vertexColors: true })), MAX_FLOORS);
  scene.add(lanterns);
  const capGeo = (() => {
    const a = new THREE.CylinderGeometry(0.3, 0.42, 0.14, 20).translate(0, 0.6, 0);
    const b = new THREE.CylinderGeometry(0.42, 0.3, 0.14, 20).translate(0, -0.6, 0);
    const k = new THREE.CylinderGeometry(0.05, 0.05, 0.3, 8).translate(0, -0.8, 0);
    const g = new THREE.BufferGeometry();
    const parts = [a, b, k].map((x) => x.toNonIndexed());
    const pos = parts.flatMap((x) => Array.from(x.attributes.position.array as Float32Array));
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    [a, b, k].forEach((x) => x.dispose());
    return keep(shade(g, '#7a4a26', 0.7, 1.15));
  })();
  const caps = new THREE.InstancedMesh(capGeo, keep(new THREE.MeshBasicMaterial({ vertexColors: true })), MAX_FLOORS);
  scene.add(caps);

  // props: the round window (meadow view), the round door, a plant, a mushroom stool, blossoms round the daises (one atlas, one draw)
  const propsT = keep(propsTex());
  const propsMat = keep(new THREE.MeshBasicMaterial({ map: propsT, alphaTest: 0.5, side: THREE.DoubleSide }));
  const props = new THREE.Mesh(new THREE.BufferGeometry(), propsMat);
  scene.add(props);
  const easel = new THREE.Mesh(keep(propQuadGeo([{ k: PROP.easel, x: 0, y: 1.05, z: 1.9, w: 1.7, h: 2.1 }])), propsMat);
  easel.visible = false;
  scene.add(easel);
  // floating petals / dust: tiny cream paint dabs drifting up slowly (no glow)
  const DABS = 26;
  const dabs = new THREE.InstancedMesh(keep(propQuadGeo([{ k: PROP.dab, x: 0, y: 0, z: 0, w: 0.09, h: 0.06 }])), keep(new THREE.MeshBasicMaterial({ map: propsT, alphaTest: 0.5, transparent: false })), DABS);
  const dabSeed = Array.from({ length: DABS }, (_, i) => ({ a: (i * 2.4) % 6.28, r: 1.6 + ((i * 37) % 50) / 10, y: (i * 0.71) % 3, s: 0.15 + ((i * 13) % 10) / 60, c: i % 3 }));
  for (let i = 0; i < DABS; i++) dabs.setColorAt(i, new THREE.Color(['#fff6e6', '#ffd9e4', '#fff1c4'][dabSeed[i].c]));
  scene.add(dabs);

  function propQuadGeo(list: { k: number; x: number; y: number; z: number; w: number; h: number; yaw?: number }[]) {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const q of list) {
      const [u0, v0, u1, v1] = propUv(q.k);
      const b = pos.length / 3;
      const cy = Math.cos(q.yaw ?? 0), sy = Math.sin(q.yaw ?? 0);
      for (const [px, py] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        const lx = px * q.w;
        pos.push(q.x + cy * lx, q.y + py * q.h, q.z - sy * lx);
      }
      uv.push(u0 + 0.004, v0 + 0.004, u1 - 0.004, v0 + 0.004, u1 - 0.004, v1 - 0.004, u0 + 0.004, v1 - 0.004);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  }
  /** a point on the wall at angle a (0 = straight ahead of the camera, -z), slightly inside */
  const onWall = (a: number, y: number, inset = 0.25) => ({ x: Math.sin(a) * (ROOM_R - inset), y, z: -Math.cos(a) * (ROOM_R - inset), yaw: -a });

  // ---- the frames (one instanced mesh of 16 per floor; only the visible works are written) ----------------------------------
  const baseFrame = keep(frameGeo());
  const wingT = keep(wingTex());
  const uTime = { value: 0 };
  type Inst = { id: string; slot: number; cur: number; vis: number; visT: number; fly: [number, number, number, number]; phase: number };
  type Floor = {
    mesh: THREE.InstancedMesh; mat: THREE.ShaderMaterial; attrs: Record<'aSlot' | 'aCell' | 'aVis' | 'aPhase', THREE.InstancedBufferAttribute> & { aFly: THREE.InstancedBufferAttribute };
    items: Inst[]; L: Layout; name: string; rot: number; rotT: number;
    atlas: THREE.CanvasTexture | null; ctx: CanvasRenderingContext2D | null; cellOwner: string[]; painting: Set<string>; dirty: boolean;
    sign: THREE.Mesh; signName: string; painted: number;
  };
  const floors: Floor[] = [];
  const signGeo = keep(new THREE.PlaneGeometry(1.25, 0.42));
  for (let f = 0; f < MAX_FLOORS; f++) {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'uv', 'part']) g.setAttribute(k, baseFrame.attributes[k]);
    g.setIndex(baseFrame.index);
    const mk = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage);
    const attrs = { aSlot: mk(1), aCell: mk(1), aVis: mk(1), aPhase: mk(1), aFly: mk(4) };
    for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
    const mat = keep(new THREE.ShaderMaterial({
      vertexShader: frameVS,
      fragmentShader: frameFS,
      uniforms: { uRot: { value: 0 }, uTime, uY: { value: f * FLOOR_H + FRAME_Y }, uR: { value: RING_R }, uS: { value: 8 }, uStep: { value: Math.PI / 4 }, uWin: { value: 99 }, uAtlas: { value: null }, uHasAtlas: { value: 0 }, uDim: { value: 0 }, uWing: { value: wingT }, uHaze: { value: HAZE } },
      side: THREE.DoubleSide,
    }));
    mat.alphaToCoverage = true;
    const mesh = new THREE.InstancedMesh(g, mat, CAP);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    disposables.push(g);
    // the floor's name plate: hangs on the dais' front rim (painted when the name changes)
    const sign = new THREE.Mesh(signGeo, new THREE.MeshBasicMaterial({ alphaTest: 0.5 }));
    sign.position.set(0, (f === 0 ? 0 : f * FLOOR_H) + 0.16, 1.5);
    sign.rotation.x = -0.12;
    sign.visible = false;
    scene.add(sign);
    floors.push({ mesh, mat, attrs, items: [], L: layoutFor(0), name: '', rot: 0, rotT: 0, atlas: null, ctx: null, cellOwner: [], painting: new Set(), dirty: false, sign, signName: '', painted: -1 });
  }
  function paintSign(fl: Floor, f: number) {
    if (fl.signName === fl.name) return;
    fl.signName = fl.name;
    const [c, g] = canvas(384, 128);
    g.fillStyle = '#8a5530';
    g.beginPath();
    g.roundRect(10, 22, 364, 96, 30);
    g.fill();
    g.fillStyle = '#c98a4e';
    g.beginPath();
    g.roundRect(18, 26, 348, 84, 26);
    g.fill();
    g.fillStyle = 'rgba(255,230,180,.35)';
    g.fillRect(40, 34, 300, 10);
    g.strokeStyle = '#6b4423';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(90, 24);
    g.lineTo(120, 0);
    g.moveTo(294, 24);
    g.lineTo(264, 0);
    g.stroke();
    g.fillStyle = '#fff4d8';
    g.font = "800 44px 'Zen Maru Gothic','Hiragino Maru Gothic ProN',sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = '#4a2a12';
    g.lineWidth = 7;
    const label = `${f + 1}  ${fl.name}`;
    g.strokeText(label, 192, 70, 330);
    g.fillText(label, 192, 70, 330);
    const m = fl.sign.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = tex(c, { mips: true });
    m.needsUpdate = true;
  }

  let tier = 1;
  let stage = 1;
  let empty = false;
  let camF = 0, camT = 0, pull = 0;
  let dragging = false;
  let hidden = new Set<string>();
  /** works waiting for their moving-in flight (kept hidden through data refreshes) */
  const waiting = new Set<string>();

  function buildShell() {
    const top = tier * FLOOR_H + 0.9;
    // wall: uv u around (5 repeats), v in floor bands
    const wg = new THREE.CylinderGeometry(ROOM_R, ROOM_R, top + 0.1, 64, 1, true).translate(0, (top + 0.1) / 2 - 0.05, 0);
    const uvA = wg.attributes.uv as THREE.BufferAttribute, pA = wg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * 5, (pA.getY(i) + 0.05) / FLOOR_H);
    wall.geometry.dispose();
    wall.geometry = wg;
    ceil.position.y = top;
    // the column: a root flare on floor 1, up to the ceiling
    const prof = [new THREE.Vector2(1.05, 0), new THREE.Vector2(0.78, 0.12), new THREE.Vector2(0.58, 0.45), new THREE.Vector2(0.48, 1.0), new THREE.Vector2(0.44, top)];
    const cg = new THREE.LatheGeometry(prof, 24);
    const cuv = cg.attributes.uv as THREE.BufferAttribute, cp = cg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 2, cp.getY(i) / 2.2);
    shade(cg, '#ffffff', 0.62, 1.12);
    column.geometry.dispose();
    column.geometry = cg;
    const m = new THREE.Matrix4();
    // the lanterns grow a little with the room's stage (the displayed total)
    const ls = 0.86 + 0.03 * stage;
    for (let f = 0; f < tier; f++) {
      const y = f * FLOOR_H;
      dais.setMatrixAt(f, m.makeTranslation(0, f === 0 ? 0.2 : y + 0.05, 0));
      rail.setMatrixAt(f, m.makeTranslation(0, y + FRAME_Y - 0.86, 0));
      const s = new THREE.Vector3(1, 1, 1).multiplyScalar(f === tier - 1 ? ls * 1.1 : ls);
      lanterns.setMatrixAt(f, m.compose(new THREE.Vector3(0, y + FRAME_Y + 1.18, 0), new THREE.Quaternion(), s));
      caps.setMatrixAt(f, m.compose(new THREE.Vector3(0, y + FRAME_Y + 1.18, 0), new THREE.Quaternion(), s));
    }
    for (const im of [dais, rail, lanterns, caps]) {
      im.count = tier;
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
    }
    // props: window and door on floor 1, plants (more with the stage), the stool, blossoms on every dais rim (front half)
    const wpos = onWall(WINDOW.a, WINDOW.y);
    const dpos = onWall(DOOR.a, DOOR.h / 2 - 0.02);
    const list: Parameters<typeof propQuadGeo>[0] = [
      { k: PROP.window, x: wpos.x, y: wpos.y, z: wpos.z, w: WINDOW.r * 2, h: WINDOW.r * 2, yaw: wpos.yaw },
      { k: PROP.door, x: dpos.x, y: dpos.y, z: dpos.z, w: DOOR.w, h: DOOR.h, yaw: dpos.yaw },
      { ...onWall(-0.62, 0.62, 1.2), k: PROP.plant, w: 1.3, h: 1.3, yaw: 0.62 },
      { ...onWall(0.18, 0.5, 1.4), k: PROP.stool, w: 1.1, h: 1.1, yaw: -0.18 },
      { k: PROP.plant, x: 1.05, y: 0.32, z: 6.0, w: 0.95, h: 0.95 },
      { k: PROP.leaves, x: -1.15, y: 0.1, z: 6.4, w: 0.9, h: 0.6 },
    ];
    if (stage >= 4) list.push({ ...onWall(-0.2, 0.55, 1.5), k: PROP.plant, w: 1.0, h: 1.0, yaw: 0.2 });
    if (stage >= 6) list.push({ ...onWall(0.8, 0.5, 1.4), k: PROP.stool, w: 0.9, h: 0.9, yaw: -0.8 });
    for (let f = 0; f < tier; f++) {
      const y = f === 0 ? 0.42 : f * FLOOR_H + 0.27;
      for (let i = 0; i < 7; i++) {
        const a = -1.25 + (i / 6) * 2.5;
        if (Math.abs(a) < 0.3) continue; // leave the name plate clear
        list.push({ k: i % 3 === 1 ? PROP.leaves : PROP.flower, x: Math.sin(a) * 1.36, y: y + 0.08, z: Math.cos(a) * 1.36 + 0.04, w: 0.42, h: 0.36 });
      }
    }
    props.geometry.dispose();
    props.geometry = propQuadGeo(list);
  }

  // ---- thumbnails: per floor one 1024 x 1024 atlas of 16 cells (256 px); cell = index % 16, painted as the window moves ----------
  let atlasCount = 0;
  const AR = 0.345 / 0.452; // the aperture's aspect (w / h)
  function paintCell(fl: Floor, k: number) {
    const it = fl.items[k];
    if (!it || !fl.ctx) return;
    const cell = k % CAP;
    if (fl.cellOwner[cell] === it.id || fl.painting.has(it.id)) return;
    fl.painting.add(it.id);
    void loadImg(srcOf(it.id)).then((im) => {
      fl.painting.delete(it.id);
      if (gone || !fl.ctx || fl.items[k]?.id !== it.id) return;
      const x = (cell % ATLAS.cols) * ATLAS.cell, y = Math.floor(cell / ATLAS.cols) * ATLAS.cell;
      const g = fl.ctx;
      g.fillStyle = '#efe2c8';
      g.fillRect(x, y, ATLAS.cell, ATLAS.cell);
      if (im) {
        const ia = im.width / im.height;
        // cover-crop to the aperture's aspect (very tall / wide works keep a little cream mat instead)
        let sw = im.width, sh = im.height;
        if (ia > AR) sw = Math.min(im.width, im.height * AR * (ia > AR * 2.2 ? 1.6 : 1));
        else sh = Math.min(im.height, im.width / AR / (ia < AR / 2.2 ? 0.62 : 1));
        g.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, ATLAS.cell, ATLAS.cell);
      }
      fl.cellOwner[cell] = it.id;
      fl.dirty = true;
    });
  }
  function ensureAtlas(f: number) {
    const fl = floors[f];
    if (!fl.items.length) return;
    if (!fl.atlas) {
      const [c, g] = canvas(ATLAS.cols * ATLAS.cell, ATLAS.rows * ATLAS.cell);
      g.fillStyle = '#efe2c8';
      g.fillRect(0, 0, c.width, c.height);
      fl.ctx = g;
      fl.atlas = new THREE.CanvasTexture(c);
      fl.atlas.colorSpace = THREE.SRGBColorSpace;
      fl.atlas.anisotropy = 4;
      fl.cellOwner = [];
      fl.mat.uniforms.uAtlas.value = fl.atlas;
      fl.mat.uniforms.uHasAtlas.value = 1;
      atlasCount++;
    }
    // the window's works (all of a ring), plus one more each side
    const L = fl.L;
    const around = (c: number, r: number) => Array.from({ length: 2 * r + 1 }, (_, j) => (((c + j - r) % L.n) + L.n) % L.n);
    const want = L.mode === 'ring' ? visibleIndices(0, L) : [...new Set([...around(Math.round(fl.rot), 5), ...around(Math.round(fl.rotT), 4)])];
    for (const k of want) paintCell(fl, k);
    fl.painted = Math.round(fl.rot);
  }
  function releaseAtlas(f: number) {
    const fl = floors[f];
    if (!fl.atlas) return;
    fl.atlas.dispose();
    fl.atlas = null;
    fl.ctx = null;
    fl.cellOwner = [];
    atlasCount--;
    fl.mat.uniforms.uAtlas.value = null;
    fl.mat.uniforms.uHasAtlas.value = 0;
  }
  const srcs = new Map<string, string>();
  const srcOf = (id: string) => srcs.get(id) ?? '';

  function setWorks(list: { name: string; items: FrameItem[] }[], opts: { hide?: string[]; stage?: number } = {}) {
    hidden = new Set(opts.hide ?? []);
    const prev = new Map<string, { f: number; inst: Inst }>();
    floors.forEach((fl, f) => fl.items.forEach((it) => prev.set(it.id, { f, inst: it })));
    const used = Math.max(1, Math.min(MAX_FLOORS, list.length));
    empty = list.every((l) => l.items.length === 0);
    for (let f = 0; f < MAX_FLOORS; f++) {
      const fl = floors[f];
      const items = list[f]?.items ?? [];
      fl.name = list[f]?.name ?? '';
      const oldFront = fl.items[frontIndex(fl.rotT, fl.L)]?.id;
      fl.items = items.map((it, slot) => {
        srcs.set(it.id, it.image);
        const p = prev.get(it.id);
        const sameFloor = !!p && p.f === f;
        return { id: it.id, slot, cur: sameFloor ? p!.inst.cur : slot, vis: sameFloor ? p!.inst.vis : 0, visT: hidden.has(it.id) || waiting.has(it.id) ? 0 : 1, fly: sameFloor ? p!.inst.fly : [0, 0, 0, 0], phase: slot * 1.7 + f * 0.9 };
      });
      const L = layoutFor(fl.items.length);
      if (L.mode !== fl.L.mode || L.S !== fl.L.S) {
        // the layout changed: keep the same work in front, re-seat every frame on the new loop (no long slides)
        const k = Math.max(0, fl.items.findIndex((x) => x.id === oldFront));
        fl.rot = fl.rotT = k;
        for (const it of fl.items) it.cur = it.slot;
      }
      fl.L = L;
      fl.mat.uniforms.uS.value = L.S;
      fl.mat.uniforms.uStep.value = L.step;
      fl.mat.uniforms.uWin.value = L.win;
      if (fl.items.length && Math.round(fl.rotT) % L.S >= fl.items.length && L.mode === 'ring') fl.rot = fl.rotT = snapRot(fl.rotT, 0, L);
      if (f < used && fl.name) paintSign(fl, f);
      fl.sign.visible = f < used && !!fl.name;
    }
    if (used !== tier || (opts.stage ?? stage) !== stage) {
      tier = used;
      stage = opts.stage ?? stage;
      buildShell();
    }
    camT = Math.min(camT, tier - 1);
    easel.visible = empty;
    refreshAtlases();
  }
  function refreshAtlases() {
    const cur = Math.round(camF);
    for (let f = 0; f < MAX_FLOORS; f++) {
      const near = Math.abs(f - cur) <= 1 && f < tier;
      floors[f].mesh.visible = near && floors[f].items.length > 0;
      if (near) ensureAtlas(f);
      else if (Math.abs(f - cur) >= 2) releaseAtlas(f);
    }
  }

  // ---- the hero: the member on the winged Jupiter Bati, low-left, facing the ring --------------------------------------------
  scene.add(new THREE.AmbientLight(0xfff0dc, 1.55));
  const sun = new THREE.DirectionalLight(0xffe1b8, 1.5);
  sun.position.set(-2, 6, 6);
  scene.add(sun);
  const hero = new THREE.Group();
  scene.add(hero);
  // the hero is BAKED once into a flipbook (12 frames of the live rig, 4 x 3 cells of 320 px) and drawn as one camera-facing card:
  // 2 triangles and 1 draw instead of ~20k triangles and 7 draws (?hero=live keeps the live rig, ?hero=off hides it)
  const HB = { cols: 4, rows: 3, cell: 320, frames: 12, fps: 14 };
  let mini: { tick?: (dt: number) => void; dispose: () => void } | null = null;
  let heroCard: THREE.Mesh | null = null;
  let heroRT: THREE.WebGLRenderTarget | null = null;
  if (QS('hero') !== 'off')
    void import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
      if (gone) return;
      const a = createPlanetMini(document.createElement('canvas'), { member: init.member, planet: 'jupiter', clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true });
      await a.ready;
      if (gone) return a.dispose();
      const root = a.root?.();
      if (!root) return a.dispose();
      root.updateMatrixWorld(true);
      const bb0 = new THREE.Box3().setFromObject(root);
      const h = Math.max(0.01, bb0.max.y - bb0.min.y);
      root.scale.setScalar(HERO.h / h);
      root.position.y = (-bb0.min.y * HERO.h) / h;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false;
      });
      if (QS('hero') === 'live') {
        hero.add(root);
        mini = a;
        return;
      }
      const bs = new THREE.Scene();
      bs.add(new THREE.AmbientLight(0xfff0dc, 1.55));
      const bl = new THREE.DirectionalLight(0xffe1b8, 1.5);
      bl.position.set(-2, 6, 6);
      bs.add(bl);
      const pivot = new THREE.Group();
      pivot.rotation.y = Math.PI - 0.22;
      pivot.add(root);
      bs.add(pivot);
      pivot.updateMatrixWorld(true);
      // frame the rig as the room camera sees it (from behind, above-right); a little margin for the wing beats
      const dir = new THREE.Vector3(-HERO.x, CAM.y - HERO.y, CAM.z - HERO.z).normalize();
      const bb = new THREE.Box3().setFromObject(root);
      const c = bb.getCenter(new THREE.Vector3());
      const r = bb.getSize(new THREE.Vector3()).length() * 0.5 * 1.12;
      const oc = new THREE.OrthographicCamera(-r, r, r, -r, 0.01, r * 6);
      oc.position.copy(c).addScaledVector(dir, r * 3);
      oc.lookAt(c);
      const rt = new THREE.WebGLRenderTarget(HB.cols * HB.cell, HB.rows * HB.cell, { samples: 4 });
      const prevClear = renderer.getClearAlpha(), prevCol = renderer.getClearColor(new THREE.Color());
      renderer.setClearColor(0x000000, 0);
      for (let i = 0; i < HB.frames; i++) {
        a.tick?.(i === 0 ? 0 : 1 / HB.fps);
        pivot.updateMatrixWorld(true);
        const x0 = (i % HB.cols) * HB.cell, y0 = (HB.rows - 1 - Math.floor(i / HB.cols)) * HB.cell;
        rt.viewport.set(x0, y0, HB.cell, HB.cell);
        rt.scissor.set(x0, y0, HB.cell, HB.cell);
        rt.scissorTest = true;
        renderer.setRenderTarget(rt);
        if (i === 0) renderer.clear();
        renderer.render(bs, oc);
      }
      rt.scissorTest = false;
      renderer.setRenderTarget(null);
      renderer.setClearColor(prevCol, prevClear);
      a.dispose();
      heroRT = rt;
      rt.texture.repeat.set(1 / HB.cols, 1 / HB.rows);
      const mat = new THREE.MeshBasicMaterial({ map: rt.texture, transparent: true, premultipliedAlpha: true, depthWrite: false });
      heroCard = new THREE.Mesh(keep(new THREE.PlaneGeometry(r * 2, r * 2)), keep(mat));
      heroCard.userData.c = c.clone();
      heroCard.renderOrder = 2;
      scene.add(heroCard);
    });
  function heroFrame(fy: number) {
    hero.position.set(HERO.x, fy + HERO.y + Math.sin(uTime.value * 2.1) * 0.06, HERO.z);
    hero.rotation.set(0, Math.PI - 0.22, Math.sin(uTime.value * 1.7) * 0.03);
    if (!heroCard) return;
    const c = heroCard.userData.c as THREE.Vector3;
    heroCard.position.set(HERO.x + c.x, fy + HERO.y + c.y + Math.sin(uTime.value * 2.1) * 0.06, HERO.z + c.z);
    heroCard.quaternion.copy(cam.quaternion);
    // ping-pong through the baked beats (no seam at the loop)
    const n = Math.floor(uTime.value * HB.fps) % (HB.frames * 2 - 2);
    const i = n < HB.frames ? n : HB.frames * 2 - 2 - n;
    const t = (heroCard.material as THREE.MeshBasicMaterial).map!;
    t.offset.set((i % HB.cols) / HB.cols, (HB.rows - 1 - Math.floor(i / HB.cols)) / HB.rows);
  }

  // ---- moving in / recall flights ------------------------------------------------------------------------------------------
  type Flight = { id: string; t0: number; dur: number; from: THREE.Vector3; kind: 'in' | 'out'; done: () => void };
  const flights: Flight[] = [];
  const findInst = (id: string) => {
    for (let f = 0; f < MAX_FLOORS; f++) {
      const it = floors[f].items.find((x) => x.id === id);
      if (it) return { f, it };
    }
    return null;
  };
  const slotWorld = (f: number, slot: number, rot: number) => {
    const p = slotPose(slot, rot, floors[f].L);
    return new THREE.Vector3(p.x, f * FLOOR_H + FRAME_Y, p.z);
  };

  // ---- the loop ---------------------------------------------------------------------------------------------------------------
  let W = 1, H = 1;
  const resize = () => {
    W = Math.max(1, host.clientWidth);
    H = Math.max(1, host.clientHeight);
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    // keep the ring's width on narrow screens: a portrait phone sees the ring a little farther away
    cam.fov = CAM.fov * Math.max(1, Math.min(1.25, 0.62 / cam.aspect));
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let lastCur = -1;
  let last = performance.now(), fps = 60, lastCalls = 0, lastTris = 0, raf = 0, lastFront = '';
  const v3 = new THREE.Vector3();
  const dabM = new THREE.Matrix4(), dabQ = new THREE.Quaternion();
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fps += (1 / Math.max(dt, 1e-3) - fps) * 0.05;
    uTime.value += dt;
    // camera: page snap between floors (eases), the exit pull dips it a little
    if (!dragging) camF += (camT - camF) * (1 - Math.exp(-dt * 7));
    const fy = camF * FLOOR_H;
    const pk = Math.min(1, pull / 160);
    cam.position.set(0, fy + CAM.y - pk * 0.8, CAM.z + pk * 1.2);
    cam.lookAt(0, fy + CAM.lookY - pk * 0.6, 0);
    // the hero rides with the camera (flies up and down between floors), bobbing
    heroFrame(fy);
    mini?.tick?.(dt);
    // the rings (the floor the camera is nearest + its neighbours; atlases follow)
    const cur = Math.round(camF);
    if (cur !== lastCur) (lastCur = cur), refreshAtlases();
    for (let f = Math.max(0, cur - 1); f <= Math.min(tier - 1, cur + 1); f++) {
      const fl = floors[f];
      if (!(f === cur && dragging)) fl.rot += (fl.rotT - fl.rot) * (1 - Math.exp(-dt * 9));
      fl.mat.uniforms.uRot.value = fl.rot;
      // the floors above and below stay readable as "more up there" but step back into the haze
      fl.mat.uniforms.uDim.value = Math.min(0.55, Math.abs(f - camF) * 0.55);
      // the name plate shows on the neighbours (the current floor's name is on the HUD plate)
      fl.sign.visible = !!fl.name && f < tier && Math.abs(f - camF) > 0.45;
      const A = fl.attrs;
      if (fl.L.mode === 'window' && Math.round(fl.rot) !== fl.painted && fl.atlas) ensureAtlas(f);
      if (fl.dirty && fl.atlas) (fl.atlas.needsUpdate = true), (fl.dirty = false);
      // write only the visible works (a ring: all; a window: the front +- 4) into the 16 instances
      const vis = visibleIndices(fl.rot, fl.L);
      let n = 0;
      for (const k of vis) {
        const it = fl.items[k];
        if (!it || n >= CAP) continue;
        it.cur += (it.slot - it.cur) * (1 - Math.exp(-dt * 8));
        it.vis += (it.visT - it.vis) * (1 - Math.exp(-dt * (it.visT > it.vis ? 10 : 14)));
        A.aSlot.setX(n, it.cur);
        A.aCell.setX(n, k % CAP);
        A.aPhase.setX(n, it.phase);
        // a little overshoot when popping in
        A.aVis.setX(n, it.vis < 0.999 && it.visT === 1 ? it.vis * (1 + 0.18 * Math.sin(it.vis * Math.PI)) : it.vis);
        A.aFly.setXYZW(n, it.fly[0], it.fly[1], it.fly[2], it.fly[3]);
        n++;
      }
      fl.mesh.count = n;
      for (const a of Object.values(A)) a.needsUpdate = true;
    }
    // flights
    for (let k = flights.length - 1; k >= 0; k--) {
      const fl = flights[k];
      const hit = findInst(fl.id);
      const t = Math.min(1, (now - fl.t0) / fl.dur);
      if (!hit) {
        flights.splice(k, 1);
        fl.done();
        continue;
      }
      const { f, it } = hit;
      const to = slotWorld(f, it.cur, floors[f].rot);
      if (fl.kind === 'in') {
        const e = t < 1 ? 1 - Math.pow(1 - t, 2.2) : 1;
        // an arc: from the window, out toward the camera, then into the slot
        const mid = new THREE.Vector3((fl.from.x + to.x) / 2 - 0.6, Math.max(fl.from.y, to.y) + 1.1, (fl.from.z + to.z) / 2 + 2.6);
        const p = fl.from.clone().multiplyScalar((1 - e) * (1 - e)).add(mid.multiplyScalar(2 * e * (1 - e))).add(to.clone().multiplyScalar(e * e));
        it.vis = it.visT = 1;
        const land = Math.max(0, (t - 0.82) / 0.18);
        it.fly = [p.x, p.y, p.z, 1 - land * land];
      } else {
        const e = t * t;
        it.fly = [to.x - e * 2.2, to.y + e * 2.6, to.z + e * 0.6, Math.min(1, t * 4)];
        it.visT = 0;
        it.vis = Math.max(0, 1 - e * 1.3);
      }
      if (t >= 1) {
        it.fly = [0, 0, 0, 0];
        flights.splice(k, 1);
        fl.done();
      }
    }
    // dabs drifting up round the lantern
    for (let i = 0; i < DABS; i++) {
      const d = dabSeed[i];
      const y = ((d.y + uTime.value * d.s) % 3.2) + fy;
      const a = d.a + uTime.value * 0.08;
      dabQ.setFromAxisAngle(v3.set(0, 0, 1), Math.sin(uTime.value + i) * 0.8);
      dabM.compose(v3.set(Math.sin(a) * d.r, y, Math.cos(a) * d.r * 0.8), dabQ, new THREE.Vector3(1, 1, 1).multiplyScalar(Math.sin((y - fy) / 3.2 * Math.PI)));
      dabs.setMatrixAt(i, dabM);
    }
    dabs.instanceMatrix.needsUpdate = true;
    // the front work changed?
    const fr = front();
    const fk = fr ? `${fr.floor}:${fr.slot}` : '';
    if (fk !== lastFront) (lastFront = fk), init.onFront?.(fr);
    renderer.info.reset();
    renderer.render(scene, cam);
    lastCalls = renderer.info.render.calls;
    lastTris = renderer.info.render.triangles;
  }
  buildShell();
  raf = requestAnimationFrame(frame);

  function front() {
    const f = Math.round(camT);
    const fl = floors[f];
    if (!fl || !fl.items.length || dragging || Math.abs(camF - camT) > 0.04 || Math.abs(fl.rot - fl.rotT) > 0.06) return null;
    const s = frontIndex(fl.rotT, fl.L);
    return s < fl.items.length ? { floor: f, slot: s } : null;
  }
  const project = (p: THREE.Vector3) => {
    const v = p.clone().project(cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  };
  function slotRect(f: number, slot: number): Rect | null {
    const fl = floors[f];
    if (!fl || slot >= fl.items.length) return null;
    const pose = slotPose(fl.items[slot].cur, fl.rot, fl.L);
    if (pose.show < 0.5) return null;
    const c = new THREE.Vector3(pose.x, f * FLOOR_H + FRAME_Y, pose.z);
    const a = project(c.clone().add(new THREE.Vector3(-0.5 * pose.scale, 0.61 * pose.scale, 0)));
    const b = project(c.clone().add(new THREE.Vector3(0.5 * pose.scale, -0.61 * pose.scale, 0)));
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  }

  const api: RoomApi = {
    setWorks,
    turnBy(d) {
      dragging = true;
      const fl = floors[Math.round(camT)];
      fl.rot += d;
      fl.rotT = fl.rot;
    },
    releaseTurn(vel) {
      dragging = false;
      const fl = floors[Math.round(camT)];
      fl.rotT = snapRot(fl.rot, vel, fl.L);
      ensureAtlas(Math.round(camT));
    },
    turnTo(slot, instant = false) {
      const f = Math.round(camT);
      const fl = floors[f];
      fl.rotT = turnTarget(fl.rot, slot, fl.L);
      if (instant) fl.rot = fl.rotT;
      ensureAtlas(f);
    },
    jumpFloor(f) {
      camT = camF = Math.max(0, Math.min(tier - 1, f));
      init.onFloor?.(camT);
      refreshAtlases();
    },
    liftBy(d) {
      dragging = true;
      camF = Math.max(-0.35, Math.min(tier - 1 + 0.35, camF + d));
      refreshAtlases();
    },
    goFloor(f) {
      dragging = false;
      camT = Math.max(0, Math.min(tier - 1, f));
      init.onFloor?.(camT);
      refreshAtlases();
    },
    setPull(px) {
      pull = Math.max(0, px);
    },
    floor: () => camT,
    front,
    slotRect,
    pick(x, y) {
      const f = Math.round(camT);
      const fl = floors[f];
      let best: { floor: number; slot: number; z: number } | null = null;
      fl.items.forEach((it, slot) => {
        const r = slotRect(f, slot);
        const pose = slotPose(it.cur, fl.rot, fl.L);
        if (r && x >= r.x - 8 && x <= r.x + r.w + 8 && y >= r.y - 8 && y <= r.y + r.h + 8 && (!best || pose.z > best.z)) best = { floor: f, slot, z: pose.z };
      });
      return best ? { floor: (best as { floor: number }).floor, slot: (best as { slot: number }).slot } : null;
    },
    flyIn(ids) {
      const w = onWall(WINDOW.a, WINDOW.y, 0.6);
      return Promise.all(
        ids.map(
          (id, k) =>
            new Promise<void>((res) => {
              const hit = findInst(id);
              if (!hit) return res();
              hit.it.visT = 0;
              hit.it.vis = 0;
              waiting.add(id);
              window.setTimeout(() => {
                waiting.delete(id);
                const h2 = findInst(id);
                const from = h2 && h2.f === 0 ? new THREE.Vector3(w.x, w.y, w.z) : new THREE.Vector3(-4.6, (h2?.f ?? 0) * FLOOR_H + 3.4, 2.5);
                flights.push({ id, t0: performance.now(), dur: 1700, from, kind: 'in', done: res });
              }, 350 + k * 900);
            }),
        ),
      ).then(() => undefined);
    },
    recallFx(id) {
      return new Promise<void>((res) => flights.push({ id, t0: performance.now(), dur: 750, from: new THREE.Vector3(), kind: 'out', done: res }));
    },
    stats: () => ({ calls: lastCalls, tris: lastTris, fps, dpr, atlases: atlasCount }),
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      mini?.dispose();
      heroRT?.dispose();
      for (const fl of floors) (fl.atlas?.dispose(), (fl.sign.material as THREE.MeshBasicMaterial).map?.dispose(), (fl.sign.material as THREE.Material).dispose());
      wall.geometry.dispose();
      column.geometry.dispose();
      props.geometry.dispose();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
  return api;
}
