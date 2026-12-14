/**
 * 天王星のホームを3Dで試す (client 2026-12-14, /lab/uranus3d): the Uranus home painting rebuilt as a painted 3D scene.
 *
 * The painting is cut into depth layers (sky, far islands, clouds, balloons, the shop and floor, the near pillars) that
 * stand at their own distance in front of one camera. Each layer is pre-scaled about the camera's rest point so that,
 * from the rest point, it lands exactly where it was painted (the screen shows the painting itself); when the camera
 * drifts, the layers part by their distance — real parallax, no stretching. The projection window stays fixed on the
 * floor plane (z = 0), so the members drawn over it in 2D keep their feet on the ground while the world moves around them.
 *
 * Units: the painting is 1 wide (x −0.5..0.5) and ih/iw tall (y up), at z = 0; the rest camera is at z = D.
 * Layout and pictures: public/lab/uranus3d/ (made by scripts/uranus3d/build.py from the lab's plates and depth).
 */
type T = typeof import('three');
type V2 = [number, number];

export interface U3Layer {
  id: string;
  /** a plate (full picture, its alpha cuts it) or a card (box on the painting) */
  kind: 'plate' | 'card' | 'cloud' | 'balloon';
  src: string;
  /** where it is on the painting (fractions x, y, w, h; y down) — plates: [0, 0, 1, 1] */
  box: [number, number, number, number];
  /** its distance behind the floor plane (painting widths; 0 = the floor plane, > 0 further, < 0 nearer) */
  z: number;
  /** a plate's own relief: a grey depth picture (white near): z at black, z − relief at white */
  depth?: string;
  relief?: number;
  /** clouds: drift (painting widths a second), life (s, a slow fade in and out), breath (uniform scale) */
  drift?: number;
  life?: number;
  phase?: number;
  /** balloons: bob height (painting widths) and period (s) */
  bob?: number;
  period?: number;
  opacity?: number;
}

export interface U3Layout {
  iw: number;
  ih: number;
  layers: U3Layer[];
  /** the big balloon as a 3D model: its box on the painting, distance, and the front painting projected on it */
  model?: { src: string; front: string; box: [number, number, number, number]; z: number; yaw: number; flip?: boolean };
}

export const D = 3.2;

/** the cover framing of the home (CSS object-fit: cover at `focus`): the painting window the screen shows (painting units) */
export function restWindow(iw: number, ih: number, W: number, H: number, focus: V2, over = 1) {
  const s = Math.max(W / iw, H / ih);
  const ox = (W - iw * s) * focus[0];
  const oy = (H - ih * s) * focus[1];
  // screen px → painting units (x right from the left edge 0..1, y down 0..ih/iw)
  const u = (px: number) => (px - ox) / s / iw;
  const v = (py: number) => (py - oy) / s / iw;
  const L0 = u(0) - 0.5;
  const R0 = u(W) - 0.5;
  const top0 = ih / iw / 2 - v(0);
  const bot0 = ih / iw / 2 - v(H);
  // overscan: the window a little inside the painting (the same zoom is put on the 2D members over it), so a drifting
  // camera never shows a far layer's edge
  const cx = (L0 + R0) / 2;
  const cy = (top0 + bot0) / 2;
  const L = cx + (L0 - cx) / over;
  const R = cx + (R0 - cx) / over;
  const top = cy + (top0 - cy) / over;
  const bot = cy + (bot0 - cy) / over;
  return { L, R, top, bot, cx, cy };
}

const VERT = /* glsl */ `
  uniform vec3 uCam; uniform float uD; uniform float uZ; uniform float uRelief; uniform sampler2D uDepth; uniform float uHasDepth;
  uniform vec2 uOff; uniform float uScale; uniform vec4 uBox; uniform float uAspect;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    // the painting point of this vertex (painting units, y up)
    vec2 pu = uBox.xy + vec2(uv.x, 1.0 - uv.y) * uBox.zw;           // fractions, y down
    vec2 c = uBox.xy + uBox.zw * 0.5;
    pu = c + (pu - c) * uScale + uOff;                                  // a card's own drift and breath (uniform)
    vec2 p = vec2(pu.x - 0.5, uAspect * 0.5 - pu.y * uAspect);
    float z = uZ;
    if (uHasDepth > 0.5) z -= texture2D(uDepth, uv).r * uRelief;
    // pre-scaled about the rest camera: from there it lands exactly where it was painted
    float k = (uD + z) / uD;
    vec2 xy = uCam.xy + (p - uCam.xy) * k;
    gl_Position = projectionMatrix * viewMatrix * vec4(xy, -z, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D uMap; uniform float uAlpha; uniform float uHaze; uniform vec3 uHazeC;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(uMap, vUv);
    if (c.a < 0.004) discard;
    c.rgb = mix(c.rgb, uHazeC, uHaze);
    gl_FragColor = vec4(c.rgb, c.a * uAlpha);
    #include <colorspace_fragment>
  }`;

export interface U3Scene {
  resize(W: number, H: number): void;
  /** t seconds; cam the camera's drift from rest (painting units) */
  draw(t: number, cam: V2): void;
  info(): string;
  dispose(): void;
}

export async function buildScene(THREE: T, canvas: HTMLCanvasElement, base: string, lay: U3Layout, focus: V2, opts: { model: boolean; still: boolean; over: number }): Promise<U3Scene> {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 400);
  const aspect = lay.ih / lay.iw;
  const loader = new THREE.TextureLoader();
  const tex = async (src: string, colour = true) => {
    const t = await loader.loadAsync(`${base}/${src}`);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 2;
    return t;
  };
  const rest = new THREE.Vector3(0, 0, D);
  const camU = { value: rest };
  const mats: { m: import('three').ShaderMaterial; l: U3Layer }[] = [];
  // far to near: the painter's order (transparent layers, no depth sorting surprises)
  const order = [...lay.layers].sort((a, b) => b.z - a.z);
  await Promise.all(
    order.map(async (l) => {
      const map = await tex(l.src);
      const depth = l.depth ? await tex(l.depth, false) : null;
      const seg = l.depth ? 96 : 1;
      const geo = new THREE.PlaneGeometry(1, 1, seg, Math.round(seg * (l.box[3] / l.box[2]) * aspect) || 1);
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: map },
          uDepth: { value: depth },
          uHasDepth: { value: depth ? 1 : 0 },
          uRelief: { value: l.relief ?? 0 },
          uCam: camU,
          uD: { value: D },
          uZ: { value: l.z },
          uOff: { value: new THREE.Vector2() },
          uScale: { value: 1 },
          uBox: { value: new THREE.Vector4(...l.box) },
          uAspect: { value: aspect },
          uAlpha: { value: l.opacity ?? 1 },
          uHaze: { value: 0 },
          uHazeC: { value: new THREE.Color('#f6e6cf') },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(geo, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = 0;
      (mesh.userData as { z: number }).z = l.z;
      scene.add(mesh);
      mats.push({ m, l });
    }),
  );
  // the painter's order again (loads finish in any order)
  const meshes = scene.children.slice() as import('three').Mesh[];
  meshes.sort((a, b) => (b.userData as { z: number }).z - (a.userData as { z: number }).z).forEach((m, k) => (m.renderOrder = k));

  // the big balloon as a model (optional): projected front painting + soft painted light
  let model: { g: import('three').Group; z: number; box: [number, number, number, number]; yaw: number; h: number; mats: import('three').ShaderMaterial[] } | null = null;
  if (opts.model && lay.model) {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const gltf = await new GLTFLoader().loadAsync(`${base}/${lay.model.src}`);
    const front = await tex(lay.model.front);
    const g = new THREE.Group();
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    const ms: import('three').ShaderMaterial[] = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      const mesh = o as import('three').Mesh;
      if (!mesh.isMesh) return;
      const geo = (mesh.geometry as import('three').BufferGeometry).clone();
      geo.applyMatrix4(mesh.matrixWorld);
      geo.translate(-ctr.x, -ctr.y, -ctr.z);
      geo.scale(1 / size.y, 1 / size.y, 1 / size.y);
      // the 3D maker returned the balloon upside down (basket up): turn it over in the picture's plane
      if (lay.model!.flip) geo.rotateZ(Math.PI);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      const map = (mesh.material as import('three').MeshStandardMaterial).map ?? null;
      if (map) map.colorSpace = THREE.SRGBColorSpace;
      const mat = balloonMaterial(THREE, map, front, size.x / size.y);
      ms.push(mat);
      const body = new THREE.Mesh(geo, mat);
      body.frustumCulled = false;
      g.add(body);
    });
    model = { g, z: lay.model.z, box: lay.model.box, yaw: lay.model.yaw, h: 1, mats: ms };
    g.renderOrder = 0;
    scene.add(g);
  }

  let W = 1;
  let H = 1;
  let win = restWindow(lay.iw, lay.ih, 1, 1, focus);
  const resize = (w: number, h: number) => {
    W = w;
    H = h;
    renderer.setSize(w, h, false);
    win = restWindow(lay.iw, lay.ih, w, h, focus, opts.over);
    rest.set(win.cx, win.cy, D);
  };

  const draw = (t: number, d: V2) => {
    // the camera drifts from rest; the window on the floor plane stays (an off-axis frustum through it)
    const cx = rest.x + d[0];
    const cy = rest.y + d[1];
    cam.position.set(cx, cy, D);
    cam.quaternion.identity();
    cam.updateMatrixWorld();
    const n = cam.near;
    cam.projectionMatrix.makePerspective(((win.L - cx) * n) / D, ((win.R - cx) * n) / D, ((win.top - cy) * n) / D, ((win.bot - cy) * n) / D, n, cam.far);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const { m, l } of mats) {
      const u = m.uniforms;
      if (l.kind === 'cloud' && !opts.still) {
        const ph = l.phase ?? 0;
        // drift with the wind, wrapping round a period wider than the screen (it leaves and comes back off-screen)
        const span = 1.6 + l.box[2];
        let ox = ((((l.drift ?? 0.002) * t + ph * span) % span) + span) % span;
        ox -= span / 2;
        u.uOff.value.set(ox, 0.002 * Math.sin(t * 0.07 + ph * 6));
        // a slow life: fades in, lives, fades out (never all at once) and a breath of uniform scale
        const life = l.life ?? 90;
        const a = (t / life + ph) % 1;
        const fade = Math.min(1, a / 0.18, (1 - a) / 0.18);
        u.uAlpha.value = (l.opacity ?? 1) * Math.max(0, fade);
        u.uScale.value = 1 + 0.025 * Math.sin(t * 0.05 + ph * 9);
      }
      if (l.kind === 'balloon' && !opts.still) {
        const ph = l.phase ?? 0;
        const per = l.period ?? 9;
        u.uOff.value.set(0.004 * Math.sin((t / (per * 2.3)) * Math.PI * 2 + ph * 4), (l.bob ?? 0.006) * Math.sin((t / per) * Math.PI * 2 + ph * 6));
      }
    }
    if (model) {
      const [bx, by, bw, bh] = model.box;
      const z = model.z;
      const k = (D + z) / D;
      const px = bx + bw / 2 - 0.5;
      const py = aspect / 2 - (by + bh / 2) * aspect;
      const bob = opts.still ? 0 : 0.008 * Math.sin(t * 0.55);
      model.g.position.set(rest.x + (px - rest.x) * k, rest.y + (py + bob - rest.y) * k, -z);
      const s = bh * aspect * k;
      model.g.scale.setScalar(s);
      model.g.rotation.set(opts.still ? 0 : 0.03 * Math.sin(t * 0.4), opts.still ? 0 : model.yaw * Math.sin(t * 0.11), opts.still ? 0 : 0.025 * Math.sin(t * 0.33 + 1));
      for (const m of model.mats) m.uniforms.uTime.value = t;
      // between its neighbours in the painter's order
      const k2 = meshes.filter((m) => (m.userData as { z: number }).z > z).length;
      model.g.renderOrder = k2 - 0.5;
      model.g.traverse((o) => ((o as import('three').Mesh).renderOrder = k2 - 0.5));
    }
    renderer.render(scene, cam);
  };
  return {
    resize,
    draw,
    info: () => `${mats.length} layers${model ? ' + balloon model' : ''} · ${W}×${H}`,
    dispose: () => renderer.dispose(),
  };
}

/** the big balloon: its own texture graded soft, the front painting projected where it faces the viewer, 3 soft steps */
function balloonMaterial(THREE: T, map: import('three').Texture | null, front: import('three').Texture, wOverH: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uMap: { value: map }, uFront: { value: front }, uTime: { value: 0 }, uW: { value: wOverH } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vOn;
      void main() {
        vUv = uv; vP = position; vOn = normal;
        vN = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform sampler2D uFront; uniform float uW;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vOn;
      void main() {
        vec3 c = texture2D(uMap, vUv).rgb;
        // the painting from the front (model space: x −w/2..w/2, y −0.5..0.5) on what faces forward
        vec2 q = vec2(vP.x / uW + 0.5, vP.y + 0.5);
        vec4 f = texture2D(uFront, q);
        float facing = smoothstep(0.0, 0.5, normalize(vOn).z);
        c = mix(c, f.rgb, f.a * facing);
        // soft painted light from the upper left: shadows warm and coloured, never black
        float d = dot(normalize(vN), normalize(vec3(-0.5, 0.6, 0.6)));
        float lit = smoothstep(-0.2, 0.35, d);
        c *= mix(vec3(0.78, 0.72, 0.86), vec3(1.04, 1.0, 0.96), lit);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
    // in the transparent list, so it is drawn in the painter's order among the layers (renderOrder), its own faces
    // still sorted by the depth buffer (the layers neither test nor write depth)
    transparent: true,
    depthTest: true,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}
