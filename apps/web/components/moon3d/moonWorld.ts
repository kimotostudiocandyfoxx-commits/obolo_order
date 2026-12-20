import * as THREE from 'three';
import { CAM, CENTRE, DEG, PLAYER_SPEED, WALK_R, BUDGET, TABLE, type SeatPose } from '@/lib/moon3d/params';
import { friendColour, orbitPoint, type Orbit } from '@/lib/moon3d/orbits';
import { domeWanted, ease, initial, reduce, type MoonState, type Phase, type SitEvent } from '@/lib/moon3d/stateMachine';
import type { Target } from '@/lib/moon3d/tapLogic';
import { planPath, seatZoneAt, stepToward, type P2 } from '@/lib/moon3d/walk';
import { DOME } from '@/lib/moon3d/params';
import { createBati, createPlayerAvatar, type Avatar } from './avatar';
import { buildFriendMesh } from './figures';
import { effectiveSource, type FriendSource } from '@/lib/moon3d/friendSource';
import { createJupiterKitFriends, type KitFriends } from './friendRender';
import { createGlassDome, type GlassDome } from './glassDome';
import { PAL, dabTex, earthTex, groundTex, rng, skyTex, toonMat } from './paint';
import { buildSofa, buildSofaGlb, type SofaBuild } from './SofaModel';
import { setObstacles } from '@/lib/moon3d/walk';

/**
 * The 3D Moon plaza scene: ground with a few craters, a painted far Earth, a starry sky, the crescent sofa + table (SofaModel.tsx, replaceable), the player
 * (real avatar, walks or floats), Bati as the companion, friends flying on orbits, and the glass dome + projector (glassDome.ts).
 * Flat toon look, no glow / bloom. All GPU objects are built (and shaders compiled) once at start; transitions allocate nothing.
 */
export type Proj = { id: string; x: number; y: number; vis: boolean; px: number };
export type WorldOpts = {
  canvas: HTMLCanvasElement;
  light: boolean;
  move: 'walk' | 'float';
  forceDome: boolean;
  standIn: boolean;
  /** 'glb' = the real Tripo sofa + ring (preloaded by the page), 'placeholder' = the lathe crescent */
  sofa: 'glb' | 'placeholder';
  /** where the flying friends come from (lib/moon3d/friendSource.ts) */
  friendSource: FriendSource;
  member: string;
  pics: string[];
  dpr: number;
  onPhase: (p: Phase) => void;
  onTap: (t: Target) => void;
  onProject: (list: Proj[]) => void;
};
type FriendObj = { id: string; root: THREE.Group; mesh: THREE.Mesh | null; orbit: Orbit; num: number; k: number; leaving: boolean; lt: number; yaw: number; colour: string };

export function createMoonWorld(o: WorldOpts) {
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(CAM.fov, 1.44, 0.1, 900);
  scene.add(new THREE.AmbientLight('#ffffff', 1.7));
  const sun = new THREE.DirectionalLight('#fff4e0', 2.0);
  sun.position.set(-6, 10, 7);
  scene.add(sun);

  // ---- sky, Earth, ground, ridges, craters ----
  const skyGeo = new THREE.SphereGeometry(400, 24, 12);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex(), side: THREE.BackSide, fog: false, depthWrite: false });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  scene.add(sky);
  // stars: flat four-point dabs, a fixed pixel size (one draw)
  const starN = o.light ? 120 : 260, starPos = new Float32Array(starN * 3), sr = rng(5);
  for (let i = 0; i < starN; i++) { const a = sr() * Math.PI * 2, el = (0.04 + sr() * 0.9) * (Math.PI / 2), R = 380; starPos.set([Math.cos(a) * Math.cos(el) * R, Math.sin(el) * R, Math.sin(a) * Math.cos(el) * R], i * 3); }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starTex = dabTex();
  const starMat = new THREE.PointsMaterial({ map: starTex, color: '#fff6dc', size: 7, sizeAttenuation: false, transparent: true, alphaTest: 0.2, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  scene.add(stars);
  const earthMat = new THREE.MeshBasicMaterial({ map: earthTex(), transparent: true, depthWrite: false, fog: false });
  const earth = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), earthMat);
  earth.position.set(-70, 30, -190);
  earth.lookAt(0, 0, 0);
  scene.add(earth);
  const gTex = groundTex();
  const ground = new THREE.Mesh(new THREE.CircleGeometry(260, 48), new THREE.MeshBasicMaterial({ map: gTex }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const ridgeMats: THREE.Material[] = [];
  const ridgeGeos: THREE.BufferGeometry[] = [];
  const ridge = (rad: number, hMax: number, colour: string, seed: number) => {
    const r = rng(seed), n = 72, pos: number[] = [];
    const hs = Array.from({ length: n + 1 }, (_, i) => (i === n ? 0 : (0.35 + r() * 0.65) * hMax));
    hs[n] = hs[0];
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const p = (a: number, y: number) => [Math.cos(a) * rad, y, Math.sin(a) * rad];
      pos.push(...p(a0, 0), ...p(a1, 0), ...p(a0, hs[i]), ...p(a1, 0), ...p(a1, hs[i + 1]), ...p(a0, hs[i]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.MeshBasicMaterial({ color: colour, side: THREE.DoubleSide, fog: false });
    ridgeGeos.push(g); ridgeMats.push(m);
    scene.add(new THREE.Mesh(g, m));
  };
  ridge(120, 9, '#b9b3c4', 2);
  ridge(86, 5.5, '#c9c3b6', 9);
  // craters: a lighter rim ring and a darker bowl, one merged mesh
  {
    const r = rng(21), cp: number[] = [], cc: number[] = [];
    const rim = new THREE.Color(PAL.craterRim), bowl = new THREE.Color(PAL.craterIn);
    const push = (x: number, z: number, rad: number, i: number) => {
      const seg = 14;
      for (let s = 0; s < seg; s++) {
        const a0 = (s / seg) * Math.PI * 2, a1 = ((s + 1) / seg) * Math.PI * 2;
        const P = (rr: number, a: number, y: number) => [x + Math.cos(a) * rr * rad, y, z + Math.sin(a) * rr * rad * 0.82];
        const tri = (a: number[], b: number[], c: number[], col: THREE.Color) => { cp.push(...a, ...b, ...c); for (let k = 0; k < 3; k++) cc.push(col.r, col.g, col.b); };
        tri(P(0, 0, 0.012 + i * 0.0005), P(0.86, a0, 0.012 + i * 0.0005), P(0.86, a1, 0.012 + i * 0.0005), bowl);
        tri(P(0.86, a0, 0.016), P(1.0, a0, 0.016), P(1.0, a1, 0.016), rim); tri(P(0.86, a0, 0.016), P(1.0, a1, 0.016), P(0.86, a1, 0.016), rim);
      }
    };
    const spots: [number, number, number][] = [[-8.5, 5.5, 1.5], [9.5, 2, 1.9], [-4.5, -11, 2.4], [6.5, -9.5, 1.2], [-13, -3, 2.8], [13.5, 9, 2.2], [2.5, 12.5, 1.3], [-9.5, 12, 1.6], [16, -4, 1.4]];
    spots.forEach(([x, z, rad], i) => push(x + (r() - 0.5) * 0.4, z, rad, i));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    scene.add(m);
    ridgeGeos.push(g); ridgeMats.push(m.material as THREE.Material);
  }

  // ---- sofa + table, Bluena ----
  const sofa: SofaBuild = (o.sofa === 'glb' ? buildSofaGlb() : null) ?? buildSofa();
  setObstacles(sofa.obstacles);
  scene.add(sofa.group);
  const bluTex = new THREE.TextureLoader().load('/ui/bluena/orb-closed.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; });
  const bluena = new THREE.Sprite(new THREE.SpriteMaterial({ map: bluTex, transparent: true, depthWrite: false }));
  bluena.scale.set(0.46, 0.46, 1);
  bluena.position.set(sofa.tableTop.x, sofa.tableTop.y + 0.2, sofa.tableTop.z);
  scene.add(bluena);

  // ---- blob shadows (one instanced draw) ----
  const SH_MAX = 24;
  const shGeo = new THREE.CircleGeometry(0.5, 14);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = new THREE.MeshBasicMaterial({ color: '#4a3f52', transparent: true, opacity: 0.26, depthWrite: false });
  const shadows = new THREE.InstancedMesh(shGeo, shMat, SH_MAX);
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  scene.add(shadows);
  const mat4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v3a = new THREE.Vector3(), v3b = new THREE.Vector3();
  let shN = 0;
  const shadow = (x: number, z: number, sx: number, sz = sx) => { if (shN < SH_MAX) shadows.setMatrixAt(shN++, mat4.compose(v3a.set(x, 0.02, z), q0, v3b.set(sx, 1, sz))); };

  // ---- dome ----
  const seats: SeatPose[] = sofa.seats;
  const dome: GlassDome = createGlassDome({ pics: o.pics, gaze: seats[0].gaze, eye: seats.reduce((a, s) => ({ x: a.x + s.eye.x / seats.length, y: a.y + s.eye.y / seats.length, z: a.z + s.eye.z / seats.length }), { x: 0, y: 0, z: 0 }), tableTop: sofa.tableTop, light: o.light });
  scene.add(dome.group);
  let picsReady: Promise<void> | null = null;
  const loadPics = () => (picsReady ??= dome.load(renderer));

  // ---- player, Bati ----
  const player = new THREE.Group();
  scene.add(player);
  let avatar: Avatar | null = null;
  const bati = new THREE.Group();
  scene.add(bati);
  let batiReal = false;
  const batiInner = new THREE.Group();
  bati.add(batiInner);
  const P = { x: 0.6, z: 5.2, yaw: Math.PI, vx: 0, vz: 0, speed: 0, lean: 0, float: 0 };
  player.position.set(P.x, 0, P.z);
  const B = { x: 1.6, z: 6.2, yaw: Math.PI, face: false };
  let avatarReady = false;
  void createPlayerAvatar(o.member, o.standIn).then((a) => { avatar = a; player.add(a.root); avatarReady = true; recompile(); });
  let batiTick: (dt: number) => void = () => {}, batiDispose: () => void = () => {}, batiError: string | null = null;
  void createBati('jupiter').then((b) => { batiInner.add(b.root); batiReal = b.real; batiError = b.error; batiTick = b.tick; batiDispose = b.dispose; recompile(); });
  // float mode: flat white dabs drifting at the feet
  const fN = 10, fPos = new Float32Array(fN * 3);
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fTex = dabTex();
  const fDabs = new THREE.Points(fGeo, new THREE.PointsMaterial({ map: fTex, size: 0.1, sizeAttenuation: true, transparent: true, depthWrite: false, alphaTest: 0.2 }));
  fDabs.frustumCulled = false;
  fDabs.visible = o.move === 'float' && !o.light;
  scene.add(fDabs);

  // ---- friends ----
  const friends = new Map<string, FriendObj>();
  // the flying friends: the Jupiter simplified friend kit (default) or the first stand-in; 'moonKit' falls back to the Jupiter kit until it exists
  const source = effectiveSource(o.friendSource);
  const kitFriends: KitFriends | null = source === 'jupiterKit' ? createJupiterKitFriends(renderer, 16) : null;
  if (kitFriends) { scene.add(kitFriends.group); kitFriends.group.frustumCulled = false; void kitFriends.ready.then(() => recompile()); }
  /** the kit's figure is small next to the stand-in: scaled so a near friend is about the size of the player */
  const KIT_S = 2.3;
  const kitList: Parameters<KitFriends['update']>[0] = [];
  const kitPool: Parameters<KitFriends['update']>[0] = [];
  let worldT = 0, friendNum = 0;
  const selected = { id: null as string | null };
  const faceCam = new Set<string>();
  function setFriends(orbits: Orbit[], info: { id: string; colour?: string | null }[] = []) {
    const want = new Set(orbits.map((x) => x.userId));
    for (const f of friends.values()) if (!want.has(f.id)) f.leaving = true;
    for (const ob of orbits) {
      const ex = friends.get(ob.userId);
      if (ex) { ex.orbit = ob; ex.leaving = false; continue; }
      const colour = friendColour({ userId: ob.userId, memberColor: info.find((i) => i.id === ob.userId)?.colour ?? null });
      const mesh = kitFriends ? null : buildFriendMesh(ob.userId, colour);
      const root = new THREE.Group();
      if (mesh) { root.add(mesh); scene.add(root); } // with the Jupiter kit the group is only an anchor (position / scale for picking), the kit draws the bodies
      root.scale.setScalar(0.001);
      friends.set(ob.userId, { id: ob.userId, root, mesh, orbit: ob, k: 0, leaving: false, lt: worldT, yaw: 0, colour, num: ++friendNum });
      recompile();
    }
  }

  // ---- state ----
  let ms: MoonState = initial(o.forceDome);
  let phaseT = 0;
  let lieK = o.forceDome ? 1 : 0; // 0 standing .. 1 lying
  let camK = o.forceDome ? 1 : 0;
  let domeP = o.forceDome ? 1 : 0;
  let path: P2[] = [];
  let sitStage: 'walk' | 'lie' | 'idle' = 'idle';
  let zoneArmed = true;
  let picsOk = false;
  const dispatch = (e: SitEvent) => { const n = reduce(ms, e); if (n !== ms) { ms = n; phaseT = 0; o.onPhase(ms.phase); } };

  function sit(slot = 0) {
    if (ms.phase !== 'plaza') return;
    const s = seats[Math.min(slot, seats.length - 1)];
    dispatch({ type: 'sit', slot: s.slot });
    path = planPath({ x: P.x, z: P.z }, s.approach);
    sitStage = 'walk';
    picsOk = false;
    void loadPics().then(() => { picsOk = true; });
  }
  function stand() { dispatch({ type: 'stand' }); sitStage = 'idle'; path = []; zoneArmed = false; }
  function walkTo(x: number, z: number) { if (ms.phase !== 'plaza') return; path = planPath({ x: P.x, z: P.z }, { x, z }); }

  // ---- camera ----
  const focus = new THREE.Vector3(0, 0.7, 2), camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), seatPos = new THREE.Vector3(), seatLook = new THREE.Vector3();
  const plazaPos = new THREE.Vector3(), plazaLook = new THREE.Vector3();
  let dbg: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  function updateCamera(dt: number) {
    const tgt = v3a.set(P.x, 0.7, P.z).lerp(v3b.set(CENTRE.x, 0.7, CENTRE.z + 0.5), 1 - CAM.follow);
    focus.lerp(tgt, 1 - Math.exp(-4 * dt));
    plazaLook.set(focus.x, CAM.plaza.lookY, focus.z);
    plazaPos.set(focus.x, CAM.plaza.y, focus.z + CAM.plaza.z);
    const s = seats[ms.slot] ?? seats[0];
    seatPos.set(s.eye.x, s.eye.y, s.eye.z);
    seatLook.set(s.eye.x + s.gaze.x * 6, s.eye.y + s.gaze.y * 6, s.eye.z + s.gaze.z * 6);
    const k = ease(camK);
    camPos.lerpVectors(plazaPos, seatPos, k);
    camLook.lerpVectors(plazaLook, seatLook, k);
    cam.position.copy(camPos);
    cam.fov = CAM.fov + (CAM.seatFov - CAM.fov) * k;
    cam.updateProjectionMatrix();
    cam.lookAt(camLook);
    if (dbg) { cam.position.copy(dbg.pos); cam.lookAt(dbg.look); }
  }

  // ---- sizing / compile ----
  let W = 1180, H = 820;
  function resize() {
    const p = o.canvas.parentElement;
    W = Math.max(2, p?.clientWidth ?? 1180); H = Math.max(2, p?.clientHeight ?? 820);
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  if (o.canvas.parentElement) ro.observe(o.canvas.parentElement);
  resize();
  /** compile every shader once with the dome visible (never during a transition) */
  function recompile() {
    const was = domeP;
    dome.setProgress(1);
    renderer.compile(scene, cam);
    dome.setProgress(was);
  }
  recompile();
  // the dome's pictures are fetched and uploaded to the GPU at start; light mode (slow device / data saver) waits for the first sit instead
  if (!o.light || o.forceDome) void loadPics();

  // ---- picking (screen space for the figures, a ray for the sofa and the ground) ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pxPerUnit = (dist: number) => H / (2 * dist * Math.tan((cam.fov * DEG) / 2));
  function pick(cx: number, cy: number): Target {
    const rect = o.canvas.getBoundingClientRect();
    const sx = cx - rect.left, sy = cy - rect.top;
    let best: Target = { kind: 'none' }, bd = 1e9;
    const proj = new THREE.Vector3();
    const consider = (t: Target, wp: THREE.Vector3, rad: number) => {
      proj.copy(wp).project(cam);
      if (proj.z > 1) return;
      const px = (proj.x * 0.5 + 0.5) * W, py = (-proj.y * 0.5 + 0.5) * H;
      const d = Math.hypot(px - sx, py - sy), r = Math.max(34, rad * pxPerUnit(cam.position.distanceTo(wp)));
      if (d <= r && d < bd) { bd = d; best = t; }
    };
    if (ms.phase === 'plaza') {
      for (const f of friends.values()) if (!f.leaving && f.k > 0.5) consider({ kind: 'friend', id: f.id }, v3a.copy(f.root.position).setY(f.root.position.y + 0.55 * f.root.scale.x), 0.5 * f.root.scale.x);
      consider({ kind: 'bati' }, v3a.set(bati.position.x, 0.4, bati.position.z), 0.5);
    }
    if (best.kind !== 'none') return best;
    ndc.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    if (ray.intersectObject(sofa.group, true).length) return { kind: 'sofa' };
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v3b);
    if (hit && ms.phase === 'plaza') return { kind: 'ground', x: hit.x, z: hit.z };
    return { kind: 'none' };
  }
  // pointer: a tap picks; a drag on the ground keeps walking toward the finger
  let down: { x: number; y: number; moved: boolean; ground: boolean } | null = null;
  const groundAt = (cx: number, cy: number): P2 | null => {
    const rect = o.canvas.getBoundingClientRect();
    ndc.set(((cx - rect.left) / W) * 2 - 1, -((cy - rect.top) / H) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const h = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v3b);
    return h ? { x: h.x, z: h.z } : null;
  };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY, moved: false, ground: pick(e.clientX, e.clientY).kind === 'ground' }; };
  const onMove = (e: PointerEvent) => {
    if (!down) return;
    if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12) down.moved = true;
    if (down.moved && down.ground && ms.phase === 'plaza') { const g = groundAt(e.clientX, e.clientY); if (g) path = [g]; }
  };
  const onUp = (e: PointerEvent) => {
    const d = down; down = null;
    if (!d || d.moved) return;
    o.onTap(pick(e.clientX, e.clientY));
  };
  o.canvas.addEventListener('pointerdown', onDown);
  o.canvas.addEventListener('pointermove', onMove);
  o.canvas.addEventListener('pointerup', onUp);
  o.canvas.addEventListener('pointercancel', () => { down = null; });
  const keys = new Set<string>();
  const kd = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  // ---- the frame ----
  const proj: Proj[] = [];
  const lieQ = new THREE.Quaternion(), standQ = new THREE.Quaternion(), qm = new THREE.Matrix4(), tmpV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let raf = 0, last = performance.now(), frames = 0, fpsAcc = 0, fps = 60, lastCalls = 0, lastTris = 0, worstMs = 0;
  const projV = new THREE.Vector3();
  const stage = () => (ms.phase === 'plaza' ? 'plaza' : ms.phase);
  function frame(now: number) {
    raf = requestAnimationFrame(frame);
    const rawDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const dt = Math.min(0.05, rawDt);
    worstMs = Math.max(worstMs * 0.995, rawDt * 1000);
    fpsAcc += rawDt; frames++;
    if (fpsAcc >= 1) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
    phaseT += dt;
    worldT += dt;
    shN = 0;

    // keyboard walk (iPad keyboard / desktop)
    if (ms.phase === 'plaza') {
      const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const kz = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); path = [{ x: P.x + (kx / l) * 1.2, z: P.z + (kz / l) * 1.2 }]; }
    }
    // player movement
    let moving = false;
    const tgt = path[0];
    const sp = PLAYER_SPEED * (o.move === 'float' ? 1.15 : 1);
    if (tgt && (ms.phase === 'plaza' || (ms.phase === 'seatedLoading' && sitStage === 'walk'))) {
      const r = stepToward({ x: P.x, z: P.z }, tgt, dt, sp);
      const dx = r.pos.x - P.x, dz = r.pos.z - P.z;
      if (dx * dx + dz * dz > 1e-8) { P.yaw = lerpAngle(P.yaw, Math.atan2(dx, dz), 1 - Math.exp(-14 * dt)); moving = true; P.vx = dx / dt; P.vz = dz / dt; }
      P.x = r.pos.x; P.z = r.pos.z;
      if (r.arrived) path.shift();
    }
    const spd = moving ? Math.hypot(P.vx, P.vz) : 0;
    P.speed += (spd - P.speed) * (1 - Math.exp(-(o.move === 'float' ? 3 : 10) * dt));
    // walk into the seat zone = sit (armed again once you have left the zone)
    if (ms.phase === 'plaza') {
      const z = seatZoneAt({ x: P.x, z: P.z }, seats);
      if (!z) zoneArmed = true;
      else if (zoneArmed && moving) sit(z.slot);
    }
    if (ms.phase === 'seatedLoading' && sitStage === 'walk' && !path.length) { sitStage = 'lie'; }

    // lying amount
    const lieTarget = (ms.phase === 'seatedLoading' && sitStage === 'lie') || ms.phase === 'seated' ? 1 : 0;
    lieK += Math.sign(lieTarget - lieK) * Math.min(Math.abs(lieTarget - lieK), dt / 1.0);
    camK += Math.sign(lieTarget - camK) * Math.min(Math.abs(lieTarget - camK), dt / (CAM.moveMs / 1000));
    if (ms.phase === 'seatedLoading' && sitStage === 'lie' && lieK >= 1 && camK >= 1 && (picsOk || o.forceDome)) dispatch({ type: 'settled' });
    // dome
    const want = domeWanted(ms) ? 1 : 0;
    const rate = dt / ((want ? DOME.riseMs : DOME.lowerMs) / 1000);
    domeP += Math.sign(want - domeP) * Math.min(Math.abs(want - domeP), rate);
    dome.setProgress(ease(domeP));
    dome.tick(worldT);
    if (ms.phase === 'leaving' && domeP <= 0 && lieK <= 0 && camK <= 0) dispatch({ type: 'domeDown' });

    // player pose
    const s = seats[ms.slot] ?? seats[0];
    const gy = o.move === 'float' && avatarReady ? 0.34 + Math.sin(worldT * 1.6) * 0.07 * (1 - Math.min(1, P.speed / 1.5)) + Math.min(1, P.speed / 2) * 0.03 : 0;
    P.lean += ((o.move === 'float' ? Math.min(1, P.speed / 2.5) * 0.24 : 0) - P.lean) * (1 - Math.exp(-6 * dt));
    player.position.set(P.x, gy, P.z);
    player.rotation.set(P.lean, P.yaw, 0, 'YXZ');
    if (lieK > 0.001) {
      const k = ease(lieK);
      // lying basis: up axis = seat slope, front = seat normal
      const x = tmpV.set(s.up.x, s.up.y, s.up.z).cross(v3b.set(s.front.x, s.front.y, s.front.z)).normalize();
      qm.makeBasis(x, v3a.set(s.up.x, s.up.y, s.up.z), v3b.set(s.front.x, s.front.y, s.front.z));
      lieQ.setFromRotationMatrix(qm);
      standQ.setFromEuler(player.rotation);
      player.quaternion.copy(standQ).slerp(lieQ, k);
      player.position.set(P.x + (s.origin.x - P.x) * k, gy * (1 - k) + s.origin.y * k, P.z + (s.origin.z - P.z) * k);
    }
    if (avatar) {
      avatar.setClip(o.move === 'walk' && moving && lieK < 0.05 ? 'walk' : 'idle');
      avatar.tick(dt * (o.move === 'walk' ? Math.max(0.6, Math.min(1.4, P.speed / PLAYER_SPEED + 0.3)) : 0.7));
    }
    shadow(P.x + (lieK > 0.5 ? (s.origin.x - P.x) * lieK : 0), P.z + (lieK > 0.5 ? (s.origin.z - P.z) * lieK : 0), (o.move === 'float' ? 0.8 : 0.6) * (1 - 0.6 * lieK), 0.55 * (1 - 0.6 * lieK));
    // float dabs at the feet
    if (fDabs.visible) {
      for (let i = 0; i < fN; i++) { const ph = (worldT * 0.5 + i / fN) % 1; const a = i * 2.4 + worldT * 0.3; fPos[i * 3] = P.x + Math.cos(a) * 0.3 * (0.4 + ph); fPos[i * 3 + 1] = Math.max(0.03, gy - 0.05 + ph * 0.35); fPos[i * 3 + 2] = P.z + Math.sin(a) * 0.3 * (0.4 + ph); }
      fGeo.attributes.position.needsUpdate = true;
      (fDabs.material as THREE.PointsMaterial).opacity = Math.min(1, 0.4 + P.speed * 0.3) * (1 - lieK);
    }

    // Bati follows (behind-right of the player); while lying it waits beside the table
    {
      const lying = ms.phase !== 'plaza';
      const bx = lying ? 1.5 : P.x + Math.cos(P.yaw) * 1.0 - Math.sin(P.yaw) * -0.9;
      const bz = lying ? 1.6 : P.z - Math.sin(P.yaw) * 1.0 - Math.cos(P.yaw) * -0.9;
      const tx = lying ? bx : P.x + Math.cos(P.yaw) * 1.05 - Math.sin(P.yaw) * 1.0;
      const tz = lying ? bz : P.z - Math.sin(P.yaw) * 1.05 - Math.cos(P.yaw) * 1.0;
      void bx; void bz;
      const k = 1 - Math.exp(-3.2 * dt);
      const px = B.x, pz = B.z;
      B.x += (tx - B.x) * k; B.z += (tz - B.z) * k;
      const mvx = B.x - px, mvz = B.z - pz;
      let wantYaw = B.yaw;
      if (B.face) wantYaw = Math.atan2(cam.position.x - B.x, cam.position.z - B.z);
      else if (mvx * mvx + mvz * mvz > 1e-6) wantYaw = Math.atan2(mvx, mvz);
      else wantYaw = Math.atan2(cam.position.x - B.x, cam.position.z - B.z);
      B.yaw = lerpAngle(B.yaw, wantYaw, 1 - Math.exp(-6 * dt));
      bati.position.set(B.x, 0.12 + Math.sin(worldT * 2.1) * 0.05, B.z);
      bati.rotation.y = B.yaw;
      batiTick(dt);
      shadow(B.x, B.z, 0.55);
    }
    shadow(CENTRE.x, CENTRE.z - 1.5, 3.7, 3.1);

    // friends on their orbits
    proj.length = 0;
    kitList.length = 0;
    for (const f of friends.values()) {
      const sel = selected.id === f.id;
      f.lt += dt * (sel ? 0.15 : 1);
      f.k += ((f.leaving ? -1 : 1) * dt) / 0.9;
      const kk = Math.min(1, Math.max(0, f.k));
      const op = orbitPoint(f.orbit, f.lt);
      f.root.position.set(op.x, op.y, op.z);
      const sc = f.orbit.scale * ease(kk) * (kitFriends ? KIT_S : 1);
      f.root.scale.setScalar(Math.max(0.001, sc));
      const wantYaw = faceCam.has(f.id) ? Math.atan2(cam.position.x - op.x, cam.position.z - op.z) : op.heading;
      f.yaw = lerpAngle(f.yaw, wantYaw, 1 - Math.exp(-6 * dt));
      f.root.rotation.y = f.yaw;
      f.root.rotation.z = Math.sin(f.lt * 1.3 + f.orbit.bobPhase) * 0.05;
      shadow(op.x, op.z, 0.5 * f.orbit.scale * (kitFriends ? KIT_S * 0.7 : 1) * (1.3 - Math.min(0.9, op.y * 0.12)) * ease(kk));
      if (f.leaving && f.k <= 0) { f.root.removeFromParent(); if (f.mesh) { f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); } friends.delete(f.id); continue; }
      if (kitFriends && kk > 0.001) {
        const i = kitList.length;
        const e = kitPool[i] ?? (kitPool[i] = { x: 0, y: 0, z: 0, face: 0, s: 1, accent: '', userId: '', id: 0, d: 0 });
        e.x = op.x; e.y = op.y - 0.15 * sc; e.z = op.z; e.face = f.yaw; e.s = Math.max(0.001, sc); e.accent = f.colour; e.userId = f.id; e.id = f.num; e.d = cam.position.distanceTo(f.root.position);
        kitList.push(e);
      }
      projV.set(op.x, op.y + 0.78 * sc, op.z).project(cam);
      proj.push({ id: f.id, x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H, vis: projV.z < 1 && ms.phase === 'plaza' && kk > 0.6, px: sc * pxPerUnit(cam.position.distanceTo(f.root.position)) });
    }
    if (kitFriends) { kitList.sort((a, b) => (a.d ?? 0) - (b.d ?? 0)); kitFriends.update(kitList, worldT, cam); }
    projV.set(bati.position.x, 0.85, bati.position.z).project(cam);
    proj.push({ id: 'bati', x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H, vis: projV.z < 1 && ms.phase === 'plaza', px: 0 });
    shadows.count = shN;
    shadows.instanceMatrix.needsUpdate = true;

    updateCamera(dt);
    sky.position.copy(cam.position); stars.position.copy(cam.position);
    renderer.render(scene, cam);
    lastCalls = renderer.info.render.calls; lastTris = renderer.info.render.triangles;
    if (!o.light || frames % 2 === 0) o.onProject(proj);
  }
  raf = requestAnimationFrame(frame);

  const api = {
    scene,
    /** first hit going down at (x, z) on the sofa group (debug: used to place the seat anchors) */
    rayDown: (x: number, z: number, y0 = 4) => { sofa.group.updateMatrixWorld(true); ray.set(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(sofa.group, true)[0]; return h ? +h.point.y.toFixed(3) : null; },
    debugCam: (pos: number[] | null, look?: number[]) => { dbg = pos ? { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...(look ?? [0, 1, 0])) } : null; },
    setFriends,
    sit, stand, walkTo,
    select: (id: string | null) => { selected.id = id; },
    faceCamera: (who: { kind: 'friend'; id: string } | { kind: 'bati' } | null) => {
      faceCam.clear(); B.face = false;
      if (who?.kind === 'friend') faceCam.add(who.id);
      if (who?.kind === 'bati') B.face = true;
    },
    pick,
    screenOf: (x: number, y: number, z: number) => { const v = new THREE.Vector3(x, y, z).project(cam); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H }; },
    phase: () => ms.phase,
    state: () => ({ phase: ms.phase, domeP, lieK, camK, player: { x: P.x, z: P.z }, avatarReal: !!avatar?.real, batiReal, batiError, friends: [...friends.keys()], fps, worstFrameMs: worstMs, light: o.light, move: o.move }),
    friendSource: source,
    stats: () => ({ draws: lastCalls, tris: lastTris, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, budget: BUDGET, dome: dome.stats }),
    seatApproach: () => seats[0].approach,
    projOf: (id: string) => proj.find((p) => p.id === id) ?? null,
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect();
      o.canvas.removeEventListener('pointerdown', onDown); o.canvas.removeEventListener('pointermove', onMove); o.canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      setObstacles(null); avatar?.dispose(); batiDispose(); dome.dispose(); sofa.dispose();
      for (const f of friends.values()) if (f.mesh) { f.mesh.geometry.dispose(); (f.mesh.material as THREE.Material).dispose(); }
      kitFriends?.dispose();
      [skyGeo, shGeo, fGeo, starGeo, ...ridgeGeos].forEach((g) => g.dispose());
      [skyMat, earthMat, shMat, starMat, ...ridgeMats].forEach((m) => m.dispose());
      [gTex, bluTex, fTex, starTex].forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
  void toonMat; void TABLE; void WALK_R; void stage; void up;
  return api;
}
export type MoonWorld = ReturnType<typeof createMoonWorld>;

function lerpAngle(a: number, b: number, k: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
}
