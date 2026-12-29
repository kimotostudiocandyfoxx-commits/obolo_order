import * as THREE from 'three';
import { CAM, DEG, BUDGET, type SeatPose } from '@/lib/moon3d/params';
import { friendColour, type Picked } from '@/lib/moon3d/orbits';
import { followTarget, stepFollow, type Project } from '@/lib/moon3d/batiFollow';
import { AHEAD, CAM_J, FIG, JUP_BEND, FOLLOW_RATE, FR_IN, FR_OUT, FULL_HEADS, HERO_H, HOVER_Y, NOTICE, NOTICE_OUT, RISE_RATE, SPEED, TAP, U, aspectFov, MOON_SPEED_MULT, BATI_CAP } from '@/lib/moon3d/feel';
import { placeFriend } from '@/lib/moon3d/placement';
import { dashTo, pushOutOf, stepMeadow, type Friend, type MeadowInput, type MeadowState, type Solid } from '@/lib/meadow/world';
import { BOB, BOB_RATE, FIG_DROP, SINK_Y } from '@/lib/moon3d/feel';
import { appearScale } from '@/components/meadow/plazaFx';
import { SOFA_YAW, type SofaVariant } from '@/lib/moon3d/sofaGlb';
import { domeWanted, ease, initial, othersHidden, reduce, type MoonEvent, type MoonState, type Phase } from '@/lib/moon3d/stateMachine';
import { CHAT, batiShadowK, chatViewShift, stepProgress } from '@/lib/moon3d/chatFlow';
import { HIDE_S, chatDistFor, circlesOfSolids, detourOffset, hideSchedule, pickChatCamera, type HideFig } from '@/lib/moon3d/chatCam';
import type { Target } from '@/lib/moon3d/tapLogic';
import { pathLeft, planPath, sitSpeed, stepToward, type P2 } from '@/lib/moon3d/walk';
import { DOME, WALK_R } from '@/lib/moon3d/params';
import { BATI_H, batiFormFromQuery, batiSizeFromQuery, createBati, createPlayerAvatar, type Avatar } from './avatar';
import { createMoonBodyHero, createMoonHero, type MoonBodyHero } from './heroRender';
import { TRAIL_RUN_S, TRAIL_WALK_S, createMoonFx } from './jupFx';
import { MOON_FLOAT as MF } from '@/lib/trip3d/moonFriendKits';
import type { HeroSource } from '@/lib/moon3d/friendSource';
import { effectiveSource, type FriendSource } from '@/lib/moon3d/friendSource';
import { createJupiterKitFriends, type KitFriends } from './friendRender';
import type { HeadAsset } from '@/lib/user/head3d';
import type { BodyProfile } from '@/lib/trip3d/moonWalk';
import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from '@/lib/memberColor/robeRecolour';
import { createGlassDome, type GlassDome } from './glassDome';
import { DOME_THEMES } from '@/lib/bluena/domeThemes';
import type { TypeSet } from '@/lib/bluena/planetariumTheme';
import { createDomeBrowser, type BrowseEvent, type DomeBrowser } from './DomeBrowser';
import type { CollectionSource } from '@/lib/moon3d/domeBrowse';
import { dabTex, jupiterTex, rng, skyTex, toonMat } from './paint';
import { buildSofa, buildSofaGlb, type SofaBuild } from './SofaModel';
import { setObstacles } from '@/lib/moon3d/walk';
import { HERO_LEAN, scaleFor } from '@/lib/moon3d/scale';
import { releasedPlanets, pickSky, skyDrift, withSky, skyTapAllowed, type SkyPlanet } from '@/lib/moon3d/planets';
import { attachSwipeLeave } from './swipeAttach';
import { RUN, idleRun, startRun, stepRun, stopPointFor, type RunState } from '@/lib/moon3d/autoRun';
import { planRun, segDist } from '@/lib/moon3d/autoRun';
import { SHOT, angDiff, faceOfYaw, pickTwoShot, stageGeo, twoShotHide, twoShotRig, type Art, type ShotPick } from '@/lib/moon3d/twoShot';
import { initialSteer, stepSteer, steerText, type PtrType, type SteerEvent } from '@/lib/moon3d/steerInput';
import { STEER, cycleRate, runLean, runSpeedJ, runTarget, smooth, speedAt, stepBlend, walkAmt, walkSpeedJ } from '@/lib/moon3d/steer';
import { holdWander, newWander, stepWander, wanderPos, wanderSpeedJ, type Wander } from '@/lib/moon3d/wander';
import { MOON_FLOAT, MOON_FRIEND } from '@/lib/trip3d/moonFriendKits';
import { BEND, bend, bendY } from '@/components/meadow/look';
import { createGround, type Ground } from './ground';
import { createSummonPad, type PadEvent, type SummonPad } from './SummonPad';
import type { ShellData } from './shellGlb';
import { buildRocket, type RocketBuild, type RocketData } from './rocketModel';
import { createRocketPlay } from './rocketPlay';
import { createAnimalHero, HERO_FIG_H, type AnimalHero, type HeroSpecIn } from './animalHero';
import { createAnimalFriends, type AnimalFriends } from './animalFriends';
import type { AvatarSpec } from '@/lib/avatar/spec';
import type { ArrEvent } from '@/lib/moon3d/arrival';
import { createRocketFx, type RocketFx } from './rocketFx';
import { POOF, poofSpots } from '@/lib/moon3d/poof';
import { getBrushCover, type BrushCover } from './brushCover';
import { DEFAULT_PALETTE } from '@/lib/moon3d/brushCover';
import { PLANETS } from '@/lib/planet/planets';
import { createPlacementWorld, type PlaceWorld } from './placementWorld';
import { createFurnitureWorld, type FurnitureWorld, type FlyingItem } from './furnitureWorld';
import { furnitureById, spotOf, standPoint, type FurnitureState } from '@/lib/moon3d/furniture';
import { spotById, type Catalog } from '@/lib/moon3d/itemPlacement';
import type { PlacementController } from '@/lib/moon3d/placementController';
import { avoidRocket, detourPath, rocketColliderR, rocketPlaceFor, rocketSolid, screenClass, ROCKET, type RocketPlace } from '@/lib/moon3d/rocket';
import { PAD, PICK_CAM, padFocus, padCamOffset, padHeroSlot, padPickDist, RIM_DWELL, RIM_STOP_SPEED, nearPadRim, outsidePad, padColliderR, padExitSpot, padFriendSpot, padGap, dwellIdle, dwellStep, PORTRAIT_PAN, START_X, avoidPad, isPortraitView, onPad, type PadVariant, type PickerMode } from '@/lib/moon3d/summon';
import { SKY_BOT } from '@/lib/bluena/skyLook';
import { createBluenaFollower } from './bluenaModel';
import { lightsWant, scrimAlpha, stepLights } from '@/lib/bluena/cinema';
import { BLUENA_PICK_PX, PRESENT_LIFT, bluenaWins } from '@/lib/moon3d/bluena';
import type { CraterMode, FloorId } from '@/lib/moon3d/groundOpts';

/**
 * The 3D Moon plaza scene: ground with a few craters, a starry sky with the planet-jump planets (Jupiter), the crescent sofa + table (SofaModel.tsx, replaceable), the player
 * (real avatar, walks or floats), Bati as the companion, friends flying on orbits, and the glass dome + projector (glassDome.ts).
 * Flat toon look, no glow / bloom. All GPU objects are built (and shaders compiled) once at start; transitions allocate nothing.
 */
/** x, y: the head top (badge / bubble anchor); cx, cy: the figure centre (the hit-test point); px: the figure's height on screen */
export type Proj = { id: string; x: number; y: number; cx: number; cy: number; vis: boolean; px: number; /** the tap circle's radius on screen, px */ r?: number };
export type WorldOpts = {
  canvas: HTMLCanvasElement;
  light: boolean;
  /** ?move=walk|float: how the AVATAR hero moves; the Moon-bodied hero (hero 'moon') always floats */
  move: 'walk' | 'float';
  /** ?hero=moon (default: the Moon friend body with the player's head, floating) | avatar (the walking Planet-mini avatar) */
  hero: HeroSource;
  forceDome: boolean;
  standIn: boolean;
  /** 'glb' = the real Tripo sofa + ring (preloaded by the page), 'placeholder' = the lathe crescent */
  sofa: 'glb' | 'placeholder';
  /** which real sofa: a | b (?sofa=a|b) */
  sofaVariant: SofaVariant;
  /** ?floor=1..5 and ?crater=a|b|c|none (lib/moon3d/groundOpts.ts) */
  floor: FloorId;
  crater: CraterMode;
  /** where the flying friends come from (lib/moon3d/friendSource.ts) */
  friendSource: FriendSource;
  /** ?fscale: one multiplier on the figures and every size-derived number (scale.ts scaleFor); ?cam=near: the camera distance / fscale */
  fscale: number;
  /** far heads of the walking friends: 'lod' (default: real 3D heads, the nearest `realHeads` full, the rest decimated), 'bake' (Jupiter's baked head cards), '3d' (all full) */
  heads?: 'lod' | 'bake' | '3d';
  realHeads?: number;
  /** ?body=3000: the 3000-triangle Moon body for every figure (prepared LOD, off by default) */
  bodyUrl?: string;
  camNear: boolean;
  /** the house lights' scrim (0..1 opacity; the host paints it: a dark layer over the plaza while the hero sits and the dome rises, and the reverse on leaving). Called only when it changes. */
  onLights?: (alpha: number) => void;
  member: string;
  /** stage 3B (?core=1 only): the member's own generated head (core DTO, fit registered) for the hero, and the friends' by user id; absent = today's stand-in heads */
  heroHead?: string | null;
  /** the hero's robe colour (hex of the member colour) from the core; null = the texture's red */
  heroRobe?: { color: MemberColorId; style: RobeStyle } | null;
  /** stage 3B: ?body=fig draws the body modelled from the 2D figure body for the hero and the friends (the Moon body stays the default until it is accepted) */
  bodyProfile?: BodyProfile;
  friendHeads?: Record<string, HeadAsset>;
  /** stage 3B: every friend's member colour + robe style by user id (friends without a generated head too) */
  friendRobes?: Record<string, { color: MemberColorId; style: RobeStyle }>;
  pics: string[];
  /** the seated view: folders of round thumbnails ('folders', default) or the old arc of pictures ('arc'); null source = the arc */
  browse?: { /** the layered sky backdrop (the big 3D planet at the bottom); onPick = a swipe chose a planet, onLocked = it wanted a locked one */ sky?: { onPick: (id: string) => void; onLocked: () => void; startId?: string } | null; source: CollectionSource | null; /** the member's own edit of the library (the sofa saves it to the core: lib/bluena/sofaLink.ts) */ onLibrary?: (prev: CollectionSource, next: CollectionSource) => void;  /** the planetarium type direction (seated planet space) */ pl?: TypeSet | null; reduced: boolean; onEvent: (e: BrowseEvent) => void };
  dpr: number;
  onPhase: (p: Phase) => void;
  /** the hero's run to a chat friend ended without a chat (a press / the 6 s limit): the page forgets the chat it had started */
  onChatCancel?: () => void;
  /** the friend chat is the duo two-shot (default): the hero runs up BESIDE the friend and the camera comes to the duo chat's composition (lib/moon3d/twoShot.ts); false = the old first-person chat. `artOf` = the friend's flat figure's painted rows (head / boots), as the chat measures them */
  twoShot?: { on: boolean; artOf: (userId: string) => Art; /** the hero's own flat figure's rows: the rig sizes the pair on the mean of the two (both flat figures stand on the same slots) */ heroArt?: () => Art };
  onTap: (t: Target) => void;
  /** the planet-jump sky planets (lib/moon3d/planets.ts): on (default) / off (?jump=off), and still (no drift) */
  jump?: { on: boolean; still?: boolean };
  /** the page tells the world a modal (the planet picker) is open: the sky does not answer a press */
  skyBlocked?: () => boolean;
  /** the friend whose card (bubble) is up: Jupiter's st.preview (set when the dash to the friend arrives, cleared 7 units away) */
  onPreview: (userId: string | null) => void;
  onProject: (list: Proj[]) => void;
  /** the summon pad (lib/moon3d/summon.ts): null / omitted = no pad (?summon=0) */
  /** the decorative Moon rocket at the left of the sofa (?rocket=0 / a failed load = null): a solid, idles, not interactive */
  rocket?: { /** ?rocketat= override */ override: RocketPlace | null; reduced: boolean; /** a tap on the rocket walks the hero in through the back door (?rocketenter=0 = off) */ enter: boolean; /** ?rocketlaunch=1: after the hero is in, the hull lifts off and flies toward a planet */ launch: boolean; /** the seam: called when the launch has faded the scene (planet id) */ onLaunchComplete?: (planetId: string, palette: string[]) => boolean | void; /** the hero is inside the shut rocket with no destination (a tap on the rocket): open the destination card (Moon3DLab); cf. rocket.launch(id) / rocket.tap() to let the hero out */ onInside?: () => void } | null;
  /** ?place=1: the placed decorative items (components/moon3d/placementWorld.ts); omitted / null = the plaza is exactly as before */
  place?: { controller: PlacementController; catalog: Catalog; reduced: boolean } | null;
  /** the Moon's default FURNITURE (lib/moon3d/furniture.ts, components/moon3d/furnitureWorld.ts): the 8 planet-linked pieces round the sofa, in their state (awake / sleeping); omitted / null = no furniture */
  furniture?: { states: Record<string, FurnitureState>; layout?: import('@/lib/moon3d/furnitureLayout').FurnLayout; reduced: boolean } | null;
  /** the Moon ARRIVAL (lib/moon3d/arrival.ts; the rocket from the Earth Temple lands, the animal walks out, the controls come): omitted = the plaza opens as usual. `spec` = the user's animal x colour x look x robe (null = the plaza's own hero walks out) */
  /** the unified 3D ANIMAL hero (lib/avatar/load.ts: animal x colour x look x robe; Moon hero lane): the plaza hero IS this animal, skeleton-driven (also the figure that walks out of the arrival's rocket). null / omitted = the kit's Moon body with the member's head (legacy avatars, no profile); a failed load falls back to it too */
  heroAnimal?: HeroSpecIn | null;
  /** friends that are unified 3D animals, by user id (memberLookOf tier animal3d): the nearest `liveAnimals` (default 2, light 1: each live one is ~11.5k triangles, the plaza budget is 65k) are live skinned animals, the rest billboards of their avatarThumb; others keep the kit body */
  friendAnimals?: (userId: string) => AvatarSpec | null;
  liveAnimals?: number;
  arrival?: { spec: { animal?: string | null; colour?: string | null; look?: string | null; robe?: string | null } | null; planet: string; reduced: boolean; onEvent?: (ev: ArrEvent | 'begin') => void } | null;
  summon?: { variant: PadVariant; picker: PickerMode; reduced: boolean; onEvent: (e: PadEvent) => void; shell?: ShellData | null } | null;
};

export function createMoonWorld(o: WorldOpts) {
  const SC = scaleFor(o.fscale, o.friendSource === 'moonWalk' ? 'walk' : 'float');
  const camDist = o.camNear ? CAM_J.dist / SC.fs : CAM_J.dist;
  const renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(o.dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.localClippingEnabled = true; // the rocket's doorway clips the hero walking in (one plane on its materials, far away unless the entrance plays)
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
  // the bent ground (like Jupiter's) hides everything below the camera's pitch, so the sky is tilted down: what is painted 22-54 deg up (stars, deep blue) is what shows above the curved horizon
  const SKY_TILT = -0.6;
  sky.rotation.x = SKY_TILT;
  scene.add(sky);
  // stars: flat four-point dabs, a fixed pixel size (one draw)
  const starN = o.light ? 220 : 420, starPos = new Float32Array(starN * 3), sr = rng(5);
  for (let i = 0; i < starN; i++) { const a = sr() * Math.PI * 2, el = (0.04 + sr() * 0.9) * (Math.PI / 2), R = 380; starPos.set([Math.cos(a) * Math.cos(el) * R, Math.sin(el) * R, Math.sin(a) * Math.cos(el) * R], i * 3); }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starTex = dabTex();
  const starMat = new THREE.PointsMaterial({ map: starTex, color: '#fff6dc', size: 9, sizeAttenuation: false, transparent: true, alphaTest: 0.2, depthWrite: false, fog: false });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  stars.renderOrder = -9;
  stars.rotation.x = SKY_TILT;
  scene.add(stars);
  // the planet-jump planets (lib/moon3d/planets.ts): flat painted discs far away in the sky (the Earth that hung here is gone: it is not a destination). Plaza view only (faded out on the sofa / in the chat)
  type SkyObj = { p: SkyPlanet; mat: THREE.MeshBasicMaterial; mesh: THREE.Mesh; x: number; y: number; rPx: number; vis: boolean };
  const skyObjs: SkyObj[] = (o.jump?.on === false ? [] : releasedPlanets()).map((p) => {
    const fallback = jupiterTex();
    const mat = new THREE.MeshBasicMaterial({ map: fallback, transparent: true, depthWrite: false, fog: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(p.sky.size, p.sky.size), mat);
    mesh.renderOrder = -8;
    scene.add(mesh);
    new THREE.TextureLoader().load(p.icon, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.needsUpdate = true; fallback.dispose(); });
    return { p, mat, mesh, x: 0, y: 0, rPx: 0, vis: false };
  });
  // the Jupiter globe bend (components/meadow/look.ts BEND / bend / bendY, the same shader patch): the ground, the sofa / ring / table, the dome, the friends' kit and the shadows are bent in
  // the shader; the player, Bati and the Bluena sprite are placed at bendY. Jupiter's constant 0.011 is per Jupiter unit: in avatar heights
  // the same curve is 0.011 * HERO_H (a point d avatar heights from the focus drops 0.011 * 2.9 * d^2).
  BEND.uBend.value = JUP_BEND * HERO_H;
  const ground: Ground = createGround({ floor: o.floor, crater: o.crater, light: o.light });
  scene.add(ground.group);
  void ground.ready.then(() => recompile());

  // ---- sofa + table, Bluena ----
  const sofa: SofaBuild = (o.sofa === 'glb' ? buildSofaGlb(o.sofaVariant, (m, k) => bend(m, k), SC.HERO_H_U) : null) ?? buildSofa();
  setObstacles(sofa.obstacles);
  scene.add(sofa.group);
  // the Bluena: NEW (default) = the 3D moonstone orb on its cloud FOLLOWING Bati (a set) and hovering at the table while the hero lies on the sofa
  const bluObj = createBluenaFollower({ light: o.light });
  const bluena: THREE.Object3D = bluObj.group;
  scene.add(bluena);

  // ---- the summon pad (components/moon3d/SummonPad.tsx): 3 draws (stone, vision, holograms) ----
  let pad: SummonPad | null = null;
  let padK = 0; // 0..1 while the picker is up: the camera comes in and looks at the pad

  // ---- blob shadows (one instanced draw) ----
  const SH_MAX = o.place ? 40 : 24; // ?place=1 adds up to 12 item shadows
  const shGeo = new THREE.CircleGeometry(0.5, 14);
  shGeo.rotateX(-Math.PI / 2);
  const shMat = bend(new THREE.MeshBasicMaterial({ color: '#4a3f52', transparent: true, opacity: 0.26, depthWrite: false }), 'sh');
  const shadows = new THREE.InstancedMesh(shGeo, shMat, SH_MAX);
  shadows.frustumCulled = false;
  shadows.renderOrder = 1;
  scene.add(shadows);
  const mat4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v3a = new THREE.Vector3(), v3b = new THREE.Vector3();
  let shN = 0;
  const shadow = (x: number, z: number, sx: number, sz = sx) => { if (shN < SH_MAX) shadows.setMatrixAt(shN++, mat4.compose(v3a.set(x, 0.02, z), q0, v3b.set(sx, 1, sz))); };

  pad = o.summon ? createSummonPad({
    variant: o.summon.variant, shell: o.summon.shell, light: o.light, reduced: o.summon.reduced, picker: o.summon.picker, scene, cam, figH: SC.FRIEND_H_U,
    screen: (x, y, z) => screenB(x, y, z),
    pxAt: (x, y, z) => pxPerUnit(cam.position.distanceTo(v3a.set(x, y + bendY(x, z), z))),
    onEvent: (e) => { if (e.type === 'confirm' && e.entry.kind === 'friend') ensureFriend(e.entry.id); o.summon?.onEvent(e); },
  }) : null;

  // ---- the Moon rocket (components/moon3d/rocketModel.ts): 5 draws, a solid, a tiny idle; its plays (the entrance, the launch) are components/moon3d/rocketPlay.ts ----
  // its place depends on the screen (a portrait phone sees only the near-left corner of the ring: lib/moon3d/rocket.ts); `rocketAt` is the current one and the solid below follows it
  const rocketClass = () => (typeof window !== 'undefined' ? screenClass(window.innerWidth, window.innerHeight) : 'wide');
  const rocketAt: RocketPlace = o.rocket ? { ...rocketPlaceFor(rocketClass(), o.rocket.override) } : { x: 0, z: 0, h: 1 };
  // the model arrives later (api.addRocket): until then the collider and the friends' avoidance already hold its place, nothing is drawn and a tap on it does nothing
  let rocket: RocketBuild | null = null;

  // ---- dome ----
  const seats: SeatPose[] = sofa.seats;
  let domeRef: GlassDome | null = null;
  const browser: DomeBrowser | null = o.browse?.source ? createDomeBrowser({ rowDrop: o.browse?.sky ? (w: number, h: number) => { const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('rowdrop'); if (q != null && q !== '') return Number(q); const wide = w >= h * 0.8; return wide ? SKY_BOT.rowDropWide : SKY_BOT.rowDrop; } : 0, soloLabel: !!o.browse?.sky, pl: o.browse?.pl ?? null, feather: true, theme: DOME_THEMES[1], decorate: (m) => bend(m, 'dome'), host: o.canvas.parentElement ?? document.body, source: o.browse.source, onLibrary: o.browse.onLibrary, gaze: seats[0].gaze, eye: seats[0].eye, project: (x, y, z) => screenB(x, y, z), onEvent: (e) => { if (e.type === 'ui') domeRef?.setFolder(e.ui.focus.count, e.ui.focus.id); o.browse?.onEvent(e); }, light: o.light, reduced: o.browse.reduced }) : null;
  const dome: GlassDome = createGlassDome({ sky: o.browse?.sky, reduced: o.browse?.reduced, browser, decorate: (m) => bend(m, 'dome'), pics: o.pics, gaze: seats[0].gaze, eye: seats[0].eye, tableTop: sofa.tableTop, light: o.light });
  domeRef = dome;
  scene.add(dome.group);
  let picsReady: Promise<void> | null = null;
  const loadPics = () => (picsReady ??= dome.load(renderer));


  // ---- player, Bati ----
  const player = new THREE.Group(); player.name = 'moon-hero'; // named so a still can put a debug camera in front of the hero (look tour)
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
    const bx = sofa.obstacles.box ?? { hx: 1.55, hz: 0.9 };
    solids.push({ x: 0, z: 0, yaw: SOFA_YAW, half: (bx.hx - bx.hz) * HERO_H, r: (bx.hz + 0.3) * HERO_H });
    const t = sofa.obstacles.table;
    solids.push({ x: t.x * HERO_H, z: t.z * HERO_H, yaw: 0, half: 0, r: (t.r + 0.3) * HERO_H });
  } else solids.push({ x: 0, z: -1.0 * HERO_H, yaw: 0, half: 0.9 * HERO_H, r: 1.0 * HERO_H });
  // the summon pad is a SOLID round obstacle too: the hero slides round the shell's rim and can never stand inside it (stepMeadow's push-out runs every frame, so teleports and the start are resolved too; the chat's run / camera detours read the same list)
  const rocketSol = o.rocket ? rocketSolid(rocketAt, SC.HERO_R * U) : null;
  if (rocketSol) solids.push(rocketSol);
  const placeW: PlaceWorld | null = o.place ? createPlacementWorld({ scene, renderer, decorate: (m, k) => bend(m, k), controller: o.place.controller, catalog: o.place.catalog, solids, hero: HERO_H, walkerR: SC.HERO_R * U, shadow, project: (x, y, z) => screenB(x, y, z), reduced: o.place.reduced }) : null;
  const furnW: FurnitureWorld | null = o.furniture ? createFurnitureWorld({ scene, camera: cam, decorate: (m, k) => bend(m, k), solids, hero: HERO_H, walkerR: SC.HERO_R * U, shadow, project: (x, y, z) => screenB(x, y, z), states: o.furniture.states, layout: o.furniture.layout, reduced: o.furniture.reduced }) : null;
  /** the hero's auto-walk to a piece (the launch's first step): waypoints round the obstacles to the stand point, then a turn to face the piece; `done` once arrived, `cancel` if the member steers / a chat or the picker takes over */
  let fwalk: { wp: { x: number; z: number }[]; i: number; v: number; stall: number; face: { x: number; z: number }; done: () => void; cancel: () => void } | null = null;
  let animalHero: AnimalHero | null = null; // the unified 3D animal hero (heroKind 'animal'): its rig is driven in the frame from P.speed / P.yaw
  let hLastX = 0, hLastZ = 0; // the hero's position at the last frame (the animal's gait follows the ground really covered)
  let heroFadeIn = 1; // 0 -> 1 when the hero's model arrives (no pop)
  let play: ReturnType<typeof createRocketPlay> | null = null; // created once the hero, the camera and the fx exist (below)
  // the launch's brush cover (components/moon3d/brushCover.ts): a full-screen canvas over the page, created when the first launch starts
  let brush: BrushCover | null = null;
  const brushCover = () => (brush ??= getBrushCover({ reduced: o.rocket?.reduced }));
  const palettes = new Map<string, string[]>();
  // the hand-over poof's puffs (lib/moon3d/poof.ts): their own instanced draw, only while any is alive
  const poofFx: RocketFx | null = o.twoShot?.on ? createRocketFx(scene, (m, k) => bend(m, k)) : null;
  const rocketFx: RocketFx | null = o.rocket?.launch || o.rocket?.enter ? createRocketFx(scene, (m, k) => bend(m, k)) : null; // the launch's painted puffs and stars (components/moon3d/rocketFx.ts): 2 draws while any is alive
  if (o.summon) solids.push({ x: PAD.x * HERO_H, z: PAD.z * HERO_H, yaw: 0, half: 0, r: padColliderR(SC.HERO_R * U) * HERO_H });
  /** where the player starts: south of the centre, so the near friends are in the first view (Jupiter's start is south of My Tree too) */
  const START = { x: START_X / U, z: 15 }; // a little right of the centre line (lib/moon3d/summon.ts START_X): the summon pad stands diagonally right of the sofa
  const st: MeadowState = { t: 0, x: START.x, z: START.z, face: 0, vx: 0, vz: 0, trees: [], friends: [], dash: null, collected: [], atGate: false, preview: null, speedMul: o.hero === 'moon' ? MOON_SPEED_MULT : 1, seq: 0, solids };
  const P = { x: st.x * U, z: st.z * U, yaw: Math.PI, speed: 0, lean: 0 };
  player.position.set(P.x, 0, P.z);
  const B = { x: P.x + 1.2, z: P.z + 0.8, yaw: Math.PI, face: false };
  let avatarReady = false;
  // 'moonBody' (default): the standing walk / run Moon body with the player's head; 'avatar': the old walking avatar; 'moon': the floating body (always glides)
  let heroKind: 'moon' | 'moonBody' | 'avatar' | 'animal' = o.hero === 'moon' ? 'moon' : o.hero === 'avatar' ? 'avatar' : o.heroAnimal && o.friendSource === 'moonWalk' ? 'animal' : 'moonBody';
  const heroAnimalWanted = heroKind === 'animal';
  /** QA read-out of the hero figure (the arrival's old `fig` shape): drawn, the rig's clip / speed, triangles, pose */
  function heroInfo() {
    const f = animalHero?.fig.info();
    return { shown: player.visible && avatarReady, kind: heroKind, wanted: heroAnimalWanted, clip: f?.clip ?? '', v: f?.v ?? 0, omega: f?.omega ?? 0, tris: f?.tris ?? 0, emote: f?.emote ?? false, speed: P.speed, figH: HERO_FIG_H * (play?.heroScale() ?? 1), feet: animalHero?.fig.feet() ?? null, draws: player.visible && animalHero ? 1 : 0, x: player.position.x, y: player.position.y, z: player.position.z, yaw: player.rotation.y, scale: player.scale.x };
  }
  let bodyHero: MoonBodyHero | null = null;
  let forceGait: 'idle' | 'walk' | 'run' | null = null; // test hook: play a gait with the hero standing still
  let moveMode: 'walk' | 'float' = heroKind === 'moon' ? 'float' : o.move;
  /** the Moon hero is the friends' figure (0.7 avatar heights): Bati and the follow offsets keep their proportion to the player */
  /** Bati is at most BATI_CAP of the player's height: its model is BATI_H (0.85) of an avatar height at scale 1 */
  const BATI_SIZE = batiSizeFromQuery();
  const BK = (BATI_CAP * BATI_SIZE) / BATI_H;
  let HK = SC.HERO_H_U;
  void (async () => {
    if (heroKind === 'animal') {
      const h = o.heroAnimal ? createAnimalHero(o.heroAnimal) : null;
      if (h && (await h.ready)) { animalHero = h; avatar = h; player.add(h.root); avatarReady = true; heroFadeIn = 0; hLastX = P.x; hLastZ = P.z; recompile(); return; }
      console.warn('moon3d: the 3D animal hero could not be built: using the kit stand-in body');
      h?.dispose(); heroKind = 'moonBody';
    }
    if (heroKind === 'moon') {
      const h = createMoonHero(o.member, cam, o.friendSource === 'standin' ? 'coded' : 'glb', SC.floatS_U, o.bodyUrl);
      if (await h.ready) { avatar = h; player.add(h.root); avatarReady = true; recompile(); return; }
      console.warn('moon3d: the Moon hero could not be built (its head did not load): using the walking avatar');
      h.dispose();
      heroKind = 'avatar'; moveMode = o.move; st.speedMul = 1; batiInner.scale.setScalar(HK * BK);
    }
    if (heroKind === 'moonBody') {
      let h = createMoonBodyHero(o.member, cam, SC.S_U, undefined, o.heroHead ?? undefined, o.bodyProfile, o.heroRobe);
      if (o.heroHead && !(await h.ready)) { console.warn('moon3d: the member\'s own head did not load: using the stand-in head'); h.dispose(); h = createMoonBodyHero(o.member, cam, SC.S_U, undefined, undefined, o.bodyProfile, o.heroRobe); }
      if (await h.ready) { bodyHero = h; avatar = h; player.add(h.root); avatarReady = true; recompile(); return; }
      console.warn('moon3d: the standing Moon body could not be built: using the walking avatar');
      h.dispose();
      heroKind = 'avatar';
    }
    const a = await createPlayerAvatar(o.member, o.standIn);
    avatar = a; player.add(a.root); avatarReady = true; recompile();
  })();
  /** the Bati's stable anchor for a follower (the Bluena's cloud): world position of its feet, facing yaw (radians, +z forward = atan2(dx,dz)), uniform scale of the Bati and its forward unit vector */
  const batiAnchor = () => ({ x: bati.position.x, y: bati.position.y, z: bati.position.z, yaw: bati.rotation.y, scale: HK * BK, fwd: { x: Math.sin(bati.rotation.y), z: Math.cos(bati.rotation.y) }, present: batiPres });
  let travelYaw = 0; // the way Bati last travelled (the Bluena trails behind it)
  let batiTick: (dt: number) => void = () => {}, batiDispose: () => void = () => {}, batiError: string | null = null;
  batiInner.scale.setScalar(HK * BK);
  let batiMove: ((s: number) => void) | undefined, batiPresent: ((k: number) => void) | undefined, batiSway: ((ax: number, az: number) => void) | undefined, batiPres = 0, batiVx = 0, batiVz = 0;
  void createBati(batiFormFromQuery()).then((b) => { batiInner.add(b.root); batiReal = b.real; batiError = b.error; batiTick = b.tick; batiDispose = b.dispose; batiPresent = b.present; batiSway = b.sway; batiMove = b.move; if (b.carries) bluena.visible = false; /* the Moon Bati carries the Bluena */ recompile(); });
  // float mode (?move=float): flat white dabs drifting at the feet
  const fN = 10, fPos = new Float32Array(fN * 3);
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fTex = dabTex();
  const fDabs = new THREE.Points(fGeo, bend(new THREE.PointsMaterial({ map: fTex, size: 0.1, sizeAttenuation: true, transparent: true, depthWrite: false, alphaTest: 0.2 }), 'fd'));
  fDabs.frustumCulled = false;
  fDabs.visible = o.move === 'float' && o.hero !== 'moon' && !o.light;
  scene.add(fDabs);

  // ---- friends: the Jupiter simplified kit, Jupiter's placement / rise / facing rules ----
  const source = effectiveSource(o.friendSource);
  const moonKit = source !== 'jupiterKit';
  const kitFriends: KitFriends = createJupiterKitFriends(renderer, 16, (m, key) => bend(m, key), source, o.bodyUrl, { heads: o.heads, realHeads: o.realHeads ?? (o.light ? 2 : undefined), ...(o.friendHeads ? { coreHeads: o.friendHeads } : {}), ...(o.friendRobes ? { friendRobes: o.friendRobes } : {}), ...(o.bodyProfile ? { profile: o.bodyProfile } : {}) });
  scene.add(kitFriends.group);
  const animalFr: AnimalFriends | null = o.friendSource === 'moonWalk' && o.friendAnimals ? createAnimalFriends(scene, { specOf: o.friendAnimals, liveMax: o.liveAnimals ?? (o.light ? 1 : 2) }) : null;
  const hv = new THREE.Vector3();
  // owner 12/21: the Moon's own brush dust / rise-in looked meh: the default is now JUPITER's brush effects (jupFx.ts); ?lift=old / ?lift=always keep the Moon's own for comparison
  const mfx = createMoonFx({ scene, cam, light: o.light });
  kitFriends.group.frustumCulled = false;
  // the friends' real-head meshes are made the first time a friend is near: make (and compile) the pool now, off screen and tiny, so the chat's first near friend never stalls a frame on a shader compile
  void kitFriends.ready.then(() => {
    const warm = [0, 1].map((i) => ({ x: 0, y: -80, z: 0, face: 0, s: 0.001, accent: '#ffffff', userId: `warm${i}`, id: -1 - i, d: 0, flap: 1, ph: 0 }));
    kitFriends.update(warm, 0, cam);
    recompile();
  });
  type FObj = { wd: Wander | null; wr: () => number; liftK: number; userId: string; f: Friend; band: string; colour: string; k: number; yaw: number; leaving: boolean; noticed: boolean; frozen: boolean; w0: number; /** the drawn figure (avatar heights): kit y, scale, tap-circle centre height and radius */ dx: number; dy: number; dz: number; ds: number; dcy: number; dr: number };
  const fobjs = new Map<string, FObj>();
  const byId = new Map<number, FObj>();
  let idSeq = 1;
  const kitList: Parameters<KitFriends['update']>[0] = [];
  const kitPool: Parameters<KitFriends['update']>[0] = [];
  const DOME_J = DOME.r * HERO_H; // the glass dome in Jupiter units: no friend circle may touch it (placement.ts)
  let worldT = 0;
  const walkFriends = o.friendSource === 'moonWalk';
  let bodyCompiled = false;
  let showAll = false; // test hook: every friend risen (the worst case for the budget)
  const faceCam = new Set<string>();
  /** the friend in a chat now (frozen in place, never hidden) */
  let chatId: string | null = null;
  /** which friends exist: the ring's pick (lib/moon3d/orbits.ts) in order; new ones get Jupiter-rule anchors, gone ones sink away */
  let wantSet = new Set<string>();
  let padLastX = 0, padLastZ = 0;
  let padDwellS = dwellIdle(); // the rim-dwell trigger: disarmed while the picker is up / after it, re-armed once the hero has left the zone (summon.ts dwellStep)
  let glideAt = 0; // when the chat glide began (ms): the hand-over never waits for the hero longer than 12 s
  let padClosedAt = -1e9; // when the picker last closed (ms): neither the dwell nor a tap may open it again straight away
  const PAD_COOL_MS = 1500, PAD_TAP_COOL_MS = 450;
  let padExit: { x: number; z: number } | null = null;
  let padBurst = 0; // 0 = none yet, 1 = the opening burst played, 2 = the calm one played
  /** a summoned friend is made if it is not in the plaza's pick (it stands on the pad; it sinks away afterwards unless the ring wants it) */
  const chatting0 = (fo: { userId: string }) => fo.userId === chatId;
  function ensureFriend(userId: string) {
    const ex = fobjs.get(userId);
    if (ex) { ex.leaving = false; return; }
    const fr = placeFriend(idSeq++, userId, 'far', st.friends, DOME_J, SC);
    const av = avoidPad(fr.ax, fr.az, fr.rad, HERO_H); fr.ax = fr.x = av.ax; fr.az = fr.z = av.az;
    if (o.rocket) { const ar = avoidRocket(fr.ax, fr.az, fr.rad, HERO_H, rocketAt); fr.ax = fr.x = ar.ax; fr.az = fr.z = ar.az; }
    st.friends.push(fr);
    const wr = rng(fr.id * 977 + 3);
    const ob: FObj = { wd: o.friendSource === 'moonWalk' ? newWander(wr, fr.ph, fr.w < 0 ? -1 : 1) : null, wr, liftK: 0, userId, f: fr, band: 'far', colour: friendColour({ userId, memberColor: null }), k: 0, yaw: 0, leaving: false, noticed: false, frozen: false, w0: fr.w, dx: 0, dy: 0, dz: 0, ds: SC.S_U, dcy: 0, dr: 0 };
    fobjs.set(userId, ob); byId.set(fr.id, ob);
  }
  function setFriends(picks: Picked[], info: { id: string; colour?: string | null }[] = []) {
    const want = new Set(picks.map((x) => x.userId));
    wantSet = want;
    for (const f of fobjs.values()) if (!want.has(f.userId) && f.userId !== pad?.ride()?.entry.id) f.leaving = true;
    for (const pk of picks) {
      const ex = fobjs.get(pk.userId);
      if (ex) { ex.leaving = false; continue; }
      const fr = placeFriend(idSeq++, pk.userId, pk.band, st.friends, DOME_J, SC);
      { const av = avoidPad(fr.ax, fr.az, fr.rad, HERO_H); fr.ax = fr.x = av.ax; fr.az = fr.z = av.az; if (o.rocket) { const ar = avoidRocket(fr.ax, fr.az, fr.rad, HERO_H, rocketAt); fr.ax = fr.x = ar.ax; fr.az = fr.z = ar.az; } } // never on the summon pad / the rocket
      st.friends.push(fr);
      const colour = friendColour({ userId: pk.userId, memberColor: info.find((i) => i.id === pk.userId)?.colour ?? null });
      const wr = rng(fr.id * 977 + 3);
      const ob: FObj = { wd: o.friendSource === 'moonWalk' ? newWander(wr, fr.ph, fr.w < 0 ? -1 : 1) : null, wr, liftK: 0, userId: pk.userId, f: fr, band: pk.band, colour, k: 0, yaw: 0, leaving: false, noticed: false, frozen: false, w0: fr.w, dx: 0, dy: 0, dz: 0, ds: SC.S_U, dcy: 0, dr: 0 };
      fobjs.set(pk.userId, ob); byId.set(fr.id, ob);
    }
  }

  // ---- state ----
  let ms: MoonState = initial(o.forceDome);
  let phaseT = 0;
  let lieK = o.forceDome ? 1 : 0; // 0 standing .. 1 lying
  let camK = o.forceDome ? 1 : 0;
  let domeP = o.forceDome ? 1 : 0;
  let lightsK = 0, lastScrim = -1;
  let path: P2[] = [];
  let sitStage: 'walk' | 'lie' | 'idle' = 'idle';
  let sitV = 0; // the sit approach's ground speed (avatar heights / s)
  let picsOk = false;
  const dispatch = (e: MoonEvent) => { const n = reduce(ms, e); if (n !== ms) { ms = n; phaseT = 0; o.onPhase(ms.phase); } };

  // ---- tap-to-chat (plaza -> approachingChat -> chat -> leavingChat -> plaza): the camera goes to the player's first-person view, the friend comes to the front ----
  let chatK = 0; // 0 = Jupiter's third-person camera .. 1 = the first-person chat view (eased when used)
  let friendShown = true; // the 3D chat friend is drawn (it is hidden when the flat chat has taken over)
  /** the chat camera's end point and the friend it looks at (avatar heights); the friend is NOT moved, the camera goes to it (lib/moon3d/chatCam.ts) */
  const chatDetour = { x: 0, z: 0 };
  const chatCamXZ = { x: 0, z: 0 }, chatTarget = { x: 0, z: 0 }, chatRectV = { cx: 0, top: 0, bottom: 0, vis: false };
  let run: RunState = idleRun();
  /** the plaza two-shot (lib/moon3d/twoShot.ts): where the pair stands and the camera rig; `chatMode` is kept until the chat is left so the camera and lens ease back */
  let shot: (ShotPick & { rig: ReturnType<typeof twoShotRig> }) | null = null;
  let chatMode: 'first' | 'two' = 'first';
  const shotLens = { x: 0, y: 0 };
  /** the two-shot's run ends this far from the stop; the last stretch is a smooth walk onto it (avatar heights) */
  const SETTLE_R = 1.0;
  let padWalk: { wp: { x: number; z: number }[]; i: number } | null = null, padWasOpen = false;
  /** a summoned friend's spot in front of the pad (it steps there from the bowl while the camera glides in; null = it stands where it is) */
  let shotFriend: { x: number; z: number } | null = null;
  let heroShown = true; // the 3D hero is drawn (the two-shot hides it at the cut-over: the flat hero stands on the same spot)
  let chatYaw = 0, chatEye = 0.9; // chatEye: the friend's own eye height, the camera comes to it (face to face, level)
  /** figure id ('hero' | 'bati' | 'f:<userId>') -> the eased chat progress at which it scales away (chatCam.ts hideSchedule); hideK: how far it is scaled away now, 0..1 */
  const hideAt = new Map<string, number | null>(), hideK = new Map<string, number>();
  /** the obstacles of the chat's runs / cameras, read fresh each time (the rocket's collider is added and moved after the world is built) */
  const chatCirclesNow = () => [...circlesOfSolids(solids, U), { x: 0, z: 0, r: DOME.r + 0.1 }];
  /** the planner's waypoints made safe: each (but the last) pushed out of every circle, then any waypoint the straight way already clears is dropped (lib/moon3d/autoRun.ts segDist) */
  const clearWay = (wp: { x: number; z: number }[], circ: { x: number; z: number; r: number }[], from: { x: number; z: number }) => {
    const out = wp.map((q, i) => {
      if (i === wp.length - 1) return q;
      let { x, z } = q;
      for (let k = 0; k < 3; k++) for (const c of circ) { const d = Math.hypot(x - c.x, z - c.z); if (d < c.r + 0.15) { const l = d || 1; x = c.x + ((x - c.x) / l) * (c.r + 0.2); z = c.z + ((z - c.z) / l) * (c.r + 0.2); } }
      return { x, z };
    });
    const free = (a: { x: number; z: number }, b: { x: number; z: number }) => circ.every((c) => segDist(c, a, b) >= c.r + 0.05 || Math.hypot(a.x - c.x, a.z - c.z) < c.r);
    const res: { x: number; z: number }[] = [];
    let at = from;
    for (let i = 0; i < out.length; i++) { const nxt = out[i + 1]; if (nxt && free(at, nxt)) continue; res.push(out[i]); at = out[i]; }
    return res.length ? res : [out[out.length - 1]];
  };
  const moveMs = () => (o.light ? CHAT.moveMsLight : CHAT.moveMs);
  /** tap on a friend a second time: start the chat with it (false = not now: only from the plaza, and the friend must be risen) */
  /**
   * Tap / summon a friend (owner 12/21, the redesign: the chat is the HERO'S FIRST-PERSON view). The friend turns to face the hero (it pauses wandering at once); the hero stands at a conversation distance
   * (RUN.heights hero heights) from the friend: when it is far, it RUNS there first (an 'autoRun' that cannot latch, lib/moon3d/autoRun.ts: a clear path round the sofa / dome / other friends, a 6 s limit,
   * ends on arrival, on timeout or on any new press); when it is within RUN.glideR of the stop point the camera glides into the hero's eye (hero hidden, the others near the way scaled away);
   * a hero that is already close skips the run. Then the usual 3D -> 2D cut-over (the flat figure is aligned to the friend's screen position).
   */
  let pendingChat: string | null = null;
  const stopSpot = { x: 0, z: 0 };
  /** plan (or re-plan) the two-shot for the chat friend: `heroRef` = where the hero is / was meant to stand (the side nearest it wins) */
  function planShot(fo0: { userId: string; dx: number; dz: number; dy: number; ds: number }, heroRef: { x: number; z: number }) {
    // a summoned friend steps off the pad to its spot in front of it: the pair is planned there
    const fo = shotFriend ? { ...fo0, dx: shotFriend.x, dz: shotFriend.z } : fo0;
    const geo = stageGeo(W, H), fa = o.twoShot!.artOf(fo.userId), ha = o.twoShot!.heroArt?.() ?? fa;
    const art = { top: (fa.top + ha.top) / 2, feet: (fa.feet + ha.feet) / 2 };
    const bodyH = (SC.headTop - SC.feetOff) * SC.S_U, eyeH = (SC.eyeFig - SC.feetOff) * SC.S_U;
    const rig = twoShotRig({ geo, art, bodyH, eyeH });
    const otherFriends = [...fobjs.values()].filter((q) => q.userId !== fo.userId && !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }));
    const bound = { centre: { x: 0, z: 0 }, r: Math.max(WALK_R + 2, Math.hypot(fo.dx, fo.dz) + 0.6) };
    const pk = pickTwoShot({ friend: { x: fo.dx, z: fo.dz }, hero: heroRef, sep: rig.sep, D: rig.D, circles: [...chatCirclesNow(), ...otherFriends], solids: chatCirclesNow(), bound, camBound: { centre: { x: 0, z: 0 }, r: bound.r + 8 } });
    shot = { ...pk, rig };
    stopSpot.x = pk.hero.x; stopSpot.z = pk.hero.z;
    chatCamXZ.x = pk.cam.x; chatCamXZ.z = pk.cam.z; chatTarget.x = pk.mid.x; chatTarget.z = pk.mid.z;
    chatYaw = pk.yawFriend; // the camera's height is measured from the GROUND the pair stands on, at the friend's full size: a summoned friend is planned while it still stands on the shell and is still rising (its dy / ds are the shell's height and a part of its size)
    chatEye = (walkFriends ? SC.groundY(1) * U : fo0.dy - (shotFriend && pad ? pad.top : 0)) + SC.feetOff * SC.S_U + rig.camY;
    shotLens.x = rig.shiftX; shotLens.y = rig.shiftY;
    return { otherFriends, pk };
  }
  function startChat(userId: string): boolean {
    const fo = fobjs.get(userId);
    if (ms.phase !== 'plaza' || !fo || fo.leaving || fo.k < 0.5) return false;
    st.dash = null; st.preview = null; setInp(false); dn = null;
    chatId = userId; friendShown = true; heroShown = true;
    shotFriend = pad && pad.ride()?.entry.id === userId && o.twoShot?.on ? padFriendSpot(padColliderR(SC.HERO_R * U)) : null;
    chatTarget.x = fo.dx; chatTarget.z = fo.dz;
    const otherFriends = [...fobjs.values()].filter((q) => q !== fo && !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }));
    const bound = { centre: { x: 0, z: 0 }, r: Math.max(WALK_R + 2, Math.hypot(fo.dx, fo.dz) + 0.6) };
    // the friend itself is an obstacle on the way to the far side of it (planRun's sidestep keeps the hero from running through it)
    const selfC = { x: shotFriend?.x ?? fo.dx, z: shotFriend?.z ?? fo.dz, r: 0.2 };
    let stopP: { x: number; z: number }, far: boolean;
    if (o.twoShot?.on) {
      chatMode = 'two';
      planShot(fo, { x: P.x, z: P.z });
      stopP = stopSpot;
      far = Math.hypot(P.x - stopP.x, P.z - stopP.z) > RUN.arriveR + 0.05;
    } else {
      chatMode = 'first'; shot = null;
      const stop = stopPointFor({ friend: { x: fo.dx, z: fo.dz }, hero: { x: P.x, z: P.z }, dist: RUN.heights * SC.HERO_H_U, circles: [...chatCirclesNow(), ...otherFriends], bound });
      stopSpot.x = stop.p.x; stopSpot.z = stop.p.z; stopP = stop.p;
      far = Math.hypot(P.x - stopP.x, P.z - stopP.z) > RUN.skipR;
    }
    if (far) {
      // the hero runs to the stop point first (phase stays 'plaza': the camera follows as usual, the other friends stay up); the glide starts when it is close
      run = startRun({ x: P.x, z: P.z }, stopP, shot ? [...chatCirclesNow(), ...otherFriends, selfC] : [...chatCirclesNow(), ...otherFriends]);
      pendingChat = userId;
      return true;
    }
    st.vx = st.vz = 0;
    beginGlide(userId);
    return true;
  }
  /** the camera glide into the hero's eye and the hand-over: the hero is hidden, the figures near the way scale away */
  function beginGlide(userId: string) {
    const fo = fobjs.get(userId);
    pendingChat = null;
    if (!fo || ms.phase !== 'plaza') { chatId = null; return; }
    const otherFriends = [...fobjs.values()].filter((q) => q !== fo && !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }));
    const figs: HideFig[] = [{ id: 'bati', x: B.x, z: B.z, r: 0.35 }, ...otherFriends.map((q, i) => ({ id: 'f:' + [...fobjs.values()].filter((z) => z !== fo && !z.leaving && z.k > 0.1)[i].userId, x: q.x, z: q.z, r: 0.5 }))];
    hideAt.clear();
    if (o.twoShot?.on && chatMode === 'two' && shot) {
      // the art rows may have been measured since the tap: re-plan on the same side (the hero's stop moves by a hair at most)
      planShot(fo, { x: shot.hero.x, z: shot.hero.z });
      const sh = shot!;
      // the camera's way keeps clear of the pair itself too (it must never sweep through the friend or the hero's spot)
      const d0 = detourOffset({ x: cam.position.x, z: cam.position.z }, chatCamXZ, [...chatCirclesNow(), ...otherFriends, { x: shotFriend?.x ?? fo.dx, z: shotFriend?.z ?? fo.dz, r: 1.0 }, { x: sh.hero.x, z: sh.hero.z, r: 1.0 }]);
      chatDetour.x = d0.x; chatDetour.z = d0.z;
      for (const [id, k] of Object.entries(twoShotHide({ from: { x: cam.position.x, z: cam.position.z }, to: chatCamXZ, detour: chatDetour, mid: sh.mid, fwd: sh.fwd, D: sh.rig.D, frame: { fovV: SHOT.fovV, aspect: cam.aspect }, figs }))) hideAt.set(id, k);
      // Bati follows the hero: it would end up standing between the pair in the picture, so it always scales away early in the glide
      hideAt.set('bati', Math.min(hideAt.get('bati') ?? 1, 0.25));
      glideAt = performance.now();
      dispatch({ type: 'chatStart', id: userId });
      return;
    }
    chatTarget.x = fo.dx; chatTarget.z = fo.dz;
    // the camera ends at the hero's eye: the stop point when it ran there, the hero's own place when it was already close
    const hereX = stopSpot.x, hereZ = stopSpot.z;
    chatCamXZ.x = hereX; chatCamXZ.z = hereZ;
    chatYaw = Math.atan2(hereX - fo.dx, hereZ - fo.dz); // the friend turns to the hero
    chatEye = fo.dy + SC.eyeFig * fo.ds;
    const d0 = detourOffset({ x: cam.position.x, z: cam.position.z }, chatCamXZ, [...chatCirclesNow(), ...otherFriends]);
    chatDetour.x = d0.x; chatDetour.z = d0.z;
    // who must go while the camera glides in: the hero (the camera sits at its eye), Bati and the other friends that stand in the chat picture or within PATH_HIDE of the camera's way
    for (const [id, k] of Object.entries(hideSchedule({ from: { x: cam.position.x, z: cam.position.z }, to: chatCamXZ, detour: chatDetour, target: chatTarget, frame: { fovV: CHAT.fov, aspect: cam.aspect }, figs }))) hideAt.set(id, k);
    hideAt.set('hero', 0.45);
    glideAt = performance.now();
    dispatch({ type: 'chatStart', id: userId });
  }
  /** the run is over without a chat (a press, the 6 s limit, leaving): everything is released */
  function cancelRunChat() {
    run = idleRun(); setInp(false);
    if (pendingChat) { pendingChat = null; chatId = null; shot = null; shotFriend = null; chatMode = 'first'; o.onChatCancel?.(); }
  }
  /** Bati's own height now (avatar heights): its model height times its scale */
  const batiHeight = () => BATI_H * batiInner.scale.y;
  /**
   * Tap on Bati (owner 12/21): the conversation starts like a friend's. The CAMERA goes in close to Bati (a distance proportional to its size, chatCam.ts chatDistFor), Bati and the hero are never
   * moved (Bati only turns in place toward the camera and stops following), the open side is picked as for friends, the hero and anything near the camera's way scale away.
   */
  function startBatiChat(): boolean {
    if (ms.phase !== 'plaza') return false;
    st.dash = null; st.preview = null; st.vx = st.vz = 0; setInp(false); dn = null;
    chatId = 'bati'; friendShown = true; heroShown = true; B.face = true; chatMode = 'first'; shot = null;
    const bh = batiHeight(), by = bati.position.y - bendY(B.x, B.z);
    chatTarget.x = B.x; chatTarget.z = B.z;
    const others = [...fobjs.values()].filter((q) => !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }));
    const pk = pickChatCamera({ friend: { x: B.x, z: B.z }, hero: { x: P.x, z: P.z }, dist: chatDistFor(bh, CHAT.fov, { aspect: cam.aspect }), circles: [...chatCirclesNow(), ...others], heroR: 0.7, bound: { centre: { x: 0, z: 0 }, r: Math.max(WALK_R + 2, Math.hypot(B.x, B.z) + 0.6) }, friendYaw: B.yaw, frame: { fovV: CHAT.fov, aspect: cam.aspect } });
    chatCamXZ.x = pk.cam.x; chatCamXZ.z = pk.cam.z; chatYaw = pk.yaw; chatEye = by + bh * 0.5;
    const d0 = detourOffset({ x: cam.position.x, z: cam.position.z }, chatCamXZ, [...chatCirclesNow(), ...others, { x: P.x, z: P.z, r: 0.5 }]);
    chatDetour.x = d0.x; chatDetour.z = d0.z;
    const figs: HideFig[] = [{ id: 'hero', x: P.x, z: P.z, r: 0.45 }, ...[...fobjs.values()].filter((q) => !q.leaving && q.k > 0.05).map((q) => ({ id: 'f:' + q.userId, x: q.dx, z: q.dz, r: 0.5 }))];
    hideAt.clear();
    for (const [id, k] of Object.entries(hideSchedule({ from: { x: cam.position.x, z: cam.position.z }, to: chatCamXZ, detour: chatDetour, target: chatTarget, frame: { fovV: CHAT.fov, aspect: cam.aspect }, figs }))) hideAt.set(id, k);
    dispatch({ type: 'chatStart', id: 'bati' });
    return true;
  }
  /** the flat chat is leaving: the 3D friend comes back, the camera goes back, the others rise */
  function leaveChat() {
    if (ms.phase !== 'chat' && ms.phase !== 'approachingChat') return;
    friendShown = true; heroShown = true;
    dispatch({ type: 'chatLeave' });
  }

  function sit(slot = 0) {
    if (ms.phase !== 'plaza') return;
    const s = seats[Math.min(slot, seats.length - 1)];
    st.dash = null; st.preview = null; st.vx = st.vz = 0;
    dispatch({ type: 'sit', slot: s.slot });
    path = planPath({ x: P.x, z: P.z }, s.approach);
    if (rocket) path = detourPath({ x: P.x, z: P.z }, path, { x: rocketAt.x, z: rocketAt.z, r: rocketColliderR(rocketAt, SC.HERO_R * U) + 0.05 });
    sitStage = 'walk'; sitV = P.speed;
    picsOk = false;
    void loadPics().then(() => { picsOk = true; });
  }
  function stand() { dispatch({ type: 'stand' }); sitStage = 'idle'; path = []; }

  // ---- camera: Jupiter's (MeadowCanvas.tsx L1316-1331): pitch 33 deg, distance 30, fov 38 (fovFor), looking 8.6 north of the player, follow rate 6 ----
  const focus = new THREE.Vector3(st.x + (typeof window !== 'undefined' && isPortraitView(window.innerWidth, window.innerHeight) ? PORTRAIT_PAN / U : 0), 0, st.z - AHEAD);
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), seatPos = new THREE.Vector3(), seatLook = new THREE.Vector3();
  const plazaPos = new THREE.Vector3(), plazaLook = new THREE.Vector3();
  let dbg: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  const PITCH = (CAM_J.pitchDeg * Math.PI) / 180;
  /** Jupiter's order (MeadowCanvas.tsx L1316-1322): the follow focus moves, and the globe bend is centred on it, BEFORE anything is placed at bendY */
  function focusStep(dt: number) {
    // the summon picker: the camera comes in and looks at the pad
    padK = pad ? pad.openAmount() : 0;
    v3a.set(st.x + (isPortraitView(W, H) ? PORTRAIT_PAN / U : 0), 0, st.z - AHEAD); // portrait: look a little to the right so the pad stays in the first view
    if (padK > 0.001) { const pf = padFocus(); v3a.lerp(v3b.set(pf.x / U, 0, pf.z / U), padK); }
    // the chat camera goes to the friend, so the follow focus (and with it the globe bend) goes there too: the ground round the friend is flat, never the far-away hero's
    const kf = chatK > 0 ? ease(chatK) : 0;
    if (kf > 0) v3a.lerp(tmpV.set(chatTarget.x / U, 0, chatTarget.z / U), kf);
    focus.lerp(v3a, 1 - Math.exp(-FOLLOW_RATE * Math.max(1, st.speedMul) * dt * (kf > 0 ? 2 : 1)));
    BEND.uFocus.value.set(focus.x * U, focus.z * U);
  }
  BEND.uFocus.value.set(focus.x * U, focus.z * U);
  let shifted = false;
  function updateCamera() {
    // the picker's close-up (summon.ts PICK_CAM): the distance that frames the hologram row at this aspect, frontal, a little above eye level, looking at the middle of the row
    const cd = camDist * (1 - padK) + (padPickDist(cam.aspect, aspectFov(cam.aspect)) / U) * padK;
    { const po = padCamOffset(padK, PITCH, cd); plazaPos.set(focus.x + po.x, po.y + (PICK_CAM.lookY / U) * padK, focus.z + po.z).multiplyScalar(U); }
    plazaLook.set(focus.x, (PICK_CAM.lookY / U) * padK, focus.z).multiplyScalar(U);
    const s = seats[ms.slot] ?? seats[0];
    const dE = bendY(s.eye.x, s.eye.z);
    seatPos.set(s.eye.x, s.eye.y + dE, s.eye.z);
    seatLook.set(s.eye.x + s.gaze.x * 6, s.eye.y + dE + s.gaze.y * 6, s.eye.z + s.gaze.z * 6);
    const k = ease(camK);
    camPos.lerpVectors(plazaPos, seatPos, k);
    camLook.lerpVectors(plazaLook, seatLook, k);
    const kc = chatK > 0 ? ease(chatK) : 0;
    if (kc > 0) {
      // the camera goes to the friend: eye level (the friend's own eye height), looking level at it
      camPos.lerp(v3b.set(chatCamXZ.x, chatEye + bendY(chatCamXZ.x, chatCamXZ.z), chatCamXZ.z), kc);
      camPos.x += 4 * kc * (1 - kc) * chatDetour.x; camPos.z += 4 * kc * (1 - kc) * chatDetour.z;
      camLook.lerp(tmpV.set(chatTarget.x, chatEye + bendY(chatTarget.x, chatTarget.z), chatTarget.z), kc);
    }
    if (play) play.camera(camPos, camLook); // the rocket's entrance arc / launch follow (components/moon3d/rocketPlay.ts)
    cam.position.copy(camPos);
    const fov0 = aspectFov(cam.aspect);
    cam.fov = fov0 + (CAM.seatFov - fov0) * k + ((chatMode === 'two' ? SHOT.fovV : CHAT.fov) - fov0) * kc;
    cam.updateProjectionMatrix();
    // wide screens: the picture is shifted sideways by the dolly so the friend ends where the flat chat keeps its figure (chatFlow.ts chatViewShift); the projections (chatRect, pick) follow the matrix
    // the two-shot: the lens shift (not a pitch) lands the boots on the duo chat's floor line and the pair's middle on the slots' middle; a positive offset moves the picture left / up, so the signs are flipped
    const two = chatMode === 'two';
    const vs = two ? -shotLens.x * kc : chatViewShift(W, kc), vy = two ? -shotLens.y * kc : 0;
    if (vs !== 0 || vy !== 0 || shifted) { if (vs !== 0 || vy !== 0) cam.setViewOffset(W, H, vs, vy, W, H); else cam.clearViewOffset(); shifted = vs !== 0 || vy !== 0; }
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
    if (rocket && o.rocket) { const np = rocketPlaceFor(screenClass(W, H), o.rocket.override); if (np.x !== rocketAt.x || np.z !== rocketAt.z || np.h !== rocketAt.h) { Object.assign(rocketAt, np); rocket.place(rocketAt); Object.assign(rocketSol!, rocketSolid(rocketAt, SC.HERO_R * U)); } }
    browser?.setView(W, H); dome.setView(W, H, renderer.getPixelRatio());
  }
  const ro = new ResizeObserver(resize);
  if (o.canvas.parentElement) ro.observe(o.canvas.parentElement);
  resize();
  /** compile every shader once with the dome visible (never during a transition) */
  // the first compile is synchronous (the first frame needs the programs); the later ones (as models arrive) use the parallel compile where the browser has it, so a link never blocks a frame
  let firstCompile = true;
  function recompile() {
    const was = domeP;
    dome.setProgress(1);
    if (!firstCompile && renderer.extensions.has('KHR_parallel_shader_compile')) void renderer.compileAsync(scene, cam).catch(() => undefined);
    else renderer.compile(scene, cam);
    firstCompile = false;
    dome.setProgress(was);
  }
  recompile();
  // the dome's pictures are fetched and uploaded to the GPU once the plaza is up (the hero is in) and the browser is idle, so that they do not take the line and the main thread from the hero,
  // Bati and the friends in the first seconds (perf audit 2026-12-22); sit() asks for them itself if the first sit comes earlier. Light mode (slow device / data saver) waits for the first sit.
  if (o.forceDome) void loadPics();
  else if (!o.light) {
    const t0 = performance.now();
    const poll = window.setInterval(() => {
      if (!o.canvas.isConnected) { window.clearInterval(poll); return; }
      if (!avatarReady && performance.now() - t0 < 12000) return;
      window.clearInterval(poll);
      const go = () => { if (o.canvas.isConnected) void loadPics(); };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(go, { timeout: 4000 }); else window.setTimeout(go, 1200);
    }, 250);
  }

  // ---- picking: Jupiter's rules (MeadowCanvas.tsx pick): the nearest friend within 46 px of its projected centre; furniture only where it is really hit and nearer than the friend ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pxPerUnit = (dist: number) => H / (2 * dist * Math.tan((cam.fov * DEG) / 2));
  const projV = new THREE.Vector3();
  /** a point given in unbent world space as the bend draws it (Jupiter's proj adds bendY) */
  const screenB = (x: number, y: number, z: number) => screen(x, y + bendY(x, z), z);
  const screen = (x: number, y: number, z: number) => { projV.set(x, y, z).project(cam); return { x: (projV.x * 0.5 + 0.5) * W, y: (-projV.y * 0.5 + 0.5) * H, z: projV.z }; };
  function pick(cx: number, cy: number): Target {
    const rect = o.canvas.getBoundingClientRect();
    const sx = cx - rect.left, sy = cy - rect.top;
    let best: Target = { kind: 'none' }, bd = 1, bdist = Infinity; // bd = the best score so far (distance / allowed distance, < 1 hits)
    if (ms.phase === 'plaza') {
      // a Moon figure is picked by its own tap circle (scale.ts hitOf: centre height hitCy, radius hitR, times the drawn scale), at least Jupiter's 46 px
      for (const fo of fobjs.values()) {
        if (fo.leaving || fo.k < 0.5) continue;
        const p = screenB(fo.dx, fo.dcy, fo.dz);
        const d = Math.hypot(p.x - sx, p.y - sy);
        const rpx = fo.dr * pxPerUnit(cam.position.distanceTo(v3a.set(fo.dx, fo.dcy + bendY(fo.dx, fo.dz), fo.dz)));
        const score = d / Math.max(TAP.pickPx, rpx);
        if (p.z < 1 && score < bd) { bd = score; best = { kind: 'friend', id: fo.userId }; bdist = cam.position.distanceTo(v3a.set(fo.dx, fo.dcy + bendY(fo.dx, fo.dz), fo.dz)); }
      }
      const pb = screen(bati.position.x, 0.5 * HK * BK, bati.position.z);
      const db = Math.hypot(pb.x - sx, pb.y - sy);
      if (pb.z < 1 && db / TAP.pickPx < bd) { bd = db / TAP.pickPx; best = { kind: 'bati' }; bdist = 0; }
      // the Bluena (Bati's cloud): its own small circle; Bati keeps the tap where they overlap (bluena.ts bluenaWins)
      if (bluObj) {
        const c = bluObj.centre(), pu = screen(c.x, c.y, c.z);
        const rpx = Math.max(BLUENA_PICK_PX, 0.1 * bluObj.group.scale.y * 2 * pxPerUnit(cam.position.distanceTo(v3a.set(c.x, c.y, c.z))));
        const bs = Math.hypot(pu.x - sx, pu.y - sy) / rpx;
        const batiScore = best.kind === 'bati' ? bd : Infinity;
        if (pu.z < 1 && (best.kind !== 'bati' ? bs < Math.min(1, bd) : bluenaWins(bs, batiScore))) { bd = bs; best = { kind: 'bluena' }; bdist = 0; }
      }
    }
    // the furniture: a press on a piece (only when nothing nearer was hit; a sleeping piece answers too, with its quiet line)
    if (furnW && ms.phase === 'plaza' && best.kind === 'none' && !pad?.isOpen()) { const fid = furnW.hit(sx, sy); if (fid) return { kind: 'furniture', id: fid }; }
    // the summon pad: a press on its stone (only when nothing nearer was hit)
    if (ms.phase === 'plaza' && pad && best.kind === 'none' && !pad.isOpen() && pad.hit(sx, sy)) return { kind: 'pad' };
    // the sofa is bent in the shader: hit-test it on the screen (the bed itself and the front of the ring), like Jupiter's projected-box furniture pick
    const hitSofa = (x: number, y: number, z: number, rad: number) => { const p = screenB(x, y, z); return p.z < 1 && Math.hypot(p.x - sx, p.y - sy) < rad * pxPerUnit(cam.position.distanceTo(v3a.set(x, y + bendY(x, z), z))); };
    const sd = cam.position.distanceTo(v3a.set(0, 1.2 + bendY(0, 0), 0));
    if ((hitSofa(0, 1.3, 0, 1.7) || hitSofa(0, 0.3, 1.5, 1.1)) && (best.kind === 'none' || sd <= bdist)) return { kind: 'sofa' };
    ndc.set((sx / W) * 2 - 1, -(sy / H) * 2 + 1);
    if (best.kind !== 'none') return best;
    // the sky planets answer only where nothing else was hit (planets.ts withSky) and only on the plaza with nothing open
    if (skyObjs.length && skyTapAllowed({ phase: ms.phase, chat: chatK > 0 || !!ms.chat, padOpen: !!pad?.isOpen(), pickerOpen: !!o.skyBlocked?.() })) {
      const hit = pickSky(sx, sy, skyObjs.map((so) => ({ id: so.p.id, x: so.x, y: so.y, rPx: so.rPx, vis: so.vis })));
      if (hit) return withSky<Target>({ kind: 'none' }, hit) as Target;
    }
    return ms.phase === 'plaza' ? { kind: 'ground', x: 0, z: 0 } : { kind: 'none' };
  }
  /** a press on the rocket (its screen disc: centre 0.45 h up, radius about 0.5 h) */
  const hitRocket = (clientX: number, clientY: number) => {
    const r = o.canvas.getBoundingClientRect(), sx = clientX - r.left, sy = clientY - r.top;
    const p = screenB(rocketAt.x, rocketAt.h * 0.45, rocketAt.z);
    return p.z < 1 && Math.hypot(p.x - sx, p.y - sy) < rocketAt.h * 0.5 * pxPerUnit(cam.position.distanceTo(v3a.set(rocketAt.x, rocketAt.h * 0.45 + bendY(rocketAt.x, rocketAt.z), rocketAt.z)));
  };
  // ---- input: Jupiter's (MeadowLab.tsx L383-475): hold = move toward the finger (screen direction = world direction), a short tap picks ----
  const inp: MeadowInput = { hold: false, dx: 0, dz: 0, amt: 0 };
  const setInp = (hold: boolean, dx = 0, dz = 0, amt = 0) => { inp.hold = hold; inp.dx = dx; inp.dz = dz; inp.amt = amt; };
  const heroClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6), heroClipArr = [heroClip], heroClipN = new THREE.Vector3();
  let clipTick = 0;
  const addRocket = (data: RocketData | null) => {
    const ro = o.rocket;
    if (!ro || rocket || !rocketSol) return;
    if (!data) { rocketSol.r = 0; rocketSol.half = 0; return; } // no model: no rocket and no collider, as before
    rocket = buildRocket(data, rocketAt, (m, k) => bend(m, k), { reduced: ro.reduced });
    scene.add(rocket.group);
    recompile();
    play = createRocketPlay({
    rocket, at: rocketAt, solid: rocketSol, solids: () => solids, U, walkerR: SC.HERO_R * U, reduced: ro.reduced, enterOn: ro.enter, launchOn: ro.launch,
    hero: () => ({ x: P.x, z: P.z }), setHero: (x, z) => { st.x = x / U; st.z = z / U; st.vx = st.vz = 0; }, steer: (dx, dz) => setInp(true, dx, dz, 1), stop: () => setInp(false),
    face: (x, z) => { st.face = Math.atan2(x - P.x, -(z - P.z)); }, bendY: (x, z) => bendY(x, z),
    puff: (x, y, z, h, big) => { rocketFx?.burst(x, y, z, h * 0.55, big); },
    trail: (x, y, z, size) => { rocketFx?.trail(x, y, z, size); },
    planet: (id) => {
      if (id === 'earth') return { dir: { x: 0.22, y: 0.5, z: -0.84 }, palette: DEFAULT_PALETTE }; // the Earth is not painted in the sky: the rocket leaves up and away
      const so = skyObjs.find((q) => q.p.id === id) ?? skyObjs[0]; if (!so) return null;
      const d = so.mesh.position.clone().sub(cam.position).normalize();
      let pl = palettes.get(so.p.id);
      if (!pl) { // the destination's own paint tokens (lib/planet/planets.ts paint.wipe, the colours the planet-warp wipe already uses)
        pl = [...((PLANETS as Record<string, { paint: { wipe: readonly string[] } }>)[so.p.id]?.paint.wipe ?? DEFAULT_PALETTE)];
        palettes.set(so.p.id, pl); brushCover()?.setPalette(pl); brushCover()?.warm();
      }
      return { dir: { x: d.x, y: d.y, z: d.z }, palette: pl };
    },
    grow: (id, k) => { if (id === 'earth') return; const so = skyObjs.find((q) => q.p.id === id) ?? skyObjs[0]; so?.mesh.scale.setScalar(k); },
    cover: (k) => { const b = k > 0 || brush ? brushCover() : null; b?.set(k); },
    onLaunchComplete: ro.onLaunchComplete, plazaOk: () => ms.phase === 'plaza',
    onInside: ro.onInside,
    animalOn: () => false, // the animal IS the plaza hero now (no separate arrival figure, no swap): the hero walks out of the door and stays
    onArrival: (ev) => { o.arrival?.onEvent?.(ev); },
    });
    if (o.arrival && play.arrive(o.arrival.planet)) o.arrival.onEvent?.('begin');
  };

  type Down = { x: number; y: number; t: number; ts: number; id: number; steered: boolean; onSofa: boolean; onSky: boolean };
  let dn: Down | null = null;
  let skyPtr = -1; // the pointer that is swiping the sky planets (?sky=1)
  const anchor = () => { const a = screenB(P.x, 0.45, P.z); return { x: a.x + o.canvas.getBoundingClientRect().left, y: a.y + o.canvas.getBoundingClientRect().top }; };
  /** walk <-> run: the finger's distance from the hero (px) and the eased blend 0..1 (no ring is drawn: the zones are invisible, owner 12/20) */
  let steerL = 0, runBlend = 0;
  const steer = (x: number, y: number) => {
    if (ms.phase !== 'plaza' || pad?.isOpen() || dn?.onSky) return;
    const a = anchor();
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    steerL = l < TAP.dead ? 0 : l;
    if (l < TAP.dead) return setInp(true);
    setInp(true, dx / l, dy / l, walkAmt(l)); // Jupiter's drag: the same dead zone; the stick amount is a gentle ramp in the walk disc and 1 from its edge (steer.ts)
  };
  /** the seated view: the browser owns the touch (horizontal = slide, vertical = folder, tap = the front item / bring one forward) */
  const seatedBrowse = () => !!browser && ms.phase === 'seated';
  const cr = (e: PointerEvent) => { const b = o.canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
  /** while the summon picker is up the pad owns the pointer (swipe / tap a hologram / tap outside = close) */
  const padPtr = (type: 'down' | 'move' | 'up', e: PointerEvent) => {
    if (!pad || !pad.isOpen()) return false;
    const r = o.canvas.getBoundingClientRect();
    if (type === 'down') o.canvas.setPointerCapture?.(e.pointerId);
    return pad.pointer(type, e.clientX - r.left, e.clientY - r.top, e.pointerId, e.timeStamp);
  };
  // the steering state machine (lib/moon3d/steerInput.ts): a press is only active while events keep proving it; the watchdog / system events / overlays release it
  let sm = initialSteer();
  let touchN: number | null = null, mouseButtons: number | null = null;
  const feed = (e: SteerEvent) => { sm = stepSteer(sm, e); };
  const ptype = (e: PointerEvent): PtrType => (e.pointerType === 'mouse' ? 'mouse' : e.pointerType === 'pen' ? 'pen' : 'touch');
  /** let go of everything: the press, the stick, the keys (blur, visibilitychange, pagehide, contextmenu, an overlay, the watchdog) */
  const releaseSteer = (reason: string) => { feed({ t: 'reset', reason, now: performance.now() }); dn = null; setInp(false); steerL = 0; keys.clear(); };
  const onDown = (e: PointerEvent) => {
    if (play?.inside()) { play.tap(); return; } // inside the rocket: any press lets the hero out
    if (play?.busy()) return; // the entrance / launch plays out on its own
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    if (run.phase === 'running' && (pendingChat || !shot)) { cancelRunChat(); } // a new touch ends the auto-run at once (it can never latch)
    if (padPtr('down', e)) return;
    if (seatedBrowse()) { const c = cr(e); if (dome.sky && !browser!.edges().busy && !browser!.hitsItem(c.x, c.y) && dome.sky.pointer('down', c.x, c.y, e.timeStamp)) { skyPtr = e.pointerId; o.canvas.setPointerCapture?.(e.pointerId); return; } if (browser!.down(c.x, c.y, e.timeStamp)) o.canvas.setPointerCapture?.(e.pointerId); return; }
    // the NEWEST finger steers: a new press replaces a stale one (a lost pointerup used to block every later touch for good)
    feed({ t: 'down', id: e.pointerId, type: ptype(e), x: e.clientX, y: e.clientY, now: performance.now() });
    dn = { x: e.clientX, y: e.clientY, t: performance.now(), ts: e.timeStamp, id: e.pointerId, steered: false, onSofa: pick(e.clientX, e.clientY).kind === 'sofa', onSky: false };
    dn.onSky = pick(e.clientX, e.clientY).kind === 'planet'; // a press on a sky planet never walks the hero (tap = the picker, hold = nothing)
    o.canvas.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    if (dn && dn.id === e.pointerId) feed({ t: 'move', id: e.pointerId, x: e.clientX, y: e.clientY, now: performance.now() });
    if (padPtr('move', e)) return;
    if (skyPtr === e.pointerId && dome.sky) { const c = cr(e); dome.sky.pointer('move', c.x, c.y, e.timeStamp); return; }
    if (seatedBrowse()) { const c = cr(e); browser!.move(c.x, c.y, e.timeStamp); return; }
    const d = dn;
    if (!d || d.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > TAP.maxPx) d.steered = true;
    if (performance.now() - d.t > TAP.holdMs || d.steered) steer(e.clientX, e.clientY);
  };
  const onUp = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') mouseButtons = e.buttons;
    // the press that was steering ends whatever else handles the pointer (the pad / the browser used to swallow this and leave it latched)
    const mine = !!dn && dn.id === e.pointerId;
    if (mine && (pad?.isOpen() || seatedBrowse())) { feed(e.type === 'pointercancel' ? { t: 'cancel', id: e.pointerId, now: performance.now() } : { t: 'up', id: e.pointerId, now: performance.now() }); dn = null; setInp(false); steerL = 0; }
    if (padPtr('up', e)) return;
    if (skyPtr === e.pointerId && dome.sky) { const c = cr(e); skyPtr = -1; dome.sky.pointer('up', c.x, c.y, e.timeStamp); return; }
    if (seatedBrowse()) { const c = cr(e); browser!.up(c.x, c.y, e.timeStamp, e.type === 'pointercancel'); return; }
    const d = dn;
    if (d && d.id !== e.pointerId) return;
    feed(e.type === 'pointercancel' ? { t: 'cancel', id: e.pointerId, now: performance.now() } : { t: 'up', id: e.pointerId, now: performance.now() });
    dn = null;
    setInp(false);
    steerL = 0;
    if (!d || e.type === 'pointercancel') return;
    if (e.timeStamp - d.ts < TAP.maxMs && Math.hypot(e.clientX - d.x, e.clientY - d.y) < TAP.maxPx) {
      if (placeW && ms.phase === 'plaza') { const rc = o.canvas.getBoundingClientRect(); if (placeW.tap(e.clientX - rc.left, e.clientY - rc.top)) return; } // ?place=1 edit mode: a tap on a spot / an item opens its sheet
      const t = pick(e.clientX, e.clientY);
      if (play && o.rocket?.enter && (t.kind === 'ground' || t.kind === 'none') && ms.phase === 'plaza' && !pad?.isOpen() && hitRocket(e.clientX, e.clientY)) { play.tap(); return; }
      // a tap on the hero (the unified animal) waves (the rig's sleeve-safe emote; ignored while it moves, lies or the rocket plays)
      if (animalHero && (t.kind === 'ground' || t.kind === 'none') && ms.phase === 'plaza' && player.visible && !play?.busy() && lieK < 0.05 && P.speed < 0.3) {
        const c = screenB(P.x, HERO_FIG_H * 0.5, P.z), r = Math.max(TAP.pickPx, 0.45 * HERO_FIG_H * pxPerUnit(cam.position.distanceTo(v3a.set(P.x, HERO_FIG_H * 0.5, P.z))));
        if (c.z < 1 && Math.hypot(c.x - e.clientX, c.y - e.clientY) < r) { animalHero.fig.emote('wave'); return; }
      }
      // the sofa sits only when the press began and ended on it (never the end of a steering hold)
      if (t.kind === 'sofa' && (!d.onSofa || d.steered)) return;
      if (t.kind === 'pad' && performance.now() - padClosedAt < PAD_TAP_COOL_MS) return; // the tap that closed it must not open it again
      o.onTap(t);
    }
  };
  const hold = window.setInterval(() => { if (play?.busy()) return; const d = dn; if (d && performance.now() - d.t > TAP.holdMs && !inp.hold) steer(d.x, d.y); }, 60); // a hold without moving the finger still moves
  o.canvas.addEventListener('pointerdown', onDown);
  o.canvas.addEventListener('pointermove', onMove);
  o.canvas.addEventListener('pointerup', onUp);
  o.canvas.addEventListener('pointercancel', onUp);
  // a press whose pointerup never reaches the canvas (iPad system gestures, an element mounting under the finger, capture dropped): window-level and capture-loss listeners, the touch list, and blur / hide
  const lostPtr = (e: PointerEvent) => { if (dn && dn.id === e.pointerId) { feed({ t: 'cancel', id: e.pointerId, now: performance.now() }); dn = null; setInp(false); steerL = 0; } };
  const onLost = (e: Event) => lostPtr(e as PointerEvent);
  const onTouch = (e: TouchEvent) => { touchN = e.touches.length; };
  const onHide = () => { if (document.hidden) releaseSteer('visibilitychange'); };
  const onBlur = () => releaseSteer('blur');
  const onPageHide = () => releaseSteer('pagehide');
  const onCtx = () => releaseSteer('contextmenu');
  window.addEventListener('pointerup', onLost); window.addEventListener('pointercancel', onLost); o.canvas.addEventListener('lostpointercapture', onLost);
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.addEventListener(t, onTouch, { passive: true });
  document.addEventListener('visibilitychange', onHide); window.addEventListener('blur', onBlur); window.addEventListener('pagehide', onPageHide); o.canvas.addEventListener('contextmenu', onCtx);
  const keys = new Set<string>();
  const kd = (e: KeyboardEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return; if (seatedBrowse() && browser!.key(e.key)) { e.preventDefault(); return; } keys.add(e.key.toLowerCase()); };
  const ku = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

  // owner 12/21: on the dome's last row, pulling on past it (the first row: past the top) goes back to the plaza, like the back button (swipeAttach.ts / lib/moon3d/swipeLeave.ts: 96 / 120 px, mostly vertical)
  const detachSwipe = attachSwipeLeave(o.canvas, {
    enabled: () => ms.phase === 'seated' && !!browser && domeP >= 0.98 && !browser.edges().busy,
    allow: () => { const e = browser?.edges(); return { up: !!e?.atBottom, down: !!e?.atTop }; },
    exempt: () => false,
    onLeave: () => { if (ms.phase === 'seated') stand(); },
    reduced: () => !!o.browse?.reduced,
    hintHost: o.canvas.parentElement,
  });
  // ?steerdebug=1: the steering state as small text (the owner can report it)
  const steerDbg = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('steerdebug') === '1' ? document.createElement('div') : null;
  if (steerDbg) { steerDbg.dataset.steerdebug = '1'; steerDbg.style.cssText = 'position:absolute;left:6px;bottom:6px;z-index:60;font:10px/1.3 monospace;color:#fff;background:#000a;padding:3px 6px;white-space:pre;pointer-events:none;border-radius:4px'; o.canvas.parentElement?.appendChild(steerDbg); }
  // ---- the frame ----
  const proj: Proj[] = [];
  const lieQ = new THREE.Quaternion(), standQ = new THREE.Quaternion(), qm = new THREE.Matrix4(), tmpV = new THREE.Vector3();
  let raf = 0, last = performance.now(), frames = 0, fpsAcc = 0, fps = 60, lastCalls = 0, lastTris = 0, worstMs = 0;
  let lastPreview: string | null = null;
  let manual = typeof window !== 'undefined' && (window as unknown as { __moonManual?: boolean }).__moonManual === true, stepping = false; // QA: manual time (setManual(true); step(dt) = exactly one frame of dt seconds), so a recording plays at the designed speed whatever the GL speed
  function frame(now: number) {
    if (!stepping) raf = requestAnimationFrame(frame);
    if (manual && !stepping) return;
    const rawDt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const dt = Math.min(0.05, rawDt);
    worstMs = Math.max(worstMs * 0.995, rawDt * 1000);
    fpsAcc += rawDt; frames++;
    if (fpsAcc >= 1) { fps = frames / fpsAcc; frames = 0; fpsAcc = 0; }
    phaseT += dt;
    worldT += dt;
    shN = 0;

    // the watchdog: a press that has gone quiet and that the touch list / mouse buttons no longer confirm is released; so is any press while an overlay owns the screen
    feed({ t: 'tick', now: performance.now(), touches: touchN, buttons: mouseButtons });
    if (dn && !sm.active) releaseSteer(sm.reason);
    if ((dn || inp.hold) && (pad?.isOpen() || ms.phase !== 'plaza' || o.skyBlocked?.()) && !keys.size && run.phase !== 'running') releaseSteer(ms.phase !== 'plaza' ? 'phase' : 'overlay');
    if (steerDbg) steerDbg.textContent = `${steerText(sm, performance.now())}\nhold=${inp.hold ? 1 : 0} dn=${dn ? dn.id : '-'} touches=${touchN ?? '?'} keys=${keys.size} dash=${st.dash ? 1 : 0}`;
    // keyboard (iPad keyboard / desktop): the same input as the finger, full speed
    if (ms.phase === 'plaza' && !dn && !pad?.isOpen() && run.phase !== 'running') {
      const kx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const kz = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      if (kx || kz) { const l = Math.hypot(kx, kz); setInp(true, kx / l, kz / l, 1); } else if (inp.hold) setInp(false);
    }
    // the player: Jupiter's stepMeadow (speed 7.5 units/s, the same acceleration, turning, dash to a tapped friend, solids). While seating, the sit walk drives it.
    // the auto-run to a chat friend (autoRun.ts): steers toward the next waypoint at the run speed; the glide starts when it is close; it ends on arrival / the 6 s limit / a new press / leaving
    if (run.phase === 'running') {
      const r = stepRun(run, { dt, pos: { x: P.x, z: P.z }, abort: !chatId || !!pad?.isOpen(), glideR: shot ? Math.min(4, Math.max(RUN.glideR, runSpeedJ(SC.HERO_H_J) * RUN.speedK * U * 0.9)) : undefined, arriveR: shot ? SETTLE_R : undefined });
      run = r.s;
      if (r.dir) setInp(true, r.dir.x, r.dir.z, 1);
      if (r.glide && pendingChat) beginGlide(pendingChat);
      if (run.phase === 'timeout' && pendingChat) {
        // the run could not finish in time: the chat starts anyway, from where the hero stands (never a silent nothing)
        if (steerDbg) steerDbg.textContent = 'run timeout -> chat from here';
        run = idleRun(); setInp(false); st.vx = st.vz = 0; if (!shot) { stopSpot.x = P.x; stopSpot.z = P.z; } beginGlide(pendingChat);
      } else if (run.phase === 'timeout' || run.phase === 'aborted') { if (pendingChat || !shot) cancelRunChat(); else { run = idleRun(); setInp(false); } }
    }
    if (run.phase === 'arrived') { setInp(false); run = idleRun(); }
    const running = run.phase === 'running';
    const seating = ms.phase !== 'plaza' && !running;
    if (seating) { st.vx = st.vz = 0; setInp(false); }
    // two speeds (steer.ts): walking by default, running when the finger is pushed out (or Shift) and on the dash to a tapped friend, blended with an ease; it is Jupiter's own speedMul
    if (moveMode === 'walk') {
      const dashing = !!st.dash;
      const want = dashing || running ? 1 : keys.has('shift') && inp.hold ? 1 : dn && inp.hold ? runTarget(steerL) : 0;
      runBlend = stepBlend(runBlend, want, dt * (inp.hold || dashing ? 1 : 0.6));
      st.speedMul = running ? (runSpeedJ(SC.HERO_H_J) * RUN.speedK) / SPEED : dashing ? runSpeedJ(SC.HERO_H_J) / SPEED : speedAt(runBlend, SC.HERO_H_J) / SPEED;
    } else st.speedMul = MOON_SPEED_MULT; // the glide boost only for ?move=float / the floating Moon hero
    // a tapped friend (dash, card up, chat) holds still: its orbit is frozen where it is (angle kept), so the player can stop beside it and the bubble stays put; it goes on circling when let go
    const rideNow = pad?.ride() ?? null, rideId = rideNow?.entry.id ?? null;
    const padHold = !!pad?.isOpen();
    for (const fo of fobjs.values()) {
      const f = fo.f;
      const hold = st.preview === f.id || st.dash?.id === f.id || chatId === fo.userId || rideId === fo.userId;
      if (hold && !fo.frozen) { fo.w0 = f.w; f.ph = st.t * f.w + f.ph; f.w = 0; fo.frozen = true; }
      else if (!hold && fo.frozen) { f.w = fo.w0; f.ph = f.ph - st.t * f.w; fo.frozen = false; }
    }
    if (play) play.frame(dt, cam.position);
    rocketFx?.update(dt, cam);
    poofFx?.update(dt, cam);
    if (play) {
      const c = play.clip();
      if (c) heroClip.set(heroClipN.set(c.nx, 0, c.nz), c.c); else heroClip.set(heroClipN.set(0, 1, 0), 1e6);
      if (c || ++clipTick % 30 === 1) player.traverse((ob) => { const m = ob as THREE.Mesh; const mt = m.material as THREE.Material | THREE.Material[] | undefined; if (!m.isMesh || !mt) return; for (const x of Array.isArray(mt) ? mt : [mt]) if (x.clippingPlanes !== heroClipArr) { x.clippingPlanes = heroClipArr; x.needsUpdate = true; } });
    }
    const dash0 = st.dash, px0 = st.x, pz0 = st.z;
    stepMeadow(st, inp, dt);
    // Jupiter's dash stops 1.6 units short of the friend (world.ts, a file this scene must not edit); the Moon figures are bigger, so the stop is re-done here with scale.ts DASH_STOP (same ease, same duration)
    if (dash0) {
      const fr = byId.get(dash0.id)?.f;
      const k = Math.min(1, dash0.t / dash0.dur);
      if (fr && (st.dash === dash0 || k >= 1)) {
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const ddx = fr.x - dash0.x0, ddz = fr.z - dash0.z0, len = Math.hypot(ddx, ddz) || 1;
        const stop = Math.min(SC.DASH_STOP, len * 0.5);
        st.x = dash0.x0 + ddx * e - (ddx / len) * stop * e;
        st.z = dash0.z0 + ddz * e - (ddz / len) * stop * e;
        st.vx = (st.x - px0) / Math.max(dt, 1e-3); st.vz = (st.z - pz0) / Math.max(dt, 1e-3);
      }
    }
    // the dash's own path ignores the solids: whatever it wrote is pushed out of them again (a dash ending inside the pad stops on its rim)
    if (dash0) for (const c of solids) { const q = pushOutOf(c, st.x, st.z); if (q) { st.x = q.x; st.z = q.z; } }
    // friends that WALK (?friends=moonWalk): each wanders on its small anchor circle (lib/moon3d/wander.ts: idles, walks at 0.3 of the hero's walk, pauses, faces where it goes);
    // the position is written over Jupiter's orbit step. A tapped friend (frozen) or the chat friend stands still.
    if (walkFriends) {
      const vmax = wanderSpeedJ(SC.HERO_H_J);
      for (const fo of fobjs.values()) {
        const w = fo.wd; if (!w) continue;
        // held: tapped, in a chat, the player is near (Jupiter's NOTICE hysteresis: it turns to the player and stands), or far away in light mode (fewer figures animate)
        const hold = fo.frozen || fo.userId === chatId || padHold || fo.noticed || (o.light && Math.hypot(fo.f.x - st.x, fo.f.z - st.z) > 10);
        if (!hold) stepWander(w, dt, fo.f.rad, vmax, fo.wr);
        else holdWander(w, dt);
        const p = wanderPos(w, fo.f.ax, fo.f.az, fo.f.rad); fo.f.x = p.x; fo.f.z = p.z;
      }
    }
    // never walk through a friend: pushed out to KEEP_OFF (the figures hover, but they are solid to the eye)
    if (ms.phase === 'plaza' && !st.dash) {
      for (const fo of fobjs.values()) {
        if (fo.leaving || fo.k < 0.5) continue;
        const ex = st.x - fo.f.x, ez = st.z - fo.f.z, dist = Math.hypot(ex, ez);
        if (dist < SC.KEEP_OFF && dist > 1e-4) { st.x = fo.f.x + (ex / dist) * SC.KEEP_OFF; st.z = fo.f.z + (ez / dist) * SC.KEEP_OFF; }
      }
    }
    if (pad) {
      // walking onto the pad opens the picker; while it is up the hero steps aside (beside the pad) so the holograms are in the clear
      // the picker opens by a tap on the pad (pick), or when the hero has walked up to the rim and stood still there for a moment (the pad is solid: nobody walks onto it)
      // "stopped" = it really is not moving (a hero pressing into the rim keeps a wanted velocity but its position no longer changes)
      const moved = Math.hypot(st.x - padLastX, st.z - padLastZ) * U / Math.max(dt, 1e-3);
      padLastX = st.x; padLastZ = st.z;
      const dw = dwellStep(padDwellS, { dt, gap: padGap(st.x * U, st.z * U, SC.HERO_R * U), stopped: moved < RIM_STOP_SPEED, plaza: ms.phase === 'plaza' && run.phase !== 'running', open: pad.isOpen() });
      padDwellS = dw.s;
      if (dw.fire && performance.now() - padClosedAt >= PAD_COOL_MS) pad.open(); // never within PAD_COOL_MS of a close, whatever the trigger state says
      // the picker is up (tap or dwell): the hero WALKS round to the front of the shell (summon.ts padHeroSlot) on a path clear of the sofa / dome / pad / friends, and faces the shell
      const pickerOn = pad.isOpen() && ms.phase === 'plaza';
      if (pickerOn && !padWasOpen) {
        st.dash = null; st.preview = null; setInp(false); dn = null; run = idleRun();
        const circ = [...chatCirclesNow(), ...[...fobjs.values()].filter((q) => !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }))];
        padWalk = { wp: planRun({ x: P.x, z: P.z }, padHeroSlot(), circ), i: 0 };
      }
      // the picker just closed (back / swipe away / confirmed): the hero steps back out of the trigger zone
      if (!pickerOn && padWasOpen) padClosedAt = performance.now();
      if (!pickerOn && padWasOpen && ms.phase === 'plaza' && pad.phase() === 'closed') padExit = padExitSpot(padColliderR(SC.HERO_R * U));
      padWasOpen = pickerOn;
      if (!pickerOn) padWalk = null;
      if (padExit) {
        // walk out (cancelled by any steering input or a chat / sit)
        const gx = padExit.x / U - st.x, gz = padExit.z / U - st.z, gd = Math.hypot(gx, gz);
        if (ms.phase !== 'plaza' || inp.hold || gd * U < 0.1 || pad.isOpen()) padExit = null;
        else { const v = Math.min(runSpeedJ(SC.HERO_H_J) * 0.6, gd * 3.2), stp = Math.min(gd, v * dt); st.x += (gx / gd) * stp; st.z += (gz / gd) * stp; st.vx = (gx / gd) * stp / Math.max(dt, 1e-3); st.vz = (gz / gd) * stp / Math.max(dt, 1e-3); st.face = Math.atan2(gx, -gz); }
      }
      if (pickerOn && padWalk) {
        st.dash = null; st.preview = null;
        const last = padWalk.i >= padWalk.wp.length - 1, tgt = padWalk.wp[padWalk.i];
        const gx = tgt.x / U - st.x, gz = tgt.z / U - st.z, gd = Math.hypot(gx, gz);
        if (!last && gd * U < 0.3) padWalk.i++;
        else if (gd > 1e-4) {
          const vmax = runSpeedJ(SC.HERO_H_J) * RUN.speedK, v = last ? Math.min(vmax, gd * 3.2) : vmax, step = Math.min(gd, v * dt);
          st.x += (gx / gd) * step; st.z += (gz / gd) * step; st.vx = (gx / gd) * step / Math.max(dt, 1e-3); st.vz = (gz / gd) * step / Math.max(dt, 1e-3);
          if (gd * U > 0.06) st.face = Math.atan2(gx, -gz);
        }
        if (last && gd * U <= 0.06) { // there: turn to the shell
          st.vx = st.vz = 0;
          const want = Math.atan2(PAD.x - st.x * U, -(PAD.z - st.z * U)), step = 10 * dt;
          st.face += Math.max(-step, Math.min(step, angDiff(want, st.face)));
        }
      }
      pad.tick(dt, worldT);
    }
    // the two-shot: once the hero is no longer running, it eases onto its exact spot beside the friend (the run stops within a quarter height of it)
    if (shot && chatId && ms.phase !== 'plaza' && run.phase !== 'running') {
      // a speed-limited ease onto the spot: the walk gait follows the speed, so the hero walks the last stretch and comes to rest on it (no sliding, no overshoot)
      const gx = shot.hero.x / U - st.x, gz = shot.hero.z / U - st.z, gd = Math.hypot(gx, gz);
      if (gd > 1e-4) {
        const v = Math.min(gd / Math.max(dt, 1e-3), Math.min(gd * 3.2, runSpeedJ(SC.HERO_H_J) * RUN.speedK)), step = Math.min(gd, v * dt);
        st.x += (gx / gd) * step; st.z += (gz / gd) * step; st.vx = (gx / gd) * step / Math.max(dt, 1e-3); st.vz = (gz / gd) * step / Math.max(dt, 1e-3);
        if (gd > 0.06) st.face = Math.atan2(gx, -gz); // faces where it walks until it is there
      } else st.vx = st.vz = 0;
    }
    // the furniture walk: round to the piece's stand point at the walk / run gait of the sit approach (the legs follow the ground speed), then turn to face the piece
    if (fwalk) {
      if (ms.phase !== 'plaza' || inp.hold || keys.size || pad?.isOpen() || play?.busy()) { const c = fwalk.cancel; fwalk = null; st.vx = st.vz = 0; c(); }
      else {
        st.dash = null; st.preview = null;
        const w = fwalk, last = w.i >= w.wp.length - 1, tgt = w.wp[w.i];
        const gx = tgt.x / U - st.x, gz = tgt.z / U - st.z, gd = Math.hypot(gx, gz);
        if (!last && gd * U < 0.3) w.i++;
        else if (gd * U > 0.06) {
          w.v = sitSpeed(w.v, { dt, remaining: pathLeft({ x: P.x, z: P.z }, w.wp.slice(w.i)), last, walk: walkSpeedJ(SC.HERO_H_J) * U, run: runSpeedJ(SC.HERO_H_J) * U });
          const step = Math.min(gd, (Math.max(w.v, 0.05) / U) * dt);
          const x0 = st.x, z0 = st.z;
          st.x += (gx / gd) * step; st.z += (gz / gd) * step;
          for (const c of solids) { const q = pushOutOf(c, st.x, st.z); if (q) { st.x = q.x; st.z = q.z; } } // never through a solid (the planner's way is clear, this is the net)
          const moved = Math.hypot(st.x - x0, st.z - z0);
          st.vx = (st.x - x0) / Math.max(dt, 1e-3); st.vz = (st.z - z0) / Math.max(dt, 1e-3);
          // pressed against something for over a second: give that waypoint up (the last one: arrive where it stands)
          w.stall = moved < step * 0.3 ? w.stall + dt : 0;
          if (w.stall > 1) { w.stall = 0; if (!last) w.i++; else { st.vx = st.vz = 0; const dn3 = w.done; fwalk = null; dn3(); } }
          st.face = Math.atan2(gx, -gz);
        } else {
          st.vx = st.vz = 0; w.v = 0;
          const want = Math.atan2(w.face.x - st.x * U, -(w.face.z - st.z * U)), d = angDiff(want, st.face), step = 10 * dt;
          st.face += Math.max(-step, Math.min(step, d));
          if (Math.abs(d) < 0.06) { const dn2 = w.done; fwalk = null; dn2(); }
        }
      }
    }
    let moving = Math.hypot(st.vx, st.vz) > 0.3;
    if (ms.phase === 'seatedLoading' && sitStage === 'walk') {
      const tgt = path[0];
      if (tgt) {
        // the same gait speeds as steering (a far seat is run to, a near one walked to) with a ramp; the ground speed goes to st.vx so the legs follow it (no dragging)
        sitV = sitSpeed(sitV, { dt, remaining: pathLeft({ x: P.x, z: P.z }, path), last: path.length === 1, walk: walkSpeedJ(SC.HERO_H_J) * U, run: runSpeedJ(SC.HERO_H_J) * U });
        const r = stepToward({ x: P.x, z: P.z }, tgt, dt, Math.max(sitV, 0.05));
        const dx = r.pos.x - P.x, dz = r.pos.z - P.z;
        if (dx * dx + dz * dz > 1e-8) { P.yaw = lerpAngle(P.yaw, Math.atan2(dx, dz), 1 - Math.exp(-14 * dt)); st.face = Math.PI - P.yaw; st.vx = dx / U / Math.max(dt, 1e-3); st.vz = dz / U / Math.max(dt, 1e-3); moving = true; }
        st.x = r.pos.x / U; st.z = r.pos.z / U;
        if (r.arrived) path.shift();
      }
      if (!path.length) { sitStage = 'lie'; sitV = 0; st.vx = st.vz = 0; }
    }
    P.x = st.x * U; P.z = st.z * U;
    focusStep(dt);
    if (!seating) P.yaw = Math.PI - st.face; // MeadowCanvas.tsx L1417: player.rotation.y = PI - st.face
    // the two-shot: the hero turns to face the friend (a little toward the camera) as it stops
    if (shot && chatId && ms.phase !== 'plaza' && run.phase !== 'running') {
      const gd = Math.hypot(shot.hero.x / U - st.x, shot.hero.z / U - st.z), want = gd > 0.06 ? Math.PI - st.face : shot.yawHero;
      const dy = angDiff(want, P.yaw), step = 12 * dt;
      P.yaw += Math.max(-step, Math.min(step, dy));
      if (gd <= 0.06) st.face = faceOfYaw(P.yaw);
    }
    P.speed = Math.hypot(st.vx, st.vz) * U;
    // the card: Jupiter's st.preview (a dash to the friend arrived; cleared 7 units away) -> the bubble
    const pv = st.preview != null ? byId.get(st.preview)?.userId ?? null : null;
    if (pv !== lastPreview) { lastPreview = pv; o.onPreview(pv); }

    // chat camera progress: toward 1 while approaching / in the chat, back to 0 while leaving; the phase changes when it gets there
    {
      const dirC = othersHidden(ms) ? 1 : ms.phase === 'leavingChat' ? -1 : 0;
      if (dirC) chatK = stepProgress(chatK, dirC, dt, moveMs());
      // the two-shot only hands over to the flat chat once the hero stands on its spot (it may still be running round an obstacle when the camera has arrived)
      const shotSettled = !shot || (run.phase !== 'running' && Math.hypot(shot.hero.x - P.x, shot.hero.z - P.z) < 0.03) || (performance.now() - glideAt > 12000);
      if (ms.phase === 'approachingChat' && chatK >= 1 && shotSettled) dispatch({ type: 'chatArrived' });
      else if (ms.phase === 'leavingChat' && chatK <= 0) { if (chatId === 'bati') B.face = false; chatId = null; shot = null; shotFriend = null; chatMode = 'first'; dispatch({ type: 'chatDone' }); if (pad?.phase() === 'chat') pad.leftChat(); }
    }
    // lying amount
    const lieTarget = (ms.phase === 'seatedLoading' && sitStage === 'lie') || ms.phase === 'seated' ? 1 : 0;
    lieK += Math.sign(lieTarget - lieK) * Math.min(Math.abs(lieTarget - lieK), dt / 1.0);
    camK += Math.sign(lieTarget - camK) * Math.min(Math.abs(lieTarget - camK), dt / (CAM.moveMs / 1000));
    if (ms.phase === 'seatedLoading' && sitStage === 'lie' && lieK >= 1 && camK >= 1 && (picsOk || o.forceDome)) dispatch({ type: 'settled' });
    // dome
    const want = domeWanted(ms) ? 1 : 0;
    const rate = (dt / ((want ? DOME.riseMs : DOME.lowerMs) / 1000)) * (o.browse?.reduced ? 2 : 1); // reduced motion: the dome rises / lowers twice as fast (a short cross-fade)
    domeP += Math.sign(want - domeP) * Math.min(Math.abs(want - domeP), rate);
    dome.setProgress(ease(domeP));
    if (o.onLights) {
      lightsK = stepLights(lightsK, lightsWant(ms.phase, sitStage === 'lie', domeP, lieK, camK), dt, !!o.browse?.reduced);
      const sa = Math.round(scrimAlpha(lightsK, ease(domeP)) * 1000) / 1000;
      if (sa !== lastScrim) { lastScrim = sa; o.onLights(sa); }
    }
    dome.tick(worldT);
    if (ms.phase === 'leaving' && domeP <= 0 && lieK <= 0 && camK <= 0) dispatch({ type: 'domeDown' });

    // player pose (float mode = a glide at HOVER_Y with Jupiter's 0.12 bob and a lean into the move)
    const s = seats[ms.slot] ?? seats[0];
    const gy = moveMode === 'float' && avatarReady ? (heroKind === 'moon' ? SC.HERO_FLOAT_J + Math.sin(st.t * 2.2) * SC.HERO_BOB_J : (HOVER_Y + Math.sin(st.t * 2.2) * 0.12) * SC.fs) * U : 0;
    P.lean += ((moveMode === 'float' ? Math.min(1, P.speed / (SPEED * U * st.speedMul)) * (heroKind === 'moon' ? HERO_LEAN : 0.24) : heroKind === 'moonBody' || heroKind === 'animal' ? 0 : runLean(P.speed / U, SC.HERO_H_J)) - P.lean) * (1 - Math.exp(-6 * dt));
    const gyB = gy + bendY(P.x, P.z);
    player.position.set(P.x, gyB + (play?.lift() ?? 0), P.z);
    player.rotation.set(P.lean, P.yaw, 0, 'YXZ');
    // the hero is never moved; while the chat camera swings round it scales away when it would stand in the picture or in the camera's way (0.25 s), and comes back on leaving
    {
      const kcE = chatK > 0 ? ease(chatK) : 0, step = dt / HIDE_S;
      for (const id of new Set([...hideAt.keys(), ...hideK.keys()])) {
        const at = hideAt.get(id), want = chatId !== null && at != null && kcE >= at ? 1 : 0, cur = hideK.get(id) ?? 0;
        const nx = cur + Math.max(-step, Math.min(step, want - cur));
        if (nx <= 0 && !hideAt.has(id)) hideK.delete(id); else hideK.set(id, nx);
      }
      if (chatId === null && chatK <= 0 && [...hideK.values()].every((v) => v <= 0)) { hideAt.clear(); hideK.clear(); }
    }
    heroFadeIn = Math.min(1, heroFadeIn + dt / 0.4);
    const hg = Math.max(play?.hide() ?? 0, chatMode === 'two' ? (heroShown ? 0 : 1) : smooth(0, 1, hideK.get('hero') ?? 0));
    player.scale.setScalar(Math.max(0.001, 1 - hg) * (play?.heroScale() ?? 1) * (heroKind === 'avatar' ? SC.HERO_H_U : 1) * (heroFadeIn >= 1 ? 1 : smooth(0, 1, heroFadeIn))); player.visible = hg < 0.999;
    if (lieK > 0.001) {
      const k = ease(lieK);
      const x = tmpV.set(s.up.x, s.up.y, s.up.z).cross(v3b.set(s.front.x, s.front.y, s.front.z)).normalize();
      qm.makeBasis(x, v3a.set(s.up.x, s.up.y, s.up.z), v3b.set(s.front.x, s.front.y, s.front.z));
      lieQ.setFromRotationMatrix(qm);
      standQ.setFromEuler(player.rotation);
      player.quaternion.copy(standQ).slerp(lieQ, k);
      player.position.set(P.x + (s.origin.x - P.x) * k, gyB * (1 - k) + (s.origin.y + bendY(s.origin.x, s.origin.z)) * k, P.z + (s.origin.z - P.z) * k);
    }
    if (animalHero) {
      // the rig follows the ground: the world speed in figure heights per second sets the cadence / stride (walk C's WalkDriver), the yaw rate the turn; idle while lying on the sofa
      // the legs follow the ground the hero REALLY covers (a hero pressing into the sofa / the rim keeps a wanted speed but does not move: it stands, it does not walk on the spot)
      const got = dt > 1e-4 ? Math.hypot(P.x - hLastX, P.z - hLastZ) / dt : 0; hLastX = P.x; hLastZ = P.z;
      animalHero.fig.drive(dt, Math.min(P.speed * 1.15, got), P.yaw, HERO_FIG_H * (play?.heroScale() ?? 1), { idle: lieK > 0.05, forced: forceGait });
    } else if (avatar) {
      if (bodyHero) {
        // the standing body's gait: idle below a crawl or while lying, run past the middle of the walk -> run speeds, else walk; the ground speed sets the step cadence
        // the run amount is continuous (0 = walk .. 1 = run, from the ground speed) and the kit derives cadence and step length from the speed itself (lib/trip3d/gait.ts): no snap at a threshold
        const sj = P.speed / U, rk = smooth(walkSpeedJ(SC.HERO_H_J), runSpeedJ(SC.HERO_H_J), sj);
        bodyHero.drive(forceGait ? forceGait : lieK > 0.05 || sj < 0.3 ? 'idle' : rk > 0.5 ? 'run' : 'walk', forceGait === 'run' ? runSpeedJ(SC.HERO_H_J) * U : forceGait === 'walk' ? walkSpeedJ(SC.HERO_H_J) * U : P.speed, forceGait === 'run' ? 1 : forceGait === 'walk' ? 0 : rk);
      }
      avatar.setClip(moveMode === 'walk' && moving && lieK < 0.05 ? 'walk' : 'idle');
      avatar.tick(dt * (moveMode === 'walk' ? (moving ? cycleRate(P.speed / U, SC.HERO_H_J) : 1) : 0.7)); // the walk cycle: 1x at walking speed, faster running
    }
    if (hg < 0.5) shadow(P.x + (lieK > 0.5 ? (s.origin.x - P.x) * lieK : 0), P.z + (lieK > 0.5 ? (s.origin.z - P.z) * lieK : 0), (heroKind === 'moon' ? SC.fs * 0.4 : heroKind === 'moonBody' || heroKind === 'animal' ? HK * 0.42 : HK * (moveMode === 'float' ? 0.8 : 0.6)) * (1 - 0.6 * lieK), (heroKind === 'moon' ? SC.fs * 0.36 : heroKind === 'moonBody' || heroKind === 'animal' ? HK * 0.38 : HK * 0.55) * (1 - 0.6 * lieK));
    if (fDabs.visible) {
      for (let i = 0; i < fN; i++) { const ph = (worldT * 0.5 + i / fN) % 1; const a = i * 2.4 + worldT * 0.3; fPos[i * 3] = P.x + Math.cos(a) * 0.3 * (0.4 + ph); fPos[i * 3 + 1] = Math.max(0.03, gy - 0.05 + ph * 0.35); fPos[i * 3 + 2] = P.z + Math.sin(a) * 0.3 * (0.4 + ph); }
      fGeo.attributes.position.needsUpdate = true;
      (fDabs.material as THREE.PointsMaterial).opacity = Math.min(1, 0.4 + P.speed * 0.3) * (1 - lieK);
    }

    // Bati follows (behind-right of the player); while lying it waits beside the table
    {
      const lying = ms.phase !== 'plaza';
      // lying on the sofa: the Moon Bati flies to the front of the sofa and presents the Bluena (held up, bigger, at about the projector line)
      const projB: Project = (x, z) => { const q = screen(x, bendY(x, z) + 0.3 * HK * BATI_SIZE, z); return { x: q.x, y: q.y, ok: q.z < 1 }; };
      const viewB = { W, H };
      // in the plaza Bati keeps beside the hero, inside the visible frame (lib/moon3d/batiFollow.ts, BATI_FOLLOW); lying on the sofa / in a chat the special spots stay
      const heroT = followTarget({ x: P.x, z: P.z }, P.yaw, HK, projB, viewB);
      const tx0 = lying ? (batiPresent ? sofa.tableTop.x : 1.5) : heroT.x;
      const tz0 = lying ? (batiPresent ? sofa.tableTop.z + 0.9 : 1.6) : heroT.z;
      // Bati never hovers inside the shell: his target is pushed out of the pad's footprint
      const bt = o.summon ? outsidePad(tx0, tz0, PAD.r * 1.2 + 0.3) : { x: tx0, z: tz0 }, tx = bt.x, tz = bt.z;
      const px = B.x, pz = B.z;
      if (chatId === 'bati') { /* Bati stays where it is while it is chatted with */ }
      else if (lying) { const k = 1 - Math.exp(-3.2 * dt); B.x += (tx - B.x) * k; B.z += (tz - B.z) * k; }
      else { const r = stepFollow({ x: B.x, z: B.z }, { x: tx, z: tz }, { x: P.x, z: P.z }, HK, dt, P.speed / (SPEED * U * st.speedMul), projB, viewB); B.x = r.pos.x; B.z = r.pos.z; }
      const mvx = B.x - px, mvz = B.z - pz;
      let wantYaw = B.yaw;
      if (B.face) wantYaw = Math.atan2(cam.position.x - B.x, cam.position.z - B.z);
      else if (mvx * mvx + mvz * mvz > 1e-6) wantYaw = Math.atan2(mvx, mvz);
      else wantYaw = Math.atan2(cam.position.x - B.x, cam.position.z - B.z);
      B.yaw = lerpAngle(B.yaw, wantYaw, 1 - Math.exp(-6 * dt));
      batiPres += Math.sign((lying ? 1 : 0) - batiPres) * Math.min(Math.abs((lying ? 1 : 0) - batiPres), dt / 1.2);
      bati.position.set(B.x, (0.12 + Math.sin(worldT * 2.1) * 0.05) * BATI_SIZE + bendY(B.x, B.z) + (batiPresent ? batiPres * 0.35 * BATI_SIZE : 0), B.z);
      bati.rotation.y = B.yaw;
      if (batiSway && dt > 0) { const vx = mvx / dt, vz = mvz / dt, ax = (vx - batiVx) / dt, az = (vz - batiVz) / dt; batiVx = vx; batiVz = vz; const c = Math.cos(B.yaw), sn = Math.sin(B.yaw); batiSway(Math.max(-1, Math.min(1, (ax * c - az * sn) * 0.02)), Math.max(-1, Math.min(1, (ax * sn + az * c) * 0.02))); }
      batiPresent?.(batiPres);
      if (dt > 0) batiMove?.(Math.hypot(mvx, mvz) / dt / HK);
      batiTick(dt);
      const hb = smooth(0, 1, hideK.get('bati') ?? 0);
      bati.scale.setScalar(Math.max(0.001, 1 - hb)); bati.visible = hb < 0.999;
      if (chatId === 'bati') {
        // the 3D Bati on screen (head top, boots, centre): the flat Bati starts exactly there
        const bh = batiHeight(), by = bati.position.y - bendY(B.x, B.z), top = screenB(B.x, by + bh, B.z), foot = screenB(B.x, by, B.z);
        chatRectV.cx = top.x; chatRectV.top = top.y; chatRectV.bottom = foot.y; chatRectV.vis = top.z < 1; chatEye = by + bh * 0.5;
        if (!friendShown) bati.visible = false;
      }
      // the Bati chat has no shadow: it fades out as the camera arrives (and back in on leaving), see chatFlow.batiShadowK
      const sk = chatId === 'bati' ? batiShadowK(chatK, moveMs()) : 1;
      if (bati.visible && sk > 0.004) shadow(B.x, B.z, 0.55 * BATI_SIZE * (1 - hb) * sk);
      if (bluObj) {
        // the new Bluena follows Bati (behind / beside, smooth lag; her TRAVEL direction, not where she faces, so it does not swing round when she turns to the camera); while the hero lies on the sofa it hovers at the table, the projector's source
        if (mvx * mvx + mvz * mvz > 1e-6) travelYaw = Math.atan2(mvx, mvz);
        const spot = lying ? { x: sofa.tableTop.x, y: sofa.tableTop.y + PRESENT_LIFT + bendY(sofa.tableTop.x, sofa.tableTop.z), z: sofa.tableTop.z } : null;
        const ba = batiAnchor(); // Bati's stable anchor (feet, bob included); the travel yaw (not her facing) decides which side is behind
        bluObj.update(dt, { x: ba.x, y: ba.y, z: ba.z, yaw: travelYaw, scale: HK * Math.max(0.001, 1 - hb) }, spot);
        bluObj.group.visible = hb < 0.999;
      }
    }
    shadow(0, -1.5, 3.7, 3.1);
    placeW?.frame(worldT, dt, { x: P.x, z: P.z });
    furnW?.frame(worldT, dt);
    if (rocket) { rocket.update(worldT); shadow(rocketAt.x, rocketAt.z, rocketAt.h * ROCKET.footR * 2.3, rocketAt.h * ROCKET.footR * 2.0); }

    // friends: MeadowCanvas.tsx L1484-1531. Inside FR_IN a friend rises in (1 / 2.2 s, appearScale), past FR_OUT it sinks away; it turns to the player inside NOTICE.
    // The Moon figure is taller (lib/moon3d/scale.ts): the rise starts under the ground from MOON_SINK_J, the drawn y puts the figure's middle where Jupiter's friend was.
    proj.length = 0;
    kitList.length = 0;
    animalFr?.begin();
    if (walkFriends && !bodyCompiled && kitFriends.bodyKind() === 'walk') { bodyCompiled = true; recompile(); } // the standing body's shader is compiled once, the frame it arrives
    const bodyOk = !walkFriends || bodyCompiled;
    for (const fo of [...fobjs.values()]) {
      const f = fo.f;
      const isAnimalF = !!animalFr?.has(fo.userId);
      const d = Math.hypot(f.x - st.x, f.z - st.z);
      const was = fo.k;
      const chatting = fo.userId === chatId;
      const wantIn = fo.leaving ? 0 : chatting || showAll ? 1 : othersHidden(ms) ? 0 : d < FR_IN ? 1 : d > FR_OUT ? 0 : was > 0.001 ? 1 : 0;
      const ride = rideNow && rideId === fo.userId ? rideNow : null;
      if (!ride && !wantSet.has(fo.userId) && !fo.leaving && !chatting0(fo)) fo.leaving = true;
      fo.k = ride ? ride.k : Math.max(0, Math.min(1, was + (wantIn > was ? dt : -dt) * RISE_RATE));
      if (fo.leaving && fo.k <= 0.001) { st.friends.splice(st.friends.indexOf(f), 1); fobjs.delete(fo.userId); byId.delete(f.id); continue; }
      const kIn = fo.k;
      if (kIn <= 0.001) continue;
      // Jupiter's appear: strokes sweep up from below into the figure as it rises in (queued one per 90 ms; the rise itself is appearScale below)
      if (mfx && was <= 0.001 && !ride && !fo.leaving) mfx.appear(f.x, 0.1, f.z, SC.FRIEND_H_J);
      if (mfx && ride && pad) {
        // the summon plays EXACTLY the plaza's own friend-appear effect (the same call as above: same atlas, palette, timing), at the bowl floor, as the lid opens; no pad-only extras
        if (ride.stage === 'rising' && padBurst === 0) { padBurst = 1; mfx.appear(PAD.x / U, pad.top / U, PAD.z / U, SC.FRIEND_H_J); }
      } else if (padBurst) padBurst = 0;
      const sF = SC.S_U * (kIn >= 1 ? 1 : appearScale(kIn)) * (1 - smooth(0, 1, hideK.get('f:' + fo.userId) ?? 0));
      const a = st.t * f.w + f.ph;
      const picked = st.preview === f.id || st.dash?.id === f.id;
      const noticed = fo.noticed ? d < NOTICE_OUT : d < NOTICE;
      fo.noticed = noticed;
      const target = picked || noticed || faceCam.has(fo.userId) || chatting; // a chat friend turns to the hero (first-person chat)
      const wantYaw = chatting && chatK > 0 ? chatYaw : ride ? Math.atan2(cam.position.x - PAD.x, cam.position.z - PAD.z) : target ? Math.atan2(st.x - f.x, st.z - f.z) : fo.wd ? fo.wd.heading : Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w);
      let dd = wantYaw - fo.yaw;
      while (dd > Math.PI) dd -= Math.PI * 2;
      while (dd < -Math.PI) dd += Math.PI * 2;
      fo.yaw += dd * Math.min(1, dt * (picked ? 14 : 5));
      const yJ = walkFriends ? SC.groundY(kIn) : SC.friendY(f.y, Math.sin(st.t * BOB_RATE + f.ph), kIn);
      let x = ride ? PAD.x : f.x * U, y = yJ * U + (ride && pad ? pad.top : 0), z = ride ? PAD.z : f.z * U;
      if (ride && chatting && shotFriend && pad) {
        // the summoned friend steps off the shell to its spot as the camera glides in (and back onto it when the chat is left)
        const wk = smooth(0, 1, ease(chatK));
        x = PAD.x + (shotFriend.x - PAD.x) * wk; z = PAD.z + (shotFriend.z - PAD.z) * wk; y = yJ * U + pad.top * (1 - wk);
      }
      fo.dx = x; fo.dy = y; fo.dz = z; fo.ds = sF;
      if (chatting && chatK > 0 && chatMode !== 'two') chatEye = y + SC.eyeFig * sF; // the camera keeps level with the friend's eyes (a floating friend bobs a little)
      const hit = SC.hitOf(y, sF);
      fo.dcy = hit.cy; fo.dr = hit.r;
      const pxu = pxPerUnit(cam.position.distanceTo(v3a.set(x, y + bendY(x, z), z)));
      if (chatting) {
        // the 3D friend on screen (head top, boots, middle): the flat chat starts exactly there
        const top = isAnimalF ? screenB(x, y + HERO_FIG_H * (sF / SC.S_U) * 1.0, z) : screenB(x, y + (moonKit ? SC.headTop : 0.64) * sF, z), foot = isAnimalF ? screenB(x, y, z) : screenB(x, y + (moonKit ? SC.feetOff : 0) * sF, z);
        chatRectV.cx = top.x; chatRectV.top = top.y; chatRectV.bottom = foot.y; chatRectV.vis = top.z < 1;
      }
      if (chatting && !friendShown) continue;
      if (sF < 0.002) continue; // scaled away while the chat camera passes it
      if (isAnimalF && animalFr) {
        // a unified 3D animal friend: live (nearest few, own skeleton) or a billboard of its avatarThumb; drawn unbent at the bend's y, so the kit is not given it
        const figH = HERO_FIG_H * (sF / SC.S_U), w = fo.wd, held = !w || w.speed < 0.08 || fo.frozen || chatting || (target && !picked ? w.speed < 0.2 : false);
        animalFr.put(fo.userId, { x, y: y + bendY(x, z), z, yaw: fo.yaw, figH, speed: held ? 0 : (w?.speed ?? 0) * U, idle: held, d: chatting || ride ? 0 : d });
        shadow(x, z, 0.34 * sF * (1 - Math.min(0.5, y * 0.4)) * Math.min(1, kIn * 1.5), 0.3 * sF * (1 - Math.min(0.5, y * 0.4)) * Math.min(1, kIn * 1.5));
        const head = screenB(x, y + figH * 1.08, z), ctr = screenB(x, hit.cy, z);
        proj.push({ id: fo.userId, x: head.x, y: head.y, cx: ctr.x, cy: ctr.y, vis: head.z < 1 && ms.phase === 'plaza' && kIn > 0.6, px: figH * pxu, r: hit.r * pxu });
        continue;
      }
      const i = kitList.length;
      const e = kitPool[i] ?? (kitPool[i] = { x: 0, y: 0, z: 0, face: 0, s: 1, accent: '', userId: '', id: 0, d: 0, flap: 5, ph: 0 });
      e.x = x; e.y = y; e.z = z; e.face = fo.yaw; e.s = Math.max(0.001, sF); e.accent = fo.colour; e.userId = fo.userId; e.id = f.id; e.d = chatting || ride ? 0 : d; /* a summoned friend is the nearest figure: it wears the real head (a far friend would get the baked head card, which showed upside down while it rose) */ e.ph = f.ph;
      const flap = 5 + Math.abs(f.w) * f.rad * 4 + (target ? 2 : 0); // MeadowCanvas.tsx L1522
      e.flap = moonKit ? flap / 6 : flap; // the Moon kit's own rate is about 1 (its drift is slow: lib/trip3d/moonFriendKits.ts)
      if (walkFriends) {
        // the gait of the standing body: idle / walk, the ground speed (units / s in the kit's world = avatar heights) sets the cadence, the heading is where it faces
        const w = fo.wd, held = !w || w.speed < 0.08 || fo.frozen || chatting || (target && !picked ? w.speed < 0.2 : false);
        kitFriends.setMotion(f.id, { mode: held ? 'idle' : 'walk', speed: (w?.speed ?? 0) * U, heading: fo.yaw });
      }
      if (walkFriends && !bodyOk) continue; // the standing body has not loaded: only heads would draw (there is no fallback body), so wait
      kitList.push(e);
      shadow(x, z, (walkFriends ? 0.3 : 0.42) * sF * (1 - Math.min(0.5, y * 0.4)) * Math.min(1, kIn * 1.5) * (moonKit ? 1 : 1.2));
      const head = screenB(x, SC.headAnchorY(y, sF), z);
      const ctr = screenB(x, hit.cy, z);
      proj.push({ id: fo.userId, x: head.x, y: head.y, cx: ctr.x, cy: ctr.y, vis: head.z < 1 && ms.phase === 'plaza' && kIn > 0.6, px: SC.bodyH * sF * pxu, r: hit.r * pxu });
    }
    {
      // the hero's dust. Jupiter's trail (jupFx.ts): one pink-white brush dab behind the boots, every 0.11 s walking .. 0.04 s running (Jupiter's own interval)
      const on = avatarReady && lieK < 0.05 && hg < 0.5 && ms.phase === 'plaza';
      if (mfx) {
        const sp = Math.hypot(st.vx, st.vz), sj = P.speed / U;
        const runK = smooth(walkSpeedJ(SC.HERO_H_J), runSpeedJ(SC.HERO_H_J), sj);
        // behind the boots along the motion (Jupiter: 1.1 behind the body), at ankle height
        const back = 0.9 + 0.5 * runK;
        mfx.update(dt, cam, on && sp > 0.4 && sj > 0.5 * walkSpeedJ(SC.HERO_H_J) ? { x: st.x - (st.vx / sp) * back, y: 0.35, z: st.z - (st.vz / sp) * back, every: TRAIL_WALK_S + (TRAIL_RUN_S - TRAIL_WALK_S) * runK } : null);
      }
    }
    kitList.sort((p, q) => (p.d ?? 0) - (q.d ?? 0));
    if (animalFr) {
      animalFr.end(dt);
      for (const pr of proj) { const h = animalFr.headTop(pr.id, hv); if (h) { const q = screen(h.x, h.y, h.z); pr.x = q.x; pr.y = q.y; pr.vis = pr.vis && q.z < 1; } }
    }
    kitFriends.update(kitList, st.t, cam);
    const bp = screen(bati.position.x, 0.85 * HK * BK, bati.position.z);
    proj.push({ id: 'bati', x: bp.x, y: bp.y, cx: bp.x, cy: bp.y, vis: bp.z < 1 && ms.phase === 'plaza', px: 0 });
    shadows.count = shN;
    shadows.instanceMatrix.needsUpdate = true;

    updateCamera();
    sky.position.copy(cam.position); stars.position.copy(cam.position);
    // the sky planets: fixed in the sky (the plaza camera never turns) with a very slow drift; faded out when the camera leaves the plaza view
    const skyA = Math.max(0, 1 - 3 * Math.max(camK, chatK));
    const dr = skyDrift(st.t, !!o.jump?.still || o.light);
    for (const so of skyObjs) {
      const az = so.p.sky.az + dr.az;
      so.mesh.position.set(cam.position.x - Math.sin(az) * 300, cam.position.y + so.p.sky.el + dr.el, cam.position.z - Math.cos(az) * 300);
      so.mesh.lookAt(cam.position);
      so.mat.opacity = skyA; so.mesh.visible = skyA > 0.01;
      const sp = screen(so.mesh.position.x, so.mesh.position.y, so.mesh.position.z);
      so.x = sp.x; so.y = sp.y; so.vis = sp.z < 1 && so.mesh.visible; so.rPx = 0.5 * so.p.sky.size * pxPerUnit(300);
    }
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
    startChat, startBatiChat, leaveChat,
    /** the 3D chat friend on screen: head top / boots y, centre x (px), and whether it is in front of the camera */
    chatRect: () => chatRectV,
    /** the hand-over poof: puffs round the friend and the hero (two-shot only); false = not available (the old cross-fade is used) */
    poof: (): boolean => {
      if (!poofFx || !shot || !chatId) return false;
      const fo = fobjs.get(chatId); if (!fo) return false;
      const h = (SC.headTop - SC.feetOff) * SC.S_U, camXZ = { x: cam.position.x, z: cam.position.z };
      let sd = 11; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
      const ground = (walkFriends ? SC.groundY(1) * U : fo.dy - (shotFriend && pad ? pad.top : 0)) + SC.feetOff * SC.S_U;
      for (const feet of [{ x: shotFriend?.x ?? fo.dx, z: shotFriend?.z ?? fo.dz }, { x: shot.hero.x, z: shot.hero.z }]) {
        poofFx.spawn(poofSpots(feet, h, camXZ, POOF.perFigure, rnd).map((q) => ({ ...q, y: q.y + ground })));
      }
      return true;
    },
    /** the live puffs on screen (canvas px): centre, diameter, rotation; for the 2D layer that continues them */
    poofRects: () => (poofFx ? poofFx.snapshot().map((p) => { const sc = screenB(p.x, p.y, p.z); return { x: sc.x, y: sc.y, d: p.size * pxPerUnit(cam.position.distanceTo(v3a.set(p.x, p.y + bendY(p.x, p.z), p.z))), rot: p.rot, vis: sc.z < 1 }; }) : []),
    poofClear: () => { poofFx?.clear(); },
    poofLive: () => poofFx?.live() ?? 0,
    /** the flat chat has taken over (hide the 3D friend) or is leaving (show it again) */
    setChatFriendVisible: (v: boolean) => { friendShown = v; if (shot) heroShown = v; },
    chatK: () => chatK,
    /** tap on a friend (first tap): Jupiter's dashTo (the player flies to it and stops short; the card shows on arrival) */
    dashToFriend: (userId: string) => { const fo = fobjs.get(userId); if (!fo || ms.phase !== 'plaza') return false; if (moveMode === 'walk') st.speedMul = runSpeedJ(SC.HERO_H_J) / SPEED; return dashTo(st, fo.f.id); },
    clearPreview: () => { st.preview = null; },
    faceCamera: (who: { kind: 'friend'; id: string } | { kind: 'bati' } | null) => {
      faceCam.clear(); B.face = false;
      if (who?.kind === 'friend') faceCam.add(who.id);
      if (who?.kind === 'bati') B.face = true;
    },
    pick,
    /** test / debug: the sky planets' screen circles */
    skyPlanets: () => skyObjs.map((so) => ({ id: so.p.id, x: Math.round(so.x), y: Math.round(so.y), rPx: Math.round(so.rPx), vis: so.vis })),
    screenOf: (x: number, y: number, z: number) => screen(x, y, z),
    phase: () => ms.phase,
    /** the Bati's stable anchor for a follower (the Bluena's cloud): world position of its feet, facing yaw (radians, +z forward = atan2(dx,dz)), uniform scale of the Bati and its forward unit vector */
    batiAnchor,
    state: () => ({ bluena: { px: bluena.position.x, py: bluena.position.y, pz: bluena.position.z, scr: screen(bluena.position.x, bluena.position.y, bluena.position.z), k: bluObj.bluena.k(), kids: bluObj.group.children[0].children.length }, phase: ms.phase, domeP, lieK, camK, player: { x: P.x, z: P.z }, playerJ: { x: st.x, z: st.z, vx: st.vx, vz: st.vz }, preview: lastPreview, dashing: !!st.dash, avatarReal: !!avatar?.real, batiReal, batiError, friends: [...fobjs.keys()], shown: [...fobjs.values()].filter((f) => f.k > 0.5).map((f) => f.userId), fps, worstFrameMs: worstMs, light: o.light, move: moveMode, hero: heroKind }),
    friendSource: source,
    /** test: the Moon's brush effects' own clock (scale 0 freezes it, step moves it by hand) */
    /** the summon pad (null with ?summon=0) */
    summon: pad,
    /** the summoned friend's own chat start: the world's startChat but the friend is already on the pad */
    ensureFriend,
    /** per friend: {mode idle|walk, speed (units/s), heading (yaw), phase 0..1} for the walking body's shader (null unless ?friends=moonWalk) */
    friendStates: () => [...fobjs.values()].map((f) => ({ id: f.userId, mode: f.wd?.mode ?? null, speed: f.wd?.speed ?? 0, heading: f.wd?.heading ?? f.yaw, phase: f.wd?.phase ?? 0 })),
    headStats: () => kitFriends.headStats(),
    runBlend: () => runBlend,
    debugShowAll: (v: boolean) => { showAll = v; },
    debugGait: (g: 'idle' | 'walk' | 'run' | null) => { forceGait = g; },
    /** test / debug: the steering state, and a way to release it like a system event */
    runInfo: () => ({ phase: run.phase, pending: pendingChat, chatId, stop: { ...stopSpot }, shot: shot ? { hero: shot.hero, cam: shot.cam, mid: shot.mid, sep: shot.rig.sep, D: shot.rig.D, ok: shot.ok, lens: { ...shotLens }, friend: chatId ? { x: fobjs.get(chatId)?.dx, z: fobjs.get(chatId)?.dz } : null } : null }),
    steerInfo: () => ({ active: sm.active, reason: sm.reason, forced: sm.forced, hold: inp.hold, dn: !!dn }),
    releaseSteer,
    /** the Moon's furniture (null = none): picking, the auto-walk to a piece, the hover and the fly-away of the launch item */
    furniture: furnW ? {
      hit: (sx: number, sy: number) => furnW.hit(sx, sy), screenOf: (id: string) => furnW.screenOf(id), stats: () => furnW.stats(), setStates: (v: Record<string, FurnitureState>) => furnW.setStates(v), setLayout: (l: import('@/lib/moon3d/furnitureLayout').FurnLayout) => furnW.setLayout(l),
      hover: (id: string | null, item?: FlyingItem) => furnW.hover(id, item), fly: (id: string, item: FlyingItem, done: () => void) => furnW.fly(id, item, done),
      /** walk the hero to the piece (from the plaza only); false = not now */
      goTo: (id: string, cb: { done: () => void; cancel: () => void }): boolean => {
        const f = furnitureById(id);
        if (!f || ms.phase !== 'plaza' || fwalk || play?.busy()) return false;
        const sp = spotOf(f), others = circlesOfSolids(solids, U).filter((c) => Math.hypot(c.x - sp.x, c.z - sp.z) > 0.05);
        const sp2 = standPoint(f, others, 0.05);
        st.dash = null; st.preview = null; setInp(false); dn = null; run = idleRun();
        // the way round the solids (the sofa, the rocket, the pad, the other pieces; NOT the chat's dome circle: it is not there on the plaza) and the friends; the target's own disc is left out (the stand point is outside it)
        const circ = [...others, ...[...fobjs.values()].filter((q) => !q.leaving && q.k > 0.1).map((q) => ({ x: q.dx, z: q.dz, r: 0.8 }))];
        fwalk = { wp: clearWay(planRun({ x: P.x, z: P.z }, { x: sp2.x, z: sp2.z }, circ), circ, { x: P.x, z: P.z }), i: 0, v: P.speed, stall: 0, face: { x: sp.x, z: sp.z }, done: cb.done, cancel: cb.cancel };
        return true;
      },
      cancelWalk: () => { if (fwalk) { const c = fwalk.cancel; fwalk = null; st.vx = st.vz = 0; c(); } },
      walking: () => !!fwalk,
      walkInfo: () => (fwalk ? { wp: fwalk.wp.map((q) => ({ x: +q.x.toFixed(2), z: +q.z.toFixed(2) })), i: fwalk.i, v: fwalk.v } : null),
      circles: () => circlesOfSolids(solids, U).map((c) => ({ x: +c.x.toFixed(2), z: +c.z.toFixed(2), r: +c.r.toFixed(2) })),
    } : null,
    place: placeW ? { stats: placeW.stats, previews: placeW.previews, spotY: (id: string) => { const sp = spotById(id); return sp ? screenB(sp.x, 0, sp.z).y / H : null; }, /** a spot's centre in canvas pixels (tests / debugging) */ spotXY: (id: string) => { const sp = spotById(id); if (!sp) return null; const q = screenB(sp.x, 0.2, sp.z); return { x: q.x, y: q.y, front: q.z < 1 }; } } : null,
    /** test / debug: the rocket (door, entrance, launch) */
    /** the arrival's read-out (QA): the machine's phase, the animal's pose / clip */
    /** QA: manual time for fixed-step recordings */
    setManual: (v: boolean) => { manual = v; last = performance.now(); },
    step: (dt: number) => { stepping = true; try { const n = Math.max(1, Math.ceil(dt / 0.05 - 1e-9)); for (let i = 0; i < n; i++) frame(last + (dt / n) * 1000); } finally { stepping = false; } }, // (a frame is clamped to 0.05 s: a longer step is split)
    arrival: () => ({ on: !!o.arrival, play: play?.arrival() ?? null, fig: heroInfo(), ok: !!animalHero }),
    /** the plaza hero's drawn height in scene units at full size (calibration of ARRIVAL_FIG_H) */
    /** the unified animal: the hero's info, the crowd's budget (live skinned animals / billboards), the hero's label anchor in canvas px (rig head bone), an emote (wave | nod | bounce | shake) */
    heroInfo,
    animalCrowd: () => animalFr?.stats() ?? null,
    heroAnchor: () => { if (!animalHero) return null; animalHero.root.updateMatrixWorld(true); const h = animalHero.fig.headTop(hv); const q = screen(h.x, h.y, h.z); return { x: q.x, y: q.y, vis: q.z < 1 && player.visible }; },
    emote: (n: 'wave' | 'nod' | 'bounce' | 'shake' = 'wave') => animalHero?.fig.emote(n) ?? false,
    friendEmote: (id: string, n: 'wave' | 'nod' | 'bounce' | 'shake' = 'wave') => animalFr?.emote(id, n) ?? false,
    heroHeight: () => { const b = new THREE.Box3().setFromObject(player); return (b.max.y - b.min.y) / Math.max(1e-6, player.scale.y); },
    get rocket() { const rk = rocket; return rk && play ? { launch: (planet = 'jupiter') => play!.launch(planet), board: (dest: string) => play!.board(dest), tap: () => play!.tap(), cancel: () => play!.cancel(), stage: () => play!.stage(), busy: () => play!.busy(), door: { open: () => rk.door.open(), close: () => rk.door.close(), openness: () => rk.door.openness(), setOpen: (k: number) => rk.door.setOpen(k) }, at: () => ({ ...rocketAt, yaw: rk.group.rotation.y }), camPos: () => cam.position.toArray(), colliders: () => solids.map((c) => ({ x: +(c.x * U).toFixed(3), z: +(c.z * U).toFixed(3), r: +(c.r * U).toFixed(3), half: c.half * U, yaw: c.yaw })) } : null; },
    /** the rocket's model has loaded (null = it failed): build it, wire its door / entrance / launch. Safe to call once; a tap on the rocket before this does nothing */
    addRocket,
    stats: () => ({ place: placeW?.stats() ?? null, rocketTris: rocket?.tris ?? 0, draws: lastCalls, tris: lastTris, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? 0, budget: BUDGET, dome: dome.stats }),
    seatApproach: () => seats[0].approach,
    /** the seated browser (null with ?browse=arc): the page tells it when a large view is open and reads the focus for the large view's neighbours */
    browser,
    /** the planet strip's choice: the rows and the backdrop follow */
    setDomePlanet: (id: string) => { browser?.setPlanet(id); dome.setPlanet(id); },
    /** test / debug: the sky's slide state and a scripted press (canvas px) */
    sky: () => dome.sky,
    /** test / debug: every friend's place (Jupiter units), rise and drawn scale */
    friendsInfo: () => [...fobjs.values()].map((f) => ({ id: f.userId, x: f.f.x, z: f.f.z, k: f.k, s: f.ds, yaw: f.yaw, frozen: f.frozen })),
    projOf: (id: string) => proj.find((p) => p.id === id) ?? null,
    /** test hook: put the player somewhere (avatar heights) */
    teleport: (x: number, z: number) => { st.x = x / U; st.z = z / U; P.x = x; P.z = z; st.vx = st.vz = 0; focus.set(st.x, 0, st.z - AHEAD); },
    dispose() {
      cancelAnimationFrame(raf); ro.disconnect(); window.clearInterval(hold);
      detachSwipe();
      window.removeEventListener('pointerup', onLost); window.removeEventListener('pointercancel', onLost); o.canvas.removeEventListener('lostpointercapture', onLost); o.canvas.removeEventListener('contextmenu', onCtx);
      for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) window.removeEventListener(t, onTouch);
      document.removeEventListener('visibilitychange', onHide); window.removeEventListener('blur', onBlur); window.removeEventListener('pagehide', onPageHide); steerDbg?.remove();
      o.canvas.removeEventListener('pointerdown', onDown); o.canvas.removeEventListener('pointermove', onMove); o.canvas.removeEventListener('pointerup', onUp); o.canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      animalFr?.dispose(); pad?.dispose(); play?.dispose(); rocketFx?.dispose(); poofFx?.dispose(); rocket?.dispose(); placeW?.dispose(); furnW?.dispose(); setObstacles(null); avatar?.dispose(); batiDispose(); bluObj?.dispose(); dome.dispose(); sofa.dispose();
      kitFriends.dispose();
      ground.dispose();
      [skyGeo, shGeo, fGeo, starGeo].forEach((g) => g.dispose());
      [skyMat, shMat, starMat].forEach((m) => m.dispose());
      skyObjs.forEach((so) => { so.mesh.geometry.dispose(); so.mat.map?.dispose(); so.mat.dispose(); });
      [fTex, starTex].forEach((t) => t.dispose());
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
