import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AvatarHandle, AvatarProvider } from '@/lib/trip3d/avatar';
import { BEND } from '@/lib/trip3d/bend';
import { bendPoint } from '@/lib/trip3d/lens';
import { dot, fromLocal, toLocal, type Frame, type V3 } from '@/lib/trip3d/world/sphere';
import { blockedAt, SHOP_D, SHOP_W, type TownShop, type TownWorld } from '@/lib/trip3d/world/sphereTown';
import { placeholderTownAvatars } from '../placeholderWalker';
import { paintGroundMood } from './groundMood';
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
export const CAM_BACK = 7.6;
export const CAM_UP = 3.9;
const HAZE = '#f2dfc2';
const CULL = 46;

const MODELS = { shop: '/models3d/uranus/shop.glb', lamp: '/models3d/uranus/lamp.glb', balloon: '/models3d/uranus/balloon.glb' } as const;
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
  return merged([
    part(new THREE.CylinderGeometry(0.5, 0.38, 0.55, 12), '#c9774f', 0, 0.275, 0),
    part(new THREE.SphereGeometry(0.46, 10, 8), '#6fa85a', 0, 0.72, 0),
    part(new THREE.SphereGeometry(0.2, 8, 6), '#f08aa0', 0.22, 1.0, 0.1),
    part(new THREE.SphereGeometry(0.18, 8, 6), '#f4cf5c', -0.2, 0.98, -0.12),
  ]);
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
  private shops!: Instancer;
  private lamps!: Instancer;
  private balloons!: Instancer;
  private planters!: Instancer;
  private fountains!: Instancer;
  private flags!: Instancer;
  private ropes: THREE.LineSegments;
  private groundMesh!: THREE.Mesh;
  private groundMat!: THREE.ShaderMaterial;
  private sky!: THREE.Mesh;
  private mist!: THREE.Mesh;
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
    const sun = new THREE.DirectionalLight('#fff0d4', Math.PI * 0.72);
    sun.position.set(-0.45, 0.85, 0.35);
    this.scene.add(sun, new THREE.AmbientLight('#f6e6d6', Math.PI * 0.3));
    this.ropes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#3b2140' }));
    this.ropes.frustumCulled = false;
    this.scene.add(this.avatarRoot);
  }

  /** load models and pictures, build the instancers; resolves when the town can be drawn */
  async load(): Promise<void> {
    const [shop, lamp, balloon] = await Promise.all([loadModel(MODELS.shop), loadModel(MODELS.lamp), loadModel(MODELS.balloon)]);
    const tl = new THREE.TextureLoader();
    const texP = (u: string) => tl.loadAsync(u);
    const [floor, sky] = await Promise.all([texP('/lab/uranus-walk3d/floor.webp'), texP('/lab/uranus-walk3d/sky.webp')]);
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const mk = (p: Part, cap: number, ink: number, inkCap: number, sway = 0) => {
      const mat = toonMaterial(p.map, { sway });
      const im = inkMaterial(ink);
      this.disposables.push(mat, im);
      const ins = new Instancer(p.geo, mat, cap, im, inkCap);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      return ins;
    };
    this.shops = mk(shop, 22, 0.0045, 10);
    this.lamps = mk(lamp, 30, 0.007, 8);
    this.balloons = mk(balloon, 10, 0.0035, 4, 0.01);
    const prop = (geo: THREE.BufferGeometry, cap: number, ink: number, inkCap: number) => {
      const mat = toonMaterial(null, { vertexColors: true });
      const im = inkMaterial(ink);
      this.disposables.push(mat, im, geo);
      const ins = new Instancer(geo, mat, cap, im, inkCap);
      this.scene.add(ins.main);
      if (ins.ink) this.scene.add(ins.ink);
      return ins;
    };
    this.fountains = prop(fountainGeo(), 6, 0.02, 3);
    this.planters = prop(planterGeo(), 30, 0.03, 6);
    this.flags = prop(flagGeo(), 24, 0.02, 0);
    this.disposables.push(shop.geo, lamp.geo, balloon.geo);
    if (shop.map) shop.map.anisotropy = aniso;
    this.scene.add(this.ropes);

    // the ground: a polar disc wrapped by the bend; paving tiled on the sphere, meadows from the mood map
    floor.colorSpace = THREE.SRGBColorSpace;
    floor.wrapS = floor.wrapT = THREE.RepeatWrapping;
    floor.anisotropy = aniso;
    const mood = paintGroundMood(this.w, this.hi ? 168 : 112);
    this.disposables.push(floor, mood);
    this.groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uP: { value: new THREE.Vector3() },
        uT: { value: new THREE.Vector3() },
        uB: { value: new THREE.Vector3() },
        uR: BEND.radius,
        uBendC: BEND.center,
        uBendR: BEND.radius,
        uPave: { value: floor },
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
        uniform sampler2D uPave; uniform samplerCube uMood; uniform vec3 uFog; uniform vec2 uFogNF; uniform float uR;
        varying vec3 vDir; varying float vDepth; varying float vFlat;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float sn2(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
        vec3 pave(vec2 uv, float bias) { return texture2D(uPave, uv, bias).rgb; }
        void main() {
          vec3 q = normalize(vDir);
          float k = uR * 0.20;
          vec3 w = pow(abs(q), vec3(5.0));
          w /= (w.x + w.y + w.z);
          float bias = clamp((vDepth - 16.0) * 0.14, 0.0, 4.5);
          vec3 c = pave(q.yz * k, bias) * w.x + pave(q.xz * k + 0.31, bias) * w.y + pave(q.xy * k + 0.67, bias) * w.z;
          // a broad patchwork of tone, painted not printed
          vec3 p3 = q * uR;
          float tone = sn2(p3.xz / 6.0 + p3.y * 0.21) - 0.5;
          c *= 0.92 + tone * 0.12;
          vec4 m = textureCube(uMood, q);
          vec3 grass = m.rgb * (0.78 + 0.5 * dot(c, vec3(0.3, 0.59, 0.11)));
          c = mix(c, grass, m.a);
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

    // the sky: a painted panorama far ahead (the camera never turns, the planet does), drifting very slowly
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.wrapS = THREE.RepeatWrapping;
    this.disposables.push(sky);
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: sky, fog: false, depthWrite: false }));
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    // a soft mist at the horizon: the ground's far colour fades up into the sky (drawn behind everything)
    const mc = document.createElement('canvas');
    mc.width = 4;
    mc.height = 128;
    const mg = mc.getContext('2d')!;
    const gr = mg.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(242,223,194,0)');
    gr.addColorStop(0.62, 'rgba(242,223,194,0.92)');
    gr.addColorStop(1, 'rgba(242,223,194,1)');
    mg.fillStyle = gr;
    mg.fillRect(0, 0, 4, 128);
    const mt = new THREE.CanvasTexture(mc);
    mt.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(mt);
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: mt, transparent: true, fog: false, depthWrite: false }));
    this.mist.renderOrder = -9;
    this.mist.frustumCulled = false;
    this.scene.add(this.mist);

    // the walker (pluggable: pass the shared 3D mini's AvatarProvider as `avatars`; its move loop 'fly' is the walk cycle in the town)
    this.avatarProvider = this.init.avatars ?? placeholderTownAvatars;
    this.avatar = this.avatarProvider.createPlayer({ who: 2, robe: this.init.robe ?? '#2f9fa0' });
    this.avatarRoot.add(this.avatar.object);
    this.resize(this.init.host.clientWidth || 390, this.init.host.clientHeight || 780);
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
    this.camera.aspect = W / H;
    const land = W > H;
    this.camera.fov = land ? 40 : 50;
    this.camera.updateProjectionMatrix();
    this.placeCamera();
  }
  private camK = 1;
  private placeCamera(k = this.camK) {
    const land = this.W > this.H;
    const back = (land ? CAM_BACK + 2.4 : CAM_BACK) * k;
    const up = (land ? CAM_UP + 0.5 : CAM_UP) * (0.55 + 0.45 * k);
    this.camera.position.set(0, up, back);
    this.camera.lookAt(0, land ? 1.5 : 1.7, -5);
    const D = 150;
    const sh = 2 * D * Math.tan((this.camera.fov / 2) * (Math.PI / 180)) * 1.5;
    if (this.sky) {
      this.sky.scale.set(sh * 1.7, sh, 1);
      this.sky.position.set(0, this.camera.position.y + sh * 0.1, -D + back);
    }
    if (this.mist) {
      // the horizon sits at the screen's 60% line: a band of mist ends there
      const hy = this.camera.position.y + (0.5 - 0.6) * 0; 
      void hy;
      this.mist.scale.set(sh * 1.7, sh * 0.16, 1);
      this.mist.position.set(0, this.horizonY(D), -D + back + 1);
    }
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
    if (!this.shops) return;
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
    this.shops.begin();
    this.flags.begin();
    for (const o of list) {
      const s = o.s;
      const ry = this.heading(s.d, s.fwd, o.x, o.z);
      // the model is normalised to height 1 (w 0.855, d 0.824): scale by the shop's height; a drift of hue/value per copy
      const hueT = (((s.tint * 7.3) % 1) - 0.5) * 0.16;
      const inkW = Math.max(0, 1 - o.d / 26);
      const ok = this.shops.add(o.x, 0, o.z, ry, s.h, s.h, s.h, s.kind === 'mine' ? 0 : hueT, s.kind === 'mine' ? 1.1 : 0.9 + (s.tint % 0.37) * 0.5, s.kind === 'mine' ? 1.04 : 0.93 + (s.tint % 0.23) * 0.4, inkW);
      if (ok) {
        this.seen.push({ s, x: o.x, z: o.z, ry, sc: s.h });
        // a pennant on a tall pole beside the roof: the landmark you can see over the horizon
        const ph = s.h * (s.kind === 'mine' ? 1.25 : 1.22);
        const fx = o.x + Math.sin(ry + 1.1) * s.w * 0.36;
        const fz = o.z + Math.cos(ry + 1.1) * s.w * 0.36;
        this.flags.add(fx, 0, fz, ry + Math.sin(t * 1.3 + s.id) * 0.25, ph, ph, ph, ((s.id * 0.137) % 1) * 0.16 - 0.06, 1, 1);
      }
    }
    this.shops.end();
    this.flags.end();

    // lamps, planters
    this.lamps.begin();
    this.planters.begin();
    for (const p of this.w.props) {
      if (p.kind === 'bunting') continue;
      const l = this.local(p.d, 36);
      if (!l || (l.z > 8 && l.arc > 10)) continue;
      const near = Math.max(0, 1 - l.arc / 14);
      if (p.kind === 'lamp') this.lamps.add(l.x, 0, l.z, p.tint * 6.28, 3.2, 3.2, 3.2, 0, 1, 1, near);
      else this.planters.add(l.x, 0, l.z, p.tint * 6.28, 1.1, 1.1, 1.1, (p.tint - 0.5) * 0.3, 1, 1, near);
    }
    this.lamps.end();
    this.planters.end();

    // fountains
    this.fountains.begin();
    for (const f of this.w.fountains) {
      const l = this.local(f.d, 40);
      if (l) this.fountains.add(l.x, 0, l.z, 0, f.big ? 1.35 : 1, f.big ? 1.35 : 1, f.big ? 1.35 : 1, 0, 1, 1, Math.max(0, 1 - l.arc / 16));
    }
    this.fountains.end();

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
    for (let k = 0; k < 6; k++) {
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
    this.avatarRoot.visible = !this.hold;

    // the sky drifts
    const sm = this.sky.material as THREE.MeshBasicMaterial;
    if (sm.map) sm.map.offset.x = (t * 0.002) % 1;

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
    for (const i of [this.shops, this.lamps, this.balloons, this.planters, this.fountains, this.flags]) i?.dispose();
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
