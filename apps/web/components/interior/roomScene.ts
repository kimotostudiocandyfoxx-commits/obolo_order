import { fillInkCentred } from '@/lib/frame/eightMark';
import { STANDARD_DPR } from '@/lib/screen/screenClass';
import { setHandle } from '@/lib/debugHandle';
import * as THREE from 'three';
import { MAX_FLOORS } from '@/lib/interior/model';
import { FLOOR_H, RING_R, frontIndex, layoutFor, slotPose, snapRot, turnTarget, visibleIndices, type Layout } from '@/lib/interior/ring';
import { C, PROP, canvas, tex, propUv } from './paint';
import { titleFamily, titleWeight, loadTitleFont } from '@/components/frame/fonts';
import { kitHole, kitFit, kitHoleBg, frameFS, frameGeo, frameVS, frameWingTex, loadFrameArt } from './frameLook';
import { roomFrameForm } from '@/lib/work/sale';
import { salePeek, saleSeed } from '@/components/frame/SaleLayer';
import { planetTheme, riderForm } from '@/lib/planet/current';
import { roomPainters } from './roomTheme';
import { RICH, daisTex, inkRim, railTex } from './paintBrush';
import { createSkylight } from './skylight';
import { cineMs, exitFx } from '@/components/transition/exitFx';

/** ease-out with an overshoot of about (k - 1) / 6 (a sash swinging on its hinge) */
const backOut = (x: number, k = 1.4) => 1 + (k + 1) * Math.pow(x - 1, 3) + k * Math.pow(x - 1, 2);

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
export type FrameItem = { id: string; image: string; /** FOR SALE (8 yen): the cell carries a small coin with 8 */ price?: number | null; /** a visitor looking at someone's for-sale work: the cell is the wrapped teaser, not the whole picture */ wrap?: boolean };
export type Rect = { x: number; y: number; w: number; h: number };
export type RoomStats = { calls: number; tris: number; fps: number; dpr: number; atlases: number };
export type RoomApi = {
  setWorks: (floors: { name: string; items: FrameItem[] }[], opts?: { hide?: string[]; stage?: number }) => void;
  turnBy: (dSlots: number) => void;
  releaseTurn: (vel: number) => void;
  turnTo: (slot: number, instant?: boolean) => void;
  jumpFloor: (f: number) => void;
  setShape: (s: 'round' | 'square') => void;
  /** the 3D floor plates off (while a card is open) */
  setSignsHidden: (h: boolean) => void;
  setWiggle: (on: boolean) => void;
  hideWork: (id: string, hide: boolean) => void;
  /** the current floor's visible work indices */
  visible: () => number[];
  turnBy1: (dir: number) => void;
  /** edit drag: open a gap on the current floor's ring at `gap` (null = none); `without` = the lifted work (hidden, the rest close up) */
  previewGap: (gap: number | null, without: string | null) => void;
  /** where a ring place is on screen (the drop target), for a place index on the current floor */
  placeRect: (place: number) => Rect | null;
  liftBy: (dFloors: number) => void;
  goFloor: (f: number) => void;
  setPull: (px: number) => void;
  floor: () => number;
  /** the work at the front of the current floor once the ring rests (null while it turns or on an empty floor) */
  front: () => { floor: number; slot: number } | null;
  slotRect: (floor: number, slot: number) => Rect | null;
  pick: (x: number, y: number) => { floor: number; slot: number } | null;
  flyIn: (ids: string[]) => Promise<void>;
  /** oshi rooms: the exit through the top floor's skylight (the camera glides up to it, the sashes swing open, it flies into the daylight);
   *  `done` once it is through (~1.4 s). Returns skip(): ends it at once (calls done). Reduced motion: done right away. */
  exitWindow?: (done: () => void, reduce?: boolean) => () => void;
  recallFx: (id: string) => Promise<void>;
  stats: () => RoomStats;
  dispose: () => void;
};

const ROOM_R = 10.5;
const FRAME_Y = 1.32;
const CAM = { y: 2.1, z: 8.3, lookY: 1.9, fov: 44 };
const WINDOW = { a: -0.42, y: 2.3, r: 1.25 };
const DOOR = { a: 0.5, w: 2.4, h: 2.4 };
/** the oshi room's skylight in the dome above the top floor: height over the wall top, z, a slight backward tilt (its disc stays in front of the dome) */
const SKY = { y: 1.5, z: -4.6, tilt: 0.12 };
/** the player on Bati, small and low-left indoors (audit: it covered a quarter of an iPad screen) */
const HERO = { x: -0.5, y: -0.06, z: 4.9, h: 0.52 };
const ATLAS = { cols: 4, rows: 4, cell: 256 };
const CAP = 16;
const HAZE = new THREE.Color(C.haze);
const QS = (k: string) => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null);

/** fake painted shading baked into vertex colours (the room has no lights): lit from the front-left-top */
function shade(g: THREE.BufferGeometry, col: string, lo = 0.62, hi = 1.08, light = new THREE.Vector3(-0.5, 0.75, 0.8).normalize(), topCol?: string) {
  g.computeVertexNormals();
  const n = g.attributes.normal as THREE.BufferAttribute;
  // a lathe's first and last columns are the same place: share their normals, or the shading shows a vertical seam down the front of
  // the dais (audit r2, 12/19)
  if (g instanceof THREE.LatheGeometry) {
    const P = g.parameters.points.length, S = g.parameters.segments, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let j = 0; j < P; j++) {
      const i0 = j, i1 = S * P + j;
      a.fromBufferAttribute(n, i0).add(b.fromBufferAttribute(n, i1)).normalize();
      n.setXYZ(i0, a.x, a.y, a.z);
      n.setXYZ(i1, a.x, a.y, a.z);
    }
  }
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
const IMG_CACHE_MAX = 80;
export function loadImg(src: string) {
  let p = imgCache.get(src);
  if (!p) {
    p = new Promise((res) => {
      const im = new Image();
      im.decoding = 'async';
      // a picture from another origin (the core's media bucket) must be asked for with CORS, or it taints the atlas canvas and the frame stays blank;
      // same-origin pictures (every mock one) are requested exactly as before
      if (/^(https?:)?\/\//.test(src) && new URL(src, location.href).origin !== location.origin) im.crossOrigin = 'anonymous';
      im.onload = () => res(im);
      // a failure is not cached (a transient network error must not leave the frame blank for the whole session)
      im.onerror = () => (imgCache.delete(src), res(null));
      im.src = src;
    });
    imgCache.set(src, p);
    // bounded: the oldest entries (insertion order) go first
    while (imgCache.size > IMG_CACHE_MAX) imgCache.delete(imgCache.keys().next().value as string);
  }
  return p;
}

export function createRoomScene(host: HTMLDivElement, init: { member: string; onFront?: (f: { floor: number; slot: number } | null) => void; onFloor?: (f: number) => void; /** another tree's room (oshi trees): walls, floor and dome take this colour (tintK = how much, default 0.32) */ tint?: string; tintK?: number; /** the floor plates show "n  name" (My Tree) or the name only */ numberSigns?: boolean; /** a round skylight in the dome above the top floor (the oshi room's top exit) */ skylight?: boolean; /** the rings mode: every ring shows its nameplate, blank ones too (no number) */ blankPlates?: boolean }): RoomApi {
  // the planet's painters (Jupiter: wood; Mercury: the spiral shell)
  const PAINT = roomPainters();
  /** the haze the far frames fade into (tinted in an oshi tree's room) */
  const HAZE_T = HAZE.clone();
  const qdpr = Number(QS('dpr'));
  const dpr = qdpr > 0 ? qdpr : Math.min(window.devicePixelRatio || 1, STANDARD_DPR);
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
  // the room's debug handle (scripts/planet-check.mjs reads its draws / triangles; lite in production, removed on teardown)
  const dropHandle = setHandle('__room', { renderer, scene, cam }, { renderer: { info: { render: { get frame() { return renderer.info.render.frame; }, get calls() { return renderer.info.render.calls; }, get triangles() { return renderer.info.render.triangles; } } } } });
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
  let gone = false;

  // ---- the room shell -------------------------------------------------------------------------------------------------------
  const wallT = keep(PAINT.wall());
  const wallMat = keep(new THREE.MeshBasicMaterial({ map: wallT, side: THREE.BackSide }));
  const wall = new THREE.Mesh(new THREE.BufferGeometry(), wallMat);
  scene.add(wall);
  const floorMesh = new THREE.Mesh(keep(new THREE.CircleGeometry(ROOM_R, 64).rotateX(-Math.PI / 2)), keep(new THREE.MeshBasicMaterial({ map: keep(PAINT.floor()) })));
  scene.add(floorMesh);
  // a low painted dome over the top floor (rafters converge at the crown)
  const domeGeo = (() => {
    const prof = [0, 0.18, 0.4, 0.62, 0.8, 0.92, 1].map((t) => new THREE.Vector2(ROOM_R * Math.cos((t * Math.PI) / 2), 3.4 * Math.sin((t * Math.PI) / 2)));
    const g = new THREE.LatheGeometry(prof, 48);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 8, uv.getY(i));
    return g;
  })();
  const ceilT = keep(PAINT.ceil());
  const ceil = new THREE.Mesh(keep(domeGeo), keep(new THREE.MeshBasicMaterial({ map: ceilT, side: THREE.BackSide })));
  scene.add(ceil);
  const barkT = keep(PAINT.column());
  const column = new THREE.Mesh(new THREE.BufferGeometry(), keep(inkRim(new THREE.MeshBasicMaterial({ map: barkT, vertexColors: true }), 0.6)));
  // an oshi tree's room: the honey wood takes the tree's colour (a soft wash, the painting stays warm), the haze follows
  if (init.tint) {
    const t = new THREE.Color('#ffffff').lerp(new THREE.Color(init.tint), init.tintK ?? 0.32);
    for (const m of [wallMat, floorMesh.material as THREE.MeshBasicMaterial, ceil.material as THREE.MeshBasicMaterial]) m.color.copy(t);
    (scene.fog as THREE.Fog).color.lerp(new THREE.Color(init.tint), (init.tintK ?? 0.32) * 0.8);
    HAZE_T.lerp(new THREE.Color(init.tint), (init.tintK ?? 0.32) * 0.8);
    scene.background = new THREE.Color('#5d3b1f').lerp(new THREE.Color(init.tint), 0.3);
  }
  scene.add(column);
  // per floor: a round mossy dais under the ring, a thin gold-wood rail, the paper lantern on the column (+ its wooden caps)
  // (the richer look: the dais and the rail carry painted textures, paintBrush.ts; the vertex colours keep only the soft shading).
  // A planet with its own dais colours (roomTheme: Mercury's coral and sand) keeps the painted vertex colours instead of the mossy tile
  const daisProf = [new THREE.Vector2(0, -0.2), new THREE.Vector2(1.25, -0.2), new THREE.Vector2(1.42, -0.06), new THREE.Vector2(1.45, 0.06), new THREE.Vector2(1.32, 0.16), new THREE.Vector2(0, 0.16)];
  const daisT = RICH && !PAINT.dais ? keep(daisTex()) : null;
  const daisGeo = keep(daisT ? shade(new THREE.LatheGeometry(daisProf, 40), '#ffffff', 0.72, 1.08) : shade(new THREE.LatheGeometry(daisProf, 40), PAINT.dais?.[0] ?? '#a8693a', 0.6, 1.1, undefined, PAINT.dais?.[1] ?? '#86c25a'));
  if (daisT) daisT.repeat.set(6, 1);
  const dais = new THREE.InstancedMesh(daisGeo, keep(inkRim(new THREE.MeshBasicMaterial({ vertexColors: true, map: daisT }), 0.7, 0.7)), MAX_FLOORS);
  scene.add(dais);
  const railT = RICH ? keep(railTex()) : null;
  if (railT) railT.repeat.set(18, 1);
  const rail = new THREE.InstancedMesh(keep(shade(new THREE.TorusGeometry(RING_R, 0.04, 5, 56).rotateX(Math.PI / 2), RICH ? '#ffffff' : C.gold, 0.7, 1.15)), keep(new THREE.MeshBasicMaterial({ vertexColors: true, map: railT })), MAX_FLOORS);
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
  const lanternT = keep(PAINT.lantern());
  lanternT.repeat.set(1, 1);
  const lanterns = new THREE.InstancedMesh(lanternGeo, keep(inkRim(new THREE.MeshBasicMaterial({ map: lanternT, vertexColors: true }), 0.66, 0.75)), MAX_FLOORS);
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
  const caps = new THREE.InstancedMesh(capGeo, keep(inkRim(new THREE.MeshBasicMaterial({ vertexColors: true }), 0.6)), MAX_FLOORS);
  scene.add(caps);

  // props: the round window (meadow view), the round door, a plant, a mushroom stool, blossoms round the daises (one atlas, one draw)
  const propsT = keep(PAINT.props());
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
  const wingT = keep(frameWingTex());
  const uTime = { value: 0 };
  const uShape = { value: 0 };
  const uArt = { value: 0 }, uRingArt = { value: null as THREE.Texture | null }, uWingArt = { value: null as THREE.Texture | null }, uHole = { value: kitHole() }, uFit = { value: kitFit() }, uHoleBg = { value: kitHoleBg() };
  loadFrameArt((r, w) => {
    if (gone) return void (r.dispose(), w.dispose());
    keep(r);
    keep(w);
    uRingArt.value = r;
    uWingArt.value = w;
    uArt.value = 1;
  });
  /** the figure-8's lower ring: a cream coin with the numeral 8 (one small canvas, repainted once the title face has loaded) */
  const eightCv = canvas(128, 128);
  const paintEight = () => {
    const [, g] = eightCv;
    const pg = g.createRadialGradient(45, 36, 6, 64, 64, 90);
    pg.addColorStop(0, '#fffaf0'); pg.addColorStop(0.62, '#f7ecd2'); pg.addColorStop(1, '#ecdcb8');
    g.fillStyle = pg;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#4a3220';
    g.font = `900 84px ${titleFamily(planetTheme())}, 'Kaisei Decol', serif`;
    fillInkCentred(g, '8', 64, 64);
  };
  paintEight();
  const uEight = { value: keep(tex(eightCv[0], { mips: true })) };
  void loadTitleFont(planetTheme(), '8').then(() => { if (!gone) (paintEight(), (uEight.value.needsUpdate = true)); });
  const uWiggle = { value: 0 };
  let wiggleT = 0;
  type Inst = { id: string; slot: number; cur: number; vis: number; visT: number; fly: [number, number, number, number]; phase: number };
  type Floor = {
    mesh: THREE.InstancedMesh; mat: THREE.ShaderMaterial; attrs: Record<'aSlot' | 'aCell' | 'aVis' | 'aPhase' | 'aSale', THREE.InstancedBufferAttribute> & { aFly: THREE.InstancedBufferAttribute };
    items: Inst[]; L: Layout; name: string; rot: number; rotT: number;
    atlas: THREE.CanvasTexture | null; ctx: CanvasRenderingContext2D | null; cellOwner: string[]; painting: Set<string>; dirty: boolean;
    sign: THREE.Mesh; signName: string | null; painted: number;
  };
  const floors: Floor[] = [];
  const signGeo = keep(new THREE.PlaneGeometry(1.25, 0.42));
  for (let f = 0; f < MAX_FLOORS; f++) {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'uv', 'part']) g.setAttribute(k, baseFrame.attributes[k]);
    g.setIndex(baseFrame.index);
    const mk = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage);
    const attrs = { aSlot: mk(1), aCell: mk(1), aVis: mk(1), aPhase: mk(1), aSale: mk(1), aFly: mk(4) };
    for (const [k, a] of Object.entries(attrs)) g.setAttribute(k, a);
    const mat = keep(new THREE.ShaderMaterial({
      vertexShader: frameVS,
      fragmentShader: frameFS,
      uniforms: { uRot: { value: 0 }, uTime, uY: { value: f * FLOOR_H + FRAME_Y }, uR: { value: RING_R }, uS: { value: 8 }, uStep: { value: Math.PI / 4 }, uWin: { value: 99 }, uAtlas: { value: null }, uHasAtlas: { value: 0 }, uDim: { value: 0 }, uShape, uWiggle, uArt, uRingArt, uWingArt, uHole, uFit, uHoleBg, uEight, uWing: { value: wingT }, uHaze: { value: HAZE_T } },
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
    floors.push({ mesh, mat, attrs, items: [], L: layoutFor(0), name: '', rot: 0, rotT: 0, atlas: null, ctx: null, cellOwner: [], painting: new Set(), dirty: false, sign, signName: null, painted: -1 });
  }
  const signLoaded = new Set<string>();
  function paintSign(fl: Floor, f: number) {
    // the exact characters of this name must be in (slices of) the title face before the canvas draws them; repaint once they are
    if (fl.name && !signLoaded.has(fl.name)) {
      signLoaded.add(fl.name);
      void loadTitleFont(planetTheme(), fl.name + '8').then(() => { if (!gone) (fl.signName = null), paintSign(fl, f); });
    }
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
    g.font = `${titleWeight(planetTheme())} 44px ${titleFamily(planetTheme())}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = '#4a2a12';
    g.lineWidth = 7;
    const label = init.numberSigns === false || init.blankPlates ? fl.name : `${f + 1}  ${fl.name}`;
    g.strokeText(label, 192, 70, 330);
    g.fillText(label, 192, 70, 330);
    const m = fl.sign.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = tex(c, { mips: true });
    m.needsUpdate = true;
  }

  // the plates use the frame title face (Kaisei Decol): repaint them once it has loaded
  void loadTitleFont(planetTheme()).then(() => {
    if (gone) return;
    floors.forEach((fl, f) => {
      if (!fl.name) return;
      fl.signName = null;
      paintSign(fl, f);
    });
  });
  let tier = 1;
  let stage = 1;
  let empty = false;
  let camF = 0, camT = 0, pull = 0;
  let dragging = false;
  let hidden = new Set<string>();
  let signsHidden = false;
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
    // (the richer look: the trunk no longer runs flat-cut into the ceiling; it ends a little above the top lantern in a rounded wooden
    // finial, which also keeps the oshi room's skylight clear)
    const yEnd = (tier - 1) * FLOOR_H + FRAME_Y + 1.18 + 0.95;
    const prof = RICH
      ? [new THREE.Vector2(1.05, 0), new THREE.Vector2(0.78, 0.12), new THREE.Vector2(0.58, 0.45), new THREE.Vector2(0.48, 1.0), new THREE.Vector2(0.44, yEnd - 0.2), new THREE.Vector2(0.4, yEnd), new THREE.Vector2(0.3, yEnd + 0.16), new THREE.Vector2(0.15, yEnd + 0.25), new THREE.Vector2(0, yEnd + 0.28)]
      : [new THREE.Vector2(1.05, 0), new THREE.Vector2(0.78, 0.12), new THREE.Vector2(0.58, 0.45), new THREE.Vector2(0.48, 1.0), new THREE.Vector2(0.44, top)];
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
    // the skylight: a round window in the dome's far slope, above the top floor (the way out of an oshi room)
    // (owner 12/19: its top was cut off: the old card stood partly behind the dome. Now the whole disc is in front of the dome surface)
    if (skyl) skyl.mesh.position.set(0, top + SKY.y, SKY.z);
  }

  // ---- thumbnails: per floor one 1024 x 1024 atlas of 16 cells (256 px); cell = index % 16, painted as the window moves ----------
  let atlasCount = 0;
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
      if (im && eight.has(it.id)) {
        // the figure-8's upper ring shows a teaser: the same 2.1x crop about the same point as the DOM kit (SaleLayer Teaser), filling the cell
        const pk = salePeek(saleSeed(srcOf(it.id))), s0 = Math.min(im.width, im.height), z = 2.1;
        const sx = (im.width - s0) / 2 + s0 * (pk.ox - pk.ox / z), sy = (im.height - s0) / 2 + s0 * (pk.oy - pk.oy / z);
        g.drawImage(im, sx, sy, s0 / z, s0 / z, x, y, ATLAS.cell, ATLAS.cell);
      } else if (im && wrapped.has(it.id)) {
        // a visitor sees a for-sale work wrapped: cream paper, one small round teaser window and a coin with 8 (the whole picture is not in the atlas at all)
        const C = ATLAS.cell, pg = g.createRadialGradient(x + C * 0.36, y + C * 0.3, 8, x + C / 2, y + C / 2, C * 0.7);
        pg.addColorStop(0, '#fffaf0'); pg.addColorStop(0.65, '#f7ecd2'); pg.addColorStop(1, '#ecdcb8');
        g.fillStyle = pg;
        g.fillRect(x, y, C, C);
        const rT = C * 0.21, cT = [x + C / 2, y + C * 0.36];
        g.save();
        g.beginPath();
        g.arc(cT[0], cT[1], rT, 0, Math.PI * 2);
        g.clip();
        const sc = Math.max((rT * 2) / im.width, (rT * 2) / im.height) * 2.1;
        g.drawImage(im, cT[0] - im.width * sc * 0.45, cT[1] - im.height * sc * 0.4, im.width * sc, im.height * sc);
        g.restore();
        g.strokeStyle = '#c98b42';
        g.lineWidth = C * 0.03;
        g.beginPath();
        g.arc(cT[0], cT[1], rT, 0, Math.PI * 2);
        g.stroke();
        const rC = C * 0.15, cC = [x + C / 2, y + C * 0.74];
        g.fillStyle = '#fff6de';
        g.beginPath();
        g.arc(cC[0], cC[1], rC, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.fillStyle = '#4a3220';
        g.font = `900 ${rC * 1.35}px 'Kaisei Decol','Zen Maru Gothic',sans-serif`;
        fillInkCentred(g, '8', cC[0], cC[1]);
      } else if (im) {
        // works are square: the whole picture fills the cell (other shapes are fitted inside, on the cream)
        const k = Math.min(ATLAS.cell / im.width, ATLAS.cell / im.height);
        const dw = im.width * k, dh = im.height * k;
        g.drawImage(im, x + (ATLAS.cell - dw) / 2, y + (ATLAS.cell - dh) / 2, dw, dh);
      }
      // the owner's work on sale carries a small coin with 8 (shape + numeral), lower right
      if (forSale.has(it.id) && !wrapped.has(it.id) && !eight.has(it.id)) {
        const r = ATLAS.cell * 0.15, cx = x + ATLAS.cell - r * 1.35, cy = y + ATLAS.cell - r * 1.35;
        g.fillStyle = '#fff6de';
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#c98b42';
        g.lineWidth = r * 0.22;
        g.stroke();
        g.fillStyle = '#4a3220';
        g.font = `900 ${r * 1.35}px 'Kaisei Decol','Zen Maru Gothic',sans-serif`;
        fillInkCentred(g, '8', cx, cy);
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
  const forSale = new Set<string>();
  const wrapped = new Set<string>();
  /** for-sale works drawn as the figure-8 (frame kit variant b): the instance attribute aSale */
  const eight = new Set<string>();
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
        if (it.price != null && it.price > 0) forSale.add(it.id);
        else forSale.delete(it.id);
        // the frame form, from the one source the cards use too: 'b' = the figure-8 (owner and visitors), 'a' / 'c' = the wrapped round frame
        const form = roomFrameForm(it.price, typeof window === 'undefined' ? '' : window.location.search);
        if (form === 'b') eight.add(it.id);
        else eight.delete(it.id);
        if (it.wrap && form !== 'plain' && form !== 'b') wrapped.add(it.id);
        else wrapped.delete(it.id);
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
      if (f < used && (fl.name || init.blankPlates)) paintSign(fl, f);
      fl.sign.visible = f < used && (!!fl.name || !!init.blankPlates);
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

  // ---- the skylight (the top floor's way out) ------------------------------------------------------------------------------------
  const EXIT_NEW = exitFx() === 'new';
  const skyl = init.skylight ? createSkylight(keep, PAINT.skylight, EXIT_NEW) : null;
  if (skyl) (skyl.mesh.rotation.x = SKY.tilt), scene.add(skyl.mesh);
  /** the exit cinematic through the skylight (oshi rooms) */
  let cineHero = false;
  let cineT = 0;
  const cineV = { n: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), d: new THREE.Vector3() };
  let cine: { t0: number; dur: number; from: THREE.Vector3; look0: THREE.Vector3; done: () => void; fired?: boolean } | null = null;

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
      const a = createPlanetMini(document.createElement('canvas'), { member: init.member, planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true });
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
    uWiggle.value += (wiggleT - uWiggle.value) * Math.min(1, dt * 8);
    // camera: page snap between floors (eases), the exit pull dips it a little
    if (!dragging) camF += (camT - camF) * (1 - Math.exp(-dt * 7));
    const fy = camF * FLOOR_H;
    const pk = Math.min(1, pull / 160);
    // oshi rooms: on the top floor the view tilts up a little so the whole skylight shows above the ring (and the word token)
    const up = skyl ? THREE.MathUtils.smoothstep(camF, tier - 1.6, tier - 1) : 0;
    cam.position.set(0, fy + CAM.y - pk * 0.8 + up * 0.25, CAM.z + pk * 1.2);
    cam.lookAt(0, fy + CAM.lookY - pk * 0.6 + up * 1.05, 0);
    if (cine && skyl && EXIT_NEW) {
      // the exit (?exitfx=new, owner 12/19 "no pop"; 12/20 no latch, open early): glide up to the window; ~0.3 s in, while the camera is
      // still on its way, the sashes start to swing in on their hinges (a soft start, ease-out with a small overshoot); flat light shafts fall in and leaves / petals drift in; then a
      // gentle push on through the opening, the painted sky filling the view (the DOM daylight wash takes the last fifth)
      const t = Math.min(1, (now - cine.t0) / cine.dur);
      cineT = t;
      const sm = THREE.MathUtils.smoothstep;
      const w = skyl.mesh.position;
      const nrm = cineV.n.set(0, Math.sin(SKY.tilt), Math.cos(SKY.tilt));
      const near = cineV.a.copy(w).addScaledVector(nrm, 2.7).add(cineV.b.set(0, -0.15, 0));
      const g = sm(t, 0, 0.42);
      const ge = g * g * (3 - 2 * g);
      // the push: slow in, a soft drift through (never a dash)
      const pp = sm(t, 0.52, 1);
      const end = cineV.b.copy(w).addScaledVector(nrm, 0.16);
      cam.position.copy(cine.from).lerp(near, ge).lerp(end, pp * pp * (3 - 2 * pp));
      // a small lift on the way up (an arc, not a straight slide)
      cam.position.y += Math.sin(ge * Math.PI) * 0.35;
      const lk = cineV.c.copy(cine.look0).lerp(w, Math.min(1, ge * 1.15)).lerp(cineV.d.copy(w).addScaledVector(nrm, -4), pp);
      cam.lookAt(lk);
      // the sashes: a soft start (no pop) about 0.3 s in, then ease-out with a slight overshoot as the camera arrives
      skyl.uOpen.value = backOut(sm(t, 0.16, 0.58), 1.25);
      if (skyl.fx) {
        skyl.fx.uShaft.value = sm(t, 0.28, 0.55);
        skyl.fx.uLeaf.value = Math.max(0, (t - 0.32) / 0.6);
      }
      cineHero = true;
      if (t >= 1 && !cine.fired) {
        cine.fired = true;
        cine.done();
      }
    } else if (cine && skyl) {
      // the exit: glide up to the skylight (eased), the sashes swing open outward, then on through the opening into the daylight
      const t = Math.min(1, (now - cine.t0) / cine.dur);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const w = skyl.mesh.position;
      const nrm = new THREE.Vector3(0, Math.sin(SKY.tilt), Math.cos(SKY.tilt));
      // it ends just in front of the opening, the painted daylight filling the view (the DOM daylight wash covers the last third)
      const end = w.clone().addScaledVector(nrm, 0.42);
      const mid = w.clone().addScaledVector(nrm, 3.4).add(new THREE.Vector3(0, 0.35, 0));
      const u = 1 - e;
      cam.position.copy(cine.from).multiplyScalar(u * u).addScaledVector(mid, 2 * u * e).addScaledVector(end, e * e);
      cam.lookAt(cine.look0.clone().lerp(w.clone().addScaledVector(nrm, -4), Math.min(1, e * 1.4)));
      skyl.uOpen.value = THREE.MathUtils.smoothstep(t, 0.12, 0.6);
      cineHero = true;
      // through: the camera holds there (behind the daylight) until the room closes under the wipe
      if (t >= 1 && !cine.fired) {
        cine.fired = true;
        cine.done();
      }
    }
    // the hero rides with the camera (flies up and down between floors), bobbing
    heroFrame(fy);
    if (cineHero) {
      // the player rides just ahead of the camera through the window
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), upv = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), rt = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
      const p = cam.position.clone().addScaledVector(fw, 2.6).addScaledVector(upv, -0.55).addScaledVector(rt, -0.25);
      if (EXIT_NEW && skyl) {
        // new: the player waits low on the left while the sashes swing (they stay in view), then flies on ahead
        // through the opening, out of sight beyond it, the camera following
        p.copy(cam.position).addScaledVector(fw, 2.4).addScaledVector(upv, -0.95).addScaledVector(rt, -0.5);
        const go = THREE.MathUtils.smoothstep(cineT, 0.48, 0.8);
        const w = skyl.mesh.position;
        p.lerp(cineV.d.copy(w).addScaledVector(cineV.n.set(0, Math.sin(SKY.tilt), Math.cos(SKY.tilt)), -1.4).add(cineV.c.set(0, 0.2, 0)), go * go);
      }
      const d = p.sub(hero.position);
      hero.position.add(d);
      heroCard?.position.add(d);
    }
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
      fl.sign.visible = !signsHidden && (!!fl.name || !!init.blankPlates) && f < tier && Math.abs(f - camF) > 0.45;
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
        A.aSale.setX(n, eight.has(it.id) ? 1 : 0);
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
    const hs = 0.61 * pose.scale;
    const a = project(c.clone().add(new THREE.Vector3(-hs, hs, 0)));
    const b = project(c.clone().add(new THREE.Vector3(hs, -hs, 0)));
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
    exitWindow(done, reduce = false) {
      if (!skyl || reduce) {
        done();
        return () => undefined;
      }
      let fin = false;
      const once = () => { if (!fin) (fin = true), done(); };
      cine = { t0: performance.now(), dur: cineMs(), from: cam.position.clone(), look0: new THREE.Vector3(0, camF * FLOOR_H + CAM.lookY + 1.05, 0), done: once };
      return () => { if (cine) cine.fired = true; once(); };
    },
    recallFx(id) {
      return new Promise<void>((res) => flights.push({ id, t0: performance.now(), dur: 750, from: new THREE.Vector3(), kind: 'out', done: res }));
    },
    setSignsHidden(h) {
      signsHidden = h;
    },
    setShape(shape) {
      uShape.value = shape === 'square' ? 1 : 0;
    },
    setWiggle(on) {
      wiggleT = on ? 1 : 0;
    },
    hideWork(id, hide) {
      const h = findInst(id);
      if (h) h.it.visT = hide ? 0 : 1;
    },
    visible() {
      const f = Math.round(camT);
      const fl = floors[f];
      return fl ? visibleIndices(fl.rot, fl.L).filter((k) => k < fl.items.length) : [];
    },
    previewGap(gap, without) {
      const fl = floors[Math.round(camT)];
      if (!fl) return;
      let j = 0;
      for (const it of fl.items) {
        if (it.id === without) continue;
        it.slot = gap != null && j >= gap ? j + 1 : j;
        j++;
      }
      if (gap == null) fl.items.forEach((it, k) => (it.slot = k));
    },
    placeRect(place) {
      const f = Math.round(camT);
      const fl = floors[f];
      if (!fl) return null;
      const pose = slotPose(place, fl.rot, fl.L);
      const c = new THREE.Vector3(pose.x, f * FLOOR_H + FRAME_Y, pose.z);
      const hs = 0.61 * pose.scale;
      const a = project(c.clone().add(new THREE.Vector3(-hs, hs, 0)));
      const b = project(c.clone().add(new THREE.Vector3(hs, -hs, 0)));
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    },
    turnBy1(dir) {
      const f = Math.round(camT);
      const fl = floors[f];
      if (!fl || !fl.items.length) return;
      fl.rotT = snapRot(fl.rotT + dir, 0, fl.L);
      ensureAtlas(f);
    },
    stats: () => ({ calls: lastCalls, tris: lastTris, fps, dpr, atlases: atlasCount }),
    dispose() {
      gone = true;
      dropHandle();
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
