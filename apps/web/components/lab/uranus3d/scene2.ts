/**
 * 天王星のホームを3Dで試す v2 (client 2026-12-14, /lab/uranus3d): "all 3D + a restrained camera".
 *
 * Builds on scene.ts (the painting's depth layers, pre-scaled about the rest camera so the rest view IS the painting), and
 * adds:
 *  - real 3D models for the shop, the lamp pillar, every small balloon and two floating islands (Hunyuan 3D 3.1 on
 *    Runware, from the painting's own cut-outs / painted islands), each with its painted front projected on it and a
 *    painted look: graded texture, 3 soft coloured light steps, an OBJECT-space stroke field (no swimming) and ink
 *    strokes where the surface turns away (the silhouette) — brushwork over the "CG" sides;
 *  - members standing in the world: the 2D rig figures (lib/rig) painted into one small atlas each frame and set on
 *    cards at their own depth, so the world's parallax and the near pillar's occlusion are real;
 *  - a camera that stays restrained sideways / up-down (a breath and a little finger/tilt) but may dolly deep into the
 *    scene: a tap on a member dollies in toward them at a slight angle (they turn to the viewer with the rig's brush
 *    wipe); a second tap / 〔もどる〕 returns;
 *  - a painted post pass: a Kuwahara-like brush smear, ink edges and paper grain, stronger while the camera moves and
 *    calm at rest; it works on the image (it moves with the world, not across it).
 *
 * The camera: an off-axis frustum through a window on the floor plane (z = 0). At rest the window is the home's cover
 * framing (scene.ts restWindow) and the camera drifts a little behind it (v1). For a dolly the camera moves toward the
 * plane and the window shrinks with it about the target (same field of view), and the camera sits a little to one side of
 * the window's centre (a slight angle).
 */
import { D, restWindow, type U3Layer } from './scene';

type T = typeof import('three');
type V2 = [number, number];
type Box = [number, number, number, number];

export interface U3Model {
  id: string;
  src: string;
  /** the painted front projected on the model (a cut-out covering the model's front, transparent elsewhere) */
  front: string;
  /** where it is on the painting (fractions x, y, w, h; y down) and its distance behind the floor plane */
  box: Box;
  z: number;
  /** motion: bob height (painting widths) and period (s), a slow yaw swing (radians) or a slow spin (radians a second) */
  bob?: number;
  period?: number;
  yaw?: number;
  spin?: number;
  phase?: number;
  flip?: boolean;
  /** turn the model about y once (radians) so its painted side faces the viewer */
  face?: number;
  /** keep only the model above this height (0..1 from its bottom): the rest stays painted in its plate (the shop's
   *  stone platform); the painted front then spans the kept part's width */
  cut?: number;
  /** a standing prop painted by CAMERA PROJECTION: the colour of each point is the painting (this plate) where the
   *  rest camera sees it — exact at rest, real parallax when the camera moves; the plate keeps its own painted part
   *  behind it, so where the model and the painting disagree the painting shows */
  project?: string;
}

export interface U3Member {
  id: string;
  /** feet on the painting (fractions; y down) and the figure's height (painting widths) */
  at: V2;
  z: number;
  height: number;
  robe?: { hue: number; sat?: number; val?: number };
  seed: number;
}

export interface U3Layout2 {
  iw: number;
  ih: number;
  layers: U3Layer[];
  models: U3Model[];
  members: U3Member[];
}

export type Quality = 'hi' | 'lo';

/** a member's figure as the scene wants it drawn this frame (the lab fills the rig atlas from these) */
export interface FigSlot {
  id: string;
  view: string;
  from?: { view: string; t0: number; dir: 1 | -1 };
  clip: 'idle' | 'talk' | 'wave' | 'tilt';
}

export interface U3Scene2 {
  resize(W: number, H: number): void;
  /** t seconds; drift = the restrained camera breath (painting units); dolly 0..1 toward `target` */
  draw(t: number, drift: V2, dolly: number, target: string | null): void;
  /** which member is under this screen point (CSS px), if any */
  pick(x: number, y: number): string | null;
  /** the members' atlas slots (column order) */
  slots: string[];
  info(): string;
  stats(): { calls: number; tris: number };
  dispose(): void;
}

const VERT = /* glsl */ `
  uniform vec3 uRest; uniform float uD; uniform float uZ; uniform float uRelief; uniform sampler2D uDepth; uniform float uHasDepth;
  uniform vec2 uOff; uniform float uScale; uniform vec4 uBox; uniform float uAspect;
  varying vec2 vUv; varying vec2 vPu;
  void main() {
    vUv = uv;
    vec2 pu = uBox.xy + vec2(uv.x, 1.0 - uv.y) * uBox.zw;
    vec2 c = uBox.xy + uBox.zw * 0.5;
    pu = c + (pu - c) * uScale + uOff;
    vPu = pu;
    vec2 p = vec2(pu.x - 0.5, uAspect * 0.5 - pu.y * uAspect);
    float z = uZ;
    if (uHasDepth > 0.5) z -= texture2D(uDepth, uv).r * uRelief;
    float k = (uD + z) / uD;
    vec2 xy = uRest.xy + (p - uRest.xy) * k;
    gl_Position = projectionMatrix * viewMatrix * vec4(xy, -z, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap; uniform float uAlpha; uniform vec4 uHole; uniform float uHoleOn; uniform float uPuMap;
  varying vec2 vUv; varying vec2 vPu;
  void main() {
    // a small negative mip bias: the plates are shown a little smaller than their pixels, and plain trilinear filtering
    // blurred the brushwork (the 2D home's browser scaling is sharper)
    // the sky reaches past the painting's edges (mirrored), so a camera that steps aside never sees past it
    vec2 tuv = uPuMap > 0.5 ? vec2(vPu.x, 1.0 - vPu.y) : vUv;
    vec4 c = texture2D(uMap, tuv, -0.5);
    // a part now standing as a 3D model is cut out of its plate (soft edged)
    if (uHoleOn > 0.5) {
      vec2 q = (vPu - uHole.xy) / uHole.zw;
      float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
      c.a *= 1.0 - inside;
    }
    if (c.a < 0.004) discard;
    gl_FragColor = vec4(c.rgb, c.a * uAlpha);
    #include <colorspace_fragment>
  }`;

/** a member's card: its slot of the rig atlas (premultiplied) */
const CARD_FRAG = /* glsl */ `
  uniform sampler2D uMap; uniform vec4 uSlot; uniform float uAlpha;
  varying vec2 vUv; varying vec2 vPu;
  void main() {
    vec2 q = uSlot.xy + vec2(vUv.x, vUv.y) * uSlot.zw;
    vec4 c = texture2D(uMap, q);
    if (c.a < 0.01) discard;
    gl_FragColor = vec4(c.rgb / max(c.a, 1e-3), c.a * uAlpha);
    #include <colorspace_fragment>
  }`;

/** the brushwork laid over a model: object-space strokes, 3 coloured light steps, ink at the silhouette */
function propMaterial(THREE: T, map: import('three').Texture | null, front: import('three').Texture, field: import('three').Texture, wOverH: number, cutY = -9, proj?: { tex: import('three').Texture; rest: { value: import('three').Vector3 }; aspect: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uHasMap: { value: map ? 1 : 0 },
      uFront: { value: front },
      uField: { value: field },
      uW: { value: wOverH },
      uInk: { value: 1 },
      uSmear: { value: 0 },
      uCut: { value: cutY },
      uProj: { value: proj?.tex ?? null },
      uProjOn: { value: proj ? 1 : 0 },
      uRest: proj?.rest ?? { value: new THREE.Vector3() },
      uD: { value: D },
      uAspect: { value: proj?.aspect ?? 1 },
      uRestM: { value: new THREE.Matrix4() },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uRestM;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vOn; varying vec3 vV; varying vec3 vW;
      void main() {
        vUv = uv; vP = position; vOn = normal;
        // the projection reads the point where it stands AT REST (object space): a bobbing or turning model carries
        // the painting on its surface instead of sliding under it
        vW = (uRestM * vec4(position, 1.0)).xyz;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform float uHasMap; uniform sampler2D uFront; uniform sampler2D uField; uniform float uW;
      uniform float uInk; uniform float uSmear; uniform float uCut;
      uniform sampler2D uProj; uniform float uProjOn; uniform vec3 uRest; uniform float uD; uniform float uAspect;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vOn; varying vec3 vV; varying vec3 vW;
      float field(vec3 p, vec3 n) {
        vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z + 1e-4);
        return texture2D(uField, p.zy * 2.3).r * w.x + texture2D(uField, p.xz * 2.3 + 0.37).r * w.y + texture2D(uField, p.xy * 2.3 + 0.71).r * w.z;
      }
      void main() {
        if (vP.y < uCut) discard;
        vec3 n = normalize(vOn);
        float f = field(vP, n);
        vec3 c = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.85, 0.78, 0.7);
        // the model's own colours pulled toward the painting: softer, warmer, less saturated
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 0.78) * vec3(1.03, 0.99, 0.94);
        vec4 fr; float facing;
        if (uProjOn > 0.5) {
          // camera projection: where the rest camera sees this point on the painting (the floor plane z = 0)
          float k = uD / (uD - vW.z);
          vec2 p = uRest.xy + (vW.xy - uRest.xy) * k;
          vec2 q = vec2(p.x + 0.5, 1.0 - (uAspect * 0.5 - p.y) / uAspect);
          fr = texture2D(uProj, q, -0.5);
          if (fr.a < 0.06) discard;
          facing = 1.0;
          c = fr.rgb;
        } else {
          // the painting from the front on what faces forward (model space x −w/2..w/2, y −0.5..0.5)
          vec2 q = vec2(vP.x / uW + 0.5, vP.y + 0.5);
          fr = texture2D(uFront, q);
          facing = smoothstep(0.05, 0.55, n.z + (f - 0.5) * 0.25);
          c = mix(c, fr.rgb, fr.a * facing);
        }
        // 3 soft painted light steps, their borders broken by the stroke field; shadows coloured, never black
        float d = dot(normalize(vN), normalize(vec3(-0.5, 0.6, 0.6))) + (f - 0.5) * 0.35;
        float s1 = smoothstep(-0.25, -0.05, d);
        float s2 = smoothstep(0.25, 0.45, d);
        vec3 shade = mix(vec3(0.66, 0.6, 0.8), vec3(0.93, 0.88, 0.92), s1);
        shade = mix(shade, vec3(1.05, 1.0, 0.95), s2);
        // a projected prop is the painting itself at rest: no extra shading on it (that darkened it)
        c *= mix(shade, vec3(1.0), uProjOn);
        // brushwork on the sides the painting never saw: the stroke field shows as paint ridges
        float side = 1.0 - fr.a * facing;
        // (on the painting's own surface only a whisper at rest — it made the picture look rough — more while moving)
        c *= 1.0 + (f - 0.5) * mix(0.16 + 0.22 * side, 0.03 + 0.2 * uSmear, uProjOn) * (1.0 + uSmear);
        // ink strokes where the surface turns away (object-space field so they stay on the surface)
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float ink = smoothstep(0.62, 0.86, rim + (f - 0.5) * 0.5) * uInk * mix(1.0, 0.25 + 0.75 * uSmear, uProjOn);
        c = mix(c, vec3(0.24, 0.15, 0.22), ink * 0.75);
        // a warm rim of light on edges turned to the sun
        c += vec3(1.0, 0.82, 0.55) * smoothstep(0.55, 0.85, rim) * smoothstep(0.1, 0.6, d) * 0.12 * (1.0 - uProjOn * (1.0 - uSmear));
        gl_FragColor = vec4(c, uProjOn > 0.5 ? smoothstep(0.06, 0.5, fr.a) : 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

/** the painted post pass: Kuwahara-like smear (4 sectors), ink edges from the image, paper grain */
const POST_FRAG = /* glsl */ `
  uniform sampler2D uImg; uniform vec2 uPx; uniform float uK; uniform float uR; uniform sampler2D uGrain; uniform vec2 uGrainS; uniform float uInk;
  varying vec2 vUv;
  vec3 sector(vec2 dir1, vec2 dir2, out float var) {
    vec3 m = vec3(0.0); vec3 s = vec3(0.0); float n = 0.0;
    for (int i = 0; i <= 3; i++) for (int j = 0; j <= 3; j++) {
      if (float(i) > uR || float(j) > uR) continue;
      vec3 c = texture2D(uImg, vUv + (dir1 * float(i) + dir2 * float(j)) * uPx).rgb;
      m += c; s += c * c; n += 1.0;
    }
    m /= n; s = abs(s / n - m * m);
    var = s.r + s.g + s.b;
    return m;
  }
  void main() {
    vec3 base = texture2D(uImg, vUv).rgb;
    vec3 col = base;
    if (uK > 0.01) {
      float v0, v1, v2, v3;
      vec3 a = sector(vec2(-1.0, 0.0), vec2(0.0, -1.0), v0);
      vec3 b = sector(vec2(1.0, 0.0), vec2(0.0, -1.0), v1);
      vec3 c = sector(vec2(-1.0, 0.0), vec2(0.0, 1.0), v2);
      vec3 d = sector(vec2(1.0, 0.0), vec2(0.0, 1.0), v3);
      vec3 best = a; float bv = v0;
      if (v1 < bv) { best = b; bv = v1; }
      if (v2 < bv) { best = c; bv = v2; }
      if (v3 < bv) { best = d; bv = v3; }
      col = mix(base, best, uK);
    }
    // ink edges from the image (they ride with what they outline)
    float l0 = dot(texture2D(uImg, vUv + vec2(-uPx.x, 0.0)).rgb, vec3(0.333));
    float l1 = dot(texture2D(uImg, vUv + vec2(uPx.x, 0.0)).rgb, vec3(0.333));
    float l2 = dot(texture2D(uImg, vUv + vec2(0.0, -uPx.y)).rgb, vec3(0.333));
    float l3 = dot(texture2D(uImg, vUv + vec2(0.0, uPx.y)).rgb, vec3(0.333));
    float e = length(vec2(l1 - l0, l3 - l2));
    float g = texture2D(uGrain, vUv * uGrainS).r;
    // (the image is read back linear: the sRGB render target decodes it — so the ink and grain work on light, and the
    // output is encoded once at the end; without that the whole home showed linear values as sRGB: far too dark)
    col = mix(col, col * vec3(0.62, 0.55, 0.6), smoothstep(0.06, 0.2, e) * uInk * (0.7 + 0.6 * g));
    // the canvas: a light grain around 1 (never darkens on average), a touch stronger while moving
    col *= 1.0 + (g - 0.5) * (0.035 + 0.05 * uK);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export async function buildScene2(
  THREE: T,
  canvas: HTMLCanvasElement,
  base: string,
  lay: U3Layout2,
  focus: V2,
  atlas: HTMLCanvasElement,
  opts: { still: boolean; over: number; quality: Quality; post: boolean; people?: boolean; adapt?: boolean },
): Promise<U3Scene2> {
  const hi = opts.quality === 'hi';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  // the pixel ratio adapts to the phone (measured frame time, below): starts at a sharp setting, steps down while
  // frames are slow and back up when there is room
  const prMax = Math.min(window.devicePixelRatio, hi ? 2 : 1.25);
  const prMin = hi ? 0.85 : 0.6;
  let pr = Math.min(prMax, hi ? 1.5 : 1);
  renderer.setPixelRatio(pr);
  renderer.autoClear = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // two scenes: the far world (sky, far islands, clouds, small balloons: everything 4+ behind the floor) is drawn into a
  // cached picture and only refreshed every few frames or while the camera moves fast (it moves a fraction of a pixel
  // between refreshes); the near world is drawn every frame over it
  const BACK_Z = 4;
  const backScene = new THREE.Scene();
  const scene = new THREE.Scene();
  const sceneOf = (z: number) => (z >= BACK_Z ? backScene : scene);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.02, 400);
  const aspect = lay.ih / lay.iw;
  const loader = new THREE.TextureLoader();
  // one GPU texture per file (eight balloons share one projection picture)
  const texCache = new Map<string, Promise<import('three').Texture>>();
  const tex = (src: string, colour = true) => {
    const key = `${src}|${colour}`;
    if (!texCache.has(key)) texCache.set(key, tex1(src, colour));
    return texCache.get(key)!;
  };
  const tex1 = async (src: string, colour: boolean) => {
    const t = await loader.loadAsync(`${base}/${src}`);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  const { makeStrokeField } = await import('../paint3d/paintLook');
  const field = makeStrokeField(THREE, hi ? 512 : 256, 11);

  const rest = new THREE.Vector3(0, 0, D);
  const restU = { value: rest };
  // the models' painting boxes become holes in the plates they were cut from
  const holes: Record<string, Box> = {};
  for (const m of lay.models) if (m.id === 'lamp' && !m.project) holes.near = m.box;

  type Item = { obj: import('three').Object3D; z: number };
  const items: Item[] = [];
  const mats: { m: import('three').ShaderMaterial; l: U3Layer }[] = [];
  await Promise.all(
    lay.layers.map(async (l) => {
      const map = await tex(l.src);
      const depth = l.depth ? await tex(l.depth, false) : null;
      const seg = l.depth ? (hi ? 96 : 48) : 1;
      const geo = new THREE.PlaneGeometry(1, 1, seg, Math.round(seg * (l.box[3] / l.box[2]) * aspect) || 1);
      // the farthest plate is drawn bigger than the painting, its picture mirrored past the edges
      const ext = l.id === 'sky' ? 0.4 : 0;
      if (ext) map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
      const box: Box = ext ? [l.box[0] - ext, l.box[1] - ext, l.box[2] + 2 * ext, l.box[3] + 2 * ext] : (l.box as Box);
      const hole = holes[l.id];
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: map },
          uDepth: { value: depth },
          uHasDepth: { value: depth ? 1 : 0 },
          uRelief: { value: l.relief ?? 0 },
          uRest: restU,
          uD: { value: D },
          uZ: { value: l.z },
          uOff: { value: new THREE.Vector2() },
          uScale: { value: 1 },
          uBox: { value: new THREE.Vector4(...box) },
          uAspect: { value: aspect },
          uAlpha: { value: l.opacity ?? 1 },
          uPuMap: { value: ext ? 1 : 0 },
          uHole: { value: new THREE.Vector4(...(hole ?? [0, 0, 0, 0])) },
          uHoleOn: { value: hole ? 1 : 0 },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.frustumCulled = false;
      sceneOf(l.z).add(mesh);
      items.push({ obj: mesh, z: l.z });
      mats.push({ m, l });
    }),
  );

  // the models
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gl = new GLTFLoader();
  const glbCache = new Map<string, Promise<import('three').Group>>();
  type Prop = { g: import('three').Group; m: U3Model; mats: import('three').ShaderMaterial[]; aspectWH: number };
  const props: Prop[] = [];
  let tris = 0;
  await Promise.all(
    lay.models.map(async (md) => {
      if (!glbCache.has(md.src)) glbCache.set(md.src, gl.loadAsync(`${base}/${md.src}`).then((x) => x.scene));
      const src = await glbCache.get(md.src)!;
      const front = await tex(md.front);
      const projTex = md.project ? await tex(md.project) : null;
      if (projTex) projTex.flipY = true;
      const g = new THREE.Group();
      const box = new THREE.Box3().setFromObject(src);
      const size = box.getSize(new THREE.Vector3());
      const ctr = box.getCenter(new THREE.Vector3());
      const ms: import('three').ShaderMaterial[] = [];
      src.updateMatrixWorld(true);
      // a cut model: the kept part's width (the painted front spans it) and its centre
      const yCut = md.cut ? -0.5 + md.cut : -9;
      let kx0 = Infinity;
      let kx1 = -Infinity;
      if (md.cut) {
        const v = new THREE.Vector3();
        src.traverse((o) => {
          const mesh = o as import('three').Mesh;
          if (!mesh.isMesh) return;
          const pos = (mesh.geometry as import('three').BufferGeometry).attributes.position;
          for (let i = 0; i < pos.count; i += 3) {
            v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
            const y = (v.y - ctr.y) / size.y;
            if (y < yCut) continue;
            const x = (v.x - ctr.x) / size.y;
            kx0 = Math.min(kx0, x);
            kx1 = Math.max(kx1, x);
          }
        });
      }
      const kw = md.cut && kx1 > kx0 ? kx1 - kx0 : size.x / size.y;
      const kc = md.cut && kx1 > kx0 ? (kx0 + kx1) / 2 : 0;
      src.traverse((o) => {
        const mesh = o as import('three').Mesh;
        if (!mesh.isMesh) return;
        const geo = (mesh.geometry as import('three').BufferGeometry).clone();
        // the models ship quantized (16-bit positions, KHR_mesh_quantization — half the download); baking the transform
        // needs float attributes (a normalised int attribute would clamp)
        for (const name of ['position', 'normal', 'uv'] as const) {
          const a = geo.getAttribute(name) as import('three').BufferAttribute | undefined;
          if (!a || a.array instanceof Float32Array) continue;
          const f = new Float32Array(a.count * a.itemSize);
          for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
          geo.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize));
        }
        geo.applyMatrix4(mesh.matrixWorld);
        geo.translate(-ctr.x, -ctr.y, -ctr.z);
        geo.scale(1 / size.y, 1 / size.y, 1 / size.y);
        if (kc) geo.translate(-kc, 0, 0);
        if (md.flip) geo.rotateZ(Math.PI);
        if (md.face) geo.rotateY(md.face);
        if (!geo.attributes.normal) geo.computeVertexNormals();
        tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
        const map = (mesh.material as import('three').MeshStandardMaterial).map ?? null;
        if (map) map.colorSpace = THREE.SRGBColorSpace;
        const mat = propMaterial(THREE, map, front, field, kw, yCut, projTex ? { tex: projTex, rest: restU, aspect } : undefined);
        ms.push(mat);
        const body = new THREE.Mesh(geo, mat);
        body.frustumCulled = false;
        g.add(body);
      });
      sceneOf(md.z).add(g);
      props.push({ g, m: md, mats: ms, aspectWH: size.x / size.y });
      items.push({ obj: g, z: md.z });
    }),
  );

  // the members' cards (the rig atlas: one column per member)
  const atlasTex = new THREE.CanvasTexture(atlas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.generateMipmaps = false;
  atlasTex.minFilter = THREE.LinearFilter;
  const slots = lay.members.map((m) => m.id);
  const cards: { mesh: import('three').Mesh; mem: U3Member; m: import('three').ShaderMaterial }[] = [];
  const cardAspect = atlas.height / (atlas.width / Math.max(1, slots.length)); // h / w of one slot
  (opts.people === false ? [] : lay.members).forEach((mem, i) => {
    const w = mem.height / cardAspect;
    // the card's painting box: feet at `at`, the figure's height above them (y down)
    const box: Box = [mem.at[0] - w / 2, mem.at[1] - mem.height / aspect, w, mem.height / aspect];
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: atlasTex },
        uSlot: { value: new THREE.Vector4(i / slots.length, 0, 1 / slots.length, 1) },
        uAlpha: { value: 1 },
        uRest: restU,
        uD: { value: D },
        uZ: { value: mem.z },
        uDepth: { value: null },
        uHasDepth: { value: 0 },
        uRelief: { value: 0 },
        uOff: { value: new THREE.Vector2() },
        uScale: { value: 1 },
        uBox: { value: new THREE.Vector4(...box) },
        uAspect: { value: aspect },
      },
      vertexShader: VERT,
      fragmentShader: CARD_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    mesh.frustumCulled = false;
    scene.add(mesh);
    items.push({ obj: mesh, z: mem.z });
    cards.push({ mesh, mem, m });
  });

  // the painter's order, far to near (a model between its neighbours; its own faces sorted by the depth buffer)
  const order = () => {
    items.sort((a, b) => b.z - a.z).forEach((it, k) => it.obj.traverse((o) => (o.renderOrder = k)));
  };
  order();

  // the post pass
  const rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const grainC = document.createElement('canvas');
  grainC.width = grainC.height = 128;
  {
    const g = grainC.getContext('2d')!;
    const img = g.createImageData(128, 128);
    let s = 3;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 16807) % 2147483647;
      const v = 100 + ((s / 2147483647) * 110) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  const grain = new THREE.CanvasTexture(grainC);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const postMat = new THREE.ShaderMaterial({
    uniforms: {
      uImg: { value: rt.texture },
      uPx: { value: new THREE.Vector2(1, 1) },
      uK: { value: 0 },
      uR: { value: 2 },
      uGrain: { value: grain },
      uGrainS: { value: new THREE.Vector2(1, 1) },
      uInk: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: POST_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const postScene = new THREE.Scene();
  const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
  postQuad.frustumCulled = false;
  postScene.add(postQuad);
  const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // the cached far world, and the quad that lays it under the near world
  const bgRT = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  bgRT.texture.colorSpace = THREE.SRGBColorSpace;
  const bgMat = new THREE.ShaderMaterial({
    uniforms: { uImg: { value: bgRT.texture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D uImg; varying vec2 vUv; void main(){ gl_FragColor = texture2D(uImg, vUv); \n#include <colorspace_fragment>\n }',
    depthTest: false,
    depthWrite: false,
  });
  const bgScene = new THREE.Scene();
  const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bgQuad.frustumCulled = false;
  bgScene.add(bgQuad);
  let bgAge = 99;

  let W = 1;
  let H = 1;
  let win = restWindow(lay.iw, lay.ih, 1, 1, focus);
  const resize = (w: number, h: number) => {
    W = w;
    H = h;
    renderer.setSize(w, h, false);
    win = restWindow(lay.iw, lay.ih, w, h, focus, opts.over);
    rest.set(win.cx, win.cy, D);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    // the brush pass runs a little under full resolution and is scaled up
    const rs = hi ? 0.8 : 0.6;
    rt.setSize(Math.round(w * pr * rs), Math.round(h * pr * rs));
    bgRT.setSize(Math.round(w * pr), Math.round(h * pr));
    bgAge = 99;
    postMat.uniforms.uPx.value.set(1 / (w * pr * rs), 1 / (h * pr * rs));
    postMat.uniforms.uGrainS.value.set((w * pr) / 256, (h * pr) / 256);
  };

  // a member's place in the world (the card's painting box centre, pre-scaled like the layers)
  const worldOf = (mem: U3Member, up: number): import('three').Vector3 => {
    const k = (D + mem.z) / D;
    const px = mem.at[0] - 0.5;
    const py = aspect / 2 - mem.at[1] * aspect + up * mem.height;
    return new THREE.Vector3(rest.x + (px - rest.x) * k, rest.y + (py - rest.y) * k, -mem.z);
  };

  const restPos = new THREE.Vector3();
  const restScale = new THREE.Vector3();
  const restQ = new THREE.Quaternion();
  let lastCam = new THREE.Vector3();
  let lastMoveT = performance.now();
  let lastNow = performance.now();
  let lastAdapt = lastNow;
  let ft = 16;
  let lastPost = false;
  let moving = 0;
  let curMv = { x: 0, y: 0, z: D, wx: 0, wy: 0, s: 1 };
  const draw = (t: number, drift: V2, dolly: number, target: string | null) => {
    // the camera: rest (window = the painting's framing, the camera breathing behind it) eased toward the dolly
    const e = dolly <= 0 ? 0 : dolly >= 1 ? 1 : dolly * dolly * (3 - 2 * dolly);
    // a member, or '@x,y,z' = straight in toward a painting point (the forward dolly test: no side angle)
    let mem = target ? lay.members.find((m) => m.id === target) : undefined;
    const straight = !!target && target.startsWith('@');
    if (straight) {
      const [x, y, z] = target!.slice(1).split(',').map(Number);
      mem = { id: target!, at: [x, y], z: z ?? 0.5, height: 0.0001, seed: 0 };
    }
    let wx = win.cx;
    let wy = win.cy;
    let s = 1;
    let cz = D;
    let cx = rest.x + drift[0];
    let cy = rest.y + drift[1];
    if (mem && e > 0) {
      const p = worldOf(mem, 0.58);
      // the window's centre moves onto the member's chest; the camera comes to 40% of the way in, a little to the side
      const s1 = 0.4;
      const side = straight ? 0 : mem.at[0] < 0.5 ? -1 : 1;
      const s1x = straight ? 0.22 : s1;
      wx = win.cx + (p.x - win.cx) * e;
      wy = win.cy + (p.y - win.cy) * e;
      s = 1 + (s1x - 1) * e;
      cz = D * s;
      cx = wx + drift[0] * s + side * 0.045 * e;
      cy = wy + drift[1] * s + (straight ? 0 : 0.015 * e);
    }
    curMv = { x: cx, y: cy, z: cz, wx, wy, s };
    cam.position.set(cx, cy, cz);
    cam.quaternion.identity();
    cam.updateMatrixWorld();
    const n = cam.near;
    const L = wx + (win.L - win.cx) * s;
    const R = wx + (win.R - win.cx) * s;
    const Tp = wy + (win.top - win.cy) * s;
    const B = wy + (win.bot - win.cy) * s;
    cam.projectionMatrix.makePerspective(((L - cx) * n) / cz, ((R - cx) * n) / cz, ((Tp - cy) * n) / cz, ((B - cy) * n) / cz, n, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    // how fast the camera moves (drives the brush cover-up)
    // (per SECOND, from the frame clock: per frame it fed back — a slow phone's long frames read as fast moves and
    // switched on the heavy brush pass, which made it slower still)
    const tNow = performance.now();
    const fdt = Math.max(1 / 240, Math.min(0.25, (tNow - lastMoveT) / 1000));
    lastMoveT = tNow;
    const v = cam.position.distanceTo(lastCam) / fdt;
    lastCam.copy(cam.position);
    moving += (Math.min(1, v * 2) - moving) * Math.min(1, fdt * 5);

    for (const { m, l } of mats) {
      const u = m.uniforms;
      if (l.kind === 'cloud' && !opts.still) {
        const ph = l.phase ?? 0;
        const span = 1.6 + l.box[2];
        let ox = ((((l.drift ?? 0.002) * t + ph * span) % span) + span) % span;
        ox -= span / 2;
        u.uOff.value.set(ox, 0.002 * Math.sin(t * 0.07 + ph * 6));
        const life = l.life ?? 90;
        const a = (t / life + ph) % 1;
        const fade = Math.min(1, a / 0.18, (1 - a) / 0.18);
        u.uAlpha.value = (l.opacity ?? 1) * Math.max(0, fade);
        u.uScale.value = 1 + 0.025 * Math.sin(t * 0.05 + ph * 9);
      }
    }
    for (const p of props) {
      const [bx, by, bw, bh] = p.m.box;
      const z = p.m.z;
      const k = (D + z) / D;
      const px = bx + bw / 2 - 0.5;
      const py = aspect / 2 - (by + bh / 2) * aspect;
      const ph = p.m.phase ?? 0;
      const per = p.m.period ?? 9;
      const bob = opts.still ? 0 : (p.m.bob ?? 0) * Math.sin((t / per) * Math.PI * 2 + ph * 6);
      const sway = opts.still ? 0 : (p.m.bob ?? 0) * 0.6 * Math.sin((t / (per * 2.3)) * Math.PI * 2 + ph * 4);
      p.g.position.set(rest.x + (px + sway - rest.x) * k, rest.y + (py + bob - rest.y) * k, -z);
      p.g.scale.setScalar(bh * aspect * k);
      if (p.m.project) {
        restPos.set(rest.x + (px - rest.x) * k, rest.y + (py - rest.y) * k, -z);
        restScale.setScalar(bh * aspect * k);
        for (const m of p.mats) (m.uniforms.uRestM.value as import('three').Matrix4).compose(restPos, restQ, restScale);
      }
      const yaw = opts.still ? 0 : (p.m.spin ? p.m.spin * t : (p.m.yaw ?? 0) * Math.sin(t * 0.11 + ph * 3));
      const tilt = opts.still || !p.m.bob ? 0 : 0.025;
      p.g.rotation.set(tilt * Math.sin(t * 0.4 + ph), yaw, tilt * Math.sin(t * 0.33 + 1 + ph));
      for (const m of p.mats) {
        m.uniforms.uSmear.value = moving;
      }
    }
    for (const c of cards) {
      c.m.uniforms.uAlpha.value = 1;
    }
    atlasTex.needsUpdate = true;
    // the brush pass: none at rest (the rest view is the painting itself, crisp), heavier while the camera moves (it
    // hides the CG sides and the close-up softness)
    // (kept light: a heavy smear read as a coarse, blotchy picture)
    const k = opts.post ? Math.min(0.32, moving * 0.45 + e * 0.1) : 0;
    // the far world: refreshed every 3rd frame at rest, every frame while the camera moves fast
    bgAge++;
    if (bgAge >= (moving > 0.03 || (dolly > 0 && dolly < 1) ? 1 : 3)) {
      renderer.setRenderTarget(bgRT);
      renderer.clear();
      renderer.render(backScene, cam);
      bgAge = 0;
    }
    // the brush pass only runs while it shows (moving / close in); at rest the picture goes straight to the screen
    const inkK = Math.min(0.4, moving * 0.9 + e * 0.25);
    const post = opts.post && (k > 0.02 || inkK > 0.02);
    renderer.setRenderTarget(post ? rt : null);
    renderer.clear();
    renderer.render(bgScene, postCam);
    renderer.render(scene, cam);
    if (post) {
      renderer.setRenderTarget(null);
      postMat.uniforms.uK.value = k;
      postMat.uniforms.uInk.value = inkK;
      renderer.render(postScene, postCam);
    }
    lastPost = post;
    // adapt the pixel ratio to the frame time (a phone that can't keep up steps down; one with room steps up)
    const now = performance.now();
    const dt = now - lastNow;
    lastNow = now;
    if (dt > 0 && dt < 500) ft += (dt - ft) * 0.05;
    if (opts.adapt !== false && now - lastAdapt > 1500) {
      const next = ft > 26 ? Math.max(prMin, pr - 0.25) : ft < 14 ? Math.min(prMax, pr + 0.25) : pr;
      if (next !== pr) {
        pr = next;
        resize(W, H);
      }
      lastAdapt = now;
    }
  };

  const pick = (x: number, y: number) => {
    // project each member's card to the screen with the current camera
    let best: string | null = null;
    let bestZ = Infinity;
    for (const c of cards) {
      const top = worldOf(c.mem, 1).project(cam);
      const feet = worldOf(c.mem, 0).project(cam);
      const sx = ((feet.x + 1) / 2) * W;
      const syF = ((1 - feet.y) / 2) * H;
      const syT = ((1 - top.y) / 2) * H;
      const hw = ((syF - syT) / cardAspect) * 0.42;
      if (x > sx - hw && x < sx + hw && y > syT && y < syF && c.mem.z < bestZ) {
        best = c.mem.id;
        bestZ = c.mem.z;
      }
    }
    return best;
  };

  return {
    resize,
    draw,
    pick,
    slots,
    info: () => `${mats.length} layers + ${props.length} models (${Math.round(tris / 1000)}k tris) + ${cards.length} members · ${opts.quality}${opts.post ? ' · post' : ''} · ${W}×${H} · px ${pr.toFixed(2)}${lastPost ? ' · brush' : ''}`,
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles }),
    dispose: () => {
      renderer.dispose();
      rt.dispose();
      bgRT.dispose();
    },
  };
}
