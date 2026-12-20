import * as THREE from 'three';
import { CAM, DEG, BUDGET, type SeatPose } from '@/lib/moon3d/params';
import { friendColour, type Picked } from '@/lib/moon3d/orbits';
import { AHEAD, CAM_J, FIG, FOLLOW_RATE, FR_IN, FR_OUT, FULL_HEADS, HERO_H, HOVER_Y, NOTICE, NOTICE_OUT, RISE_RATE, SPEED, TAP, U, aspectFov } from '@/lib/moon3d/feel';
import { placeFriend } from '@/lib/moon3d/placement';
import { dashTo, stepMeadow, type Friend, type MeadowInput, type MeadowState, type Solid } from '@/lib/meadow/world';
import { BOB, BOB_RATE, FIG_DROP, SINK_Y } from '@/lib/moon3d/feel';
import { appearScale } from '@/components/meadow/plazaFx';
import { SOFA_BOX, SOFA_YAW } from '@/lib/moon3d/sofaGlb';
import { domeWanted, ease, initial, reduce, type MoonState, type Phase, type SitEvent } from '@/lib/moon3d/stateMachine';
import type { Target } from '@/lib/moon3d/tapLogic';
import { planPath, stepToward, type P2 } from '@/lib/moon3d/walk';
import { DOME } from '@/lib/moon3d/params';
import { createBati, createPlayerAvatar, type Avatar } from './avatar';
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
/** x, y: the head top (badge / bubble anchor); cx, cy: the figure centre (the hit-test point); px: the figure's height on screen */
export type Proj = { id: string; x: number; y: number; cx: number; cy: number; vis: boolean; px: number };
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
  /** the friend whose card (bubble) is up: Jupiter's st.preview (set when the dash to the friend arrives, cleared 7 units away) */
  onPreview: (userId: string | null) => void;
  onProject: (list: Proj[]) => void;
};

export function createMoonWorld(o: WorldOpts) {
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(38, 1.44, 0.1, 900);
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
  // the gameplay state IS Jupiter's MeadowState (lib/meadow/world.ts), in Jupiter units (the hero is HERO_H = 2.9 tall); P / B below are the drawn copies in avatar heights
  const solids: Solid[] = [];
  if (sofa.obstacles) {
    // the real sofa: a capsule along its long axis, and the small table (the player walks round both; sitting is only ever a tap on the sofa)
    solids.push({ x: 0, z: 0, yaw: SOFA_YAW, half: (SOFA_BOX.hx - SOFA_BOX.hz) * HERO_H, r: (SOFA_BOX.hz + 0.3) * HERO_H });
    const t = sofa.obstacles.table;
    solids.push({ x: t.x * HERO_H, z: t.z * HERO_H, yaw: 0, half: 0, r: (t.r + 0.3) * HERO_H });
  } else solids.push({ x: 0, z: -1.0 * HERO_H, yaw: 0, half: 0.9 * HERO_H, r: 1.0 * HERO_H });
  /** where the player starts: south of the centre, so the near friends are in the first view (Jupiter's start is south of My Tree too) */
  const START = { x: 0, z: 15 };
  const st: MeadowState = { t: 0, x: START.x, z: START.z, face: 0, vx: 0, vz: 0, trees: [], friends: [], dash: null, collected: [], atGate: false, preview: null, speedMul: 1, seq: 0, solids };
  const P = { x: st.x * U, z: st.z * U, yaw: Math.PI, speed: 0, lean: 0 };
  player.position.set(P.x, 0, P.z);
  const B = { x: P.x + 1.2, z: P.z + 0.8, yaw: Math.PI, face: false };
  let avatarReady = false;
  void createPlayerAvatar(o.member, o.standIn).then((a) => { avatar = a; player.add(a.root); avatarReady = true; recompile(); });
  let batiTick: (dt: number) => void = () => {}, batiDispose: () => void = () => {}, batiError: string | null = null;
  void createBati('jupiter').then((b) => { batiInner.add(b.root); batiReal = b.real; batiError = b.error; batiTick = b.tick; batiDispose = b.dispose; recompile(); });
  // float mode (?move=float): flat white dabs drifting at the feet
  const fN = 10, fPos = new Float32Array(fN * 3);
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fTex = dabTex();
  const fDabs = new THREE.Points(fGeo, new THREE.PointsMaterial({ map: fTex, size: 0.1, sizeAttenuation: true, transparent: true, depthWrite: false, alphaTest: 0.2 }));
  fDabs.frustumCulled = false;
  fDabs.visible = o.move === 'float' && !o.light;
  scene.add(fDabs);

  // ---- friends: the Jupiter simplified kit, Jupiter's placement / rise / facing rules ----
  const source = effectiveSource(o.friendSource);
  const kitFriends: KitFriends = createJupiterKitFriends(renderer, 16);
  scene.add(kitFriends.group);
  kitFriends.group.frustumCulled = false;
  void kitFriends.ready.then(() => recompile());
  type FObj = { userId: string; f: Friend; band: string; colour: string; k: number; yaw: number; leaving: boolean; noticed: boolean };
  const fobjs = new Map<string, FObj>();
  const byId = new Map<number, FObj>();
  let idSeq = 1;
  const kitList: Parameters<KitFriends['update']>[0] = [];
  const kitPool: Parameters<KitFriends['update']>[0] = [];
  const DOME_J = DOME.r * HERO_H; // the glass dome in Jupiter units: no friend circle may touch it (placement.ts)
  let worldT = 0;
  const faceCam = new Set<string>();
  /** which friends exist: the ring's pick (lib/moon3d/orbits.ts) in order; new ones get Jupiter-rule anchors, gone ones sink away */
  function setFriends(picks: Picked[], info: { id: string; colour?: string | null }[] = []) {
    const want = new Set(picks.map((x) => x.userId));
    for (const f of fobjs.values()) if (!want.has(f.userId)) f.leaving = true;
    for (const pk of picks) {
      const ex = fobjs.get(pk.userId);
      if (ex) { ex.leaving = false; continue; }
      const fr = placeFriend(idSeq++, pk.userId, pk.band, st.friends, DOME_J);
      st.friends.push(fr);
      const colour = friendColour({ userId: pk.userId, memberColor: info.find((i) => i.id === pk.userId)?.colour ?? null });
      const ob: FObj = { userId: pk.userId, f: fr, band: pk.band, colour, k: 0, yaw: 0, leaving: false, noticed: false };
      fobjs.set(pk.userId, ob); byId.set(fr.id, ob);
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
  let picsOk = false;
  const dispatch = (e: SitEvent) => { const n = reduce(ms, e); if (n !== ms) { ms = n; phaseT = 0; o.onPhase(ms.phase); } };

  function sit(slot = 0) {
    if (ms.phase !== 'plaza') return;
    const s = seats[Math.min(slot, seats.length - 1)];
    st.dash = null; st.preview = null; st.vx = st.vz = 0;
    dispatch({ type: 'sit', slot: s.slot });
    path = planPath({ x: P.x, z: P.z }, s.approach);
    sitStage = 'walk';
    picsOk = false;
    void loadPics().then(() => { picsOk = true; });
  }
  function stand() { dispatch({ type: 'stand' }); sitStage = 'idle'; path = []; }

  // ---- camera: Jupiter's (MeadowCanvas.tsx L1316-1331): pitch 33 deg, distance 30, fov 38 (fovFor), looking 8.6 north of the player, follow rate 6 ----
  const focus = new THREE.Vector3(st.x, 0, st.z - AHEAD);
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), seatPos = new THREE.Vector3(), seatLook = new THREE.Vector3();
  const plazaPos = new THREE.Vector3(), plazaLook = new THREE.Vector3();
  let dbg: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  const PITCH = (CAM_J.pitchDeg * Math.PI) / 180;
  function updateCamera(dt: number) {
    focus.lerp(v3a.set(st.x, 0, st.z - AHEAD), 1 - Math.exp(-FOLLOW_RATE * Math.max(1, st.speedMul) * dt));
    plazaPos.set(focus.x, Math.sin(PITCH) * CAM_J.dist, focus.z + Math.cos(PITCH) * CAM_J.dist).multiplyScalar(U);
    plazaLook.set(focus.x, 0, focus.z).multiplyScalar(U);
    const s = seats[ms.slot] ?? seats[0];
    seatPos.set(s.eye.x, s.eye.y, s.eye.z);
    seatLook.set(s.eye.x + s.gaze.x * 6, s.eye.y + s.gaze.y * 6, s.eye.z + s.gaze.z * 6);
    const k = ease(camK);
    camPos.lerpVectors(plazaPos, seatPos, k);
    camLook.lerpVectors(plazaLook, seatLook, k);
    cam.position.copy(camPos);
    const fov0 = aspectFov(cam.aspect);
    cam.fov = fov0 + (CAM.seatFov - fov0) * k;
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

  // ---- picking: Jupiter's rules (MeadowCanvas.tsx pick): the nearest friend within 46 px of its projected centre; furniture only where it is really hit and nearer than the friend ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pxPerUnit = (dist: number) => H / (2 * dist * Math.tan((cam.fov * DEG) / 2));
  const projV = new THREE.Vector3();
  const screen = (x: number, y: number, z: number) => { projV.set(x, y, z).project(cam); return { x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H, z: projV.z }; };
  function pick(cx: number, cy: number): Target {
    const rect = o.canvas.getBoundingClientRect();
    const sx = cx - rect.left, sy = cy - rect.top;
    let best: Target = { kind: 'none' }, bd: number = TAP.pickPx, bdist = Infinity;
    if (ms.phase === 'plaza') {
      for (const fo of fobjs.values()) {
        if (fo.leaving || fo.k < 0.5) continue;
        const p = screen(fo.f.x * U, fo.f.y * U, fo.f.z * U);
        const d = Math.hypot(p.x - sx, p.y - sy);
        if (p.z < 1 && d < bd) { bd = d; best = { kind: 'friend', id: fo.userId }; bdist = cam.position.distanceTo(v3a.set(fo.f.x * U, fo.f.y * U, fo.f.z * U)); }
      }
      const pb = screen(bati.position.x, 0.5, bati.position.z);
      const db = Math.hypot(pb.x - sx, pb.y - sy);
      if (pb.z < 1 && db < bd) { bd = db; best = { kind: 'bati' }; bdist = 0; }
    }
    ndc.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    const hits = ray.intersectObject(sofa.group, true);
    if (hits.length && (best.kind === 'none' || hits[0].distance <= bdist)) return { kind: 'sofa' };
    if (best.kind !== 'none') return best;
    return ms.phase === 'plaza' ? { kind: 'ground', x: 0, z: 0 } : { kind: 'none' };
  }
  // ---- input: Jupiter's (MeadowLab.tsx L383-475): hold = move toward the finger (screen direction = world direction), a short tap picks ----
  const inp: MeadowInput = { hold: false, dx: 0, dz: 0, amt: 0 };
  const setInp = (hold: boolean, dx = 0, dz = 0, amt = 0) => { inp.hold = hold; inp.dx = dx; inp.dz = dz; inp.amt = amt; };
  type Down = { x: number; y: number; t: number; ts: number; id: number; steered: boolean; onSofa: boolean };
  let dn: Down | null = null;
  const anchor = () => { const a = screen(P.x, 0.45, P.z); return { x: a.x + o.canvas.getBoundingClientRect().left, y: a.y + o.canvas.getBoundingClientRect().top }; };
  const steer = (x: number, y: number) => {
    if (ms.phase !== 'plaza') return;
    const a = anchor();
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    if (l < TAP.dead) return setInp(true);
    setInp(true, dx / l, dy / l, Math.min(1, l / TAP.full));
  };
  const onDown = (e: PointerEvent) => {
    if (dn && dn.id !== e.pointerId) return; // one finger steers
    dn = { x: e.clientX, y: e.clientY, t: performance.now(), ts: e.timeStamp, id: e.pointerId, steered: false, onSofa: pick(e.clientX, e.clientY).kind === 'sofa' };
    o.canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const d = dn;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP.maxPx) d.steered = true;
    if (performance.now() - d.t > TAP.holdMs || d.steered) steer(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent) => {
    const d = dn;
    if (d && d.id !== e.pointerId) return;
    dn = null;
    setInp(false);
    if (!d || e.type === 'pointercancel') return;
    if (e.timeStamp - d.ts < TAP.maxMs && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP.maxPx) {
      const t = pick(e.clientX, e.clientY);
      // the sofa sits only when the press began and ended on it (never the end of a steering hold)
      if (t.kind === 'sofa' && (!d.onSofa || d.steered)) return;
      o.onTap(t);
    }
  };
  const hold = window.setInterval(() => { const d = dn; if (d && performance.now() - d.t > TAP.holdMs && !inp.hold) steer(d.x, d.y); }, 60); // a hold without moving the finger still moves
  o.canvas.addEventListener('pointerdown', onDown);
  o.canvas.addEventListener('pointermove', onMove);
  o.canvas.addEventListener('pointerup', onUp);
  o.canvas.addEventListener('pointercancel', onUp);
  const keys = new Set<string>();
  const kd = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  // ---- the frame ----
  const proj: Proj[] = [];
  const lieQ = new THREE.Quaternion(), standQ = new THREE.Quaternion(), qm = new THREE.Matrix4(), tmpV = new THREE.Vector3();
  let raf = 0, last = performance.now(), frames = 0, fpsAcc = 0, fps = 60, lastCalls = 0, lastTris = 0, worstMs = 0;
  let lastPreview: string | null = null;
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

    // keyboard (iPad keyboard / desktop): the same input as the finger, full speed
    if (ms.phase === 'plaza' && !dn) {
      const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const kz = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); setInp(true, kx / l, kz / l, 1); } else if (inp.hold) setInp(false);
    }
    // the player: Jupiter's stepMeadow (speed 7.5 units/s, the same acceleration, turning, dash to a tapped friend, solids). While seating, the sit walk drives it.
    const seating = ms.phase !== 'plaza';
    if (seating) { st.vx = st.vz = 0; setInp(false); }
    stepMeadow(st, inp, dt);
    let moving = Math.hypot(st.vx, st.vz) > 0.3;
    if (ms.phase === 'seatedLoading' && sitStage === 'walk') {
      const tgt = path[0];
      if (tgt) {
        const r = stepToward({ x: P.x, z: P.z }, tgt, dt, SPEED * U);
        const dx = r.pos.x - P.x, dz = r.pos.z - P.z;
        if (dx * dx + dz * dz > 1e-8) { P.yaw = lerpAngle(P.yaw, Math.atan2(dx, dz), 1 - Math.exp(-14 * dt)); moving = true; }
        st.x = r.pos.x / U; st.z = r.pos.z / U;
        if (r.arrived) path.shift();
      }
      if (!path.length) sitStage = 'lie';
    }
    P.x = st.x * U; P.z = st.z * U;
    if (!seating) P.yaw = Math.PI - st.face; // MeadowCanvas.tsx L1417: player.rotation.y = PI - st.face
    P.speed = Math.hypot(st.vx, st.vz) * U;
    // the card: Jupiter's st.preview (a dash to the friend arrived; cleared 7 units away) -> the bubble
    const pv = st.preview != null ? byId.get(st.preview)?.userId ?? null : null;
    if (pv !== lastPreview) { lastPreview = pv; o.onPreview(pv); }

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

    // player pose (float mode = a glide at HOVER_Y with Jupiter's 0.12 bob and a lean into the move)
    const s = seats[ms.slot] ?? seats[0];
    const gy = o.move === 'float' && avatarReady ? (HOVER_Y + Math.sin(st.t * 2.2) * 0.12) * U : 0;
    P.lean += ((o.move === 'float' ? Math.min(1, P.speed / (SPEED * U)) * 0.24 : 0) - P.lean) * (1 - Math.exp(-6 * dt));
    player.position.set(P.x, gy, P.z);
    player.rotation.set(P.lean, P.yaw, 0, 'YXZ');
    if (lieK > 0.001) {
      const k = ease(lieK);
      const x = tmpV.set(s.up.x, s.up.y, s.up.z).cross(v3b.set(s.front.x, s.front.y, s.front.z)).normalize();
      qm.makeBasis(x, v3a.set(s.up.x, s.up.y, s.up.z), v3b.set(s.front.x, s.front.y, s.front.z));
      lieQ.setFromRotationMatrix(qm);
      standQ.setFromEuler(player.rotation);
      player.quaternion.copy(standQ).slerp(lieQ, k);
      player.position.set(P.x + (s.origin.x - P.x) * k, gy * (1 - k) + s.origin.y * k, P.z + (s.origin.z - P.z) * k);
    }
    if (avatar) {
      avatar.setClip(o.move === 'walk' && moving && lieK < 0.05 ? 'walk' : 'idle');
      avatar.tick(dt * (o.move === 'walk' ? Math.max(0.6, Math.min(1.4, P.speed / (SPEED * U) + 0.3)) : 0.7));
    }
    shadow(P.x + (lieK > 0.5 ? (s.origin.x - P.x) * lieK : 0), P.z + (lieK > 0.5 ? (s.origin.z - P.z) * lieK : 0), (o.move === 'float' ? 0.8 : 0.6) * (1 - 0.6 * lieK), 0.55 * (1 - 0.6 * lieK));
    if (fDabs.visible) {
      for (let i = 0; i < fN; i++) { const ph = (worldT * 0.5 + i / fN) % 1; const a = i * 2.4 + worldT * 0.3; fPos[i * 3] = P.x + Math.cos(a) * 0.3 * (0.4 + ph); fPos[i * 3 + 1] = Math.max(0.03, gy - 0.05 + ph * 0.35); fPos[i * 3 + 2] = P.z + Math.sin(a) * 0.3 * (0.4 + ph); }
      fGeo.attributes.position.needsUpdate = true;
      (fDabs.material as THREE.PointsMaterial).opacity = Math.min(1, 0.4 + P.speed * 0.3) * (1 - lieK);
    }

    // Bati follows (behind-right of the player); while lying it waits beside the table
    {
      const lying = ms.phase !== 'plaza';
      const tx = lying ? 1.5 : P.x + Math.cos(P.yaw) * 1.05 - Math.sin(P.yaw) * 1.0;
      const tz = lying ? 1.6 : P.z - Math.sin(P.yaw) * 1.05 - Math.cos(P.yaw) * 1.0;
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
    shadow(0, -1.5, 3.7, 3.1);

    // friends: MeadowCanvas.tsx L1484-1531. Inside FR_IN a friend rises in (1 / 2.2 s, from 1.6 units below, appearScale), past FR_OUT it sinks away; it turns to the
    // player inside NOTICE; its height is f.y + a 0.15 bob - FIG * 0.42 (its centre), size FIG.
    proj.length = 0;
    kitList.length = 0;
    for (const fo of [...fobjs.values()]) {
      const f = fo.f;
      const d = Math.hypot(f.x - st.x, f.z - st.z);
      const was = fo.k;
      const wantIn = fo.leaving ? 0 : d < FR_IN ? 1 : d > FR_OUT ? 0 : was > 0.001 ? 1 : 0;
      fo.k = Math.max(0, Math.min(1, was + (wantIn > was ? dt : -dt) * RISE_RATE));
      if (fo.leaving && fo.k <= 0.001) { st.friends.splice(st.friends.indexOf(f), 1); fobjs.delete(fo.userId); byId.delete(f.id); continue; }
      const kIn = fo.k;
      if (kIn <= 0.001) continue;
      const sF = FIG * U * (kIn >= 1 ? 1 : appearScale(kIn));
      const a = st.t * f.w + f.ph;
      const picked = st.preview === f.id || st.dash?.id === f.id;
      const noticed = fo.noticed ? d < NOTICE_OUT : d < NOTICE;
      fo.noticed = noticed;
      const target = picked || noticed || faceCam.has(fo.userId);
      const wantYaw = target ? Math.atan2(st.x - f.x, st.z - f.z) : Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w);
      let dd = wantYaw - fo.yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      fo.yaw += dd * Math.min(1, dt * (picked ? 14 : 5));
      const yJ = f.y + Math.sin(st.t * BOB_RATE + f.ph) * BOB - FIG * FIG_DROP - (1 - kIn) * (1 - kIn) * SINK_Y;
      const x = f.x * U, y = yJ * U, z = f.z * U;
      const i = kitList.length;
      const e = kitPool[i] ?? (kitPool[i] = { x: 0, y: 0, z: 0, face: 0, s: 1, accent: '', userId: '', id: 0, d: 0, flap: 5, ph: 0 });
      e.x = x; e.y = y; e.z = z; e.face = fo.yaw; e.s = Math.max(0.001, sF); e.accent = fo.colour; e.userId = fo.userId; e.id = f.id; e.d = d; e.flap = 5 + Math.abs(f.w) * f.rad * 4 + (target ? 2 : 0); e.ph = f.ph; // MeadowCanvas.tsx L1522
      kitList.push(e);
      shadow(x, z, 0.5 * sF * (1 - Math.min(0.5, y * 0.4)) * Math.min(1, kIn * 1.5));
      const head = screen(x, y + sF * 0.95, z);
      const ctr = screen(f.x * U, f.y * U, f.z * U);
      proj.push({ id: fo.userId, x: head.x, y: head.y, cx: ctr.x, cy: ctr.y, vis: head.z < 1 && ms.phase === 'plaza' && kIn > 0.6, px: sF * pxPerUnit(cam.position.distanceTo(v3a.set(x, y, z))) });
    }
    kitList.sort((p, q) => (p.d ?? 0) - (q.d ?? 0));
    kitFriends.update(kitList, st.t, cam);
    const bp = screen(bati.position.x, 0.85, bati.position.z);
    proj.push({ id: 'bati', x: bp.x, y: bp.y, cx: bp.x, cy: bp.y, vis: bp.z < 1 && ms.phase === 'plaza', px: 0 });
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
    rayDown: (x: number, z: number, y0 = 4) => { sofa.group.updateMatrixWorld(true); ray.set(new THREE.Vector3(x, y0, z), new THREE.Vector3(0, -1, 0)); const h = ray.intersectObject(sofa.group, true)[0]; return h ? +h.point.y.toFixed(3) : null; },
    debugCam: (pos: number[] | null, look?: number[]) => { dbg = pos ? { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...(look ?? [0, 1, 0])) } : null; },
    setFriends,
    sit, stand,
    /** tap on a friend (first tap): Jupiter's dashTo (the player flies to it and stops short; the card shows on arrival) */
    dashToFriend: (userId: string) => { const fo = fobjs.get(userId); return !!fo && ms.phase === 'plaza' && dashTo(st, fo.f.id); },
    clearPreview: () => { st.preview = null; },
    faceCamera: (who: { kind: 'friend'; id: string } | { kind: 'bati' } | null) => {
      faceCam.clear(); B.face = false;
      if (who?.kind === 'friend') faceCam.add(who.id);
      if (who?.kind === 'bati') B.face = true;
    },
    pick,
    screenOf: (x: number, y: number, z: number) => screen(x, y, z),
    phase: () => ms.phase,
    state: () => ({ phase: ms.phase, domeP, lieK, camK, player: { x: P.x, z: P.z }, playerJ: { x: st.x, z: st.z, vx: st.vx, vz: st.vz }, preview: lastPreview, dashing: !!st.dash, avatarReal: !!avatar?.real, batiReal, batiError, friends: [...fobjs.keys()], shown: [...fobjs.values()].filter((f) => f.k > 0.5).map((f) => f.userId), fps, worstFrameMs: worstMs, light: o.light, move: o.move }),
    friendSource: source,
    stats: () => ({ draws: lastCalls, tris: lastTris, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, budget: BUDGET, dome: dome.stats }),
    seatApproach: () => seats[0].approach,
    projOf: (id: string) => proj.find((p) => p.id === id) ?? null,
    /** test hook: put the player somewhere (avatar heights) */
    teleport: (x: number, z: number) => { st.x = x / U; st.z = z / U; st.vx = st.vz = 0; focus.set(st.x, 0, st.z - AHEAD); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); window.clearInterval(hold);
      o.canvas.removeEventListener('pointerdown', onDown); o.canvas.removeEventListener('pointermove', onMove); o.canvas.removeEventListener('pointerup', onUp); o.canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      setObstacles(null); avatar?.dispose(); batiDispose(); dome.dispose(); sofa.dispose();
      kitFriends.dispose();
      [skyGeo, shGeo, fGeo, starGeo, ...ridgeGeos].forEach((g) => g.dispose());
      [skyMat, earthMat, shMat, starMat, ...ridgeMats].forEach((m) => m.dispose());
      [gTex, bluTex, fTex, starTex].forEach((t) => t.dispose());
      renderer.dispose();
    },
  };
  void toonMat;
  return api;
}
export type MoonWorld = ReturnType<typeof createMoonWorld>;

function lerpAngle(a: number, b: number, k: number) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
}
