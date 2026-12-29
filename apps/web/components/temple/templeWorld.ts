import * as THREE from 'three';
import { BEND, bend, bendY } from '@/components/meadow/look';
import { AHEAD, FOLLOW_RATE, HERO_H, TAP, U, JUP_BEND } from '@/lib/moon3d/feel';
import { FSCALE_DEFAULT, scaleFor } from '@/lib/moon3d/scale';
import { initialSteer, stepSteer, type PtrType, type SteerEvent } from '@/lib/moon3d/steerInput';
import { cycleRate, runLean, runSpeedJ, runTarget, smooth, speedAt, stepBlend, walkAmt, walkSpeedJ } from '@/lib/moon3d/steer';
import type { BodyProfile } from '@/lib/trip3d/moonWalk';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import { createMoonBodyHero, type MoonBodyHero } from '@/components/moon3d/heroRender';
import { toonRamp } from '@/components/moon3d/paint';
import { HALL_COLUMNS, exitAt, newWalk, planStationTap, settle, steerTo, speedKOf, HALL_CAM, GATE_CAM, stepWalk, type Area, type StationId, type WalkInput, turnToward } from '@/lib/temple/hall';
import { WALK_DEFAULT, WalkDriver, figureScaleOf, gaitScaleOf, type WalkVariant } from '@/lib/temple/walkRig';
import type { Animal3d } from '@/lib/animal3d/loadAnimal';
import type { MeadowId } from '@/lib/temple/gate';
import { buildHall, makeOutlineMat, type HallBuild, type LampId } from './hallBuild';
import { buildGate, type GateBuild } from './gateBuild';
import type { FloorId } from './templeArt';
import type { SwapLevels } from '@/lib/temple/swap';
import { loadRocketGlb } from '@/components/moon3d/rocketModel';
import { buildMonban, type Monban } from './monban';
import { createHallLaunch, type HallLaunch } from './hallLaunch';

/**
 * The Temple's 3D scene (stage T1: the hall). Built like the Moon plaza (components/moon3d/moonWorld.ts) and sharing its pieces: the same standing Moon body hero with the member's own head and
 * robe (heroRender.ts), the same hold-to-steer input state machine, thresholds and two-speed walk / run (lib/moon3d/steerInput.ts, steer.ts, feel.ts TAP), the same follow camera
 * (looks ahead of the hero, eased), and the same globe bend (components/meadow/look.ts) on the floor and the walls, only gentler, so the floor is as softly rounded as the Moon's.
 * What is NOT shared: the Moon's friends / sofa / dome / summon pad / chat (none exist here), and the walking step (lib/temple/hall.ts stepWalk: the same dynamics against the hall's own bounds).
 * One draw per material, vertex-baked colours, no shadow maps (blob shadows in one instanced draw), no bloom. A second area (the exterior) plugs in through `area` (lib/temple/areas.ts).
 */
export type TempleTarget = { kind: 'station'; id: StationId } | { kind: 'monban' } | { kind: 'rocket' } | { kind: 'ground' } | { kind: 'none' };
export type TempleProj = { id: string; x: number; y: number; vis: boolean; px: number };
export type TempleOpts = {
  canvas: HTMLCanvasElement;
  area: Area;
  light: boolean;
  dpr: number;
  member: string;
  heroHead?: string | null;
  heroRobe?: { color: MemberColorId; style: RobeStyle } | null;
  bodyProfile?: BodyProfile;
  /** a tap on something (after the world has decided it is a tap, not a steering hold) */
  onTap: (t: TempleTarget) => void;
  /** the hero has walked up to a station it was sent to (the host opens its sheet) */
  onArrive: (id: StationId) => void;
  /** every frame: where the labels / bubbles go on screen (CSS px relative to the canvas) */
  onProject: (list: TempleProj[]) => void;
  /** the host blocks the world (a sheet is open): no steering, no taps */
  blocked?: () => boolean;
  /** camera override for look-development: pitch (deg), distance (avatar heights), vertical fov (deg) */
  cam?: { pitch: number; dist: number; fov: number };
  /** the gentleness of the floor's roll relative to the Moon's (default HALL_BEND_K) */
  bendK?: number;
  /** ?floor=a..e (templeArt.ts) and ?outline=0|1 */
  floor?: FloorId;
  lamp?: LampId;
  /** the generated hall pieces (areas.ts hallIsGen) */
  hallGen?: boolean;
  outline?: boolean;
  /** ?gate=gen: the generated arch and temple building (gateBuild.ts) */
  gateGen?: boolean;
  /** ?meadow=a..e: the painting of the gate front's ground (lib/temple/gate.ts) */
  meadow?: MeadowId;
  /** ?monban=prim keeps the primitive MONBAN (no glb request) */
  monbanModel?: boolean;
  /** ?monban=p2old|v25 */
  monbanVariant?: string;
  /** ?monbanh=1.4 (look-development) */
  monbanH?: number;
  /** the walker stands in an area exit (the host fades to the next area) */
  onExit?: (to: string) => void;
  /** where to appear (coming from another area): position and facing */
  start?: { x: number; z: number; face?: number };
  /** false = no arrival swoop (coming through a door) */
  intro?: boolean;
  /** reduced motion: no arrival swoop (the camera starts at its walking view) */
  reduced?: boolean;
  /** the rocket launch (lib/temple/launch.ts): the seam (the Moon's onLaunchComplete: true = the host took over, the world waits for launch.restore()), and the launch starting / ending */
  onLaunchComplete?: () => boolean | void;
  onLaunchState?: (active: boolean) => void;
  /** the hero is within reach of the rocket (the host shows 「のる」) */
  onNear?: (near: boolean) => void;
  /** START FLOW (components/temple/TempleStart.tsx, TEMPLE-START.md): all optional; when absent the world is exactly the walking hall / gate it always was */
  /** no Moon body hero is built (the host puts its own figure into `player`); the hero counts as ready at once */
  noBody?: boolean;
  /** the host drives the camera: called every frame with the follow camera's own pose; a non-null answer replaces it (pos / look / vertical fov; `bend` scales the globe bend: 0 = a flat floor for eye-height views) */
  camBlend?: (dt: number, follow: { pos: THREE.Vector3; look: THREE.Vector3; fov: number }) => { pos: THREE.Vector3; look: THREE.Vector3; fov?: number; bend?: number } | null;
  /** the host owns the input for now: no steering, no taps, no walking */
  freeze?: () => boolean;
  /** START FLOW: the hero is inside the rocket (the launch does not draw it) */
  heroInside?: () => boolean;
  /** MONBAN stands here (the gate has no MONBAN of its own) */
  monbanAt?: { x: number; z: number; r: number };
  /** how the avatar animal walks (lib/temple/walkRig.ts): A = the Moon's pace in figure heights (the figure is drawn larger), B = the temple's world speed in heights (scurry); default A */
  walk?: WalkVariant;
  /** where MONBAN looks (the first-person viewer; default the walking hero) */
  viewerAt?: () => { x: number; z: number } | null;
};
/** how close (world units, from the rocket's centre; the dais' collider is 4.25) the hero has to be for 「のる」 to show */
export const ROCKET_NEAR = 6.3;
/** the hall's camera: a little lower and wider than the Moon's (33 deg, 30 J, fov 38) so the columns, the ring and the rocket are in view; the controls are the Moon's */
export { HALL_CAM, GATE_CAM };
/** the roll of the floor relative to the Moon's JUP_BEND: gentle (the hall is long) */
export const HALL_BEND_K = 0.16;
/** the gate front: a little lower and wider so the sky, the spires and the dome are in view; the globe bend a touch gentler (the path is long) */
export const GATE_BEND_K = 0.1;
/** the arrival swoop: the camera starts low and far (the whole hall, the dome and the ring in view) and settles to the walking view over INTRO_S seconds once the hero is in */
export const INTRO = { pitch: 9, dist: 14, lookY: 5.2, seconds: 4.6 } as const;

export function createTempleWorld(o: TempleOpts) {
  const A = o.area;
  const SC = scaleFor(FSCALE_DEFAULT, 'walk');
  const isGate = A.id === 'gate';
  const camCfg = o.cam ?? (isGate ? GATE_CAM : HALL_CAM);
  const SPEED_K = speedKOf(isGate ? 'gate' : 'hall');
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true; // a doorway's plane clips the hero walking into the rocket / the booth (one plane on its materials, far away unless a door play runs)
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(camCfg.fov, 0.46, 0.1, 600);
  scene.add(new THREE.AmbientLight('#ffffff', 1.7)); // the hero's toon materials (the hall itself is unlit, its colours are baked)
  const sun = new THREE.DirectionalLight('#fff4e0', 2.0);
  sun.position.set(-6, 10, 7);
  scene.add(sun);
  const BEND_BASE = JUP_BEND * HERO_H * (o.bendK ?? (isGate ? GATE_BEND_K : HALL_BEND_K));
  BEND.uBend.value = BEND_BASE;

  let launch: HallLaunch | null = null;
  const hall: HallBuild | null = isGate ? null : buildHall({ area: A, light: o.light, decorate: (m, k) => bend(m, k), floor: o.floor, lamp: o.lamp, outline: o.outline, reduced: o.reduced, gen: o.hallGen });
  const gateB: GateBuild | null = isGate ? buildGate({ area: A, light: o.light, decorate: (m, k) => bend(m, k), outline: o.outline, gen: o.gateGen, meadow: o.meadow }) : null;
  const env = (hall ?? gateB)!;
  // the Moon's rocket model (same loader/cache as the plaza); the procedural one stands in until it arrives (or if it never does). The gate front preloads it for the hall behind the door.
  if (hall && o.hallGen) void hall.loadGen().then((ok) => { if (!gone && ok) recompile(); });
  void loadRocketGlb().then((d) => { if (!gone && d && hall) { hall.setRocket(d); recompile(); warmLaunch(); } });
  scene.add(env.sky, env.group);
  const monbanSpot = o.monbanAt ?? A.monban;
  const ownStone = !hall && o.monbanAt ? bend(new THREE.MeshBasicMaterial({ vertexColors: true }), 'tstone') : null;
  const ownOutline = !hall && o.monbanAt && o.outline !== false ? makeOutlineMat((m, k) => bend(m, k), 0.03) : null;
  const monban: Monban | null = (!hall && !o.monbanAt) || !monbanSpot ? null : buildMonban({ decorate: (m, k) => bend(m, k), stoneMat: (hall?.stoneMat ?? ownStone)!, at: monbanSpot, outlineMat: hall?.outlineMat ?? ownOutline, model: o.monbanModel !== false, variant: o.monbanVariant, height: o.monbanH, onModel: () => { if (!gone) recompile(); } });
  if (monban) scene.add(monban.group);
  if (o.monbanAt && monban) monban.group.rotation.y = 0;

  // ---- blob shadows (one instanced draw) ----
  const SH_MAX = 40;
  const shGeo = new THREE.CircleGeometry(0.5, 14); shGeo.rotateX(-Math.PI / 2);
  const shMat = bend(new THREE.MeshBasicMaterial({ color: '#6a5a82', transparent: true, opacity: 0.22, depthWrite: false }), 'tsh');
  const shadows = new THREE.InstancedMesh(shGeo, shMat, SH_MAX);
  shadows.frustumCulled = false; shadows.renderOrder = 1;
  scene.add(shadows);
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), va = new THREE.Vector3(), vb = new THREE.Vector3();
  let shN = 0;
  const shadow = (x: number, z: number, sx: number, sz = sx) => { if (shN < SH_MAX) shadows.setMatrixAt(shN++, m4.compose(va.set(x, 0.03, z), q0, vb.set(sx, 1, sz))); };

  // ---- the hero: the standing Moon body with the member's own head and robe (the Moon plaza's own builder); never a hole: a plain stand-in if it cannot be built ----
  const player = new THREE.Group(); player.name = 'moon-hero';
  let faceT: { x: number; z: number } | null = null;
  const fx = { on: false, lift: 0, scale: 1, hide: false, clip: null as null | { nx: number; nz: number; c: number }, at: null as null | ((x: number, z: number) => { lift: number; scale: number }) };
  const heroClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6), heroClipArr = [heroClip], heroClipN = new THREE.Vector3();
  let clipTick = 0;
  scene.add(player);
  let bodyHero: MoonBodyHero | null = null;
  // ---- the avatar animal (the skinned rig): skeletal walking driven by the world speed (lib/temple/walkRig.ts) ----
  let walkVariant: WalkVariant = o.walk ?? WALK_DEFAULT;
  let figure: Animal3d | null = null;
  const driver = new WalkDriver();
  let exactSpeed = true; // the gait follows the world speed exactly (no extra ramp of its own): planted feet while the walk eases in / out
  const figScale = () => figureScaleOf(walkVariant, SPEED_K);
  /** how far the camera follows the walker sideways: the hall is narrow so it stays near the axis (0.35); a figure drawn K times larger (A) would be cut by the screen edge at the walls, so it follows closely */
  const camXk = () => (figure && walkVariant === 'A' ? 0.8 : figure && walkVariant === 'C' ? 0.65 : 0.35);
  const figH = () => SC.HERO_H_U * figScale();
  const placeFigure = () => { if (figure) { figure.root.scale.setScalar(figH()); if (figure.rig) figure.rig.loco.gaitScale = gaitScaleOf(walkVariant, SPEED_K); } };
  let standIn: THREE.Group | null = null;
  let heroReady = false;
  let gone = false;
  const makeStandIn = () => {
    const g = new THREE.Group();
    const mat = new THREE.MeshToonMaterial({ color: o.heroRobe ? '#c9b8ec' : '#d9c8f0', gradientMap: toonRamp() });
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.5, 4, 10), mat); b.position.y = 0.55;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), new THREE.MeshToonMaterial({ color: '#f4d9c6', gradientMap: toonRamp() })); h.position.y = 1.05;
    g.add(b, h); return g;
  };
  if (o.noBody) heroReady = true;
  else void (async () => {
    let h = createMoonBodyHero(o.member, cam, SC.S_U, undefined, o.heroHead ?? undefined, o.bodyProfile, o.heroRobe);
    if (o.heroHead && !(await h.ready)) { console.warn('temple: the member\'s own head did not load: using the stand-in head'); h.dispose(); h = createMoonBodyHero(o.member, cam, SC.S_U, undefined, undefined, o.bodyProfile, o.heroRobe); }
    if (gone) { h.dispose(); return; }
    if (await h.ready) { bodyHero = h; player.add(h.root); heroReady = true; recompile(); return; }
    console.warn('temple: the standing Moon body could not be built: using a plain stand-in');
    h.dispose(); standIn = makeStandIn(); player.add(standIn); heroReady = true; recompile();
  })();

  // ---- the rocket launch (components/temple/hallLaunch.ts): the glass, the shards, the cover; hidden objects until a launch plays ----
  const extras = hall ? Object.values(hall.pulses) : []; // the station markers are not seen from the launch camera: off while it plays (draw budget)
  if (hall) launch = createHallLaunch({ scene, cam, decorate: (m, k) => bend(m, k), hall, player, reduced: !!o.reduced, hero: () => ({ x: st.x, z: st.z }), heroInside: () => !!o.heroInside?.(), onComplete: o.onLaunchComplete, onState: (a) => { for (const m of extras) m.visible = !a; if (monban) monban.group.visible = !a; o.onLaunchState?.(a); } });
  const warmLaunch = () => { if (!launch || gone) return; launch.warm(true); renderer.compile(scene, cam); launch.warm(false); };

  // ---- state ----
  const st = newWalk(A);
  if (o.start) { st.x = o.start.x; st.z = o.start.z; if (o.start.face !== undefined) st.face = o.start.face; }
  let exited = false;
  const P = { x: st.x, z: st.z, yaw: Math.PI, speed: 0 };
  const focus = new THREE.Vector3(st.x, 0, st.z - AHEAD * U);
  const PITCH = (camCfg.pitch * Math.PI) / 180;
  let W = 390, H = 844;
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
  function resize() {
    const p = o.canvas.parentElement;
    W = Math.max(2, p?.clientWidth ?? 390); H = Math.max(2, p?.clientHeight ?? 844);
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    // narrower screens see less of the width: a taller lens keeps the columns in view; the Moon's own camera is the 38 deg reference for phones
    cam.fov = camCfg.fov + (W / H > 0.9 ? -4 : 0);
    cam.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  if (o.canvas.parentElement) ro.observe(o.canvas.parentElement);
  resize();
  let firstCompile = true;
  function recompile() {
    if (!firstCompile && renderer.extensions.has('KHR_parallel_shader_compile')) void renderer.compileAsync(scene, cam).catch(() => undefined);
    else renderer.compile(scene, cam);
    firstCompile = false;
  }
  recompile();

  const projV = new THREE.Vector3();
  const screen = (x: number, y: number, z: number) => { projV.set(x, y, z).project(cam); return { x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H, z: projV.z }; };
  const screenB = (x: number, y: number, z: number) => screen(x, y + bendY(x, z), z);
  const pxPerUnit = (dist: number) => H / (2 * dist * Math.tan((cam.fov * Math.PI) / 360));

  // ---- picking: the nearest interactable whose projected circle holds the tap (a generous circle: 48 px minimum) ----
  type Pickable = { t: TempleTarget; x: number; y: number; z: number; r: number };
  const pickables: Pickable[] = !hall || !A.monban || !A.rocket ? [] : [
    ...A.stations.map((s) => ({ t: { kind: 'station', id: s.id } as TempleTarget, x: s.x, y: 0.95, z: s.z, r: 0.95 })),
    { t: { kind: 'monban' }, x: A.monban!.x, get y() { return monban?.pickY ?? 0.55; }, z: A.monban!.z, r: 0.85 },
    { t: { kind: 'rocket' }, x: A.rocket!.x, y: 2.6, z: A.rocket!.z, r: 1.9 },
  ];
  function pick(cx: number, cy: number): TempleTarget {
    const rect = o.canvas.getBoundingClientRect();
    const sx = cx - rect.left, sy = cy - rect.top;
    let best: TempleTarget = { kind: 'ground' }, bs = 1;
    for (const p of pickables) {
      const c = screenB(p.x, p.y, p.z);
      if (c.z >= 1) continue;
      const d = cam.position.distanceTo(va.set(p.x, p.y + bendY(p.x, p.z), p.z));
      const rpx = Math.max(24, p.r * pxPerUnit(d));
      const s = Math.hypot(sx - c.x, sy - c.y) / rpx;
      if (s < bs) { bs = s; best = p.t; }
    }
    return best;
  }

  // ---- input: the Moon plaza's (moonWorld.ts): hold = move toward the finger (screen direction = world direction), a short tap picks ----
  const inp: WalkInput = { hold: false, dx: 0, dz: 0, amt: 0 };
  const setInp = (hold: boolean, dx = 0, dz = 0, amt = 0) => { inp.hold = hold; inp.dx = dx; inp.dz = dz; inp.amt = amt; };
  type Down = { x: number; y: number; t: number; ts: number; id: number; steered: boolean };
  let dn: Down | null = null;
  let steerL = 0, runBlend = 0;
  let qaDrive: { dx: number; dz: number; run?: boolean } | null = null; // e2e / recordings: a scripted analog input (unit direction in the world, run flag)
  let goal: { id: StationId; to: { x: number; z: number }; t0: number; lastD: number; stuck: number } | null = null;
  const anchor = () => { const a = screenB(P.x, 0.45, P.z); const b = o.canvas.getBoundingClientRect(); return { x: a.x + b.left, y: a.y + b.top }; };
  const blocked = () => !!o.blocked?.() || !!o.freeze?.() || !!launch?.active();
  const steer = (x: number, y: number) => {
    if (blocked()) return;
    const a = anchor();
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    steerL = l < TAP.dead ? 0 : l;
    if (l < TAP.dead) return setInp(true);
    setInp(true, dx / l, dy / l, walkAmt(l));
  };
  let sm = initialSteer();
  let touchN: number | null = null, mouseButtons: number | null = null;
  const feed = (e: SteerEvent) => { sm = stepSteer(sm, e); };
  const ptype = (e: PointerEvent): PtrType => (e.pointerType === 'mouse' ? 'mouse' : e.pointerType === 'pen' ? 'pen' : 'touch');
  const keys = new Set<string>();
  const releaseSteer = (reason: string) => { feed({ t: 'reset', reason, now: performance.now() }); dn = null; setInp(false); steerL = 0; keys.clear(); };
  const onDown = (e: PointerEvent) => {
    if (blocked()) return;
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    goal = null; // a new touch ends the walk-up at once
    feed({ t: 'down', id: e.pointerId, type: ptype(e), x: e.clientX, y: e.clientY, now: performance.now() });
    dn = { x: e.clientX, y: e.clientY, t: performance.now(), ts: e.timeStamp, id: e.pointerId, steered: false };
    o.canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    if (dn && dn.id === e.pointerId) feed({ t: 'move', id: e.pointerId, x: e.clientX, y: e.clientY, now: performance.now() });
    const d = dn;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP.maxPx) d.steered = true;
    if (performance.now() - d.t > TAP.holdMs || d.steered) steer(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    const d = dn;
    if (d && d.id !== e.pointerId) return;
    feed(e.type === 'pointercancel' ? { t: 'cancel', id: e.pointerId, now: performance.now() } : { t: 'up', id: e.pointerId, now: performance.now() });
    dn = null; setInp(false); steerL = 0;
    if (!d || e.type === 'pointercancel' || blocked()) return;
    if (e.timeStamp - d.ts < TAP.maxMs && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP.maxPx) o.onTap(pick(e.clientX, e.clientY));
  };
  const lostPtr = (e: Event) => { const pe = e as PointerEvent; if (dn && dn.id === pe.pointerId) { feed({ t: 'cancel', id: pe.pointerId, now: performance.now() }); dn = null; setInp(false); steerL = 0; } };
  const onTouch = (e: TouchEvent) => { touchN = e.touches.length; };
  const onHide = () => { if (document.hidden) releaseSteer('visibilitychange'); };
  const onBlur = () => releaseSteer('blur');
  const onCtx = () => releaseSteer('contextmenu');
  o.canvas.addEventListener('pointerdown', onDown); o.canvas.addEventListener('pointermove', onMove); o.canvas.addEventListener('pointerup', onUp); o.canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('pointerup', lostPtr); window.addEventListener('pointercancel', lostPtr); o.canvas.addEventListener('lostpointercapture', lostPtr);
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.addEventListener(t, onTouch, { passive: true });
  document.addEventListener('visibilitychange', onHide); window.addEventListener('blur', onBlur); o.canvas.addEventListener('contextmenu', onCtx);
  const kd = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  // ---- camera: the Moon's follow (a focus that looks ahead of the hero and eases toward it; the bend is centred on it) ----
  let introT = o.reduced || o.intro === false ? INTRO.seconds : 0, introHold = false;
  const ease3 = (k: number) => k * k * (3 - 2 * k);
  function updateCamera(dt: number) {
    if (heroReady && introT < INTRO.seconds && !introHold) introT += dt * (dn || inp.hold ? 5 : 1); // a touch finishes the swoop quickly
    const k = ease3(Math.min(1, introT / INTRO.seconds));
    const pitch = INTRO.pitch * (Math.PI / 180) * (1 - k) + PITCH * k, dist = INTRO.dist * (1 - k) + camCfg.dist * k, lookY = INTRO.lookY * (1 - k) + 0.2 * k;
    const lf = launch?.focus();
    const tx = lf ? lf.x : st.x * camXk(), tz = lf ? lf.z : Math.max(A.bounds.z0 + 2.2, st.z - AHEAD * U);
    focus.x += (tx - focus.x) * (1 - Math.exp(-FOLLOW_RATE * 1.2 * dt));
    focus.z += (tz - focus.z) * (1 - Math.exp(-FOLLOW_RATE * 1.2 * dt));
    BEND.uFocus.value.set(focus.x, focus.z);
    camPos.set(focus.x, Math.sin(pitch) * dist, focus.z + Math.cos(pitch) * dist);
    camLook.set(focus.x, lookY, focus.z);
    // a tiny idle sway at rest (the camera breathes; none while walking or in the swoop)
    if (!o.reduced && introT >= INTRO.seconds) { const still = Math.max(0, 1 - P.speed * 3); camPos.x += Math.sin(worldT * 0.45) * 0.07 * still; camPos.y += Math.sin(worldT * 0.33 + 1) * 0.05 * still; }
    const lc = launch?.camera();
    if (lc) { camPos.set(lc.pos.x, lc.pos.y, lc.pos.z); camLook.set(lc.look.x, lc.look.y, lc.look.z); }
    const ov = o.camBlend?.(dt, { pos: camPos, look: camLook, fov: cam.fov });
    if (ov) {
      camPos.copy(ov.pos); camLook.copy(ov.look);
      const f = ov.fov ?? camCfg.fov; if (Math.abs(cam.fov - f) > 1e-3) { cam.fov = f; cam.updateProjectionMatrix(); }
      BEND.uBend.value = BEND_BASE * (ov.bend ?? 1);
    } else if (o.camBlend && BEND.uBend.value !== BEND_BASE) BEND.uBend.value = BEND_BASE; // only a host that drives the camera ever changes it
    cam.position.copy(camPos);
    cam.lookAt(camLook);
  }
  BEND.uFocus.value.set(focus.x, focus.z);

  // ---- the frame ----
  const proj: TempleProj[] = [];
  let raf = 0, last = performance.now(), frames = 0, fpsAcc = 0, fps = 60, lastCalls = 0, lastTris = 0, worstMs = 0, worldT = 0;
  let dbg: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  let tele = false;
  let cpuMs = 0;
  let near = false;
  let manual = false;
  function frame(now: number) {
    if (!manual) raf = requestAnimationFrame(frame);
    const c0 = performance.now();
    const rawDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const dt = Math.min(0.05, rawDt);
    worstMs = Math.max(worstMs * 0.995, rawDt * 1000);
    fpsAcc += rawDt; frames++;
    if (fpsAcc >= 1) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
    worldT += dt;
    shN = 0;
    feed({ t: 'tick', now: performance.now(), touches: touchN, buttons: mouseButtons });
    if (dn && !sm.active) releaseSteer(sm.reason);
    if (blocked() && (dn || inp.hold) && !keys.size) releaseSteer('overlay');
    if (dn && performance.now() - dn.t > TAP.holdMs && !inp.hold) steer(dn.x, dn.y);
    // keyboard
    if (!dn && !blocked() && !goal && qaDrive) { if (qaDrive.dx || qaDrive.dz) setInp(true, qaDrive.dx, qaDrive.dz, 1); else if (inp.hold) setInp(false); }
    else if (!dn && !blocked() && !goal) {
      const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const kz = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); setInp(true, kx / l, kz / l, 1); } else if (inp.hold) setInp(false);
    }
    // the walk-up to a tapped station: steer at its stand spot (run), open it on arrival; give up when stuck
    let running = false;
    if (goal) {
      const v = steerTo({ x: st.x, z: st.z }, goal.to);
      if (blocked()) goal = null;
      else if (v.arrived || (v.dist < 0.9 && worldT - goal.t0 > 0.2)) { const id = goal.id; goal = null; setInp(false); st.vx *= 0.3; st.vz *= 0.3; o.onArrive(id); }
      else {
        goal.stuck = v.dist > goal.lastD - 0.004 ? goal.stuck + dt : 0; goal.lastD = v.dist;
        if (goal.stuck > 1.4 || worldT - goal.t0 > 14) { const id = goal.id; const near = v.dist < 2.4; goal = null; setInp(false); if (near) o.onArrive(id); }
        else { setInp(true, v.dx, v.dz, 1); running = true; }
      }
    }
    // two speeds (steer.ts): walking by default, running when the finger is pushed out (or on the walk-up)
    const want = running || ((keys.has('shift') || !!qaDrive?.run) && inp.hold) ? 1 : dn && inp.hold ? runTarget(steerL) : 0;
    runBlend = stepBlend(runBlend, want, dt * (inp.hold ? 1 : 0.6));
    const speedJ = running ? walkSpeedJ(SC.HERO_H_J) + (runSpeedJ(SC.HERO_H_J) - walkSpeedJ(SC.HERO_H_J)) * 0.65 : speedAt(runBlend, SC.HERO_H_J);
    const speedU = speedJ * U * SPEED_K; // the same on-screen ground speed as the Moon plaza (hall.ts speedKOf, measured by scripts/e2e/speed-compare.mjs)
    if (!tele && !launch?.active() && !o.freeze?.()) stepWalk(A, st, inp, dt, speedU, speedJ * U); // the ease-in uses the Moon's own rates
    if (faceT) st.face = turnToward(st.face, Math.atan2(faceT.x - st.x, -(faceT.z - st.z)), dt, 9);
    P.x = st.x; P.z = st.z; P.yaw = Math.PI - st.face;
    P.speed = Math.hypot(st.vx, st.vz);
    updateCamera(dt);

    // the hero
    player.position.set(P.x, bendY(P.x, P.z), P.z);
    player.rotation.set(runLean(P.speed / U, SC.HERO_H_J) * 0.0, P.yaw, 0, 'YXZ');
    // a door play (rocket / booth, components/temple/hallDoor.ts): the walking surface under the hero, its scale, hidden inside, and the doorway plane that clips it
    if (fx.on) {
      // (the surface height is read at the hero's place of THIS frame, not the last one's: no lag, so the feet never sink on a ramp)
      const sf = fx.at ? fx.at(P.x, P.z) : { lift: fx.lift, scale: fx.scale };
      player.position.y += sf.lift; player.scale.setScalar(sf.scale);
      if (!launch?.active()) player.visible = !fx.hide;
    }
    if (fx.clip) heroClip.set(heroClipN.set(fx.clip.nx, 0, fx.clip.nz), fx.clip.c); else heroClip.set(heroClipN.set(0, 1, 0), 1e6);
    if (fx.clip || ++clipTick % 30 === 1) player.traverse((ob) => { const m = ob as THREE.Mesh; const mt = m.material as THREE.Material | THREE.Material[] | undefined; if (!m.isMesh || !mt) return; for (const x of Array.isArray(mt) ? mt : [mt]) if (x.clippingPlanes !== heroClipArr) { x.clippingPlanes = heroClipArr; x.needsUpdate = true; } });
    if (figure && figure.root.parent === player) {
      const d = driver.step(dt, P.speed, P.yaw, figH()), rig = figure.rig;
      if (rig) { rig.setTurnRate(d.omega); rig.setMoveSpeed(d.v); if (exactSpeed) rig.loco.v = d.v; }
      figure.update(dt);
    }
    if (bodyHero) {
      const sj = P.speed / U / SPEED_K, rk = smooth(walkSpeedJ(SC.HERO_H_J), runSpeedJ(SC.HERO_H_J), sj);
      bodyHero.drive(sj < 0.3 ? 'idle' : rk > 0.5 ? 'run' : 'walk', P.speed, rk);
      bodyHero.tick(dt * (sj > 0.3 ? cycleRate(sj, SC.HERO_H_J) : 1));
    }
    if (player.visible) shadow(P.x, P.z, SC.HERO_H_U * 0.34 * (figure ? figScale() : 1));
    if (monban && monbanSpot && !monban.ownShadow) shadow(monbanSpot.x, monbanSpot.z, 0.62);
    for (const s of A.stations) shadow(s.x, s.z, 1.5);
    if (A.rocket && (hall ? hall.rocketUp() || hall.boothUp() : true)) shadow(A.rocket.x, A.rocket.z, hall?.boothUp() ? 2.6 : 3.0);
    if (hall) for (const c of HALL_COLUMNS) shadow(c.x, c.z, 1.9); // contact shadows at the column feet

    if (launch?.active()) launch.frame(dt);
    // 「のる」 shows when the hero stands within reach of the rocket (and a launch can play)
    if (hall && A.rocket && o.onNear) { const nr = !launch?.active() && !!launch?.ready() && heroReady && (hall?.rocketUp() ?? true) && Math.hypot(P.x - A.rocket.x, P.z - A.rocket.z) < ROCKET_NEAR; if (nr !== near) { near = nr; o.onNear(nr); } }
    monban?.update(worldT, o.viewerAt?.() ?? { x: P.x, z: P.z }, dt);
    env.update(worldT);
    if (!exited && !tele) { const ex = exitAt(A, P.x, P.z); if (ex && heroReady) { exited = true; o.onExit?.(ex.to); } }
    shadows.count = shN; shadows.instanceMatrix.needsUpdate = true;

    // the labels / bubble anchors
    proj.length = 0;
    for (const s of A.stations) { const p = screenB(s.x, 1.6, s.z); proj.push({ id: s.id, x: p.x, y: p.y, vis: p.z < 1, px: 0 }); }
    if (monban && monbanSpot) { const p = screenB(monbanSpot.x, monban.headTopY + 0.15, monbanSpot.z); proj.push({ id: 'monban', x: p.x, y: p.y, vis: p.z < 1, px: 0 }); }
    if (A.rocket) { const p = screenB(A.rocket.x, 3.2, A.rocket.z); proj.push({ id: 'rocket', x: p.x, y: p.y, vis: p.z < 1, px: 0 }); const b = screenB(A.rocket.x, 1.9, A.rocket.z); proj.push({ id: 'rocketbtn', x: b.x, y: b.y, vis: b.z < 1 && near, px: 0 }); }
    { const p = screenB(P.x, figH() + 0.1, P.z); proj.push({ id: 'hero', x: p.x, y: p.y, vis: p.z < 1, px: 0 }); }
    proj.push({ id: 'intro', x: 0, y: 0, vis: true, px: Math.min(1, introT / INTRO.seconds) });

    env.sky.position.copy(cam.position);
    if (dbg) { cam.position.copy(dbg.pos); cam.lookAt(dbg.look); }
    renderer.render(scene, cam);
    lastCalls = renderer.info.render.calls; lastTris = renderer.info.render.triangles;
    if (!o.light || frames % 2 === 0) o.onProject(proj);
    cpuMs += (performance.now() - c0 - cpuMs) * 0.05; // the script time of one frame (update + draw submission), a smoothed average
  }
  raf = requestAnimationFrame(frame);
  /** e2e / recordings: stop the real-time loop; `step(dt)` then runs ONE frame with exactly dt seconds (so a software-GL recording plays at the designed speed) */
  const setManual = (on: boolean) => { if (on === manual) return; manual = on; if (on) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } };
  let simNow = 0;
  const stepManual = (dt: number) => { if (!manual) setManual(true); last = simNow; simNow += dt * 1000; frame(simNow); };

  return {
    scene, renderer, cam,
    /** a tap decided by the host: walk to the station (or open it at once when the hero is there already) */
    gotoStation: (id: StationId): 'open' | 'walk' => {
      const plan = planStationTap(A, { x: st.x, z: st.z }, id);
      if (plan.type === 'open') { o.onArrive(id); return 'open'; }
      goal = { id, to: plan.to, t0: worldT, lastD: 1e9, stuck: 0 };
      return 'walk';
    },
    cancelGoal: () => { goal = null; setInp(false); },
    /** the hero's tap circle: where a tap on the hero would land (kept for tests) */
    hero: () => ({ x: st.x, z: st.z, speed: P.speed, face: st.face }),
    /** e2e: the canvas pixel of a world point (no globe bend), the same maths as the Moon plaza's screenOf (the speed comparison reads both) */
    screenOf: (x: number, y: number, z: number) => screen(x, y, z),
    /** look-development / e2e: put the hero somewhere (settled against the bounds); a pose and a still, never used by the page */
    skipIntro: () => { introT = INTRO.seconds; introHold = false; },
    /** a still of the swoop at k (0 = the first frame .. 1 = the walking view); holds there */
    setIntro: (k: number) => { introT = k * INTRO.seconds; introHold = true; },
    teleport: (x: number, z: number, face?: number) => { const p = settle(A, x, z); st.x = p.x; st.z = p.z; st.vx = st.vz = 0; if (face !== undefined) st.face = face; focus.x = st.x * camXk(); focus.z = Math.max(A.bounds.z0 + 2.2, st.z - AHEAD * U); },
    debugCam: (pos: number[] | null, look?: number[]) => { dbg = pos ? { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...(look ?? [0, 1, 0])) } : null; },
    stats: () => ({ cpuMs, intro: Math.min(1, introT / INTRO.seconds), draws: lastCalls, tris: lastTris, fps, worstFrameMs: worstMs, heroReady, hallTris: env.tris(), geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
    pick,
    /** the avatar animal: put it under the hero node (scaled to the walk variant) or remove it (null); it is animated by the world speed from then on */
    setAnimal: (an: Animal3d | null) => {
      if (figure) { figure.rig?.setMoveSpeed(0); figure.rig?.setTurnRate(0); if (figure.rig) figure.rig.loco.v = 0; figure.rig?.reset(); if (figure.root.parent === player) player.remove(figure.root); }
      figure = an; driver.reset();
      if (an) { player.clear(); an.root.position.set(0, 0, 0); an.root.rotation.set(0, 0, 0); placeFigure(); player.add(an.root); an.rig?.reset(); }
    },
    /** the walk variant (A | B); the figure is rescaled at once */
    setWalk: (v: WalkVariant) => { walkVariant = v; placeFigure(); },
    walkInfo: () => {
      const rig = figure?.rig ?? null, lp = rig?.loco.lastPose ?? null;
      return { variant: walkVariant, K: SPEED_K, figScale: figScale(), figH: figH(), speedU: P.speed, heightsPerSec: P.speed / figH(), v: rig?.loco.v ?? 0, omega: rig?.loco.omega ?? 0, cadence: rig?.loco.lastF ?? 0, clip: rig?.loco.clip ?? 'none', stance: lp ? [!!lp.stance[0], !!lp.stance[1]] : null };
    },
    /** QA: the gait follows the world speed exactly (default) or ramps by itself (the rig's own 3.5 h/s^2) */
    setExactSpeed: (on: boolean) => { exactSpeed = on; },
    /** the feet of the figure, world positions (QA: foot slide); null without a rig */
    feet: () => { const r = figure?.rig; if (!r) return null; const a = new THREE.Vector3(), b = new THREE.Vector3(); player.updateMatrixWorld(true); r.bones.footL.getWorldPosition(a); r.bones.footR.getWorldPosition(b); return { l: [a.x, a.y, a.z], r: [b.x, b.y, b.z] }; },
    setManual, step: stepManual,
    /** e2e / recordings: a scripted steering input (a unit direction in the world, dx 0 / dz 0 = let go); null = the real input again */
    driveInput: (v: { dx: number; dz: number; run?: boolean } | null) => { qaDrive = v; },
    rocket: hall?.rocket ?? null,
    /** START FLOW: the hero's node (the host adds its own figure; the world moves and turns it), its height, MONBAN, and the shell (hall / gate + sky) on or off (the fitting room is drawn alone) */
    /** START FLOW door plays: `on` = the hero's node follows these (lift, scale, hidden, doorway plane); off = the world's own */
    /** the hero turns to look at a point while it stands (a door play: facing the door); null = free */
    faceToward: (p: { x: number; z: number } | null) => { faceT = p; },
    setHeroFx: (v: { on: boolean; lift?: number; scale?: number; hide?: boolean; clip?: { nx: number; nz: number; c: number } | null; /** the walking surface as a function of the hero's place (read each frame) */ at?: ((x: number, z: number) => { lift: number; scale: number }) | null }) => { const was = fx.on; fx.on = v.on; fx.at = v.at ?? null; fx.lift = v.lift ?? 0; fx.scale = v.scale ?? 1; fx.hide = !!v.hide; fx.clip = v.clip ?? null; if (was && !v.on) { player.scale.setScalar(1); player.visible = true; } },
    player, heroH: SC.HERO_H_U, monban, setEnvVisible: (v: boolean) => { env.group.visible = v; env.sky.visible = v; if (monban) monban.group.visible = v; }, hallBuild: hall,
    /** the dais swap (lib/temple/swap.ts): the floor's cut + pit and the rocket + dais, for these levels */
    setSwap: (l: SwapLevels) => hall?.setSwap(l),
    /** the rocket launch: `start()` (false when it cannot play: the model is not in, or one is playing), `at(t)` (a still: replay to t seconds and hold), `restore()` (the host is done with the hand-over), `abort()` */
    launch: {
      ready: () => !!launch?.ready(),
      active: () => !!launch?.active(),
      start: () => !!launch && launch.start({ pos: { x: camPos.x, y: camPos.y, z: camPos.z }, look: { x: camLook.x, y: camLook.y, z: camLook.z } }),
      at: (t: number) => !!launch && launch.at(t, { pos: { x: camPos.x, y: camPos.y, z: camPos.z }, look: { x: camLook.x, y: camLook.y, z: camLook.z } }),
      restore: () => launch?.restore(),
      abort: () => launch?.abort(),
      state: () => launch?.state() ?? null,
    },
    area: A.id,
    dispose: () => {
      gone = true;
      cancelAnimationFrame(raf); ro.disconnect();
      o.canvas.removeEventListener('pointerdown', onDown); o.canvas.removeEventListener('pointermove', onMove); o.canvas.removeEventListener('pointerup', onUp); o.canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('pointerup', lostPtr); window.removeEventListener('pointercancel', lostPtr); o.canvas.removeEventListener('lostpointercapture', lostPtr);
      for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.removeEventListener(t, onTouch);
      document.removeEventListener('visibilitychange', onHide); window.removeEventListener('blur', onBlur); o.canvas.removeEventListener('contextmenu', onCtx);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      launch?.dispose(); bodyHero?.dispose(); env.dispose(); monban?.dispose(); shGeo.dispose(); shMat.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
export type TempleWorld = ReturnType<typeof createTempleWorld>;

