import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AvatarHandle, AvatarProvider } from '@/lib/trip3d/avatar';
import { BEND } from '@/lib/trip3d/bend';
import { bendPoint } from '@/lib/trip3d/lens';
import { bendCompile } from '@/lib/trip3d/bend';
import { dot, fromLocal, toLocal, type Frame, type V3 } from '@/lib/trip3d/world/sphere';
import { blockedAt, HOME_DIR, SHOP_D, SHOP_W, TERRACE, terraceHeight, type TownShop, type TownWorld } from '@/lib/trip3d/world/sphereTown';
import { placeholderTownAvatars } from '../placeholderWalker';
import { paintGroundMood } from './groundMood';
import { buildHouses } from './balloonHouse';
import { buildFacades } from './facades';
import { addSmoothNormals, inkMaterial, Instancer, PAINT, toonMaterial } from './paint';

/**
 * The sphere town's renderer (imperative three.js; the page owns the loop). The player never moves: each frame the scene reads
 * every object of the closed planet (lib/trip3d/world/sphereTown.ts) in the camera frame's local flat plane (toLocal) and writes
 * the instances; the shared bend shader wraps that plane back onto a sphere of radius R under the player. Instanced: shops (the
 * baked shop model, a hue/value drift per copy), lamp posts, balloons, planters, fountains, pennants; one painted ground (a
 * polar disc, paving tiled on a cube-sphere mapping, meadows from a small mood cube map); a painted sky; the walker (a pluggable
 * Avatar). Painted look: three toon steps, an ink hull on the nearest copies only, paper grain, haze fog, no glow.
 */
export type Quality = 'hi' | 'lo';
export type Pick = { type: 'shop'; id: number } | { type: 'balloon' } | null;
export interface SceneInit {
  host: HTMLElement;
  world: TownWorld;
  quality: Quality;
  adapt: boolean;
  robe?: string;
  /** the avatars to use (default: the placeholder walker; the shared 3D mini goes here) */
  avatars?: AvatarProvider;
}
export const CAM_BACK = 7.8;
export const CAM_UP = 4.5;
const HAZE = '#f2dfc2';
const CULL = 46;

const MODELS = { lamp: '/models3d/uranus/lamp.glb', balloon: '/models3d/uranus/balloon.glb' } as const;
type Part = { geo: THREE.BufferGeometry; map: THREE.Texture | null };

async function loadModel(url: string): Promise<Part> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const g = await loader.loadAsync(url);
  let mesh: THREE.Mesh | null = null;
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
  });
  if (!mesh) throw new Error(`no mesh in ${url}`);
  const m = mesh as THREE.Mesh;
  const geo = m.geometry.clone();
  geo.applyMatrix4(m.matrixWorld);
  addSmoothNormals(geo);
  const map = ((m.material as THREE.MeshStandardMaterial).map ?? null) as THREE.Texture | null;
  return { geo, map };
}

/** a small coloured part for the procedural props (vertex colours) */
function part(g: THREE.BufferGeometry, hex: string, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(x, y, z);
  return g;
}
const merged = (parts: THREE.BufferGeometry[]) => {
  const flat = parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; q.deleteAttribute('uv'); return q; });
  const g = mergeGeometries(flat)!;
  g.computeVertexNormals();
  addSmoothNormals(g);
  return g;
};

function fountainGeo() {
  return merged([
    part(new THREE.CylinderGeometry(2.0, 2.1, 0.36, 28), '#ead7b8', 0, 0.18, 0),
    part(new THREE.CylinderGeometry(2.12, 2.12, 0.1, 28), '#c9a982', 0, 0.38, 0),
    part(new THREE.CylinderGeometry(1.78, 1.78, 0.05, 28), '#6fd0cd', 0, 0.36, 0),
    part(new THREE.CylinderGeometry(0.2, 0.32, 1.5, 12), '#efe0c6', 0, 1.1, 0),
    part(new THREE.CylinderGeometry(0.95, 0.3, 0.3, 18), '#ead7b8', 0, 1.75, 0),
    part(new THREE.CylinderGeometry(0.78, 0.78, 0.05, 18), '#7fe0dc', 0, 1.9, 0),
    part(new THREE.SphereGeometry(0.26, 10, 8), '#c8f4ef', 0, 2.1, 0),
  ]);
}
function planterGeo() {
  // a wooden basket of blossoms
  const parts: THREE.BufferGeometry[] = [part(new THREE.CylinderGeometry(0.55, 0.42, 0.55, 10), '#c9955f', 0, 0.275, 0), part(new THREE.SphereGeometry(0.5, 8, 5), '#7fb26a', 0, 0.62, 0)];
  const cs = ['#f6a8c0', '#fff4f0', '#d9c6f2', '#ffd9a0', '#9fd8c8'];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const r = 0.18 + (i % 3) * 0.13;
    parts.push(part(new THREE.SphereGeometry(0.14, 5, 4), cs[i % 5], Math.sin(a) * r, 0.82 + (i % 2) * 0.12, Math.cos(a) * r));
  }
  return merged(parts);
}
/** a bunting span across the street (along +z, 9.4 long), sagging, with little coloured flags */
function buntingGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const cols = ['#f08aa4', '#fbe9b5', '#7fc9b4', '#b49ce6', '#f4c75c', '#6fb0e0'];
  const L = 3.7;
  const yAt = (z: number) => 5.5 - 0.6 * (1 - (z / L) * (z / L));
  const n = 11;
  for (let i = 0; i < n; i++) {
    const z0 = -L + ((i + 0.15) / n) * 2 * L;
    const z1 = -L + ((i + 0.85) / n) * 2 * L;
    const zm = (z0 + z1) / 2;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, yAt(z0), z0, 0, yAt(z1), z1, 0, yAt(zm) - 0.55, zm], 3));
    parts.push(part(g, cols[i % 6]));
  }
  // the string
  for (let i = 0; i < 16; i++) {
    const za = -L + (i / 16) * 2 * L;
    const zb = -L + ((i + 1) / 16) * 2 * L;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, yAt(za), za, 0, yAt(zb), zb, 0, yAt(zb) + 0.04, zb, 0, yAt(za), za, 0, yAt(zb) + 0.04, zb, 0, yAt(za) + 0.04, za], 3));
    parts.push(part(g, '#8a6a4a'));
  }
  // little warm lights along the string (painted dabs)
  for (let i = 0; i < 9; i++) {
    const z = -L + ((i + 0.5) / 9) * 2 * L;
    const bulb = new THREE.SphereGeometry(0.075, 4, 3).toNonIndexed();
    bulb.deleteAttribute('normal');
    bulb.deleteAttribute('uv');
    parts.push(part(bulb, '#fff0b0', 0, yAt(z) - 0.02, z));
  }
  const m = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
  m.computeVertexNormals();
  return m;
}
/** a goods stand: a little table with a striped balloon-umbrella and colourful goods */
function standGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    part(new THREE.BoxGeometry(1.5, 0.08, 0.8), '#e6c58a', 0, 0.95, 0),
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), '#b98055', -0.65, 0.47, -0.3),
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), '#b98055', 0.65, 0.47, -0.3),
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), '#b98055', -0.65, 0.47, 0.3),
    part(new THREE.CylinderGeometry(0.05, 0.05, 0.95, 5), '#b98055', 0.65, 0.47, 0.3),
    part(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5), '#8a6a4a', 0, 1.1, -0.3),
  ];
  for (let i = 0; i < 6; i++) parts.push(part(new THREE.SphereGeometry(0.11, 5, 4), ['#f08aa4', '#7fc9b4', '#b49ce6', '#f4c75c', '#6fb0e0', '#fbe9b5'][i], -0.55 + i * 0.22, 1.1, 0.05));
  for (let i = 0; i < 4; i++) parts.push(part(new THREE.BoxGeometry(0.2, 0.2, 0.2), ['#fbe9b5', '#f4a074', '#d9ccf2', '#bfe6d6'][i], -0.4 + i * 0.28, 1.1, -0.15));
  // the umbrella: a striped squashed balloon-dome
  const dome = new THREE.SphereGeometry(1.1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.scale(1, 0.55, 1);
  dome.translate(0, 2.15, -0.3);
  const dn = dome.toNonIndexed();
  const dc = new Float32Array(dn.attributes.position.count * 3);
  for (let i = 0; i < dn.attributes.position.count; i += 3) {
    // one colour per triangle (by the angle of its middle), so the stripes are crisp
    const mx = (dn.attributes.position.getX(i) + dn.attributes.position.getX(i + 1) + dn.attributes.position.getX(i + 2)) / 3;
    const mz = (dn.attributes.position.getZ(i) + dn.attributes.position.getZ(i + 1) + dn.attributes.position.getZ(i + 2)) / 3 + 0.3;
    const ang = Math.atan2(mx, mz);
    const c = new THREE.Color(Math.floor(((ang + Math.PI) / (Math.PI * 2)) * 12) % 2 ? '#f08aa4' : '#fff4e4');
    for (let k = 0; k < 3; k++) dc.set([c.r, c.g, c.b], (i + k) * 3);
  }
  dn.setAttribute('color', new THREE.BufferAttribute(dc, 3));
  dn.deleteAttribute('uv');
  parts.push(dn);
  return merged(parts);
}
/** a four-point painted star glint (cream, soft painted edge; no glow) */
function sparkleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(32, 2);
  g.quadraticCurveTo(35, 29, 62, 32);
  g.quadraticCurveTo(35, 35, 32, 62);
  g.quadraticCurveTo(29, 35, 2, 32);
  g.quadraticCurveTo(29, 29, 32, 2);
  g.fill();
  g.beginPath();
  g.arc(32, 32, 6, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** a petal (a painted ellipse with a pale vein) */
function petalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.ellipse(16, 16, 15, 8, 0.3, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** a small tiling texture of loose vertical brush strokes (light and dark dabs), multiplied over the houses' flat colours; its top-left corner is plain */
function paintTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f2efe9';
  g.fillRect(0, 0, 256, 256);
  let k = 7;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const len = 14 + rnd() * 40;
    const w = 3 + rnd() * 8;
    const v = rnd() < 0.5 ? 255 : 214 + rnd() * 30;
    g.strokeStyle = `rgba(${v},${v - 3},${v - 8},${0.18 + rnd() * 0.22})`;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 6, y + len);
    g.stroke();
  }
  g.fillStyle = '#f5f2ec';
  g.fillRect(0, 0, 24, 24);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** a flat disc of radius r at height y, as `rings` rings of `seg` segments (up-facing) */
function polarDisc(r: number, y: number, rings: number, seg: number): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < rings; i++) {
    const r0 = (r * i) / rings;
    const r1 = (r * (i + 1)) / rings;
    for (let j = 0; j < seg; j++) {
      const a0 = (j / seg) * Math.PI * 2;
      const a1 = ((j + 1) / seg) * Math.PI * 2;
      const P = (rr: number, a: number) => [Math.sin(a) * rr, y, Math.cos(a) * rr];
      // counter-clockwise seen from above
      pos.push(...P(r0, a0), ...P(r1, a0), ...P(r1, a1));
      if (i > 0) pos.push(...P(r0, a0), ...P(r1, a1), ...P(r0, a1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** the stepped round terrace under My Shop (3 low stone steps and a rim of flower-bed stones) */
function terraceGeo() {
  const parts: THREE.BufferGeometry[] = [];
  const risers = ['#c4ad8a', '#c9b18e', '#cfb894'];
  const tops = ['#fff6e2', '#fffaea', '#fffdf0'];
  TERRACE.forEach(([r, top], i) => {
    parts.push(part(new THREE.CylinderGeometry(r, r + 0.12, top, 56, 1, true), risers[i], 0, top / 2, 0));
    // the flat top is cut into rings: the planet's bend wraps vertices, so a big flat fan would cut through the ground
    parts.push(part(polarDisc(r - 0.02, top + 0.004, 7, 56), tops[i]));
  });
  // a ring of small blossoms at the foot of the lowest step
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    parts.push(part(new THREE.SphereGeometry(0.26, 6, 5), k % 3 === 0 ? '#f08aa0' : k % 3 === 1 ? '#b79de0' : '#8fc477', Math.sin(a) * (TERRACE[0][0] + 0.35), 0.2, Math.cos(a) * (TERRACE[0][0] + 0.35)));
  }
  const g = merged(parts);
  // each stone face a little different (hand-laid, painted)
  const c = g.getAttribute('color') as THREE.BufferAttribute;
  for (let i = 0; i < c.count; i += 3) {
    const f = 1 + (Math.sin(i * 12.9898) * 43758.5453 - Math.floor(Math.sin(i * 12.9898) * 43758.5453) - 0.5) * 0.14;
    for (let k = 0; k < 3; k++) c.setXYZ(i + k, c.getX(i + k) * f, c.getY(i + k) * f, c.getZ(i + k) * f);
  }
  // paving uv: the tops use the plaza picture planar, the risers run round it
  g.computeVertexNormals();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // the painted stones are already lit: a lift so the toon steps do not darken them below the ground's own colour
    const lift = nor.getY(i) > 0.5 ? 1.7 : 1.3;
    const cc = g.getAttribute('color') as THREE.BufferAttribute;
    cc.setXYZ(i, cc.getX(i) * lift, cc.getY(i) * lift, cc.getZ(i) * lift);
    if (nor.getY(i) > 0.5) {
      uv[i * 2] = x / 5.9;
      uv[i * 2 + 1] = z / 5.9;
    } else {
      uv[i * 2] = (Math.atan2(x, z) * Math.hypot(x, z)) / 2.4;
      uv[i * 2 + 1] = y / 2.4 + 0.3;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** a stone pedestal with an urn of lavender (the home painting's foreground) */
function urnGeo() {
  const parts = [
    part(new THREE.BoxGeometry(0.9, 1.2, 0.9), '#d9c7a6', 0, 0.6, 0),
    part(new THREE.BoxGeometry(1.05, 0.14, 1.05), '#e6d6b8', 0, 1.27, 0),
    part(new THREE.CylinderGeometry(0.46, 0.3, 0.7, 12), '#cfa27c', 0, 1.7, 0),
    part(new THREE.SphereGeometry(0.42, 8, 6), '#7aa860', 0, 2.2, 0),
  ];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    parts.push(part(new THREE.ConeGeometry(0.07, 0.6, 5), k % 2 ? '#9a86d6' : '#b79de0', Math.sin(a) * 0.28, 2.55, Math.cos(a) * 0.28));
  }
  parts.push(part(new THREE.ConeGeometry(0.08, 0.7, 5), '#a590dc', 0, 2.75, 0));
  return merged(parts);
}
/** a shop's pennant: a pole of height 1 and a swallow-tail flag (the world scales it) */
function flagGeo() {
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.98, 0, 0.14, 0.93, 0.0, 0, 0.88, 0, 0, 0.98, 0, 0, 0.88, 0, 0.14, 0.93, 0], 3));
  tri.computeVertexNormals();
  return merged([part(new THREE.CylinderGeometry(0.006, 0.008, 1, 6), '#7b5a48', 0, 0.5, 0), part(tri, '#e9573f')]);
}

export class TownScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.3, 190);
  private w: TownWorld;
  private R: number;
  private hi: boolean;
  /** the balloon-house family: 0 = My Shop's hero, 1..3 the ordinary shops (one instanced mesh each) */
  private houses!: Instancer[];
  private facades!: Instancer[];
  private bunting!: Instancer;
  private stands!: Instancer;
  private sparkles!: THREE.InstancedMesh;
  private petals!: THREE.InstancedMesh;
  private spk: { x: number; y: number; z: number; ph: number; sp: number }[] = [];
  private terrace!: Instancer;
  private urns!: Instancer;
  private lamps!: Instancer;
  private balloons!: Instancer;
  private planters!: Instancer;
  private fountains!: Instancer;
  private flags!: Instancer;
  private ropes: THREE.LineSegments;
  private groundMesh!: THREE.Mesh;
  private groundMat!: THREE.ShaderMaterial;
  private sky!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;
  private horizonFrac = 0.62;
  private hazeCol = new THREE.Color(HAZE);
  private avatar: AvatarHandle | null = null;
  private avatarProvider: AvatarProvider | null = null;
  private avatarRoot = new THREE.Group();
  private disposables: { dispose(): void }[] = [];
  private frame: Frame;
  private dpr: number;
  private dprMax: number;
  private dprMin = 0.55;
  private adapt: boolean;
  private acc = { n: 0, t: 0, worst: 0, since: 0 };
  private t = 0;
  hold = false;
  /** the recorder skips drawing for the frames between two screenshots */
  noRender = false;
  /** the home balloon's extra height (0 = moored; the arrival lowers it from the sky) */
  balloonLift = 0;
  /** the visible shops this frame (local x, z, bounding radius px computed on demand) */
  private seen: { s: TownShop; x: number; z: number; ry: number; sc: number }[] = [];
  private balloonSeen: { x: number; z: number; ry: number; sc: number } | null = null;
  stats = { fps: 0, ms: 0, worst: 0, calls: 0, tris: 0, dpr: 1, shops: 0, mem: '' };
  private W = 390;
  private H = 780;
  private tmp = { x: 0, z: 0, arc: 0 };

  constructor(private init: SceneInit) {
    this.w = init.world;
    this.R = init.world.R;
    this.hi = init.quality === 'hi';
    this.frame = init.world.start;
    this.adapt = init.adapt;
    const devDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    this.dprMax = Math.min(devDpr, this.hi ? 2 : 1.25);
    this.dpr = Math.min(this.dprMax, this.hi ? 1.5 : 1);
    this.renderer = new THREE.WebGLRenderer({ antialias: this.hi, alpha: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;display:block';
    init.host.appendChild(this.renderer.domElement);
    BEND.radius.value = this.R;
    BEND.center.value.set(0, 0, 0);
    this.scene.background = new THREE.Color(HAZE);
    this.scene.fog = new THREE.Fog(HAZE, 30, 74);
    const sun = new THREE.DirectionalLight('#fff0d8', Math.PI * 0.78);
    sun.position.set(-0.45, 0.85, 0.35);
    this.scene.add(sun, new THREE.AmbientLight('#f3e1d6', Math.PI * 0.3));
    this.ropes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#3b2140' }));
    this.ropes.frustumCulled = false;
    this.scene.add(this.avatarRoot);
  }

  /** load models and pictures, build the instancers; resolves when the town can be drawn */
  async load(): Promise<void> {
    const [lamp, balloon] = await Promise.all([loadModel(MODELS.lamp), loadModel(MODELS.balloon)]);
    const tl = new THREE.TextureLoader();
    const texP = (u: string) => tl.loadAsync(u);
    const [floor, sky] = await Promise.all([texP('/lab/uranus-walk3d/floor.webp'), texP('/lab/uranus-town/backdrop.webp')]);
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    // the home-matching ground pictures (painted from the Uranus home art); the town still draws without them
    const optTex = (u: string) => texP(u).then((t) => ((t.colorSpace = THREE.SRGBColorSpace), (t.wrapS = t.wrapT = THREE.RepeatWrapping), (t.anisotropy = aniso), t), () => null);
    const [plazaTex, meadowTex, streetTex] = await Promise.all([optTex('/lab/uranus-town/ground-plaza.webp'), optTex('/lab/uranus-town/ground-meadow.webp'), optTex('/lab/uranus-town/ground-street.webp')]);
    const mk = (p: Part, cap: number, ink: number, inkCap: number, sway = 0) => {
      const mat = toonMaterial(p.map, { sway });
      const im = inkMaterial(ink);
      this.disposables.push(mat, im);
      const ins = new Instancer(p.geo, mat, cap, im, inkCap);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      return ins;
    };
    this.lamps = mk(lamp, 30, 0.007, 8);
    this.balloons = mk(balloon, 10, 0.0035, 4, 0.01);
    const prop = (geo: THREE.BufferGeometry, cap: number, ink: number, inkCap: number, double = false) => {
      const mat = toonMaterial(null, { vertexColors: true, double });
      const im = inkMaterial(ink);
      this.disposables.push(mat, im, geo);
      const ins = new Instancer(geo, mat, cap, im, inkCap);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      return ins;
    };
    this.fountains = prop(fountainGeo(), 6, 0.02, 3);
    this.planters = prop(planterGeo(), 30, 0.03, 6);
    this.flags = prop(flagGeo(), 2, 0.02, 0);
    // the balloon-house family (procedural; vertex colours under a painted brush-stroke texture; ink hull on the nearest few)
    const brush = paintTexture();
    this.disposables.push(brush);
    this.houses = buildHouses().map((g, i) => {
      const mat = toonMaterial(brush, { vertexColors: true, double: true });
      const im = inkMaterial(i === 0 ? 0.004 : 0.005);
      this.disposables.push(mat, im, g);
      const ins = new Instancer(g, mat, i === 0 ? 2 : 22, im, i === 0 ? 1 : 5);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      return ins;
    });
    // the street kit: facade modules, bunting across the street, goods stands
    this.facades = buildFacades().map((g, i) => {
      const mat = toonMaterial(brush, { vertexColors: true, double: true });
      const im = inkMaterial(0.012);
      this.disposables.push(mat, im, g);
      const ins = new Instancer(g, mat, 26, im, 8);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      void i;
      return ins;
    });
    {
      const bm = toonMaterial(brush, { vertexColors: true, double: true });
      const bg = buntingGeo();
      this.disposables.push(bm, bg);
      this.bunting = new Instancer(bg, bm, 24, null, 0);
      this.scene.add(this.bunting.main);
      const sm = toonMaterial(brush, { vertexColors: true, double: true });
      const sg = standGeo();
      const si = inkMaterial(0.02);
      this.disposables.push(sm, sg, si);
      this.stands = new Instancer(sg, sm, 20, si, 5);
      this.scene.add(this.stands.main);
      if (this.stands.ink) this.scene.add(this.stands.ink);
    }
    // painted sparkles (four-point star glints) and drifting petals, in the air round the walker (no glow: opaque painted dabs)
    {
      const mk2 = (tex: THREE.Texture, n: number) => {
        const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.2, depthWrite: false, side: THREE.DoubleSide });
        mat.onBeforeCompile = bendCompile;
        mat.customProgramCacheKey = () => 'spark-bend';
        const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, n);
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.scene.add(mesh);
        this.disposables.push(mat, mesh.geometry, tex);
        return mesh;
      };
      this.sparkles = mk2(sparkleTexture(), 110);
      this.petals = mk2(petalTexture(), 70);
      let k = 11;
      const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 180; i++) this.spk.push({ x: (rnd() - 0.5) * 30, y: 0.6 + rnd() * 10, z: -26 + rnd() * 32, ph: rnd() * 6.28, sp: 0.4 + rnd() });
      const cols = ['#fff4c8', '#ffd1e0', '#e6f4ff', '#ffe49a', '#e8d6ff'];
      for (let i = 0; i < 110; i++) this.sparkles.setColorAt(i, new THREE.Color(cols[i % 5]));
      const pc = ['#f6b8c8', '#ffd9e4', '#fff0c8', '#d9c6f2', '#bfe6d6'];
      for (let i = 0; i < 70; i++) this.petals.setColorAt(i, new THREE.Color(pc[i % 5]));
    }
    {
      const tg = terraceGeo();
      const tm = toonMaterial(plazaTex, { vertexColors: true });
      const ti = inkMaterial(0.012);
      this.disposables.push(tm, ti, tg);
      this.terrace = new Instancer(tg, tm, 2, ti, 1);
      this.scene.add(this.terrace.main);
      if (this.terrace.ink) this.scene.add(this.terrace.ink);
    }
    this.urns = prop(urnGeo(), 6, 0.02, 3);
    this.disposables.push(lamp.geo, balloon.geo);
    this.scene.add(this.ropes);

    // the ground: a polar disc wrapped by the bend; paving tiled on the sphere, meadows from the mood map
    floor.colorSpace = THREE.SRGBColorSpace;
    floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
    floor.anisotropy = aniso;
    const mood = paintGroundMood(this.w, this.hi ? 112 : 80);
    this.disposables.push(floor, mood);
    if (plazaTex) this.disposables.push(plazaTex);
    if (streetTex) this.disposables.push(streetTex);
    if (meadowTex) this.disposables.push(meadowTex);
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uP: { value: new THREE.Vector3() },
        uT: { value: new THREE.Vector3() },
        uB: { value: new THREE.Vector3() },
        uR: BEND.radius,
        uBendC: BEND.center,
        uBendR: BEND.radius,
        uPave: { value: floor },
        uPlaza: { value: plazaTex ?? floor },
        uMeadow: { value: meadowTex ?? floor },
        uStreet: { value: streetTex ?? floor },
        uHasStreet: { value: streetTex ? 1 : 0 },
        uHasPlaza: { value: plazaTex ? 1 : 0 },
        uHasMeadow: { value: meadowTex ? 1 : 0 },
        uHome: { value: new THREE.Vector3(...HOME_DIR) },
        uMood: { value: mood },
        uFog: { value: new THREE.Color(HAZE) },
        uFogNF: { value: new THREE.Vector2(30, 74) },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uP; uniform vec3 uT; uniform vec3 uB; uniform float uR;
        uniform vec3 uBendC; uniform float uBendR;
        varying vec3 vDir; varying float vDepth; varying float vFlat;
        void main() {
          vec3 p = position;
          float d = length(p.xz);
          float a = d / uR;
          vec2 u = d > 1e-5 ? vec2(p.x, -p.z) / d : vec2(0.0, 1.0);
          vDir = uP * cos(a) + (uT * u.y + uB * u.x) * sin(a);
          vFlat = d;
          vec2 rel = p.xz - uBendC.xz;
          float dd = length(rel);
          vec4 wp = vec4(p, 1.0);
          if (dd > 1e-5) {
            float aa = dd / uBendR;
            wp.xz = uBendC.xz + rel * (uBendR * sin(aa) / dd);
            wp.y = uBendR * cos(aa) - uBendR;
          }
          vec4 mv = viewMatrix * wp;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPave; uniform sampler2D uStreet; uniform float uHasStreet; uniform sampler2D uPlaza; uniform sampler2D uMeadow; uniform float uHasPlaza; uniform float uHasMeadow; uniform vec3 uHome; uniform samplerCube uMood; uniform vec3 uFog; uniform vec2 uFogNF; uniform float uR;
        varying vec3 vDir; varying float vDepth; varying float vFlat;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float sn2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
        vec3 pave(vec2 uv, float bias) { return texture2D(uPave, uv, bias).rgb; }
        void main() {
          vec3 q = normalize(vDir);
          float k = uR * 0.20;
          vec3 w = pow(abs(q), vec3(16.0));
          w /= (w.x + w.y + w.z);
          float bias = 0.0;
          vec3 c = pave(q.yz * k, bias) * w.x + pave(q.xz * k + 0.31, bias) * w.y + pave(q.xy * k + 0.67, bias) * w.z;
          // a broad patchwork of tone, painted not printed
          vec3 p3 = q * uR;
          float tone = sn2(p3.xz / 6.0 + p3.y * 0.21) - 0.5;
          c *= 0.92 + tone * 0.12;
          if (uHasStreet > 0.5) {
            float ks = uR * 0.105;
            vec3 sv = texture2D(uStreet, q.yz * ks, bias).rgb * w.x + texture2D(uStreet, q.xz * ks + 0.37, bias).rgb * w.y + texture2D(uStreet, q.xy * ks + 0.71, bias).rgb * w.z;
            c = sv * (0.96 + tone * 0.1);
          }
          // the plaza round My Shop is paved with the home painting's own stones, fading into the town paving
          float hd = acos(clamp(dot(q, normalize(uHome)), -1.0, 1.0)) * uR;
          if (uHasPlaza > 0.5) {
            float kp = uR * 0.17;
            vec3 pp = texture2D(uPlaza, q.yz * kp, bias).rgb * w.x + texture2D(uPlaza, q.xz * kp + 0.31, bias).rgb * w.y + texture2D(uPlaza, q.xy * kp + 0.67, bias).rgb * w.z;
            c = mix(c, pp * (0.94 + tone * 0.1), 1.0 - smoothstep(20.0, 34.0, hd));
          }
          vec4 m = textureCube(uMood, q);
          vec3 grass = m.rgb * (0.78 + 0.5 * dot(c, vec3(0.3, 0.59, 0.11)));
          if (uHasMeadow > 0.5) {
            float kg = uR * 0.16;
            grass = (texture2D(uMeadow, q.yz * kg, bias).rgb * w.x + texture2D(uMeadow, q.xz * kg + 0.2, bias).rgb * w.y + texture2D(uMeadow, q.xy * kg + 0.5, bias).rgb * w.z) * (0.95 + m.g * 0.1);
          }
          c = mix(c, grass, m.a);
          // the home's golden light: a warm lift on the sunlit stones
          c *= vec3(1.05, 0.99, 0.9);
          float f = smoothstep(uFogNF.x, uFogNF.y, vDepth);
          vec3 col = mix(c, uFog, f);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.groundMat.customProgramCacheKey = () => 'town-ground';
    this.disposables.push(this.groundMat);
    const rings = this.hi ? 40 : 28;
    const sectors = this.hi ? 96 : 64;
    const pos: number[] = [];
    const idx: number[] = [];
    const rMax = 58;
    for (let i = 0; i <= rings; i++) {
      const r = rMax * Math.pow(i / rings, 1.6);
      for (let j = 0; j < sectors; j++) {
        const a = (j / sectors) * Math.PI * 2;
        pos.push(Math.sin(a) * r, 0, -Math.cos(a) * r);
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < sectors; j++) {
        const a = i * sectors + j;
        const b = i * sectors + ((j + 1) % sectors);
        const c = (i + 1) * sectors + j;
        const d = (i + 1) * sectors + ((j + 1) % sectors);
        idx.push(a, c, b, b, c, d);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    gg.setIndex(idx);
    this.disposables.push(gg);
    this.groundMesh = new THREE.Mesh(gg, this.groundMat);
    this.groundMesh.frustumCulled = false;
    this.groundMesh.renderOrder = -5;
    this.scene.add(this.groundMesh);

    // the backdrop: the home screen's own sky, islands, waterfalls and ringed planet (public/lab/uranus-town/backdrop.webp, from the
    // home art), drawn full-screen behind everything with its horizon on the 3D horizon (the camera never turns, the planet does)
    sky.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(sky);
    {
      const img = sky.image as HTMLImageElement;
      const c = document.createElement('canvas');
      c.width = 16;
      c.height = 16;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, img.height * 0.58, img.width, img.height * 0.06, 0, 0, 16, 16);
      const d = g.getImageData(0, 0, 16, 16).data;
      let r = 0, gg = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) (r += d[i]), (gg += d[i + 1]), (b += d[i + 2]);
      const n = d.length / 4;
      // a little lighter than the painted band: the mist is the haze in front of it
      this.hazeCol = new THREE.Color(Math.min(255, (r / n) * 1.28) / 255, Math.min(255, (gg / n) * 1.26) / 255, Math.min(255, (b / n) * 1.2) / 255);
    }
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { uTex: { value: sky }, uRes: { value: new THREE.Vector2(390, 780) }, uTa: { value: sky.image.width / sky.image.height }, uHs: { value: 0.62 }, uHp: { value: 0.62 }, uTime: { value: 0 }, uHaze: { value: new THREE.Color() } },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.9999, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex; uniform vec2 uRes; uniform float uTa; uniform float uHs; uniform float uHp; uniform float uTime; uniform vec3 uHaze;
        void main() {
          vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
          float ph = uRes.x / uRes.y < uTa ? uRes.y : uRes.x / uTa;
          float pw = ph * uTa;
          float top = uHs * uRes.y - uHp * ph;
          vec2 uv = vec2((p.x - (uRes.x - pw) * 0.5) / pw, 1.0 - (p.y - top) / ph);
          uv.x += sin(uTime * 0.05) * 0.004;
          vec3 col = texture2D(uTex, clamp(uv, 0.001, 0.999)).rgb;
          // the ground's far colour fades up into the sky at the horizon (a painted mist)
          float fy = p.y / uRes.y;
          col = mix(col, uHaze, smoothstep(uHs - 0.11, uHs + 0.004, fy) * 0.92);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.disposables.push(this.skyMat);
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    (this.skyMat.uniforms.uHaze.value as THREE.Color).copy(this.hazeCol);
    this.scene.background = this.hazeCol.clone();
    (this.scene.fog as THREE.Fog).color.copy(this.hazeCol);
    (this.groundMat.uniforms.uFog.value as THREE.Color).copy(this.hazeCol);
    // the walker (pluggable: pass the shared 3D mini's AvatarProvider as `avatars`; its move loop 'fly' is the walk cycle in the town)
    this.avatarProvider = this.init.avatars ?? placeholderTownAvatars;
    this.avatar = this.avatarProvider.createPlayer({ who: 2, robe: this.init.robe ?? '#2f9fa0' });
    this.avatarRoot.add(this.avatar.object);
    this.resize(this.init.host.clientWidth || 390, this.init.host.clientHeight || 780);
    this.syncRes();
  }

  private syncRes() {
    if (!this.skyMat) return;
    const v = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(v);
    (this.skyMat.uniforms.uRes.value as THREE.Vector2).copy(v);
  }
  /** the world height, at distance D ahead, where the horizon line is seen (the planet's far rim) */
  private horizonY(D: number): number {
    const cam = this.camera;
    // the horizon is where the camera ray is tangent to the sphere: below the eye by about the dip angle
    const h = cam.position.y + this.R;
    const dip = Math.acos(this.R / h);
    const pitch = Math.atan2(cam.position.y - (this.W > this.H ? 1.1 : 0.9), 5 + cam.position.z);
    void pitch;
    return cam.position.y - Math.tan(dip) * (D - cam.position.z) * 0.9 + 0.0;
  }
  resize(W: number, H: number) {
    this.W = W;
    this.H = H;
    this.renderer.setSize(W, H, false);
    this.syncRes();
    this.camera.aspect = W / H;
    const land = W > H;
    this.camera.fov = land ? 46 : 66;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }
  private camK = 1;
  private placeCamera(k = this.camK) {
    const land = this.W > this.H;
    const back = (land ? CAM_BACK + 2.4 : CAM_BACK) * k;
    const up = (land ? CAM_UP + 0.5 : CAM_UP) * (0.55 + 0.45 * k);
    this.camera.position.set(0, up, back);
    this.camera.lookAt(0, land ? 1.6 : 1.5, -6);
    // the 3D horizon on the screen: the topmost point of the bent ground along the view line
    this.camera.updateMatrixWorld();
    let top = 1;
    const tv = new THREE.Vector3();
    for (let z = 4; z <= 90; z += 3) {
      const [bx, by, bz] = bendPoint(0, 0, 0, 0, -z, this.R);
      tv.set(bx, by, bz).project(this.camera);
      top = Math.min(top, (1 - tv.y) / 2);
    }
    this.horizonFrac = top;
    if (this.skyMat) this.skyMat.uniforms.uHs.value = this.horizonFrac;
  }

  /** the local flat position of a planet direction (x right, z −forward), or null if beyond reach */
  private local(d: V3, lim: number): { x: number; z: number; arc: number } | null {
    if (dot(d, this.frame.P) < Math.cos(Math.min(Math.PI, lim / this.R))) return null;
    return toLocal(this.frame, d, this.R, this.tmp);
  }
  /** the heading of a planet tangent at point d, in the local flat plane (rotation about y so the model's +z faces it) */
  private heading(d: V3, t: V3, x: number, z: number): number {
    const e = 0.4 / this.R;
    const q: V3 = [d[0] + t[0] * e, d[1] + t[1] * e, d[2] + t[2] * e];
    const l = Math.hypot(...q);
    const o = toLocal(this.frame, [q[0] / l, q[1] / l, q[2] / l], this.R, { x: 0, z: 0, arc: 0 });
    return Math.atan2(o.x - x, o.z - z);
  }

  /**
   * Draw a frame. `frame`: the camera frame (planet orientation); `rel`: the walker's heading relative to the camera (0 = away);
   * `speed`: walking speed (units/s); `t`: seconds; `dt` the frame's length.
   */
  draw(t: number, dt: number, frame: Frame, rel: number, speed: number) {
    if (!this.houses) return;
    const t0 = performance.now();
    this.t = t;
    this.frame = frame;
    PAINT.time.value = t;
    const R = this.R;
    const gu = this.groundMat.uniforms;
    gu.uP.value.set(...frame.P);
    gu.uT.value.set(...frame.T);
    gu.uB.value.set(...frame.B);

    // the camera boom: never inside a shop (a wall behind you pulls the camera in toward the walker)
    {
      const full = this.W > this.H ? CAM_BACK + 2.4 : CAM_BACK;
      let want = 1;
      for (let kk = 1; kk >= 0.3; kk -= 0.1) {
        const dir = fromLocal(this.frame, 0, full * kk + 0.6, R);
        const side1 = fromLocal(this.frame, -1.2, full * kk, R);
        const side2 = fromLocal(this.frame, 1.2, full * kk, R);
        if (!blockedAt(this.w, dir, 0.9) && !blockedAt(this.w, side1, 0.5) && !blockedAt(this.w, side2, 0.5)) {
          want = kk;
          break;
        }
        want = kk;
      }
      this.camK += (want - this.camK) * (1 - Math.exp(-dt * (want < this.camK ? 9 : 2.2)));
      this.placeCamera();
    }

    // shops
    this.seen.length = 0;
    const list: { s: TownShop; x: number; z: number; d: number }[] = [];
    for (const s of this.w.shops) {
      const l = this.local(s.d, 17 + this.R * Math.acos(this.R / (this.R + s.h)));
      if (!l) continue;
      // behind the camera and far: nothing to see
      if (l.z > 12 + s.h * 0.5 && l.arc > 14) continue;
      list.push({ s, x: l.x, z: l.z, d: l.arc });
    }
    list.sort((a, b) => a.d - b.d);
    for (const h of this.houses) h.begin();
    for (const h of this.facades) h.begin();
    this.terrace.begin();
    for (const o of list) {
      const s = o.s;
      const ry = this.heading(s.d, s.fwd, o.x, o.z);
      // the house is normalised to height 1 (front +z): scale by the shop's height; a small drift of hue / value per copy
      const mine = s.kind === 'mine';
      const hueT = mine ? 0 : (((s.tint * 7.3) % 1) - 0.5) * 0.1;
      const inkW = Math.max(0, 1 - o.d / 26);
      const lift = mine ? TERRACE[TERRACE.length - 1][1] : 0;
      const ok =
        s.shape === 'box'
          ? this.facades[s.variant].add(o.x, 0, o.z, ry, 1, 1, 1, (((s.tint * 9.7) % 1) - 0.5) * 0.12, 1.25 + (s.tint % 0.31) * 0.6, 1.1 + (s.tint % 0.17) * 0.2, inkW)
          : this.houses[s.variant].add(o.x, lift, o.z, ry, s.h, s.h, s.h, hueT, mine ? 1.04 : 0.95 + (s.tint % 0.37) * 0.3, mine ? 1.02 : 0.95 + (s.tint % 0.23) * 0.3, inkW);
      if (ok) {
        this.seen.push({ s, x: o.x, z: o.z, ry, sc: s.h });
        if (mine && o.d < 26) this.terrace.add(o.x, 0, o.z, 0, 1, 1, 1, 0, 1, 1, inkW);
      }
    }
    for (const h of this.houses) h.end();
    for (const h of this.facades) h.end();
    this.terrace.end();

    // lamps, planters
    this.lamps.begin();
    this.planters.begin();
    this.urns.begin();
    this.bunting.begin();
    this.stands.begin();
    for (const p of this.w.props) {
      const l = this.local(p.d, 36);
      if (!l || (l.z > 8 && l.arc > 10)) continue;
      const near = Math.max(0, 1 - l.arc / 14);
      if (p.kind === 'bunting') {
        this.bunting.add(l.x, 0, l.z, this.heading(p.d, p.fwd, l.x, l.z), 1, 1, 1, ((p.tint * 5) % 1) * 0.5 - 0.25, 1, 1, 0);
        continue;
      }
      if (p.kind === 'stand') {
        this.stands.add(l.x, 0, l.z, this.heading(p.d, p.fwd, l.x, l.z), 0.75, 0.75, 0.75, (p.tint - 0.5) * 0.12, 1.05, 1.12, near);
        continue;
      }
      if (p.kind === 'lamp') this.lamps.add(l.x, 0, l.z, p.tint * 6.28, 3.2, 3.2, 3.2, 0, 1, 1, near);
      else if (p.kind === 'urn') this.urns.add(l.x, 0, l.z, p.tint * 6.28, 1.0, 1.0, 1.0, (p.tint - 0.5) * 0.12, 1, 1, near);
      else this.planters.add(l.x, 0, l.z, p.tint * 6.28, 1.1, 1.1, 1.1, (p.tint - 0.5) * 0.3, 1, 1, near);
    }
    this.lamps.end();
    this.planters.end();
    this.urns.end();
    this.bunting.end();
    this.stands.end();

    // fountains
    this.fountains.begin();
    for (const f of this.w.fountains) {
      const l = this.local(f.d, 40);
      if (l) this.fountains.add(l.x, 0, l.z, 0, f.big ? 1.35 : 1, f.big ? 1.35 : 1, f.big ? 1.35 : 1, 0, 1, 1, Math.max(0, 1 - l.arc / 16));
    }
    this.fountains.end();

    // sparkles and petals drift in the air round the walker (positions are in the local frame)
    {
      const d = new THREE.Object3D();
      for (let i = 0; i < 110; i++) {
        const q = this.spk[i];
        const tw = Math.max(0, Math.sin(t * q.sp * 2 + q.ph));
        d.position.set(q.x + Math.sin(t * 0.3 + q.ph) * 0.6, q.y + Math.sin(t * 0.5 * q.sp + q.ph) * 0.3, q.z);
        d.rotation.set(0, 0, q.ph + t * 0.2);
        d.scale.setScalar(0.2 + tw * 0.62);
        d.updateMatrix();
        this.sparkles.setMatrixAt(i, d.matrix);
      }
      this.sparkles.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 70; i++) {
        const q = this.spk[110 + i];
        const fall = ((t * (0.25 + q.sp * 0.2) + q.ph) % 8) / 8;
        d.position.set(q.x + Math.sin(t * 0.6 + q.ph) * 1.4, 11 - fall * 11, q.z);
        d.rotation.set(0, 0, t * 0.8 + q.ph);
        d.scale.set(0.22, 0.13, 1);
        d.updateMatrix();
        this.petals.setMatrixAt(i, d.matrix);
      }
      this.petals.instanceMatrix.needsUpdate = true;
    }

    // balloons: the moored home balloon and a few drifting over the roofs
    this.balloons.begin();
    this.balloonSeen = null;
    const b = this.w.balloon;
    const bl = this.local(b.d, 60);
    const ropeP: number[] = [];
    if (bl) {
      const bob = Math.sin(t * 0.8) * 0.18;
      const ry = Math.atan2(bl.x * 0 + 0, 1) + 0.4;
      this.balloons.add(bl.x, 2.4 + bob + this.balloonLift, bl.z, ry + Math.sin(t * 0.3) * 0.05, b.h, b.h, b.h, 0, 1.05, 1.04, Math.max(0, 1 - bl.arc / 28));
      this.balloonSeen = { x: bl.x, z: bl.z, ry, sc: b.h };
      // four ropes from the basket to stakes in the ground
      for (const a of [0.8, 2.4, 3.9, 5.5]) {
        const sx = bl.x + Math.cos(a) * 2.6;
        const sz = bl.z + Math.sin(a) * 2.6;
        ropeP.push(sx, 0.05, sz, bl.x + Math.cos(a) * 0.5, 2.6 + bob, bl.z + Math.sin(a) * 0.5);
      }
    }
    for (let k = 0; k < 14; k++) {
      const a = k * 1.047 + 0.4;
      const d = frame.P;
      void d;
      // sky balloons: fixed places over the planet (planet direction from a golden angle), high above the roofs
      const ph = k * 2.399963;
      const dir: V3 = norm3([Math.sin(ph) * Math.cos(k * 0.9), Math.cos(ph * 1.3), Math.sin(ph * 0.7) * Math.cos(ph)]);
      const l = this.local(dir, 70);
      if (!l) continue;
      const hh = 14 + (k % 3) * 5 + Math.sin(t * 0.3 + k) * 0.4;
      this.balloons.add(l.x, hh, l.z, a + t * 0.05, 4.4, 4.4, 4.4, (k * 0.17) % 1 - 0.5, 1, 1, 0);
    }
    this.balloons.end();
    const rg = this.ropes.geometry;
    rg.setAttribute('position', new THREE.Float32BufferAttribute(ropeP, 3));
    // the rope material needs the bend: a line material patched like the others
    (this.ropes.material as THREE.LineBasicMaterial).onBeforeCompile = ropeBend;
    (this.ropes.material as THREE.LineBasicMaterial).customProgramCacheKey = () => 'rope-bend';

    // the walker
    if (this.avatar) {
      this.avatar.object.rotation.y = Math.PI - rel;
      this.avatar.play(speed > 0.15 ? 'fly' : 'idle', speed / 1.8);
      this.avatar.update({ t, dt, speed, speedMax: 3.1, yawRate: 0, vy: 0 });
    }
    {
      // the terrace's steps: the walker climbs them (the ground itself is flat)
      const hl = this.local(HOME_DIR, 30);
      this.avatarRoot.position.y = hl ? terraceHeight(hl.arc) : 0;
    }
    this.avatarRoot.visible = !this.hold;

    this.skyMat.uniforms.uTime.value = t;

    this.render(t0, dt);
  }

  private render(t0: number, dt: number) {
    if (this.hold || this.noRender) return;
    this.renderer.render(this.scene, this.camera);
    const now = performance.now();
    const info = this.renderer.info.render;
    this.stats.calls = info.calls;
    this.stats.tris = info.triangles;
    // adaptive quality: every second, the measured frame time sets the pixel ratio (a big iPad screen must not blow the budget)
    const a = this.acc;
    a.n++;
    a.t += dt * 1000;
    a.worst = Math.max(a.worst, dt * 1000);
    a.since += dt;
    void t0;
    void now;
    if (a.since >= 1) {
      const ms = a.t / a.n;
      this.stats.fps = 1000 / ms;
      this.stats.ms = ms;
      this.stats.worst = a.worst;
      if (this.adapt) {
        let d = this.dpr;
        if (ms > 36) d *= Math.max(0.72, 33 / ms);
        else if (ms < 22 && d < this.dprMax) d *= 1.07;
        d = Math.min(this.dprMax, Math.max(this.dprMin, d));
        if (Math.abs(d - this.dpr) > 0.02) {
          this.dpr = d;
          this.renderer.setPixelRatio(d);
          this.renderer.setSize(this.W, this.H, false);
          this.syncRes();
        }
      }
      this.stats.dpr = this.dpr;
      this.stats.shops = this.seen.length;
      a.n = 0;
      a.t = 0;
      a.worst = 0;
      a.since = 0;
    }
  }

  info(): string {
    const s = this.stats;
    return `${s.fps.toFixed(0)} fps (${s.ms.toFixed(1)} ms, worst ${s.worst.toFixed(0)}) · res ${s.dpr.toFixed(2)} · calls ${s.calls} · ${(s.tris / 1000).toFixed(0)}k tris · shops ${s.shops}`;
  }

  /** a local flat point (x, y, z) to the screen (CSS px) through the planet's bend */
  screen(x: number, y: number, z: number): [number, number] {
    const [bx, by, bz] = bendPoint(0, 0, x, y, z, this.R);
    const v = new THREE.Vector3(bx, by, bz).project(this.camera);
    return [((v.x + 1) / 2) * this.W, ((1 - v.y) / 2) * this.H];
  }
  /** the planet point under a screen point as a local flat (x, z), or null (the sky) */
  ground(sx: number, sy: number): [number, number] | null {
    const ndc = new THREE.Vector2((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    // the bent ground is a sphere of radius R centred at (0, −R, 0)
    const o = ray.ray.origin.clone().add(new THREE.Vector3(0, this.R, 0));
    const dv = ray.ray.direction;
    const b = o.dot(dv);
    const c = o.dot(o) - this.R * this.R;
    const disc = b * b - c;
    if (disc < 0) return null;
    const tt = -b - Math.sqrt(disc);
    if (tt < 0) return null;
    const p = ray.ray.origin.clone().addScaledVector(dv, tt);
    const nx = p.x;
    const ny = p.y + this.R;
    const nz = p.z;
    const n = Math.hypot(nx, ny, nz);
    const a = Math.acos(Math.max(-1, Math.min(1, ny / n)));
    const h = Math.hypot(nx, nz);
    if (h < 1e-6) return [0, 0];
    return [(nx / h) * a * this.R, (nz / h) * a * this.R];
  }
  /** what a tap at this point hit: a shop (nearest to the camera whose silhouette it is in) or the balloon */
  pick(sx: number, sy: number): Pick {
    let best: Pick = null;
    let bd = Infinity;
    const test = (id: Pick, x: number, z: number, h: number, w: number, y0 = 0) => {
      const [cx, cy] = this.screen(x, y0 + h * 0.45, z);
      const [ex] = this.screen(x + w * 0.5, y0 + h * 0.45, z);
      const [, ty] = this.screen(x, y0 + h, z);
      const [, by] = this.screen(x, y0, z);
      const rx = Math.max(Math.abs(ex - cx), 14);
      const half = Math.abs(by - ty) / 2;
      const midY = (by + ty) / 2;
      if (Math.abs(sx - cx) < rx && Math.abs(sy - midY) < half + 10) {
        const d = Math.hypot(x, z);
        if (d < bd) {
          bd = d;
          best = id;
        }
      }
      void cy;
    };
    for (const o of this.seen) test({ type: 'shop', id: o.s.id }, o.x, o.z, o.s.h * 1.05, o.s.w * 0.9);
    const b = this.balloonSeen;
    if (b) test({ type: 'balloon' }, b.x, b.z, b.sc * 1.0, b.sc * 0.7, 2.4);
    return best;
  }
  /** a shop's door and top as screen points (name tags) — null when it is not drawn */
  shopScreen(id: number): { door: [number, number]; top: [number, number]; x: number; z: number } | null {
    const o = this.seen.find((q) => q.s.id === id);
    if (!o) return null;
    return { door: this.screen(o.x, 1.8, o.z), top: this.screen(o.x, o.s.h * 1.1, o.z), x: o.x, z: o.z };
  }
  /** the local flat position of a planet point (for HUD arrows) */
  localOf(d: V3): { x: number; z: number; arc: number } {
    return toLocal(this.frame, d, this.R, { x: 0, z: 0, arc: 0 });
  }
  setHold(on: boolean) {
    this.hold = on;
  }
  dispose() {
    this.avatar?.dispose();
    for (const d of this.disposables) d.dispose();
    for (const i of [...(this.houses ?? []), ...(this.facades ?? []), this.bunting, this.stands, this.terrace, this.urns, this.lamps, this.balloons, this.planters, this.fountains, this.flags]) i?.dispose();
    this.ropes.geometry.dispose();
    (this.ropes.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}

const norm3 = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
function ropeBend(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.uniforms.uBendC = BEND.center;
  shader.uniforms.uBendR = BEND.radius;
  shader.vertexShader = shader.vertexShader
    .replace(
      'void main() {',
      `uniform vec3 uBendC;uniform float uBendR;vec4 bendWorld(vec4 wp){vec2 rel=wp.xz-uBendC.xz;float d=length(rel);if(d>1e-5){float a=d/uBendR;float rr=uBendR+wp.y;wp.xz=uBendC.xz+rel*(rr*sin(a)/d);wp.y=rr*cos(a)-uBendR;}return wp;}\nvoid main() {`,
    )
    .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * bendWorld(modelMatrix * vec4(transformed, 1.0));\ngl_Position = projectionMatrix * mvPosition;');
}
export { SHOP_D, SHOP_W };
