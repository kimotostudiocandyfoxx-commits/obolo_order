/**
 * 天王星の「歩いてショッピングする旅」を3Dで試す (client 2026-12-14, /lab/uranus-walk3d).
 *
 * A market street in the sky, walked down at a steady pace. Everything you see is painted: the stalls, lamps, bunting and
 * planters are painted cards (front-facing pictures, 2048+ px) standing in a real 3D street, so the forward walk gives
 * true parallax while every surface stays the painting itself — no shading pass over them (the v2 home lab went dark and
 * rough from its shading and brush passes; here the colours are the painting's: sRGB textures, no tone mapping, an
 * unlit material, output encoded once). The far sky is a painted panorama kept at a fixed distance; a light pastel haze
 * (fog in the sky's own horizon colour) melts the far end of the street into it. Balloons are the Hunyuan models from the
 * Uranus home lab, unlit with their own painted texture; clouds below the street are the home's painted cloud cut-outs.
 *
 * The street is endless: stalls, lamps, planters, bunting and clouds live in ring buffers and jump ahead once behind the
 * camera. Each stall shows a member's work on its empty display board; the nearest one ahead "wakes" (its card grows a
 * little and an ink frame is brushed around it) and the lab shows the work's name over it.
 */
type T = typeof import('three');
type V3 = import('three').Vector3;

export interface WalkWork {
  id: string;
  title: string;
  maker: string;
  img: string;
}

export interface WalkLayout {
  /** each stall picture and where its empty display board is on it (fractions x, y, w, h; y down) */
  stalls: { src: string; board: [number, number, number, number]; aspect: number }[];
  sky: string;
  floor: string;
  lamp: { src: string; aspect: number };
  bunting: { src: string; aspect: number };
  planter: { src: string; aspect: number };
  /** shopkeepers: painted minis (whole sprites) */
  minis: { src: string; aspect: number }[];
  clouds: { src: string; aspect: number }[];
  /** the horizon / haze colour (sampled from the sky's lower band) */
  haze: string;
}

export type Quality = 'hi' | 'lo';

/** the street: stalls alternate sides every STEP along −z */
export const STEP = 6.5;
const STALL_X = 3.15;
const STALL_H = 4.1;
const STALLS = 10;
const EYE = 1.95;
/** the camera walks this far behind the walker */
const CAM_BACK = 5.2;
/** walking pace, units a second */
export const PACE = 1.35;

export interface StallState {
  i: number;
  /** its place along the street (z, negative ahead) */
  z: number;
  side: -1 | 1;
  work: WalkWork;
  /** 0..1 how awake (the nearest one ahead) */
  wake: number;
}

export interface WalkScene {
  resize(W: number, H: number): void;
  /** z = how far walked (units), lane = the walker's x, t seconds, bob 0..1 of the step cycle */
  draw(t: number, z: number, lane: number, look: number, bob: number): void;
  /** the awake stall (if any) and its board's centre on screen (CSS px) */
  awake(): { stall: StallState; x: number; y: number; w: number } | null;
  /** which stall's board is under this screen point */
  pick(x: number, y: number): StallState | null;
  info(): string;
  dispose(): void;
}

export async function buildWalkScene(
  THREE: T,
  canvas: HTMLCanvasElement,
  base: string,
  lay: WalkLayout,
  works: WalkWork[],
  walker: HTMLCanvasElement,
  opts: { quality: Quality; adapt: boolean },
): Promise<WalkScene> {
  const hi = opts.quality === 'hi';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: hi, alpha: false, powerPreference: 'high-performance' });
  const prMax = Math.min(window.devicePixelRatio || 1, hi ? 2 : 1.25);
  const prMin = hi ? 1 : 0.7;
  let pr = Math.min(prMax, hi ? 1.75 : 1);
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const haze = new THREE.Color(lay.haze);
  scene.background = haze;
  // a light pastel haze far down the street (in the sky's own horizon colour): depth without darkening
  scene.fog = new THREE.Fog(haze, 26, 78);
  const cam = new THREE.PerspectiveCamera(52, 1, 0.1, 260);
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const texCache = new Map<string, Promise<import('three').Texture>>();
  const tex = (src: string, repeat = false) => {
    const key = `${src}|${repeat}`;
    if (!texCache.has(key))
      texCache.set(
        key,
        loader.loadAsync(src.startsWith('/') ? src : `${base}/${src}`).then((t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = Math.min(hi ? 8 : 4, maxAniso);
          t.minFilter = THREE.LinearMipmapLinearFilter;
          if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
          return t;
        }),
      );
    return texCache.get(key)!;
  };
  /** a painted card: unlit, its own colours exactly; alpha-tested so the order of overlapping cards is the depth buffer's */
  const cardMat = (map: import('three').Texture, fog = true) =>
    new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.35, depthWrite: true, fog, side: THREE.DoubleSide });
  /** a card with its feet at the origin, `h` tall */
  const card = (map: import('three').Texture, aspect: number, h: number, mat?: import('three').Material) => {
    const g = new THREE.PlaneGeometry(h * aspect, h);
    g.translate(0, h / 2, 0);
    const m = new THREE.Mesh(g, mat ?? cardMat(map));
    return m;
  };

  // the sky: a painted panorama always the same far distance ahead (it never comes closer), a touch of sideways parallax
  const skyTex = await tex(lay.sky);
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  scene.add(sky);

  // the street's floor: an endless cobble path (its texture scrolls with the walk), and its stone kerbs
  const floorTex = await tex(lay.floor, true);
  const FLOOR_W = 7.6;
  /** one floor tile, units */
  const TILE = 1.7;
  const FLOOR_L = 120;
  floorTex.repeat.set(FLOOR_W / TILE, FLOOR_L / TILE);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR_W, FLOOR_L), new THREE.MeshBasicMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // clouds below and beside the street (the island floats): painted cut-outs, recycled ahead
  const cloudTex = await Promise.all(lay.clouds.map((c) => tex(c.src)));
  type Cloud = { m: import('three').Mesh; z: number; x: number; y: number; s: number; drift: number };
  const clouds: Cloud[] = [];
  const rnd = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  const CLOUD_SPAN = 90;
  for (let k = 0; k < (hi ? 22 : 14); k++) {
    const ci = k % lay.clouds.length;
    const side = k % 2 ? 1 : -1;
    const s = 3 + rnd() * 4;
    const m = card(cloudTex[ci], lay.clouds[ci].aspect, s, new THREE.MeshBasicMaterial({ map: cloudTex[ci], transparent: true, depthWrite: false, fog: true, opacity: 0.95 }));
    m.renderOrder = -5;
    const c: Cloud = { m, z: -rnd() * CLOUD_SPAN, x: side * (7.5 + rnd() * 10), y: -3.6 - s * 0.55 - rnd() * 1.5, s, drift: 0.05 + rnd() * 0.12 };
    clouds.push(c);
    scene.add(m);
  }

  // the stalls, each with its work on its board and an ink frame that is brushed around it when it wakes
  const stallTex = await Promise.all(lay.stalls.map((s) => tex(s.src)));
  const workTex = new Map<string, import('three').Texture>();
  await Promise.all(works.map(async (w) => workTex.set(w.id, await tex(w.img))));
  const inkFrame = makeInkFrame(THREE);
  type Stall = { g: import('three').Group; board: import('three').Mesh; ink: import('three').Mesh; st: StallState; kind: number; boardC: V3; boardW: number; keeper: import('three').Mesh; keeperBase: number };
  const stalls: Stall[] = [];
  const miniTex = await Promise.all(lay.minis.map((m) => tex(m.src)));
  for (let i = 0; i < STALLS; i++) {
    const kind = i % lay.stalls.length;
    const L = lay.stalls[kind];
    const g = new THREE.Group();
    const front = card(stallTex[kind], L.aspect, STALL_H);
    g.add(front);
    // the board's place on the card (local space: card centred on x, feet at y = 0)
    const bw = L.board[2] * STALL_H * L.aspect;
    const bh = L.board[3] * STALL_H;
    const bx = (L.board[0] + L.board[2] / 2 - 0.5) * STALL_H * L.aspect;
    const by = (1 - (L.board[1] + L.board[3] / 2)) * STALL_H;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: null, fog: true }));
    board.position.set(bx, by, 0.02);
    board.scale.set(bw * 0.92, bh * 0.9, 1);
    g.add(board);
    const ink = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: inkFrame, transparent: true, depthWrite: false, fog: true, opacity: 0 }));
    ink.position.set(bx, by, 0.04);
    ink.scale.set(bw * 1.32, bh * 1.32, 1);
    g.add(ink);
    // the shopkeeper: a painted mini by the counter, on the street side
    const mi = i % lay.minis.length;
    const keeper = card(miniTex[mi], lay.minis[mi].aspect, 1.0);
    g.add(keeper);
    scene.add(g);
    const st: StallState = { i, z: 0, side: i % 2 ? 1 : -1, work: works[i % works.length], wake: 0 };
    stalls.push({ g, board, ink, st, kind, boardC: new THREE.Vector3(bx, by, 0), boardW: bw, keeper, keeperBase: 0 });
  }
  const placeStall = (s: Stall, z: number, nth: number) => {
    s.st.z = z;
    s.st.side = nth % 2 ? 1 : -1;
    s.st.work = works[((nth % works.length) + works.length) % works.length];
    const side = s.st.side;
    s.g.position.set(side * STALL_X, 0, z);
    // turned toward the street (and the oncoming walker) so the board reads while you approach
    s.g.rotation.y = -side * 0.42;
    const L = lay.stalls[s.kind];
    // the keeper stands at the stall's street-side corner, a little in front
    // (on the stall's far side, beside the counter: never out in the walker's way)
    const kx = side * (STALL_H * L.aspect * 0.5 - 0.25);
    s.keeper.position.set(kx, 0, 0.55);
    s.keeper.scale.x = side > 0 ? 1 : -1;
    (s.board.material as import('three').MeshBasicMaterial).map = workTex.get(s.st.work.id) ?? null;
    (s.board.material as import('three').MeshBasicMaterial).needsUpdate = true;
  };
  stalls.forEach((s, i) => placeStall(s, -STEP * (i + 0.6), i));
  let nextNth = STALLS;

  // lamps between the stalls (both sides), planters along the kerbs, bunting across the street
  const lampTex = await tex(lay.lamp.src);
  const planterTex = await tex(lay.planter.src);
  const buntTex = await tex(lay.bunting.src);
  type Bit = { m: import('three').Object3D; z: number; every: number; x: number };
  const bits: Bit[] = [];
  // lamps and planters repeat: each kind is ONE instanced mesh (one draw for all of them)
  type Inst = { mesh: import('three').InstancedMesh; items: { z: number; x: number; ry: number }[]; every: number };
  const insts: Inst[] = [];
  const BITS_N = 8;
  const inst = (map: import('three').Texture, aspect: number, h: number, place: (k: number, side: -1 | 1) => { z: number; x: number; ry: number }) => {
    const g = new THREE.PlaneGeometry(h * aspect, h);
    g.translate(0, h / 2, 0);
    const mesh = new THREE.InstancedMesh(g, cardMat(map), BITS_N * 2);
    mesh.frustumCulled = false;
    const items: Inst['items'] = [];
    for (let k = 0; k < BITS_N; k++) for (const side of [-1, 1] as const) items.push(place(k, side));
    scene.add(mesh);
    insts.push({ mesh, items, every: STEP * BITS_N });
  };
  inst(lampTex, lay.lamp.aspect, 3.3, (k, side) => ({ z: -STEP * (k + 0.5), x: side * 3.6, ry: 0 }));
  inst(planterTex, lay.planter.aspect, 0.75, (k, side) => ({ z: -STEP * (k + 0.25), x: side * 3.45, ry: side * Math.PI * 0.45 }));
  const instM = new THREE.Matrix4();
  const instQ = new THREE.Quaternion();
  const instE = new THREE.Euler();
  const instS = new THREE.Vector3(1, 1, 1);
  const instP = new THREE.Vector3();
  const BUNT_N = 5;
  for (let k = 0; k < BUNT_N; k++) {
    const w = 9.2;
    const g = new THREE.PlaneGeometry(w, w / lay.bunting.aspect);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: buntTex, transparent: true, alphaTest: 0.3, fog: true, side: THREE.DoubleSide }));
    m.position.y = 4.0;
    scene.add(m);
    bits.push({ m, z: -STEP * 2 * (k + 0.75), every: STEP * 2 * BUNT_N, x: 0 });
  }

  // balloons drifting over the street: the Uranus home lab's painted balloon models, unlit with their own texture
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const gltf = new GLTFLoader();
  const balloonSrc = await gltf.loadAsync('/lab/uranus3d/smallballoon.glb').catch(() => null);
  type Balloon = { g: import('three').Object3D; z: number; x: number; y: number; ph: number; s: number };
  const balloons: Balloon[] = [];
  const BALLOON_SPAN = 70;
  if (balloonSrc) {
    const proto = balloonSrc.scene;
    proto.traverse((o) => {
      const mesh = o as import('three').Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as import('three').MeshStandardMaterial;
      if (old.map) old.map.colorSpace = THREE.SRGBColorSpace;
      // unlit: the model's painted texture as it is, a little lifted so it sits with the pastel paintings
      mesh.material = new THREE.MeshBasicMaterial({ map: old.map ?? null, color: new THREE.Color(1.08, 1.04, 1.02), fog: true });
    });
    const box = new THREE.Box3().setFromObject(proto);
    const size = box.getSize(new THREE.Vector3());
    const ctr = box.getCenter(new THREE.Vector3());
    for (let k = 0; k < (hi ? 7 : 4); k++) {
      const inner = proto.clone(true);
      inner.position.sub(ctr);
      const g = new THREE.Group();
      g.add(inner);
      const s = (1.1 + rnd() * 1.1) / size.y;
      g.scale.setScalar(s);
      scene.add(g);
      balloons.push({ g, z: -12 - rnd() * BALLOON_SPAN, x: (rnd() < 0.5 ? -1 : 1) * (3 + rnd() * 8), y: 6.5 + rnd() * 6, ph: rnd() * 6, s });
    }
  }

  // other shoppers strolling the street (painted minis, whole sprites): some come toward you, some walk ahead slower
  type Passer = { m: import('three').Mesh; z: number; x: number; v: number; ph: number };
  const passers: Passer[] = [];
  const PASS_SPAN = 60;
  for (let k = 0; k < (hi ? 6 : 4); k++) {
    const mi = (k * 3 + 1) % lay.minis.length;
    const m = card(miniTex[mi], lay.minis[mi].aspect, 0.95);
    scene.add(m);
    const toward = k % 2 === 0;
    passers.push({ m, z: -10 - k * 9, x: (k % 3 - 1) * 1.6 + (rnd() - 0.5) * 0.6, v: toward ? -(0.7 + rnd() * 0.4) : 0.35 + rnd() * 0.3, ph: rnd() * 6 });
  }

  // the walker: the 2D rig figure (back view, walking) painted into its own small canvas every frame, on a card
  const walkerTex = new THREE.CanvasTexture(walker);
  walkerTex.colorSpace = THREE.SRGBColorSpace;
  walkerTex.generateMipmaps = false;
  walkerTex.minFilter = THREE.LinearFilter;
  const WALKER_H = 1.5;
  const walkerMat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: walkerTex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // the rig canvas is premultiplied
    fragmentShader: 'uniform sampler2D uMap; varying vec2 vUv; void main(){ vec4 c = texture2D(uMap, vUv); if (c.a < 0.45) discard; gl_FragColor = vec4(c.rgb / c.a, c.a);\n#include <colorspace_fragment>\n}',
    transparent: true,
    depthWrite: false,
  });
  const walkerCard = card(walkerTex, walker.width / walker.height, WALKER_H / 0.95, walkerMat);
  walkerCard.renderOrder = 50;
  scene.add(walkerCard);

  let W = 1;
  let H = 1;
  const resize = (w: number, h: number) => {
    W = w;
    H = h;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    // a phone held upright sees a little wider (the street, not just the walker's back)
    cam.fov = w / h < 0.8 ? 58 : 46;
    cam.updateProjectionMatrix();
  };

  const tmp = new THREE.Vector3();
  let awakeStall: Stall | null = null;
  let lastT = 0;
  let lastNow = performance.now();
  let lastAdapt = lastNow;
  let ft = 16;
  const draw = (t: number, z: number, lane: number, look: number, bob: number) => {
    const cz = -z;
    // the camera walks a little behind and above the walker, its eye bobbing with the steps
    const camX = lane * 0.8;
    cam.position.set(camX, EYE + 0.035 * Math.abs(Math.sin(bob * Math.PI)), cz + CAM_BACK);
    cam.rotation.set(-0.075, look * 0.12 - camX * 0.03, 0, 'YXZ');
    cam.updateMatrixWorld();
    // the sky panorama: always 120 ahead, wide enough for the widest screen, its horizon on the eye line
    const D = 120;
    const vh = 2 * D * Math.tan(((cam.fov / 2) * Math.PI) / 180);
    const sh = vh * 1.55;
    sky.scale.set(sh * 1.5, sh, 1);
    // the painting's horizon (62% down) on the eye line, where the street's far end meets the sky
    sky.position.set(camX * 0.6, cam.position.y + sh * (0.62 - 0.5) - D * Math.tan(0.02), cz + CAM_BACK - D);
    floor.position.set(0, 0, cz - FLOOR_L / 2 + 8);
    floorTex.offset.y = (z / TILE) % 1;

    // recycle what fell behind
    for (const s of stalls) {
      if (s.st.z > cz + 4) {
        placeStall(s, s.st.z - STEP * STALLS, nextNth++);
      }
    }
    for (const b of bits) {
      while (b.z > cz + 6) b.z -= b.every;
      b.m.position.set(b.x, b.m.position.y, b.z);
    }
    for (const it of insts) {
      it.items.forEach((x, k) => {
        while (x.z > cz + 6) x.z -= it.every;
        instM.compose(instP.set(x.x, 0, x.z), instQ.setFromEuler(instE.set(0, x.ry, 0)), instS);
        it.mesh.setMatrixAt(k, instM);
      });
      it.mesh.instanceMatrix.needsUpdate = true;
    }
    for (const c of clouds) {
      while (c.z > cz + 8) c.z -= CLOUD_SPAN;
      c.m.position.set(c.x + Math.sin(t * c.drift + c.s) * 0.8, c.y, c.z);
      // face the camera (a card)
      c.m.lookAt(cam.position.x, c.y + c.s / 2, cam.position.z);
    }
    for (const b of balloons) {
      while (b.z > cz + 6) b.z -= BALLOON_SPAN;
      b.g.position.set(b.x + Math.sin(t * 0.15 + b.ph) * 0.6, b.y + Math.sin(t * 0.5 + b.ph) * 0.25, b.z);
      b.g.rotation.set(0.04 * Math.sin(t * 0.4 + b.ph), t * 0.12 + b.ph, 0.04 * Math.sin(t * 0.33 + b.ph));
    }

    const stepDt = Math.max(0, Math.min(0.1, t - lastT));
    lastT = t;
    for (const p of passers) {
      p.z -= p.v * stepDt;
      while (p.z > cz + 6) p.z -= PASS_SPAN;
      while (p.z < cz - PASS_SPAN + 6) p.z += PASS_SPAN;
      p.m.position.set(p.x, 0.05 * Math.abs(Math.sin(t * 5 + p.ph)), p.z);
      p.m.lookAt(cam.position.x, 0, cam.position.z);
      p.m.rotation.z = 0.04 * Math.sin(t * 5 + p.ph);
    }

    // which stall is awake: the nearest one ahead within reach, the walker's side preferred
    let best: Stall | null = null;
    let bestScore = Infinity;
    for (const s of stalls) {
      const d = cz - s.st.z;
      // a stall wakes while it is well in view ahead (the camera walks 5 behind the walker): from ~16 to ~3.5 ahead
      if (d < 3.5 || d > 16) continue;
      const score = d - (Math.sign(lane) === s.st.side ? 2.5 * Math.min(1, Math.abs(lane)) : 0);
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    awakeStall = best;
    for (const s of stalls) {
      const target = s === best ? 1 : 0;
      s.st.wake += (target - s.st.wake) * 0.08;
      const k = s.st.wake;
      const grow = 1 + 0.1 * k;
      const L = lay.stalls[s.kind];
      const bw = L.board[2] * STALL_H * L.aspect;
      const bh = L.board[3] * STALL_H;
      s.board.scale.set(bw * 0.92 * grow, bh * 0.9 * grow, 1);
      const im = s.ink.material as import('three').MeshBasicMaterial;
      im.opacity = Math.min(1, k * 1.4);
      // the frame is brushed on: it grows from 70% as it appears, and breathes a little
      const fk = 0.7 + 0.3 * Math.min(1, k * 1.25) + 0.012 * Math.sin(t * 2.2 + s.st.i);
      s.ink.scale.set(bw * 1.32 * fk, bh * 1.32 * fk, 1);
      // the keeper: idle bob, and a happy wave (a swing) while their stall is awake
      s.keeper.position.y = 0.04 * Math.abs(Math.sin(t * 2.1 + s.st.i));
      s.keeper.rotation.z = (0.03 + 0.16 * k) * Math.sin(t * (3 + 4 * k) + s.st.i);
    }

    // the walker: ahead of the camera, in their lane, feet on the street
    walkerCard.position.set(lane, 0, cz);
    walkerCard.lookAt(cam.position.x, 0, cam.position.z);
    walkerTex.needsUpdate = true;

    renderer.render(scene, cam);

    const now = performance.now();
    const dt = now - lastNow;
    lastNow = now;
    if (dt > 0 && dt < 500) ft += (dt - ft) * 0.05;
    if (opts.adapt && now - lastAdapt > 1500) {
      const next = ft > 24 ? Math.max(prMin, pr - 0.25) : ft < 14 ? Math.min(prMax, pr + 0.25) : pr;
      if (next !== pr) {
        pr = next;
        resize(W, H);
      }
      lastAdapt = now;
    }
  };

  const boardOnScreen = (s: Stall) => {
    s.g.updateMatrixWorld();
    const c = tmp.copy(s.boardC).applyMatrix4(s.g.matrixWorld).project(cam);
    const edge = new THREE.Vector3(s.boardC.x + s.boardW / 2, s.boardC.y, 0).applyMatrix4(s.g.matrixWorld).project(cam);
    const x = ((c.x + 1) / 2) * W;
    const y = ((1 - c.y) / 2) * H;
    const w = Math.abs(((edge.x + 1) / 2) * W - x) * 2;
    return { x, y, w, inFront: c.z < 1 };
  };

  return {
    resize,
    draw,
    awake: () => {
      if (!awakeStall || awakeStall.st.wake < 0.35) return null;
      const p = boardOnScreen(awakeStall);
      return p.inFront ? { stall: awakeStall.st, x: p.x, y: p.y, w: p.w } : null;
    },
    pick: (x, y) => {
      let hit: StallState | null = null;
      for (const s of stalls) {
        const d = cam.position.z - s.st.z;
        if (d < 0.5 || d > 14) continue;
        const p = boardOnScreen(s);
        if (!p.inFront) continue;
        const r = Math.max(36, p.w * 0.75);
        if (Math.abs(x - p.x) < r && Math.abs(y - p.y) < r) hit = s.st;
      }
      return hit;
    },
    info: () => `${STALLS} stalls · ${balloons.length} balloons · ${clouds.length} clouds · ${opts.quality} · ${W}×${H} · px ${pr.toFixed(2)} · ${renderer.info.render.calls} calls · ${Math.round(renderer.info.render.triangles / 1000)}k tris`,
    dispose: () => renderer.dispose(),
  };
}

/** an ink frame: a few rough brush strokes around a rectangle (painted once, used by every stall) */
function makeInkFrame(THREE: T) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const inset = 52;
  const edges: [number, number, number, number][] = [
    [inset, inset, 512 - inset, inset],
    [512 - inset, inset, 512 - inset, 512 - inset],
    [512 - inset, 512 - inset, inset, 512 - inset],
    [inset, 512 - inset, inset, inset],
  ];
  // deep plum ink and a little gold leaf, laid as several dry passes
  const inks = ['rgba(74,40,72,0.9)', 'rgba(98,52,90,0.75)', 'rgba(214,168,92,0.85)'];
  for (let pass = 0; pass < 3; pass++) {
    for (const [x0, y0, x1, y1] of edges) {
      const n = 22;
      for (let k = 0; k < n; k++) {
        const a = k / n;
        const b = (k + 1.6) / n;
        const j = () => (r() - 0.5) * 10;
        g.strokeStyle = inks[pass === 2 ? 2 : k % 2];
        g.lineCap = 'round';
        g.lineWidth = pass === 2 ? 3 + r() * 3 : 9 + r() * 12 - pass * 3;
        g.globalAlpha = 0.55 + r() * 0.45;
        g.beginPath();
        g.moveTo(x0 + (x1 - x0) * a + j(), y0 + (y1 - y0) * a + j());
        g.lineTo(x0 + (x1 - x0) * Math.min(1, b) + j(), y0 + (y1 - y0) * Math.min(1, b) + j());
        g.stroke();
      }
    }
  }
  // a few ink flecks thrown off the corners
  g.globalAlpha = 0.85;
  for (let k = 0; k < 26; k++) {
    const cx = r() < 0.5 ? inset + (r() - 0.5) * 60 : 512 - inset + (r() - 0.5) * 60;
    const cy = r() < 0.5 ? inset + (r() - 0.5) * 60 : 512 - inset + (r() - 0.5) * 60;
    g.fillStyle = inks[k % 3];
    g.beginPath();
    g.arc(cx, cy, 2 + r() * 5, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
