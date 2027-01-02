'use client';

import { reportFrameProbe } from '@/lib/perf/lightMode';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CATEGORIES } from '@/lib/trip3d/categoryTrees';
import { BASE_LOOK, TREE_ACCENTS, HOME_ACCENTS, CZ, edgeAt, islandD, HOVER_Y, SPEED, bushSpots, distToPath, edgeR, polar, gate, pathPoints, rng, stepMeadow, steps, type MeadowInput, type MeadowState } from '@/lib/meadow/world';
import { outwardAngle, pushingOut } from '@/lib/sky/rim';
import { CLOUD_STYLE, cloudCard } from '@/components/sky/skyPaint';
import { createUchiwa } from './uchiwa';
import { createUchiwaSprites } from './uchiwaSprites';
import { createFriendsV2, loadHead, type FriendDraw } from './friendsV2';
import { YAW_STEPS, createFriendKits, kitModeFrom, kitOf, type KitDraw } from '@/lib/trip3d/friendKits';
import { TEX_SET, loadPaintTex, paintDetail, FLAGS, LOOK_BRUSH, brushCliff, brushGrassTex, createBrushFx, createKuwaharaPass, hullMaterial, hullOf, INK_SHODO } from './extras';
import { INK_MERGE, inkTwin, noInk, withInk, mergeInkPairs } from './inkMerge';
import { loadWordFont } from '@/components/frame/fonts';
import { createIdleFrames } from './idleFrames3d';
import { idleWorksOf } from '@/lib/sky/islandWorks';
import { createMeadowSofa, showtimeOn } from '@/components/showtime/meadowSofa';
import { createTreeSeats } from '@/components/showtime/seat';
import { currentPlanet } from '@/lib/planet/current';
import { visitContext } from '@/lib/planet/visit';
import { mountPlanetFurniture } from '@/components/planet/planetFurniture';
import { PLAZA_FRIEND_R } from '@/lib/planet/planets';
import { FX_RICH } from '@/lib/meadow/world';
import { appearScale, createPlazaFx, vanishScale } from './plazaFx';
import { createLanding, specMemory, type Landing } from './rocketLanding';
import { createDeparture, type Departure } from './rocketDeparture';
import type { Destination } from '@/lib/moon3d/destinations';
import { arrivalArm, ARRIVE_KEY } from '@/lib/moon3d/arrival';
import { landingKey, landsByRocket } from '@/lib/planet/plaza/rocketSite';
import { arrivalSet, DEFAULT_PALETTE } from '@/lib/moon3d/brushCover';
import { memberLookOf } from '@/lib/core/memberLook';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { ARRIVE_JUPITER_KEY, arrivalTakeOnce } from '@/lib/moon3d/arrival';
import { STANDARD_DPR, fovFor, tokensFor } from '@/lib/screen/screenClass';
import { discTapR, setLiveSkyDisc, skyDiscSpot, type DiscSpot } from '@/lib/planet/skyDisc';
import { warpBusy } from '@/lib/planet/warp';
import { escortActive } from '@/components/transition/escortFx';
import { edgeGraceSeconds, edgeGraceStart, edgeSpeedOf, stepEdgeGrace } from '@/lib/meadow/edgeGrace';
import { setHandle } from '@/lib/debugHandle';
import { cardFxOf } from '@/components/frame/FrameDeco';
import { BEND, GROW, PAL, disposeToonRamp, bend, bendY, growIn, blobTex, bushGeo, cliffGeo, cloudGeo, cloudTex, crownGeo, crownGeoLo, fadeable, flowerTex, grassTex, groundGeo, leafy, pathGeo, pathTex, toon, toonRamp, trunkGeo, tuftTex } from './look';
import { riderForm } from '@/lib/planet/current';
import { animalCapsFor, animalPlazaFormOf, animalPlazaOn, plazaSpecOf } from '@/lib/planet/animalPlaza';
import { animalHeadCard, buildAnimalRider, createFriendRiders } from './animalPlaza';
import { TRUNK_K, createOshiDoors, doorHit, doorSpot, doorTrees } from './oshiDoor';
import { discColour, planetDiscTex, tintGround } from '@/components/planet/worldLook';
import { HOME_LEAF_GLSL, leafMaskOf, GROW_DUR, MAX_STAGE, STAGE_SCALE, SWAP_AT, createStageFx, decoGeoFor, growScale, homeGeoFor, prepareHome, propsGeoFor, type HomeParts } from './myTreeGrowth';
import { tallTreeFraming } from '@/lib/screen/screenClass';
import { conchTintOf, treeTintOf, type MemberColorId } from '@/lib/planet/memberColor';
import { createReefIslands, isReef, reefCliff, reefGround } from '@/components/planet/reef/reefWorld';
import { createSeaWake } from '@/components/planet/reef/seaWake';
import { createDunes, dunesCliff, dunesGround, isDunes } from '@/components/planet/dunes/dunesWorld';
import { createLibraryIslands, isLibrary, libraryCliff, libraryGround, librarySky } from '@/components/planet/library/libraryWorld';
import { createSnowWake } from '@/components/planet/library/snowWake';
import { DOME_SKY, createDomeIslands, domeCliff, domeGround, domeGroundTex, domePathTex, isDome } from '@/components/planet/dome/domeWorld';
import { createCloudWake } from '@/components/planet/dome/cloudWake';
import { exploreOn } from '@/lib/planet/current';
import { createGekiRig } from './gekiRig';
import { pullStep, type PullFriend } from '@/lib/gekioshi/pull';
import type { GekiRuntime } from '@/lib/gekioshi/runtime';

/**
 * The meadow's 3D view (lab ?world=meadow; design/spec/meadow-look.md). Plain three.js, one WebGL context, no post pass: soft toon
 * materials, the globe bend, instanced pieces. The camera never turns; it follows the player from behind-above (south).
 */
/**
 * the anchor for the tap overlay (cut-in + round thumbnail, a DOM layer over the canvas): sent as a 'meadow:friendTap' window event
 * (and kept in window.__meadowTap) on the tap ('start'), every frame while the friend is being flown to / previewed ('move'), and 'end'.
 * Pixels are CSS px in the canvas. ring*: where the round thumbnail goes (above the friend's head, clear of the friend and the hero below);
 * screen*: the friend's back magic circle (the pop starts there; circleVisible = its back faces the camera); headTopY: the top of its head.
 */
export type MeadowTapAnchor =
  | { phase: 'end'; friendId: number }
  | { phase: 'start' | 'move'; friendId: number; who: number; accent: string; t: number; screenX: number; screenY: number; circleVisible: boolean; ringX: number; ringY: number; ringR: number; headTopY: number };
export type MeadowView = {
  /** screen point → friend id / tree uid / null */
  pick: (x: number, y: number) => { kind: 'friend'; id: number } | { kind: 'tree'; uid: number } | { kind: 'home' } | { kind: 'sofa' } | { kind: 'seat'; uid: number } | { kind: 'skyPlanet' } | null;
  /** the planet floating in the sky (design/spec/planet-warp.md): its screen spot (CSS px) */
  skyDisc?: () => DiscSpot | null;
  /** is the sky planet really showing (not hidden behind a crown, a cloud ...)? one 1 px render per probe point: call it seldom (~1/s) */
  skyDiscShows?: () => boolean;
  /** the oshi trees' doors on the screen (CSS px; centre, card size, depth, the player's world distance): the focus ring and Enter-near-door use them */
  doors?: () => { uid: number; kind: 'home' | 'tree'; x: number; y: number; w: number; h: number; z: number; dist: number }[];
  /** the door dive (DoorDive): push the camera in to a door ('in'), or start at it and pull back ('out'); returns the door on the screen now */
  /** from 'crown' (out only, the window exit's hand-off): the camera starts up at the tree's crown looking into the sky and comes down */
  dive?: (target: number | 'home', dir: 'in' | 'out', ms: number, from?: 'door' | 'crown') => { x: number; y: number } | null;
  endDive?: () => void;
  /** the dive's door on the screen now (CSS px), while a dive runs */
  diveAt?: () => { x: number; y: number } | null;
  anchor: () => { x: number; y: number };
  /** screen boxes of what the tap card must not cover: the hero and every free friend (CSS px) */
  /** sky exploration: a world point (flat coordinates) on the screen (CSS px) */
  project?: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  /** the idle winged frames: one per near free friend (max 24), screen centre + ring diameter in CSS px, nearest first */
  frames: () => { id: number; who: number; x: number; y: number; d: number; /** the friend's head (screen centre + radius): the frame flies just behind it, the head hides part of it */ hx: number; hy: number; hr: number; /** the friend's centre y and height (px), for the frame positions */ cy: number; h: number; /** the ground point under the friend (screen y) */ gy: number }[];
  obstacles: () => { hero: { x: number; y: number; w: number; h: number }; friends: { id: number; x: number; y: number; w: number; h: number }[] };
  stats: () => { calls: number; tris: number; fps: number; fpsMin: number; dpr: number; tier: number; cpuMs: number; subMs: number; f3d: number };
  /**
   * the cinematic Showtime entry / exit (lib/showtime/dive.ts): 'to' pushes the camera from its framing to `pose` over ms and holds there;
   * 'from' starts at `pose` and returns to the framing; null cancels. The globe bend's focus follows to the pose's look point (the stage's).
   */
  diveCam?: (pose: { pos: [number, number, number]; look: [number, number, number]; fov: number } | null, ms: number, dir: 'to' | 'from') => void;
  /** the camera's current vertical fov (deg) */
  camFov?: () => number;
  /** ?brush=1: a tap ripple at this screen point */
  fx: (x: number, y: number) => void;
  /** the friend as a small bust (the planet's S kit + their head, front 3/4, fixed expression), a transparent image URL for the DOM; null until baked (visit-plaza.md) */
  headCard?: (who: number) => string | null;
  /** the hero (member + Bati) as a transparent picture, front 3/4, baked once (the visit escort, visit-plaza.md); fill = the figure's height / the picture's */
  heroCard?: (view?: 'front' | 'back') => { src: string; fill: number } | null;
  /** the hero's box on the screen now (CSS px), from its drawn meshes */
  heroBox?: () => { x: number; y: number; w: number; h: number } | null;
  /** show / hide the 3D hero (the escort's picture stands in for it) */
  setHero?: (v: boolean) => void;
};
/** head cards read back once per planet + member (module-level: they outlive a canvas, e.g. across a plaza visit) */
const HEAD_CARDS = new Map<string, string>();

const QP0 = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
const PITCH = THREE.MathUtils.degToRad(Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('pitch') : '') || 33);
const DIST = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('dist') : '') || 30;
const FOV = QP0('fov', 38);
const HOME_YAW = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('homeyaw') : '') || -Math.PI / 2;
const QS = (k: string, d: string) => (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : null) ?? d;
const QP = (k: string, d: number) => Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get(k) : '') || d;
/** how far ahead of the player the camera looks: the figure sits ~73 % down the screen, in the thumb zone (client R113); ?look=base keeps R111 */
const AHEAD = QP('ahead', typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'base' ? 4.5 : 8.6);
/** ?q=hi|lo fixes the quality (no adaptive steps); ?nosimplify keeps the hero's full meshes */
const FIXED_Q = typeof window !== 'undefined' && !!new URLSearchParams(window.location.search).get('q');
/** ?off=sky,band,cloudsea,clouds,ground,path,cliff,gate,trunks,crowns,home,bushes,tufts,flowers,blobs,friends,hero (measuring) */
const OFF = new Set((typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('off') ?? '' : '').split(',').filter(Boolean));
const NO_SIMPLIFY = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('nosimplify');
/** the hero's height in world units (1/6-1/8 of the screen at the default framing) */
const HERO_H = 2.9;
/** the animal rider (animalPlaza) is drawn this much taller than the kit hero (the seated animal + Bati read smaller than the lying kit figure at the same box height; ?ahk= to tune) */
const ANIMAL_HERO_K = Number(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('ahk') : null) || 1.45;
/** a v2 friend's height in world units (a little smaller than the hero) */
const FIG = 2.5;
/** soft crown colours per category (pink blossom, gold, mint, lavender, peach, sky, lemon, coral, lilac, teal, rose, apple) */
export const CROWNS = ['#f79fbd', '#f6b14a', '#79d6b4', '#b9a4f4', '#f7b57c', '#8cc4f4', '#f2d45a', '#f5907c', '#e0a2f2', '#6fcf9a', '#f39ab4', '#9fd456'];

/** meshopt-quantised attributes (normalised ints) clamp once transformed: copy them to plain floats first */
export function floatGeo(src: THREE.BufferGeometry) {
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv']) {
    const at = src.attributes[k] as THREE.BufferAttribute | undefined;
    if (!at) continue;
    const f = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(k, new THREE.BufferAttribute(f, at.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

export function MeadowCanvas({ heroSpec, st, inp, selfMini, onView, member, paused = false, island, soar, onSoarStart, homeStage = 7, arrive = false, homeStageFrom, homeColor = null, geki }: { /** the member's saved avatar spec (animal plaza only; lib/planet/animalPlaza.ts): the hero's animal when no rocket spec / ?animal= overrides it */ heroSpec?: import('@/lib/avatar/spec').AvatarSpec | null; /** 激推しモード (lib/gekioshi): the machine + callbacks; missing = the mode is off (default) */ geki?: GekiRuntime; /** came down from the sky onto the own plaza (seamless landing): the island arrival camera (high over the middle, swooping down) */ arrive?: boolean; /** a lift-off begins (the flier starts rising off the rim, or leans out past it): the sky can be built under the clouds meanwhile */ onSoarStart?: () => void;  /** the stage the tree showed before (back from the room with more works: the stage-up plays from it) */ homeStageFrom?: number; /** the host's member colour (lib/planet/memberColor.ts): My Tree's foliage / My Island's conch; null = as painted */ homeColor?: MemberColorId | null; /** My Tree's growth stage 0..8 (components/meadow/myTreeGrowth.ts); a change while open plays the stage-up */ homeStage?: number; st: MeadowState; inp: React.MutableRefObject<MeadowInput>; selfMini: number; member: string; paused?: boolean; onView: (v: MeadowView) => void; /** sky exploration (components/sky): an island scene: the centre tree is the island's big category tree (no My Tree), with a big fan */ island?: { centreFan: number; arrive?: boolean; /** the island's works by friend id (its feed, <= 88 h): the idle frames carry these (client 12/19) */ workOf?: (id: number) => { src: string; price?: number | null } | null; /** every picture its figures can carry (the idle atlas) */ srcs?: string[] }; /** sky exploration: soaring off the rim (any direction, or the gate's last stepping cloud): clouds push up from below, the flier and the camera rise, then soar(dir) is called once (dir = the outward angle) */ soar?: (dir: number) => void }) {
  const soarCb = useRef(soar);
  soarCb.current = soar;
  const soarStartCb = useRef(onSoarStart);
  soarStartCb.current = onSoarStart;
  const pausedRef = useRef(paused);
  const heroSpecRef = useRef(heroSpec ?? null);
  heroSpecRef.current = heroSpec ?? null;
  pausedRef.current = paused;
  const homeStageRef = useRef(homeStage);
  homeStageRef.current = homeStage;
  const homeFromRef = useRef(homeStageFrom);
  const homeColorRef = useRef(homeColor);
  homeColorRef.current = homeColor;
  const gekiRef = useRef(geki);
  gekiRef.current = geki;
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const dpr = Math.min(STANDARD_DPR, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none';
    renderer.localClippingEnabled = true; // the rocket's ground plane (rocketLanding.ts clipAtGround): only materials that carry a clipping plane are affected
    const scene = new THREE.Scene();
    // Venus's cloud-terrace dusk (components/planet/dome): a warm peach sky and fog; every other planet keeps the meadow's
    const DOME = isDome();
    const SKYC = DOME ? DOME_SKY : null;
    scene.background = new THREE.Color(SKYC?.mid ?? PAL.skyMid);
    scene.fog = new THREE.Fog(new THREE.Color(SKYC?.fog ?? '#e9d9e8'), 70, 190);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.5, 900);
    const topEl = PITCH - THREE.MathUtils.degToRad(FOV / 2);
    const dirAt = (az: number, el: number, d: number) => new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(d);
    // the globe's horizon as seen from this camera: the shallowest ray that still touches the bent ground
    const kB = QP('bend', 0.011), hC = Math.sin(PITCH) * DIST, bC = Math.cos(PITCH) * DIST;
    let elH = Math.PI / 2;
    for (let u = 0; u < 200; u += 0.5) elH = Math.min(elH, Math.atan((hC + kB * u * u) / (bC + u)));
    const USE_GLB0 = !island && !new URLSearchParams(window.location.search).has('prochome');
    // the felt / nihonga trees break up when simplified to a phone budget: the category trees stay the round toon trees unless ?cattrees=glb
    const CAT_GLB0 = new URLSearchParams(window.location.search).get('cattrees') === 'glb';
    /** quality tier: 0 full, 1 lighter (no far crowns' detail, fewer small cards), 2 lightest (30 fps safe) — set by the frame-time watcher */
    let tier = (() => { const q = new URLSearchParams(window.location.search); const t = Number(q.get('tier')); return q.get('q') === 'lo' ? 2 : q.get('q') === 'hi' ? 0 : t >= 0 && t <= 2 ? t : 0; })();
    const disposables: { dispose(): void }[] = [];
    /** ?outline=1: [source, hull] pairs (the hull's count follows the source every frame) */
    const hulls: [THREE.InstancedMesh, THREE.InstancedMesh][] = [];
    let gone = false;
    const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);
    // ?off=a,b,...: hide named parts (to measure what each costs); every part goes into the scene through add()
    const parts: Record<string, THREE.Object3D[]> = {};
    // Mercury's pastel reef (components/planet/reef): same plaza, sea ground, shell islands instead of trees; no grass dressing
    // a sea-trip island on Mercury (design/spec/sea-explore.md) is a reef too: the category conch in the middle, 8 shell sub islands
    // Pluto's snowy book land (components/planet/library) is dressed the same way: its own ground, islands (the tower, the book cottages), no grass dressing
    const LIB = isLibrary();
    // Saturn's Ring Dunes (components/planet/dunes) is dressed the same way: sand ground, records instead of trees
    const DUNES = isDunes();
    const REEF = isReef() || LIB || DUNES || DOME;
    // (Pluto: the sand path is left out, the snowfield keeps its footprints instead)
    const off = REEF ? new Set([...OFF, 'bushes', 'tufts', 'flowers', ...(LIB ? ['path'] : []), ...(!exploreOn() ? ['gate'] : [])]) : OFF;
    const add = (name: string, o: THREE.Object3D) => {
      scene.add(o);
      (parts[name] ??= []).push(o);
      if (off.has(name)) o.visible = false;
    };

    // light: warm key from upper left-front, a lavender-sky / green-ground fill (the toon ramp does the steps)
    scene.add(new THREE.HemisphereLight(new THREE.Color(SKYC?.hemiSky ?? '#e6dcff'), new THREE.Color(SKYC?.hemiGround ?? '#b8d070'), 1.2));
    const sun = new THREE.DirectionalLight(new THREE.Color(SKYC?.sun ?? '#fff2cc'), 2.1);
    sun.position.set(-0.75, 1, 0.55);
    scene.add(sun);

    // sky dome (not bent): blue top, lavender middle, peach horizon
    const sky = new THREE.Mesh(
      keep(new THREE.SphereGeometry(600, 24, 12)),
      keep(new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { a: { value: new THREE.Color(SKYC?.top ?? PAL.skyTop) }, b: { value: new THREE.Color(SKYC?.mid ?? PAL.skyMid) }, c: { value: new THREE.Color(SKYC?.low ?? PAL.skyLow) }, top: { value: -Math.sin(elH) } },
        vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 a; uniform vec3 b; uniform vec3 c; uniform float top; varying vec3 vp; void main(){ float h = vp.y - top; vec3 col = mix(c, b, smoothstep(0.0, 0.13, h)); col = mix(col, a, smoothstep(0.16, 0.34, h)); gl_FragColor = vec4(col, 1.0);\n#include <colorspace_fragment>\n}',
      })),
    );
    if (isLibrary()) librarySky((sky.material as THREE.ShaderMaterial).uniforms as never, scene);
    sky.renderOrder = -10;
    add('sky', sky);
    const jup = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), keep(new THREE.MeshBasicMaterial({ map: keep(planetDiscTex({ styleable: true })), color: discColour(), transparent: true, fog: false, depthWrite: false })));
    jup.scale.setScalar(26);
    // drawn right after the sky dome and before the far cloud band: everything nearer (the band, the world) hides it (R-LOOK-11)
    jup.renderOrder = -9;
    // where it shows on the screen (lib/planet/skyDisc.ts, owner 12/19: right of centre, a moderate height, within thumb reach); the
    // spot is recomputed when the size or the horizon on the screen changes, then turned into a direction from the camera every frame
    let disc: DiscSpot | null = null, discKey = '';
    const discDir = new THREE.Vector3();
    add('sky', jup);

    // the cloud band on the horizon (sky layer: follows the camera, drawn behind the world, never bent)
    const band = new THREE.Group();
    {
      const r = rng(23);
      const bm = keep(new THREE.MeshBasicMaterial({ map: null as unknown as THREE.Texture, transparent: true, depthWrite: false, fog: false }));
      const bandTex = keep(cloudTex());
      bm.map = bandTex;
      // one instanced draw for the whole band (was 30 meshes = 30 draw calls)
      const bi = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), bm, 30);
      const o = new THREE.Object3D();
      for (let i = 0; i < 30; i++) {
        const az = -0.5 + (i / 29) * 1.0 + (r() - 0.5) * 0.05;
        const el = elH - THREE.MathUtils.degToRad(QP('bandel', 2.2) + r() * 1.4);
        o.position.copy(dirAt(az, el, 380));
        o.scale.setScalar(26 + r() * 18);
        o.lookAt(0, 0, 0);
        o.updateMatrix();
        bi.setMatrixAt(i, o.matrix);
      }
      bi.renderOrder = -8;
      bi.frustumCulled = false;
      band.add(bi);
    }
    add('band', band);
    // the cloud sea: a soft disc far below + puffs round the island
    const sea = new THREE.Mesh(keep(new THREE.CircleGeometry(420, 48).translate(0, -CZ, 0)), keep(bend(new THREE.MeshBasicMaterial({ color: new THREE.Color(SKYC?.sea ?? '#efeaf6') }), 'b')));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -9;
    add('cloudsea', sea);
    const cTex = keep(cloudTex());
    const puffs: { x: number; y: number; z: number; s: number }[] = [];
    {
      const r = rng(11);
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2;
        const [x, z] = polar(a, edgeR(a) + 4 + r() * (i < 40 ? 22 : 80));
        puffs.push({ x, y: -7.5 + r() * 3.5, z, s: 9 + r() * 12 });
      }
    }
    const puffMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.625)), keep(bend(new THREE.MeshBasicMaterial({ map: cTex, transparent: true, alphaTest: 0.3, depthWrite: true }), 'p')), puffs.length);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.5, 0, 0));
      puffs.forEach((p, i) => puffMesh.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(p.s, p.s, 1))));
      puffMesh.frustumCulled = false;
    }
    add('cloudsea', puffMesh);
    let cloudMesh!: THREE.InstancedMesh;
    const cloudPos: { x: number; z: number }[] = [];
    const cloudMats: THREE.Matrix4[] = [];
    // round 3D cloud clusters hugging the cliff foot all round (the sea of clouds the meadow floats in)
    {
      const r = rng(31);
      const n = BASE_LOOK ? 14 : 20;
      cloudMesh = new THREE.InstancedMesh(keep(cloudGeo(5)), keep(toon({ vertexColors: true, color: 0xffffff, emissive: new THREE.Color('#7e7a9e'), emissiveIntensity: 0.55 }, 'cl')), n);
      const q = new THREE.Quaternion();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.1;
        const [x, z] = polar(a, edgeR(a) + 2.6 + r() * 2.5);
        const sc = 4.2 + r() * 2.8;
        cloudPos.push({ x, z });
        cloudMats.push(new THREE.Matrix4().compose(new THREE.Vector3(x, -3.9 + r() * 1.6, z), q.setFromEuler(new THREE.Euler(0, r() * 6, 0)), new THREE.Vector3(sc, sc * 0.8, sc)));
      }
      cloudMesh.frustumCulled = false;
      add('clouds', cloudMesh);
    }

    // the island: grass top, path, lip and layered cliff
    const gTex = keep(DOME ? domeGroundTex() : FLAGS.paint ? brushGrassTex() : grassTex());
    const groundMat = keep(toon({ vertexColors: true, map: gTex }, 'g'));
    tintGround(groundMat);
    // cloud tops are lighter than the grass: the cream ground colour lifted a little over the toon ramp
    if (DOME) groundMat.color.setRGB(1.2, 1.15, 1.1);
    const ground = new THREE.Mesh(keep(groundGeo()), groundMat);
    if (DOME) domeGround(ground.geometry);
    else if (REEF) (LIB ? libraryGround : DUNES ? dunesGround : reefGround)(ground.geometry);
    ground.frustumCulled = false;
    add('ground', ground);
    const pTex = keep(DOME ? domePathTex() : pathTex());
    const path = new THREE.Mesh(keep(pathGeo(pathPoints(), 3.2)), keep(toon({ map: pTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }, 'pa')));
    path.frustumCulled = false;
    add('path', path);
    const cliffMat = keep(toon({ vertexColors: true }, 'c'));
    if (FLAGS.paint) brushCliff(cliffMat);
    const cliff = new THREE.Mesh(keep(cliffGeo()), cliffMat);
    if (DOME) domeCliff(cliff.geometry);
    else if (REEF) (LIB ? libraryCliff : DUNES ? dunesCliff : reefCliff)(cliff.geometry);
    cliff.frustumCulled = false;
    add('cliff', cliff);

    // the gate and the stepping clouds out
    const g = gate();
    const wood = keep(toon({ color: new THREE.Color('#c98b55') }, 'w'));
    const gateGrp = new THREE.Group();
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.22, 0.26, 3.4, 8)), wood);
      post.position.set(s * 1.7, 1.7, 0);
      gateGrp.add(post);
    }
    const arch = new THREE.Mesh(keep(new THREE.TorusGeometry(1.7, 0.2, 6, 16, Math.PI)), wood);
    arch.position.y = 3.3;
    gateGrp.add(arch);
    gateGrp.position.set(g.x, 0, g.z);
    gateGrp.rotation.y = -g.a + Math.PI / 2;
    add('gate', gateGrp);
    const stepMat = keep(toon({ color: new THREE.Color('#f7f3ff') }, 's'));
    for (const s of steps()) {
      const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(s.r, s.r * 0.8, 0.5, 14)), stepMat);
      m.position.set(s.x, -0.35, s.z);
      add('gate', m);
    }

    // trees: one instanced trunk draw and two crown draws (near = full lumps, far = the 5-lump LOD), per-instance crown colour and
    // an occluder fade; instances are re-sorted into near / far a few times a second (cheap: ~20 trees)
    const trees = st.trees;
    const procTrees = trees.filter((t) => !(REEF && (t.kind === 'home' || t.kind === 'ring')) && (t.kind === 'home' ? !USE_GLB0 : t.kind === 'plain' || !CAT_GLB0));
    const nT = Math.max(1, procTrees.length);
    const fadeGeo = (g: THREE.BufferGeometry) => { g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(nT), 1)); return g; };
    const trunkMesh = new THREE.InstancedMesh(keep(fadeGeo(trunkGeo())), keep(fadeable(toon({ color: new THREE.Color('#d39447') }, 't'), true, 't')), nT);
    const crownMat = keep(fadeable(leafy(toon({ color: 0xffffff, vertexColors: true }, 'cr'), FLAGS.paint ? 15 : 9, FLAGS.paint ? 'crp' : 'cr'), true, 'cr'));
    const crownNear = new THREE.InstancedMesh(keep(fadeGeo(crownGeo(3))), crownMat, nT);
    const crownFar = new THREE.InstancedMesh(keep(fadeGeo(crownGeoLo(3))), crownMat, nT);
    const treeM = procTrees.map((t) => {
      const H = t.h;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (t.uid * 1.7) % 6.28, 0));
      const c = new THREE.Color();
      if (t.crown) c.set(t.crown);
      else if (t.kind === 'cat') c.set(['#f79fbd', '#f6b14a', '#f8a6c2', '#79d6b4'][trees.filter((x) => x.kind === 'cat').indexOf(t) % 4]);
      else if (t.cat >= 0) c.set(CROWNS[t.cat % CROWNS.length]);
      else c.set(t.kind === 'home' ? '#62b85a' : t.uid % 2 ? PAL.crown : '#6dbd5c');
      return { t, crown: new THREE.Matrix4().compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(H * 1.15, H, H * 1.15)), c, fade: 0 };
    });
    {
      const m = new THREE.Matrix4();
      // a tree with a door (oshiDoor.ts) gets a stouter trunk and bigger root buttresses, so the door always sits inside the trunk (owner 12/19)
      const doorSet = new Set(QS('doors', '1') === '0' ? [] : doorTrees(trees, !!island));
      procTrees.forEach((t, i) => { const k = doorSet.has(t) ? TRUNK_K : 1; trunkMesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (t.uid * 1.7) % 6.28, 0)), new THREE.Vector3(t.h * 1.25 * k, t.h, t.h * 1.25 * k))); });
      trunkMesh.count = procTrees.length;
      for (const im of [trunkMesh, crownNear, crownFar]) im.frustumCulled = false;
      add('trunks', trunkMesh);
      add('crowns', crownNear);
      add('crowns', crownFar);
      // the trunks' and near crowns' ink in their own draw (inkMerge.ts: -2 draws, the same picture); the far crowns keep a hull (its count stops at OUT_LOD)
      const fold = FLAGS.outline && INK_MERGE && !INK_SHODO;
      if (fold) {
        for (const [im, w] of [[trunkMesh, 0.014], [crownNear, 0.02]] as const) {
          withInk(im.material as THREE.Material, { push: w, wobble: true, color: '#5a3e2b' });
          im.geometry = keep(inkTwin(im.geometry));
        }
        noInk(crownFar.geometry); // shares the crowns' material
      }
      if (FLAGS.outline) for (const [im, w] of (fold ? [[crownFar, 0.02]] : [[trunkMesh, 0.014], [crownNear, 0.02], [crownFar, 0.02]]) as [THREE.InstancedMesh, number][]) hulls.push([im, hullOf(im, w, 'tr' + hulls.length, keep)]);
    }
    // the oshi uchiwa on the 8 pushed trees: painted cut-out sprite cards by default (uchiwaSprites.ts, client R115), ?uchiwa=proc the
    // procedural arms + fans (uchiwa.ts), ?uchiwa=off none. The sprites set each tree's accent (= its fan rim) for its butterflies.
    const ring8 = trees.filter((t) => t.kind === 'ring');
    const UCHIWA = BASE_LOOK || REEF || !ring8.length ? 'off' : (new URLSearchParams(window.location.search).get('uchiwa') ?? 'sprite');
    const uchiwa = UCHIWA === 'proc'
      ? createUchiwa(keep, ring8.map((t, i) => ({ x: t.x, z: t.z, h: t.h, word: t.word ?? CATEGORIES[t.cat]?.name ?? '', yaw: Math.atan2(t.x * 0.4, 20), rim: TREE_ACCENTS[i % TREE_ACCENTS.length] })))
      : null;
    if (uchiwa) add('uchiwa', uchiwa.group);
    let uSprites: Awaited<ReturnType<typeof createUchiwaSprites>> = null;
    if (UCHIWA !== 'off' && UCHIWA !== 'proc')
      // an island scene: the big centre tree's big fan (the island word) shares the ring's atlas (one draw, one canvas)
      void createUchiwaSprites(keep, [
        ...ring8.map((t) => ({ x: t.x, z: t.z, h: t.h, word: t.word ?? CATEGORIES[t.cat]?.name ?? '' })),
        ...(island ? trees.filter((t) => t.kind === 'home').map((t) => ({ x: t.x, z: t.z, h: t.h, word: t.word ?? '', scale: island.centreFan })) : []),
        // sky islands (owner 12/19, R131: the floating fans read as detached from their trees): the same attached arm as the home plaza
        // (it grows out of the trunk's flank, clear of the door, the fan beside the crown); ?islandfan=float = the old floating fan
      ], island && QS('islandfan', 'arm') === 'float' ? { float: true, floatAt: [QP('fanout', 0.5), QP('fanup', 0.42)] } : QS('doors', '1') === '0' ? {} : { rootFlank: QP('armflank', 0.88) }).then((u) => {
        if (!u || gone) return;
        uSprites = u;
        u.accents.slice(0, ring8.length).forEach((a, i) => (TREE_ACCENTS[i] = a));
        add('uchiwa', u.group);
      });
    const NEAR_TREE = 13;
    /** the trees' ink only within OUT_LOD of the player (?outlod=0 = every tree as before) */
    const OUT_LOD = new URLSearchParams(window.location.search).has('outlod') ? Number(new URLSearchParams(window.location.search).get('outlod')) || 0 : 20;
    const farTrees: { e: (typeof treeM)[number]; d: number }[] = [];
    let farInk = 0, bushInk = 0;
    const sortTrees = (fx: number, fz: number) => {
      let n = 0, f = 0;
      const tf = trunkMesh.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
      const nf = crownNear.geometry.attributes.aFade as THREE.InstancedBufferAttribute, ff = crownFar.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
      // the far crowns go in nearest-first, so their ink hull can stop at OUT_LOD (owner 12/19: no outline on far trees, ~ -7k triangles)
      farTrees.length = 0;
      treeM.forEach((e, i) => {
        tf.setX(i, e.fade);
        const d = Math.hypot(e.t.x - fx, e.t.z - fz);
        if (d < NEAR_TREE && tier < 2) {
          crownNear.setMatrixAt(n, e.crown), crownNear.setColorAt(n, e.c), nf.setX(n++, e.fade);
        } else farTrees.push({ e, d });
      });
      farTrees.sort((a, b) => a.d - b.d);
      farInk = 0;
      for (const { e, d } of farTrees) {
        crownFar.setMatrixAt(f, e.crown), crownFar.setColorAt(f, e.c), ff.setX(f++, e.fade);
        if (OUT_LOD <= 0 || d < OUT_LOD) farInk = f;
      }
      crownNear.count = n;
      crownFar.count = f;
      for (const im of [crownNear, crownFar]) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        (im.geometry.attributes.aFade as THREE.InstancedBufferAttribute).needsUpdate = true;
      }
      tf.needsUpdate = true;
    };
    // our 3D gouache trees (GLB): My Tree (tree-mytree-g3d: door, steps) and the felt / nihonga trees for the pushed ring and the
    // category trees (simplified at load), toon-lit with their painted texture; the leaf colour is re-tinted per tree (bark kept)
    const gl = new GLTFLoader();
    gl.setMeshoptDecoder(MeshoptDecoder);
    const USE_GLB = USE_GLB0;
    const CAT_GLB = CAT_GLB0;
    const loadGlb = (url: string) =>
      new Promise<{ geo: THREE.BufferGeometry; map: THREE.Texture | null } | null>((ok) =>
        gl.load(url, (gq) => {
          let mesh: THREE.Mesh | null = null;
          gq.scene.updateMatrixWorld(true);
          gq.scene.traverse((o) => { if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh; });
          if (!mesh) return ok(null);
          const m0 = mesh as THREE.Mesh;
          const geo = floatGeo(m0.geometry);
          geo.applyMatrix4(m0.matrixWorld);
          geo.computeBoundingBox();
          const bb = geo.boundingBox!;
          const h = bb.max.y - bb.min.y;
          geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
          geo.scale(1 / h, 1 / h, 1 / h);
          const map = (m0.material as THREE.MeshStandardMaterial).map ?? null;
          if (map) map.colorSpace = THREE.SRGBColorSpace;
          ok({ geo, map });
        }, undefined, () => ok(null)),
      );
    const leafMat = (map: THREE.Texture | null, key: string, masked = false) => {
      const m = toon({ map }, key);
      const inner = m.onBeforeCompile;
      if (masked) {
        // My Tree / the sprout: the member colour only on the masked foliage (myTreeGrowth HOME_LEAF_GLSL, leafMaskOf)
        m.onBeforeCompile = (sh, r) => {
          sh.uniforms.uBaseCrown = { value: new THREE.Color('#74c75a') };
          sh.vertexShader = 'attribute vec3 aCrown;\nattribute float aLeaf;\nvarying vec3 vCrown;\nvarying float vLeaf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrown = aCrown;\nvLeaf = aLeaf;');
          sh.fragmentShader = 'uniform vec3 uBaseCrown;\nvarying vec3 vCrown;\nvarying float vLeaf;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>' + HOME_LEAF_GLSL);
          inner?.call(m, sh, r);
        };
        const k0 = m.customProgramCacheKey.bind(m);
        m.customProgramCacheKey = () => k0() + 'leafmask';
        return m;
      }
      m.onBeforeCompile = (sh, r) => {
        sh.vertexShader = 'attribute vec3 aCrown;\nvarying vec3 vCrown;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrown = aCrown;');
        sh.fragmentShader = 'varying vec3 vCrown;\n' + sh.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
  { vec3 c0 = diffuseColor.rgb;
    float leaf = smoothstep(0.6, 0.8, c0.g / max(c0.r, 0.02));
    float lum = dot(c0, vec3(0.3, 0.55, 0.15));
    vec3 tinted = mix(vCrown * 0.62, vCrown * 1.12 + vec3(0.08, 0.07, -0.04), smoothstep(0.18, 0.62, lum));
    diffuseColor.rgb = mix(c0 * vec3(1.0, 0.93, 0.86), tinted, leaf); }`,
        );
        inner?.call(m, sh, r);
      };
      return m;
    };
    const glbTrees: { kind: 'home' | 'a' | 'b'; url: string; list: typeof trees; tris: number }[] = [
      { kind: 'home', url: '/lab/planet-mini/tree-mytree-g3d.glb', list: REEF ? [] : trees.filter((t) => t.kind === 'home'), tris: QP('hometris', 0) },
      { kind: 'a', url: '/lab/planet-mini/tree-felt-3d.glb', list: CAT_GLB ? trees.filter((t) => (t.kind === 'ring' || t.kind === 'cat') && t.uid % 2 === 0) : [], tris: QP('cattris', 1400) },
      { kind: 'b', url: '/lab/planet-mini/tree-nihonga-3d.glb', list: CAT_GLB ? trees.filter((t) => (t.kind === 'ring' || t.kind === 'cat') && t.uid % 2 === 1) : [], tris: QP('cattris', 1400) },
    ];
    let homeFade: { value: number } | null = null;
    // the reef's look: the meadow's ink hulls, its brush tile (the planet's bark tile) as paint detail, the planet's word face on the sails
    const reefPaint = REEF ? loadPaintTex('c', 'bark') : null;
    const reef = REEF
      ? (DOME ? createDomeIslands : LIB ? createLibraryIslands : DUNES ? createDunes : createReefIslands)(keep, trees, loadGlb, {
          hull: FLAGS.outline ? { material: (w, k) => keep(hullMaterial(w, k)), of: (im, w, k) => hullOf(im, w, k, keep) } : undefined,
          paint: (m, scale, key, strength) => void reefPaint!.then((p) => { if (p && !gone) (keep(p.tex), paintDetail(m, p, scale, key, strength)); }),
          wordFont: loadWordFont(DOME ? 'venus' : 'mercury'),
          bend,
          homeTint: homeColorRef.current ? conchTintOf(homeColorRef.current) : null,
        })
      : null;
    if (reef) add('home', reef.group);
    if (reef?.foam) add('home', reef.foam);
    // ---- My Tree's growth (myTreeGrowth.ts): the stage shown, the stage-up (squash, swap, spring + a puff of painted dabs)
    const clampStage = (n: number) => Math.max(0, Math.min(MAX_STAGE, Math.round(n) || 0));
    let homeShown = clampStage(homeFromRef.current ?? homeStageRef.current);
    let homeKit: { im: THREE.InstancedMesh; hull: THREE.InstancedMesh | null; deco: THREE.InstancedMesh; props: THREE.InstancedMesh; propsHull: THREE.InstancedMesh | null; parts: HomeParts; crown: Float32Array; x: number; z: number; h: number; unitH: number; fades: { value: number }[]; sprout: { im: THREE.InstancedMesh; hull: THREE.InstancedMesh | null } | null } | null = null;
    /** stages 0 and 1 show the modelled sprout home (tree-sprout-g3d: mound, door, stem, leaves) once it has loaded */
    const useSprout = (s: number) => s <= 1 && !!homeKit?.sprout;
    /** My Tree's world height now (the tap area, the camera framing); the old tree is 9 */
    let homeHW = 0;
    /** the member colour the tree / conch wears now */
    let tintShown = homeColorRef.current;
    let grow: { from: number; to: number; t: number; swapped: boolean } | null = null;
    let homeK: number = STAGE_SCALE[homeShown];
    const GROW_CALM = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    /** My Tree grows with the works inside (owner 2026-12-19: growth v3 ON by default); ?growth=0 shows the old fixed tree for comparison */
    const GROWTH_ON = new URLSearchParams(window.location.search).get('growth') !== '0';
    const stageFx = GROWTH_ON && USE_GLB0 ? createStageFx(bend) : null;
    if (stageFx) (keep(stageFx), add('home', stageFx.mesh));
    const setHomeScale = (k: number) => {
      homeK = k;
      st.homeK = k;
      if (!homeKit) return;
      const H = homeKit.h * k;
      homeHW = H * homeKit.unitH;
      homeKit.im.setMatrixAt(0, new THREE.Matrix4().compose(new THREE.Vector3(homeKit.x, 0, homeKit.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, HOME_YAW, 0)), new THREE.Vector3(H, H, H)));
      homeKit.im.instanceMatrix.needsUpdate = true;
    };
    const setHomeStage = (s: number) => {
      if (!homeKit) return;
      const k = homeKit;
      const g = homeGeoFor(k.parts, s);
      g.setAttribute('aCrown', new THREE.InstancedBufferAttribute(k.crown, 3));
      const old = k.im.geometry, oldDeco = k.deco.geometry;
      k.im.geometry = g;
      if (k.hull) k.hull.geometry = g;
      const sp = useSprout(s);
      k.im.visible = !sp;
      if (k.hull) k.hull.visible = !sp;
      if (k.sprout) {
        k.sprout.im.visible = sp;
        if (k.sprout.hull) k.sprout.hull.visible = sp;
      }
      const shown = sp ? k.sprout!.im.geometry : g;
      k.unitH = shown.boundingBox?.max.y ?? 1;
      k.deco.geometry = decoGeoFor(shown, s, { sproutModel: sp });
      // the lanterns and the swing (painted props, their own ink hull)
      const oldProps = k.props.geometry;
      k.props.geometry = propsGeoFor(k.parts, s) ?? new THREE.BufferGeometry();
      if (k.propsHull) k.propsHull.geometry = k.props.geometry;
      oldProps.dispose();
      k.props.visible = !!k.props.geometry.attributes.position;
      if (k.propsHull) k.propsHull.visible = k.props.visible;
      if (old !== k.parts.base) old.dispose();
      oldDeco.dispose();
      homeShown = s;
    };
    /** lab: __meadow.growTo(n) previews a stage-up without the works changing */
    let growOverride: number | null = null;
    /** lab ?growslow=N plays the stage-up N times slower (to look at its frames) */
    const GROW_SLOW = Math.max(1, QP('growslow', 1));
    let reefGrowInit = false, reefGrowSeen = false;
    const stepGrow = (dt0: number) => {
      const dt = dt0 / GROW_SLOW;
      const want = clampStage(growOverride ?? homeStageRef.current);
      // the host's member colour changed while open (a plaza swap keeps the canvas): recolour the leaf tint / the conch
      if (homeColorRef.current !== tintShown) {
        tintShown = homeColorRef.current;
        if (homeKit && !new URLSearchParams(window.location.search).get('homecol')) {
          const c = new THREE.Color(tintShown ? treeTintOf(tintShown) : '#74c75a');
          homeKit.crown.set([c.r, c.g, c.b], 0);
          for (const g of [homeKit.im.geometry, homeKit.sprout?.im.geometry]) if (g?.attributes.aCrown) (g.attributes.aCrown as THREE.BufferAttribute).needsUpdate = true;
        }
        reef?.setHomeTint(tintShown ? conchTintOf(tintShown) : null);
      }
      // Mercury's My Island grows by adding parts (reefWorld growthParts): the swap is instant, the stage-up puff plays the moment
      if (reef) {
        const now = reef.homeStage(), to = GROWTH_ON ? want : MAX_STAGE;
        if (to !== now || !reefGrowInit) {
          reefGrowInit = true;
          const H = reef.setHomeStage(to);
          if (to > now && GROWTH_ON && !GROW_CALM && reefGrowSeen) stageFx?.start(0, H * 0.6, 0, H);
        }
        reefGrowSeen = true;
        return;
      }
      if (homeKit && !grow && want !== homeShown) {
        // a stage-up plays the moment; going down (a work recalled to the Moon) or reduced motion swaps at once
        if (GROW_CALM || want < homeShown) (setHomeStage(want), setHomeScale(STAGE_SCALE[want]));
        else grow = { from: homeShown, to: want, t: 0, swapped: false };
      }
      if (grow && homeKit) {
        grow.t += dt;
        if (!grow.swapped && grow.t >= SWAP_AT) {
          grow.swapped = true;
          setHomeStage(grow.to);
          const H = homeKit.h * STAGE_SCALE[grow.to];
          stageFx?.start(homeKit.x, H * homeKit.unitH * 0.6, homeKit.z, H);
        }
        setHomeScale(growScale(grow.t, STAGE_SCALE[grow.from], STAGE_SCALE[grow.to]));
        if (grow.t >= GROW_DUR) (setHomeScale(STAGE_SCALE[grow.to]), (grow = null));
      }
      stageFx?.tick(dt, cam);
      if (homeKit && homeFade) for (const f of homeKit.fades) f.value = homeFade.value;
    };
    if (USE_GLB)
      void (async () => {
        const { SimplifyModifier } = await import('three/examples/jsm/modifiers/SimplifyModifier.js');
        for (const T of glbTrees) {
          if (!T.list.length) continue;
          const got = await loadGlb(T.url);
          if (!got || gone) return;
          let geo = got.geo;
          if (T.tris) {
            const tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
            const merged = mergeVertices(geo, 1e-4);
            const remove = Math.max(0, Math.round(merged.attributes.position.count * (1 - T.tris / tri)));
            geo = new SimplifyModifier().modify(merged, remove);
          }
          keep(geo);
          // My Tree grows (myTreeGrowth.ts): the base tree stretched + the stage's crown copies / roots in one geometry (swapped on a stage change)
          const homeParts = T.kind === 'home' && GROWTH_ON ? prepareHome(geo) : null;
          if (homeParts) (homeParts.pieces.forEach(keep), (geo = homeGeoFor(homeParts, homeShown)));
          const lm = keep(fadeable(leafMat(got.map, 'leaf' + T.kind, !!homeParts), false, 'leaf' + T.kind + (homeParts ? 'm' : '')));
          if (T.kind === 'home') homeFade = lm.userData.fade!;
          const im = new THREE.InstancedMesh(geo, lm, T.list.length);
          const crown = new Float32Array(T.list.length * 3);
          const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
          T.list.forEach((t, i) => {
            const H = t.h * (T.kind === 'home' ? 1 : 1.25);
            q.setFromEuler(new THREE.Euler(0, T.kind === 'home' ? HOME_YAW : (t.uid * 2.3) % 6.28, 0));
            im.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(H, H, H)));
            // My Tree's foliage wears the host's member colour (hue only: the painting's brightness and saturation stay); ?homecol= wins
            c.set(t.kind === 'home' ? QS('homecol', homeColorRef.current ? treeTintOf(homeColorRef.current) : '#74c75a') : CROWNS[t.cat % CROWNS.length]);
            crown.set([c.r, c.g, c.b], i * 3);
          });
          geo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crown, 3));
          im.frustumCulled = false;
          add('home', im);
          let hull: THREE.InstancedMesh | null = null;
          if (FLAGS.outline) { const h = hullOf(im, 0.01, 'home' + T.kind, keep); hulls.push([im, h]); add('outline', h); hull = h; }
          if (homeParts) {
            // the coloured growth deco (flowers, window, lanterns ...): one vertex-coloured toon mesh sharing the tree's instance matrix
            const dm = keep(fadeable(toon({ vertexColors: true, side: THREE.DoubleSide }, 'mtdeco'), false, 'mtdeco'));
            const deco = new THREE.InstancedMesh(decoGeoFor(geo, homeShown), dm, 1);
            deco.instanceMatrix = im.instanceMatrix;
            deco.frustumCulled = false;
            add('home', deco);
            // (no ink hull on these small details: the tree's own hull carries the outline)
            // the lanterns and the swing: painted vertex colour, their own thin ink hull
            const pm = keep(fadeable(toon({ vertexColors: true }, 'mtprops'), false, 'mtprops'));
            const props = new THREE.InstancedMesh(propsGeoFor(homeParts, homeShown) ?? new THREE.BufferGeometry(), pm, 1);
            props.instanceMatrix = im.instanceMatrix;
            props.frustumCulled = false;
            add('home', props);
            let propsHull: THREE.InstancedMesh | null = null;
            if (FLAGS.outline) { propsHull = hullOf(props, 0.004, 'mtprops', keep); add('outline', propsHull); }
            props.visible = !!props.geometry.attributes.position;
            if (propsHull) propsHull.visible = props.visible;
            const t0 = T.list[0];
            homeKit = {
              im, hull, deco, props, propsHull, parts: homeParts!, crown, x: t0.x, z: t0.z, h: t0.h, unitH: geo.boundingBox?.max.y ?? 1,
              fades: [dm.userData.fade!, pm.userData.fade!, ...(propsHull ? [(propsHull.material as THREE.Material & { userData: { fade?: { value: number } } }).userData.fade!] : []), ...(hull ? [(hull.material as THREE.Material & { userData: { fade?: { value: number } } }).userData.fade!] : [])].filter(Boolean),
              sprout: null,
            };
            setHomeScale(STAGE_SCALE[homeShown]);
            // the modelled sprout home for stages 0-1 (its own painted texture, the same leaf tint, ink hull and instance matrix)
            const kit = homeKit;
            void loadGlb('/lab/planet-mini/tree-sprout-g3d.glb').then((sg) => {
              if (!sg || gone || !kit) return;
              const sgeo = keep(sg.geo);
              sgeo.computeBoundingBox();
              sgeo.setAttribute('aCrown', new THREE.InstancedBufferAttribute(crown, 3));
              leafMaskOf(sgeo, 'sprout');
              const smat = keep(fadeable(leafMat(sg.map, 'leafsprout', true), false, 'leafsprout'));
              const sim = new THREE.InstancedMesh(sgeo, smat, 1);
              sim.instanceMatrix = im.instanceMatrix;
              sim.frustumCulled = false;
              sim.visible = false;
              add('home', sim);
              let shull: THREE.InstancedMesh | null = null;
              if (FLAGS.outline) { shull = hullOf(sim, 0.01, 'homesprout', keep); shull.visible = false; add('outline', shull); }
              kit.sprout = { im: sim, hull: shull };
              kit.fades.push(smat.userData.fade!, ...(shull ? [(shull.material as THREE.Material & { userData: { fade?: { value: number } } }).userData.fade!] : []));
              if (homeShown <= 1 && !grow) (setHomeStage(homeShown), setHomeScale(homeK));
            });
          }
        }
      })();
    // procedural My Tree's door and steps (only with ?prochome)
    if (!USE_GLB) {
      const door = new THREE.Mesh(keep(new THREE.CircleGeometry(1.1, 16)), keep(toon({ color: new THREE.Color('#a8673c') }, 'd')));
      door.scale.set(1, 1.35, 1);
      door.position.set(0, 1.25, 1.2);
      scene.add(door);
      const stepM = keep(toon({ color: new THREE.Color('#e6ddc8') }, 'st'));
      [[1.5, 0.25, 2.35], [1.15, 0.5, 1.95]].forEach(([r, y, z]) => {
        const s = new THREE.Mesh(keep(new THREE.CylinderGeometry(r, r, 0.25, 14, 1, false, 0, Math.PI)), stepM);
        s.rotation.y = -Math.PI / 2;
        s.position.set(0, y - 0.12, z - 0.4);
        scene.add(s);
      });
    }

    // Showtime (components/showtime): the sofa next to the centre tree: My Tree at home or in a visited plaza, and the island's big tree in the
    // sky (owner 12/20: every plaza's centre has its sofa); ?showtime=off hides it
    const sofa = showtimeOn() ? createMeadowSofa(keep) : null;
    if (sofa) add('sofa', sofa.group);
    // Showtime seats at the oshi trees (home plaza and islands): one instanced draw (+ ink), shown only near the player
    const seats = showtimeOn() ? createTreeSeats(keep, st.trees, { reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, planet: currentPlanet() }) : null;
    if (seats) add('seats', seats.group);
    // the member's Moon furniture linked to this planet stands left of My ~'s entrance (components/planet/planetFurniture.ts; own plaza only, decoration only, ?moonfurn=0 hides it): its design follows the Moon's layout
    if (!island && visitContext() === null && QS('moonfurn', '1') !== '0') keep(mountPlanetFurniture({ scene, planet: currentPlanet().id, material: () => toon({ vertexColors: true }, 'moonfurn') }));

    // the oshi trees' doors (oshiDoor.ts, owner 12/19): one instanced card draw; entry is only by tapping a door (pick below)
    // (Mercury's reef islands carry their own modelled doors: no card there; their islands keep the whole-island tap until reefWorld exposes door spots)
    const doors = REEF || QS('doors', '1') === '0' ? null : createOshiDoors(keep, doorTrees(trees, !!island), currentPlanet().world.door ?? 'wood');
    if (doors) add('doors', doors.mesh);

    // bushes, tufts, flowers
    const bushes = bushSpots(trees);
    const bushGeo0 = keep(bushGeo());
    bushGeo0.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(bushes.length), 1));
    // small details grow in quietly as they come near (look.ts growIn; owner 12/19: they popped in): bushes inside their own cull radius
    // (22 round the focus), tufts and flowers in the far band
    const BUSH_BAND = { value: new THREE.Vector2(15.5, 21.5) }, FAR_BAND = { value: new THREE.Vector2(27, 36) };
    const bushMesh = new THREE.InstancedMesh(bushGeo0, keep(growIn(fadeable(leafy(toon({ color: new THREE.Color('#62c44e'), vertexColors: true }, 'bu'), 7, 'bu'), true, 'bu'), 'bu', BUSH_BAND)), bushes.length);
    const bushMats = bushes.map((b, i) => new THREE.Matrix4().compose(new THREE.Vector3(b.x, 0, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i, 0)), new THREE.Vector3(1.7 * b.s, 1.5 * b.s, 1.7 * b.s)));
    const bushFade = bushes.map(() => 0);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion();
      void m;
      void q;
      bushMesh.frustumCulled = false;
      if (FLAGS.outline) { const bh = hullOf(bushMesh, 0.05, 'bu', keep); growIn(bh.material as THREE.Material, 'buh', BUSH_BAND); hulls.push([bushMesh, bh]); }
      add('bushes', bushMesh);
    }
    const scatter = (n: number, seed: number, clusters: number, spread = 6) => {
      const r = rng(seed);
      const out: { x: number; z: number; s: number; k: number }[] = [];
      const centres: [number, number][] = [];
      for (let i = 0; i < clusters; i++) {
        const a = r() * Math.PI * 2;
        centres.push(polar(a, Math.sqrt(r()) * (edgeR(a) - 3)));
      }
      for (let i = 0; out.length < n && i < n * 20; i++) {
        const [cx, cz] = centres[i % clusters];
        const ra = r() * Math.PI * 2, rd = Math.sqrt(r()) * spread * 0.5;
        const x = cx + Math.cos(ra) * rd, z = cz + Math.sin(ra) * rd;
        if (Math.hypot(x, z - CZ) > edgeR(Math.atan2(z - CZ, x)) - 1.5 || distToPath(x, z) < 2 || trees.some((t) => Math.hypot(t.x - x, t.z - z) < (t.kind === 'home' ? 5 : 1.6))) continue;
        out.push({ x, z, s: 0.7 + r() * 0.6, k: r() });
      }
      return out;
    };
    const tufts = scatter(BASE_LOOK ? 60 : 100, 41, BASE_LOOK ? 26 : 44, 4);
    const tuftMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), keep(growIn(bend(new THREE.MeshBasicMaterial({ map: keep(tuftTex()), alphaTest: 0.5, side: THREE.DoubleSide, color: new THREE.Color('#f4fbe8') }), 'tu'), 'tu', FAR_BAND)), tufts.length);
    {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.45, 0, 0));
      tufts.forEach((t, i) => tuftMesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, 0, t.z), q, new THREE.Vector3(t.s * 1.1, t.s * 0.9, 1))));
      tuftMesh.frustumCulled = false;
      add('tufts', tuftMesh);
    }
    const flowers = scatter(BASE_LOOK ? 170 : 260, 77, BASE_LOOK ? 20 : 34, 3.6);
    const flowerMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(0.55, 0.55)), keep(growIn(bend(new THREE.MeshBasicMaterial({ map: keep(flowerTex()), alphaTest: 0.5, side: THREE.DoubleSide }), 'fl'), 'fl', FAR_BAND)), flowers.length);
    {
      const m = new THREE.Matrix4(), c = new THREE.Color();
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PITCH * 0.75, 0, 0));
      const tints = ['#ffffff', '#ffffff', '#ffe27a', '#ffb3c8'];
      flowers.forEach((f, i) => {
        flowerMesh.setMatrixAt(i, m.compose(new THREE.Vector3(f.x, 0.3 * f.s, f.z), q, new THREE.Vector3(f.s, f.s, f.s)));
        flowerMesh.setColorAt(i, c.set(tints[(i % 20) % 4 === 3 && f.k < 0.3 ? 0 : (i % 20) % 4]));
      });
      flowerMesh.frustumCulled = false;
      add('flowers', flowerMesh);
    }

    // blob shadows (trees, bushes, the player, friends): one instanced draw, rewritten for the movers each frame
    const nStatic = trees.length + bushes.length;
    const blobMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 1)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(blobTex()), color: new THREE.Color(DOME ? '#a65f4c' : LIB ? '#8c7ab8' : REEF ? '#2f7f86' : '#2d6a2a'), transparent: true, opacity: 0.42, depthWrite: false }), 'bl')), nStatic + 1 + 60);
    blobMesh.frustumCulled = false;
    blobMesh.renderOrder = 1;
    const bm = new THREE.Matrix4(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const setBlob = (i: number, x: number, z: number, r: number) => blobMesh.setMatrixAt(i, bm.compose(new THREE.Vector3(x, 0.06, z), flat, new THREE.Vector3(r * 2, r * 2, 1)));
    trees.forEach((t, i) => setBlob(i, t.x + 0.3, t.z + 0.3, t.kind === 'home' ? 7 * (st.homeK ?? 1) : t.h * 0.55));
    const homeTreeI = trees.findIndex((t) => t.kind === 'home');
    bushes.forEach((b, i) => setBlob(trees.length + i, b.x, b.z, 1.4 * b.s));
    add('blobs', blobMesh);

    // friends: other members on their winged Bati, baked ONCE from the same 3D rig into one 4x2 atlas (front 3/4 view, the scene's
    // light) and drawn as ONE instanced draw of camera-facing cards (per-instance atlas cell). No per-frame texture upload.
    const FRIEND_MEMBERS = ['p1', 'p7', 's03p', 's06', 's13', 'hijab'];
    const CELL = 256;
    /** friends as v2 (head + round body + leaf-arms; friendsV2.ts) everywhere but ?look=base (the R111 riders) */
    // ANIMAL PLAZA (lib/planet/animalPlaza.ts, ?animalplaza=1, default off): hero + friends are the unified 3D animal on Bati / the jelly; the friends take the baked-card + live-rider path (not the kit figures)
    const ANIMAL_FORM = !island && animalPlazaOn() ? animalPlazaFormOf(riderForm()) : null;
    const V2 = !BASE_LOOK && !ANIMAL_FORM;
    /** the hero's drawn height (the screen boxes: tap target, hand-off box) */
    const HERO_DRAW_H = ANIMAL_FORM ? HERO_H * ANIMAL_HERO_K : HERO_H;
    const ROWS = V2 ? 4 : 2;
    const atlas = keep(new THREE.WebGLRenderTarget(CELL * 4, CELL * ROWS, { samples: 4, colorSpace: THREE.SRGBColorSpace }));
    const MAXF = 24;
    const fGeo = keep(new THREE.PlaneGeometry(1, 1));
    const fCell = new THREE.InstancedBufferAttribute(new Float32Array(MAXF), 1);
    fGeo.setAttribute('aCell', fCell);
    const fMat = keep(bend(new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: 0.5, side: THREE.DoubleSide }), 'fa'));
    {
      const prev = fMat.onBeforeCompile;
      fMat.onBeforeCompile = (sh, r) => {
        prev?.call(fMat, sh, r);
        sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 4.0), floor(aCell / 4.0))) * vec2(0.25, ' + (1 / ROWS).toFixed(3) + ');\n#endif');
      };
      const k0 = fMat.customProgramCacheKey.bind(fMat);
      fMat.customProgramCacheKey = () => k0() + 'atlas';
    }
    const friendMesh = new THREE.InstancedMesh(fGeo, fMat, MAXF);
    friendMesh.count = 0;
    friendMesh.frustumCulled = false;
    friendMesh.visible = false;
    add('friends', friendMesh);
    const cellOf = (who: number) => who % FRIEND_MEMBERS.length;
    const bakeScene = new THREE.Scene();
    bakeScene.add(new THREE.HemisphereLight(new THREE.Color('#dfe3ff'), new THREE.Color('#bfe0a0'), 1.55));
    const bakeSun = new THREE.DirectionalLight(new THREE.Color('#fff1dc'), 1.65);
    bakeSun.position.set(-0.55, 1, 0.65);
    bakeScene.add(bakeSun);
    const bakeCam = new THREE.PerspectiveCamera(22, 1, 0.1, 50);
    // the v2 friends: shared instanced bodies / leaf-arms, full heads for the nearest few, head cards for the rest of the N nearest
    // friend kits (lib/trip3d/friendKits.ts, client R114): ?friend=cloud|butterfly|crane|mix (default mix); every friend is a light 3D kit
    // (instanced: 2 draws per kit + head cards + a few full heads), so no far cards; ?friend=leaf keeps the v2 leaf-arm friends
    const qs0 = new URLSearchParams(window.location.search);
    const KIT_MODE = V2 ? kitModeFrom(qs0.get('friend')) : null;
    const N3 = Math.max(0, Math.min(KIT_MODE ? 48 : 20, Number(qs0.get('friends3d') ?? (KIT_MODE ? 48 : V2 ? 12 : 0)) || 0));
    // the real 3D heads on the nearest friends only (owner 12/19, weight): 2 (was 3); the rest wear the baked head card (2 triangles)
    // the nearest friend wears the real 3D head, the rest their painted head card (owner 12/19: the plaza under 65k at every spot; ?fullheads=2)
    const FULL_HEADS = Math.min(N3, QP('fullheads', 1));
    // the friends' draw radius round the player (PlanetConfig.friendRadius / PLAZA_FRIEND_R; ?frad=0 draws everyone, the old plaza)
    const FR_IN = qs0.has('frad') ? Number(qs0.get('frad')) || 0 : currentPlanet().friendRadius ?? PLAZA_FRIEND_R, FR_OUT = FR_IN + 3;
    const inR = new Map<number, number>();
    /** a friend drawn now (inside the draw radius, risen in at least half way) */
    const friendShown = (id: number) => (inR.get(id) ?? 0) > 0.5;
    const fv2 = V2 && !KIT_MODE ? createFriendsV2(keep, Math.max(1, N3), atlas.texture) : null;
    // far head cards by yaw (client R116: cards stared at you, then the 3D head popped in sideways): each member's real head rendered at 8
    // yaws from about the game camera's height, so a card shows the head turned the way the friend actually faces
    const YAW_CELL = 160;
    const yawRT = KIT_MODE ? keep(new THREE.WebGLRenderTarget(YAW_CELL * YAW_STEPS, YAW_CELL * 6, { samples: 4, colorSpace: THREE.SRGBColorSpace })) : null;
    const kits = KIT_MODE
      ? createFriendKits({
          yawAtlas: yawRT ? { tex: yawRT.texture, cols: YAW_STEPS, rows: 6, cell: (who, k) => (who % 6) * YAW_STEPS + k } : undefined,
          keep, max: Math.max(1, N3), cardTex: atlas.texture, headCell: (who) => 8 + (who % 6), gradientMap: toonRamp(), decorate: bend,
          headScale: Math.min(1.2, Math.max(0.3, Number(qs0.get('headscale') ?? 0.5) || 0.5)), headMode: qs0.get('head') === 'face' ? 'face' : 'full',
          // the planet's simplified Bati (PlanetConfig.rider.friendKit; ?fkit=winged|jelly to compare in the lab)
          fullHeads: FULL_HEADS,
          // a full head off screen is not drawn (the globe bend taken into account)
          bendDrop: QS('headcull', '1') === '0' ? undefined : (x: number, z: number) => BEND.uBend.value * ((x - BEND.uFocus.value.x) ** 2 + (z - BEND.uFocus.value.y) ** 2),
          form: qs0.get('fkit') === 'winged' || qs0.get('fkit') === 'jelly' || qs0.get('fkit') === 'ring' || qs0.get('fkit') === 'cloudseat' ? (qs0.get('fkit') as 'winged' | 'jelly' | 'ring' | 'cloudseat') : currentPlanet().rider.friendKit,
        })
      : null;
    if (fv2) add('friends3d', fv2.group);
    if (kits) add('friends3d', kits.group);
    // each friend's accent: the colour of the oshi tree it gathers round (its uchiwa rim), My Tree's own cluster in mixed pastels
    const accentOfHost = new Map<number, number>();
    trees.filter((t) => t.kind === 'ring').forEach((t, i) => accentOfHost.set(t.uid, i));
    const accentOf = (host: number, who: number) => (accentOfHost.has(host) ? TREE_ACCENTS[accentOfHost.get(host)! % TREE_ACCENTS.length] : HOME_ACCENTS[who % HOME_ACCENTS.length]);
    let v2Ready = false;
    const bakeCell = (i: number, obj: THREE.Object3D, view: 'q3' | 'front') => {
      bakeScene.add(obj);
      obj.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(obj);
      const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      const r = Math.max(sz.x, sz.y) * 0.54;
      const d = r / Math.tan(THREE.MathUtils.degToRad(11));
      if (view === 'q3') bakeCam.position.set(c.x + d * 0.35, c.y + d * 0.3, c.z + d * 0.89);
      else bakeCam.position.set(c.x, c.y + d * 0.12, c.z + d);
      bakeCam.lookAt(c);
      const x0 = (i % 4) * CELL, y0 = Math.floor(i / 4) * CELL;
      atlas.viewport.set(x0, y0, CELL, CELL);
      atlas.scissor.set(x0, y0, CELL, CELL);
      atlas.scissorTest = true;
      renderer.setRenderTarget(atlas);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(bakeScene, bakeCam);
      atlas.scissorTest = false;
      atlas.viewport.set(0, 0, CELL * 4, CELL * ROWS);
      renderer.setRenderTarget(null);
      bakeScene.remove(obj);
    };
    async function bakeV2(members: { id: string; head: string; yaw?: number }[]) {
      const fk = fv2 ?? kits;
      if (!fk) return;
      const defs = FRIEND_MEMBERS.map((id) => members.find((m) => m.id === id));
      const parts = await Promise.all(defs.map((d) => (d && d.head ? loadHead(d.head, d.yaw ?? -90) : Promise.resolve(null))));
      if (gone) return;
      for (const p of parts) if (p) keep(p.geo);
      fk.setHeads(parts);
      // the bake happens at the origin: switch the globe bend off for it
      const b0 = BEND.uBend.value;
      BEND.uBend.value = 0;
      for (let i = 0; i < FRIEND_MEMBERS.length; i++) {
        if (fv2) bakeCell(i, fv2.figure(i), 'q3');
        const h = fk.headMesh(i);
        if (h) bakeCell(8 + i, h, 'front');
        if (h && yawRT) {
          // the yaw cells: an orthographic view (the card's exact square: 1.05 head heights, centred 0.46 up from the neck), from ~28 deg above
          const oc = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 20);
          oc.position.set(0, 0.46 + Math.sin(0.49) * 6, Math.cos(0.49) * 6);
          oc.lookAt(0, 0.46, 0);
          bakeScene.add(h);
          for (let k = 0; k < YAW_STEPS; k++) {
            h.rotation.y = (k * Math.PI * 2) / YAW_STEPS;
            h.updateMatrixWorld(true);
            const x0 = k * YAW_CELL, y0 = i * YAW_CELL;
            yawRT.viewport.set(x0, y0, YAW_CELL, YAW_CELL);
            yawRT.scissor.set(x0, y0, YAW_CELL, YAW_CELL);
            yawRT.scissorTest = true;
            renderer.setRenderTarget(yawRT);
            renderer.setClearColor(0x000000, 0);
            renderer.clear();
            renderer.render(bakeScene, oc);
            yawRT.scissorTest = false;
            renderer.setRenderTarget(null);
          }
          bakeScene.remove(h);
        }
      }
      BEND.uBend.value = b0;
      friendMesh.visible = !OFF.has('friends');
      v2Ready = true;
    }
    async function bakeFriends(createPlanetMini: typeof import('@/components/lab/planetmini/scene').createPlanetMini) {
      for (let i = 0; i < FRIEND_MEMBERS.length && !gone; i++) {
        const a = createPlanetMini(document.createElement('canvas'), { lite: true, member: FRIEND_MEMBERS[i], planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true, t: 0.7 });
        await a.ready;
        if (gone) return a.dispose();
        a.tick?.(0);
        const root = a.root?.();
        if (!root) continue;
        bakeScene.add(root);
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root);
        const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
        const r = Math.max(sz.x, sz.y) * 0.52;
        const d = r / Math.tan(THREE.MathUtils.degToRad(11));
        bakeCam.position.set(c.x + d * 0.55, c.y + d * 0.3, c.z + d * 0.78);
        bakeCam.lookAt(c);
        const x0 = (i % 4) * CELL, y0 = Math.floor(i / 4) * CELL;
        atlas.viewport.set(x0, y0, CELL, CELL);
        atlas.scissor.set(x0, y0, CELL, CELL);
        atlas.scissorTest = true;
        renderer.setRenderTarget(atlas);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(bakeScene, bakeCam);
        atlas.scissorTest = false;
        atlas.viewport.set(0, 0, CELL * 4, CELL * ROWS);
        renderer.setRenderTarget(null);
        bakeScene.remove(root);
        a.dispose();
        if (i === 0) friendMesh.visible = !OFF.has('friends');
      }
    }

    // the player: the member lying on the winged Jupiter Bati (the planet-mini rig built into this scene, no second context);
    // its heavy plain meshes (Bati, wings) are simplified once after load (the skinned body and the face are kept as they are)
    const player = new THREE.Group();
    add('hero', player);
    // 激推しモード: the hero's transformed look (a rig of its own: scale + tint + one instanced tail + one merged accessory mesh; nothing exists without ?gekioshi=1)
    const gekiRig = gekiRef.current && currentPlanet().gekioshi ? createGekiRig({ scene, player, look: gekiRef.current.cfg.look, reduced: gekiRef.current.reduced, keep }) : null;
    let mini: { tick?: (dt: number) => void; dispose: () => void } | null = null;
    /** the hero is in the scene (the sky's scene wipe waits for it: window.__meadow.ready) */
    let heroIn = false;
    // the animal hero (ANIMAL_FORM): the member's own spec (the landing's spec when a rocket brought them, so the SAME animal steps out of the rocket and rides on), the friends' billboards baked from the same riders
    let animalFriends: ReturnType<typeof createFriendRiders> | null = null;
    const animalDt = { v: 0 };
    async function animalHero(): Promise<boolean> {
      try {
        const q = new URLSearchParams(window.location.search);
        const own = (() => { try { return memberLookOf(member, {}, true).spec; } catch { return null; } })();
        const sp = q.get('animal') ? avatarSpecOf({ animal: q.get('animal'), colour: q.get('colour') ?? 'sakura', look: q.get('look'), robe: q.get('robe') }) : avatarSpecOf(specMemory.spec ?? {}) ?? heroSpecRef.current ?? own ?? avatarSpecOf({ animal: 'dog', colour: 'sakura' });
        if (!sp) return false;
        const h = await buildAnimalRider(sp, ANIMAL_FORM!, HERO_H * ANIMAL_HERO_K);
        if (gone) { h.dispose(); return true; }
        player.add(h.root);
        // the loop calls mini.tick(flap time); the pose needs REAL time (velocity / acceleration of the ride): accumulate it over the frames the flap is skipped (tier >= 2), else a dt of 0 reads as an infinite speed
        let accDt = 0;
        mini = { tick: (flapDt) => { accDt += animalDt.v; if (flapDt <= 0) return; h.tick(accDt, flapDt); accDt = 0; }, dispose: h.dispose };
        heroIn = true;
        (window as unknown as { __animalPlaza?: unknown }).__animalPlaza = { hero: h.key };
        // the friends' baked cards: the six mock cells (Friend.who % 6) as the same rider (animal + colour + look + robe) on the same mount
        for (let i = 0; i < FRIEND_MEMBERS.length && !gone; i++) {
          const f = await buildAnimalRider(plazaSpecOf(i), ANIMAL_FORM!, HERO_H * ANIMAL_HERO_K * 0.92);
          if (gone) { f.dispose(); return true; }
          bakeScene.add(f.root); f.tick(0.3); f.tick(0.3); f.root.updateMatrixWorld(true);
          const bb = new THREE.Box3().setFromObject(f.root), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
          const r = Math.max(sz.x, sz.y) * 0.52, dd = r / Math.tan(THREE.MathUtils.degToRad(11));
          bakeCam.position.set(c.x + dd * 0.55, c.y + dd * 0.3, c.z + dd * 0.78); bakeCam.lookAt(c);
          const x0 = (i % 4) * CELL, y0 = Math.floor(i / 4) * CELL;
          atlas.viewport.set(x0, y0, CELL, CELL); atlas.scissor.set(x0, y0, CELL, CELL); atlas.scissorTest = true;
          renderer.setRenderTarget(atlas); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(bakeScene, bakeCam);
          atlas.scissorTest = false; atlas.viewport.set(0, 0, CELL * 4, CELL * ROWS); renderer.setRenderTarget(null);
          bakeScene.remove(f.root); f.dispose();
          if (i === 0) friendMesh.visible = !OFF.has('friends');
        }
        animalFriends = createFriendRiders(ANIMAL_FORM!, HERO_H * ANIMAL_HERO_K * 0.92, (g) => add('friends3d', g), animalCapsFor(tier).live, animalCapsFor(tier).cards);
        (window as unknown as { __animalPlaza?: Record<string, unknown> }).__animalPlaza!.live = () => animalFriends?.count() ?? 0;
        (window as unknown as { __animalPlaza?: Record<string, unknown> }).__animalPlaza!.lod = () => ({ tier, caps: animalFriends?.caps(), cards: animalFriends?.cards().length ?? 0, live3d: live3d.size });
        return true;
      } catch (e) { console.warn('animalPlaza: falling back to the kit figures', e); return false; }
    }
    const f3dPool: { g: THREE.Group; api: { tick?: (dt: number) => void; dispose: () => void }; id: number }[] = [];
    const live3d = new Set<number>();
    void import('@/components/lab/planetmini/scene').then(async ({ createPlanetMini }) => {
      if (gone) return;
      if (ANIMAL_FORM && (await animalHero())) return;
      const a = createPlanetMini(document.createElement('canvas'), { lite: true, member, planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 1, embed: true });
      await a.ready;
      if (gone) return a.dispose();
      const root = a.root?.();
      if (root) {
        root.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(root);
        const h = Math.max(0.01, bb.max.y - bb.min.y);
        root.scale.setScalar(HERO_H / h);
        root.position.y = (-bb.min.y * HERO_H) / h;
        // no ink hulls in this look (the meadow has no outlines; also halves the hero's triangles)
        if (!FLAGS.outline) root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
        player.add(root);
        gekiRig?.attach(root);
      }
      mini = a;
      heroIn = true;
      if (V2) await bakeV2((await import('@/components/lab/planetmini/scene')).MEMBERS);
      else await bakeFriends(createPlanetMini);
      if (root && !gone && !NO_SIMPLIFY) await simplifyHero(root);
      // the player's hands' and Bati's ink in their own draws (inkMerge.ts: -3 draws, the same picture)
      if (root && !gone && FLAGS.outline && INK_MERGE) mergeInkPairs(root, keep);
      // ?friends3d=N: the N nearest friends as real 3D riders (a pool of N rigs, simplified harder; the rest stay baked cards)
      for (let i = 0; i < (V2 ? 0 : N3) && !gone; i++) {
        const b = createPlanetMini(document.createElement('canvas'), { lite: true, member: FRIEND_MEMBERS[i % FRIEND_MEMBERS.length], planet: riderForm(), clip: 'planet', view: 'behind', partner: true, ink: false, nofan: true, speed: 0.9 + (i % 3) * 0.1, embed: true });
        await b.ready;
        if (gone) return b.dispose();
        const r3 = b.root?.();
        if (!r3) continue;
        r3.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(r3);
        const h = Math.max(0.01, bb.max.y - bb.min.y);
        r3.scale.setScalar((HERO_H * 0.92) / h);
        r3.position.y = (-bb.min.y * HERO_H * 0.92) / h;
        r3.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
        const g3 = new THREE.Group();
        g3.add(r3);
        g3.visible = false;
        add('friends3d', g3);
        // ?f3d=ultra: body and Bati ~1k each (the head, i.e. the face, is never simplified)
        if (!NO_SIMPLIFY) await simplifyHero(r3, new URLSearchParams(window.location.search).get('f3d') === 'ultra' || LOOK_BRUSH ? 'ultra' : 'lo');
        f3dPool.push({ g: g3, api: b, id: -1 });
      }
    });
    async function simplifyHero(root: THREE.Object3D, lo: false | 'lo' | 'ultra' = false) {
      const { SimplifyModifier } = await import('three/examples/jsm/modifiers/SimplifyModifier.js');
      const under = (o: THREE.Object3D) => { for (let p = o.parent; p; p = p.parent) if ((p as THREE.Bone).isBone) return true; return false; };
      const list: THREE.Mesh[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        // never the face (a textured mesh hanging under the head bone)
        if (!m.isMesh || !m.visible || (m.material as THREE.Material).side === THREE.BackSide || (under(m) && !!m.geometry.attributes.uv)) return;
        const n = (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
        // the planet may keep its hero Bati as built (PlanetConfig.rider.heroKeep: Mercury's painted jelly cracks at its uv seams when
        // simplified); the hero's skinned body is still simplified
        if (n > 3000 && !(currentPlanet().rider.heroKeep && !(m as THREE.SkinnedMesh).isSkinnedMesh)) list.push(m);
      });
      for (const m of list) {
        if (gone) return;
        await new Promise((r) => setTimeout(r, 30));
        const g0 = m.geometry;
        const n = (g0.index ? g0.index.count : g0.attributes.position.count) / 3;
        const skinned = !!(m as THREE.SkinnedMesh).isSkinnedMesh;
        const src = g0.clone().deleteAttribute('color') as THREE.BufferGeometry;
        const skinI = src.attributes.skinIndex as THREE.BufferAttribute | undefined, skinW = src.attributes.skinWeight as THREE.BufferAttribute | undefined;
        if (skinned) src.deleteAttribute('skinIndex').deleteAttribute('skinWeight');
        const merged = mergeVertices(src, 1e-4);
        const keepTris = lo === 'ultra' ? (skinned ? 2400 : 3200) : lo ? (skinned ? 3000 : 3800) : skinned ? 3800 : 4600;
        const g = new SimplifyModifier().modify(merged, Math.round(merged.attributes.position.count * (1 - keepTris / n)));
        if (g.attributes.position.count <= 3) continue;
        if (skinned && skinI && skinW) {
          // the simplified vertices are a subset of the original positions: copy each one's bone indices / weights from its twin
          const key = (x: number, y: number, z: number) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
          const P0 = g0.attributes.position as THREE.BufferAttribute, map = new Map<string, number>();
          for (let i = 0; i < P0.count; i++) map.set(key(P0.getX(i), P0.getY(i), P0.getZ(i)), i);
          const P = g.attributes.position as THREE.BufferAttribute;
          const si = new Float32Array(P.count * 4), sw = new Float32Array(P.count * 4);
          let miss = 0;
          for (let i = 0; i < P.count; i++) {
            const j = map.get(key(P.getX(i), P.getY(i), P.getZ(i)));
            if (j == null) { miss++; sw[i * 4] = 1; continue; }
            for (let c = 0; c < 4; c++) (si[i * 4 + c] = skinI.getComponent(j, c)), (sw[i * 4 + c] = skinW.getComponent(j, c));
          }
          if (miss > P.count * 0.02) continue;
          g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(si), 4));
          g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        }
        // the ink hull (a back-face twin) shares the body's geometry: it takes the simplified one too
        root.traverse((o) => { const t = o as THREE.Mesh; if (t.isMesh && t !== m && t.geometry === g0) t.geometry = g; });
        m.geometry = g;
        keep(g);
      }
    }

    // ---- frame loop ----
    const focus = new THREE.Vector3();
        const JUP_DIR = dirAt(-QP('jupaz', 0.085), topEl + THREE.MathUtils.degToRad(QP('jupel', 3.6)), 420);
    const BEND0 = QP('bend', 0.011);
    BEND.uBend.value = BEND0;
    let raf = 0, last = performance.now(), fps = 60, frames = 0, fpsT = 0, fpsMin = 99, slow = 0, fast = 0, sortT = 0;
    // adaptive resolution: the pixel ratio steps down while the frame rate is low and back up when there is room
    // ?dpr=2|1.5|1.25|1 fixes the render pixel ratio (the HUD is DOM, it stays sharp) and turns the adaptive steps off
    const DPR_Q = Number(new URLSearchParams(window.location.search).get('dpr')) || 0;
    // default 1.0 (client R112 on the iPad), stepping only down from there if the frame rate drops; ?look=base keeps the R111 ladder from 2
    const DPRS = DPR_Q ? [DPR_Q] : LOOK_BRUSH ? [1, 0.85] : [Math.min(STANDARD_DPR, window.devicePixelRatio || 1), 1.5, 1.25, 1, 0.85].filter((v, i, a) => v <= a[0] && a.indexOf(v) === i);
    let dprI = tier >= 2 ? DPRS.length - 2 : tier === 1 ? Math.min(1, DPRS.length - 1) : 0;
    const v3 = new THREE.Vector3();
    // per-frame scratch (audit 2026-12-18: these were allocated every frame)
    const sM = new THREE.Matrix4(), sP = new THREE.Vector3(), sS = new THREE.Vector3(), sRight = new THREE.Vector3(), sProj = new THREE.Vector3();
    let nearCache: MeadowState['friends'] = [], nearAge = 0;
    // a friend's size over its life (the rich plaza effects, ?fx=old keeps the plain shrink): a collected one stays full while the strokes peel it away, then goes; a replacement
    // builds up with a little overshoot and settles
    const lifeScale = (f: MeadowState['friends'][number]) => {
      if (!FX_RICH) return f.taken ? 1 - f.pop : 1;
      return f.taken ? vanishScale(f.pop) : appearScale(f.born ?? 1);
    };
    const appeared = new Set<number>();
    const SLOWMO = Math.max(1, Number(new URLSearchParams(window.location.search).get('slowmo')) || 1); // lab only: slow motion for the frame strips
    const REDUCED_FX = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // reduced motion: only the simple scale fade, no strokes
    let plazaFx: ReturnType<typeof createPlazaFx> | null = null; // (built once the brush fx exists)
    const camLook = new THREE.Vector3();
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setPixelRatio(DPRS[dprI]);
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.fov = fovFor(w / h, FOV); // aspect-aware framing (lib/screen): square / wide / TV keep the hero and the tree framed
      cam.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const applyTier = () => {
      tuftMesh.visible = tier < 2 && !off.has('tufts');
      flowerMesh.count = tier < 2 ? flowers.length : Math.floor(flowers.length / 2);
      band.visible = tier < 2 && !OFF.has('band');
      if (animalFriends) { const c = animalCapsFor(tier); animalFriends.setCaps(c.live, c.cards); } // the shared tier caps (lib/perf/qualityTier.ts)
    };
    applyTier();
    // the occluder test: things standing between the camera (south, above) and the player fade out
    const blocks = (x: number, z: number, r: number) => {
      const dz = z - st.z;
      if (dz < -0.5 || dz > 13) return 0;
      const dx = Math.abs(x - st.x) - r;
      return dx > 1.6 ? 0 : Math.min(1, (1.6 - Math.max(0, dx)) / 1.2) * Math.min(1, (dz + 0.5) / 1.5);
    };
    const fadeTo = (cur: number, want: number, dt: number) => cur + (want - cur) * Math.min(1, dt * 8);
    const cloudN = cloudMats.length;
    // ---- sky exploration: the soar off the rim (no invisible wall): hold outward at the rim (or reach the gate's last stepping cloud) and
    // the flier lifts at once while puffy clouds push up from below round it and the camera rises; past a third it commits and carries on
    // up, then soar(dir) hands over to the lift-off clouds. Released early it settles back. One instanced draw of 16 cloud cards (32 tris).
    const SOAR_CALM = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // two layers (a near soft ring and a far bigger one), painted in the sky's cloud style (components/sky/skyPaint), feathered edges
    const soarN = 24;
    const soarMesh = new THREE.InstancedMesh(keep(new THREE.PlaneGeometry(1, 0.5)), keep(bend(new THREE.MeshBasicMaterial({ map: keep(cloudCard(CLOUD_STYLE, 91)), transparent: true, depthWrite: false }), 'soar')), soarN);
    soarMesh.frustumCulled = false;
    soarMesh.renderOrder = 6;
    soarMesh.count = 0;
    scene.add(soarMesh);
    const soarSeeds = Array.from({ length: soarN }, (_, i) => { const far = i % 3 === 2; return { a: (i / soarN) * Math.PI * 2 + Math.sin(i * 7.3) * 0.4, r: (far ? 9 : 3.5) + ((i * 37) % 9), sp: (far ? 0.6 : 0.85) + ((i * 13) % 7) / 10, s: (far ? 10 : 6) + ((i * 29) % 6) }; });
    let soarK = 0, soarCommit = false, soarFired = false, soarDir = 0, soarAfter = 0;
    const soarSm = (k: number) => k * k * (3 - 2 * k);
    let soarAnnounced = false;
    const smooth01 = (x: number) => x * x * (3 - 2 * x);
    // the forgiving edge (lib/meadow/edgeGrace.ts): pushing out past the rim only lifts off after a grace you can turn back from
    const GRACE_S = edgeGraceSeconds(window.location.search, SOAR_CALM);
    let edge = edgeGraceStart(), edgeSent = -1;
    const stepSoar = (dt: number) => {
      // after the hand-over the flier keeps rising (the lift-off clouds cover the switch to the sky)
      if (soarFired) soarAfter += dt;
      const g0 = steps(), sl = g0[g0.length - 1];
      const onLast = Math.hypot(st.x - sl.x, st.z - sl.z) < sl.r + 0.6;
      const pushing = inp.current.hold && pushingOut(st.x, st.z, inp.current.dx, inp.current.dz);
      // (never from a friend's tap dash, the visit escort, a warp)
      const pushOut = pushing && !st.dash && !warpBusy() && !escortActive();
      if (GRACE_S != null && !soarFired && !soarCommit) {
        edge = stepEdgeGrace(edge, pushOut, dt, GRACE_S);
        st.edgeMul = edgeSpeedOf(edge, SOAR_CALM);
        // the wind rises with it (SkyLab's plaza breeze / surf listens; under the viewer's sound settings)
        const lv = Math.round(edge.v * 20) / 20;
        if (lv !== edgeSent) (edgeSent = lv), window.dispatchEvent(new CustomEvent('meadow:edge', { detail: { k: lv } }));
      }
      const outReady = GRACE_S == null ? pushing : edge.phase === 'commit';
      if (soarK === 0 && (outReady || onLast)) soarDir = onLast ? gate().a : outwardAngle(st.x, st.z);
      // (the planet carousel open or a warp running: the plaza holds still, nothing lifts off under it)
      const want = soarFired || soarCommit || (!warpBusy() && (outReady || onLast));
      soarK = want ? Math.min(1, soarK + dt / (SOAR_CALM ? 0.25 : 0.95)) : Math.max(0, soarK - dt * 2.5);
      if (want && soarK > 0.08 && !soarAnnounced) (soarAnnounced = true), soarStartCb.current?.();
      // the grace announces the way out early (the sky can be built under the clouds meanwhile)
      if (edge.phase === 'grace' && edge.v > 0.3 && !soarAnnounced) (soarAnnounced = true), soarStartCb.current?.();
      if (soarK > 0.33) soarCommit = true;
      const e = soarSm(soarK), ux = Math.cos(soarDir), uz = Math.sin(soarDir);
      // the flier lifts and drifts out over the edge; the camera rises after it and tips up a little
      player.position.x += ux * e * 5;
      player.position.z += uz * e * 5;
      player.position.y += e * e * 14 + soarAfter * 16;
      cam.position.y += e * 16 + soarAfter * 12;
      cam.position.z += e * 4;
      cam.lookAt(camLook.x + ux * e * 4, e * 9, camLook.z + uz * e * 4);
      // the grace: the edge mist gathers round the flier (the same clouds, low and thin), the camera widens a touch, a wind sway
      const gv = GRACE_S != null && e <= 0.001 ? smooth01(edge.v) : 0;
      if (gv > 0.001 && !SOAR_CALM) {
        cam.position.y += gv * 2.2;
        cam.position.z += gv * 1.6;
        player.rotation.z = Math.sin(st.t * 7) * 0.05 * gv;
      } else player.rotation.z = 0;
      // clouds push up from below round the flier and part
      const eC = Math.max(e, gv * 0.5);
      if (SOAR_CALM || eC <= 0.001) soarMesh.count = 0;
      else {
        const m = sM, p = sP, sc = sS;
        const cx = player.position.x, cz = player.position.z;
        // round the sides and the far side of the flier (never between it and the camera), rising from under the rim and parting outward
        let n = 0;
        soarSeeds.forEach((c) => {
          if (Math.sin(c.a) > 0.35) return;
          const rr = (5 + c.r) * (0.8 + eC * 1.1);
          p.set(cx + Math.cos(c.a) * rr, -9 + eC * 17 * c.sp + soarAfter * 10, cz + Math.sin(c.a) * rr * 0.85);
          const k = c.s * Math.min(1, eC * 2.4) * (0.75 + eC * 0.45);
          soarMesh.setMatrixAt(n++, m.compose(p, cam.quaternion, sc.set(k, k, 1)));
        });
        soarMesh.count = n;
        soarMesh.instanceMatrix.needsUpdate = true;
      }
      if (soarK >= 1 && !soarFired) (soarFired = true), soarCb.current?.(soarDir);
    };
    // ---- 激推しモード per-frame (kept out of the loop's body): machine step, pulls, collects, the look, the rainbow trail
    const gekiScratch = { started: [] as PullFriend[], arrived: [] as PullFriend[] };
    const gekiHero = { x: 0, y: 0, z: 0 };
    const gekiCol = new THREE.Color();
    let gekiBoost = false, gekiBase = 1, gekiWas = false, gekiTrailT = 0, gekiPhase = 'idle';
    const GEKI_PAL = ['#ff9fb8', '#ffc58f', '#ffe48a', '#a8e6b0', '#9edcff', '#c3b0ff'];
    let gekiPuffT = 0;
    const gekiFrame = (G: GekiRuntime, dt: number) => {
      const m = G.machine, ms = m.state;
      m.step(dt);
      const act = ms.phase === 'transformed';
      // the speed: x1.15 while transformed (the base is whatever the lab set)
      if (act && !gekiBoost) (gekiBase = st.speedMul), (st.speedMul = gekiBase * G.cfg.speedK), (gekiBoost = true);
      else if (!act && gekiBoost) (st.speedMul = gekiBase), (gekiBoost = false);
      if (ms.phase !== gekiPhase) {
        // the run ends (time / works): friends still in flight go back to their orbit
        if (gekiPhase === 'transformed') for (const f of st.friends) if (f.pull != null && !f.taken) f.pull = undefined;
        if (ms.phase === 'ending' && fx && !G.reduced) fx.sparkle([st.x, HOVER_Y + 1.2, st.z], 1.3, 1, 0, 14, 0);
        if (ms.phase === 'transformed' && fx && !G.reduced) fx.burst(st.x, HOVER_Y + 1.1, st.z, GEKI_PAL);
        gekiPhase = ms.phase;
      }
      // the strain: tiny flat white dabs puff off the Bati's sides while it braces (none with reduced motion)
      if (ms.phase === 'bracing' && fx && !G.reduced && (gekiPuffT -= dt) <= 0) (gekiPuffT = 0.28), fx.sparkle([st.x, HOVER_Y + 0.9, st.z], 1.6, 1, 0, 5, 0);
      gekiHero.x = st.x; gekiHero.y = HOVER_Y + Math.sin(st.t * 2.2) * 0.12; gekiHero.z = st.z;
      if (m.collecting()) {
        pullStep(st.friends as PullFriend[], gekiHero, dt, { magnetR: G.cfg.magnetR, touchR: G.cfg.touchR, pullSec: G.cfg.pullSec, room: G.cfg.maxWorks - ms.count }, gekiScratch);
        const pf = (plazaFx ??= fx ? createPlazaFx(fx, cam, currentPlanet().id, { reduced: G.reduced }) : null);
        for (const f of gekiScratch.started) pf?.playPull({ x: f.x, y: f.y - 0.2, z: f.z }, { x: gekiHero.x, y: gekiHero.y + 1.3, z: gekiHero.z });
        for (const f of gekiScratch.arrived) {
          const r = m.collect();
          if (!r.ok) { f.pull = undefined; continue; }
          const fr = st.friends.find((x) => x.id === f.id);
          if (!fr) continue;
          fr.taken = true;
          fr.pull = undefined;
          if (FX_RICH && !REDUCED_FX) pf?.playVanish({ x: fr.x, y: fr.y - 0.3, z: fr.z }); else fx?.splash(fr.x, fr.y + 0.9, fr.z);
          G.onCollect({ id: fr.id, who: fr.who }, r.step, r.count);
        }
      }
      const show = ms.phase !== 'idle' || ms.brace > 0.001;
      if (show || gekiWas) {
        const t = performance.now() / 1000;
        gekiRig!.update(dt, t, { x: st.x, z: st.z, y: gekiHero.y, face: st.face }, { morph: ms.morph, brace: ms.brace, phase: ms.phase, endT: ms.endT, endSec: G.cfg.endSec, holdP: m.holdProgress() });
        if (!show) gekiRig!.reset();
        gekiWas = show;
      }
      // the rainbow brush trail behind the transformed hero (flat dabs on the one brush instanced draw)
      if (act && fx && !REDUCED_FX && (gekiTrailT -= dt) <= 0 && Math.hypot(st.vx, st.vz) > 1) {
        gekiTrailT = 0.045;
        const sp = Math.hypot(st.vx, st.vz);
        gekiCol.setHSL((st.t * G.cfg.look.hueHz + Math.random() * 0.15) % 1, 0.7, 0.78);
        fx.rainbow(st.x - (st.vx / sp) * 1.6, gekiHero.y + 0.9, st.z - (st.vz / sp) * 1.6, gekiCol);
      }
    };
    /** the door dive's camera (view.dive) */
    let diveCam: { p: THREE.Vector3; t0: number; ms: number; dir: 'in' | 'out'; /** out: the plaza clock (st.t) at its first frame */ s0?: number; /** the window hand-off: the crown's top (world y) */ crown?: number } | null = null;
    let diveK = 0;
    const dvA = new THREE.Vector3(), dvB = new THREE.Vector3(), dvC = new THREE.Vector3();
    let dive: { pose: { pos: [number, number, number]; look: [number, number, number]; fov: number }; t0: number; ms: number; dir: 'to' | 'from'; fov0: number } | null = null;
    const diveQ = new THREE.Quaternion(), diveP = new THREE.Vector3();
    let warmN = 0, probeN = 0;
    const probeT: number[] = [];
    // QA (fixed-step recordings): window.__meadowManual = true before load -> the loop only runs when __meadow.step(dt) is called, one frame of exactly dt seconds
    const MANUAL = (window as unknown as { __meadowManual?: boolean }).__meadowManual === true;
    let stepping = false, forcedDt: number | null = null;
    const loop = () => {
      if (!stepping) raf = requestAnimationFrame(loop);
      if (MANUAL && !stepping) return void (last = performance.now());
      // paused (also a scene preloaded out of sight: seamless sky trips): draw the first few frames (shaders compiled), then stand still
      if (pausedRef.current && warmN >= 5) return void (last = performance.now());
      warmN++;
      // the bend uniform is shared by every scene module: a scene built out of sight (seamless trips) may have set its own; ours, each frame
      BEND.uBend.value = BEND0;
      const now = performance.now();
      // the light-mode frame probe (lib/perf/lightMode): the frame times of the first ~2 s once the plaza is in
      if (probeN < 120 && heroIn) { probeT.push(now - last); if (++probeN === 120 || probeT.reduce((a, b) => a + b, 0) > 2200) (probeN = 120), reportFrameProbe(probeT); }
      const dt = forcedDt ?? Math.min(0.05, (now - last) / 1000) / Math.max(1, (window as unknown as { __slowmo?: number }).__slowmo ?? SLOWMO);
      last = now;
      frames++;
      fpsT += dt;
      if (fpsT > 0.5) {
        fps = frames / fpsT;
        if (st.t > 3) fpsMin = Math.min(fpsMin, fps);
        frames = 0;
        fpsT = 0;
        // step the pixel ratio (and then the tier) down after ~2 s under 45 fps, up after ~6 s over 57 fps
        if (st.t > 2 && !FIXED_Q && !DPR_Q) {
          slow = fps < 45 ? slow + 1 : 0;
          fast = fps > 57 ? fast + 1 : 0;
          if (slow >= 4) {
            slow = 0;
            if (dprI < DPRS.length - 1) (dprI++, resize());
            else if (tier < 2) (tier++, applyTier());
          } else if (fast >= 12) {
            fast = 0;
            if (tier > 0 && dprI === DPRS.length - 1) (tier--, applyTier());
            else if (dprI > 0) (dprI--, resize());
          }
        }
      }
      stepMeadow(st, landing?.busy() || departure?.busy() ? { hold: false, dx: 0, dz: 0, amt: 0 } : inp.current, dt);
      departure?.frame(dt, cam.position);
      if (landing) { landing.frame(dt, cam.position); if (landing.busy()) { st.x = landing.state().stand.x; st.z = landing.state().stand.z; st.vx = st.vz = 0; } }
      // 激推しモード: the machine, the pull of friends into the hero, the speed (lib/gekioshi; nothing runs without the lab's runtime)
      const GK = gekiRef.current;
      if (GK && gekiRig) gekiFrame(GK, dt);
      // the follow keeps the same lag in distance at any player speed
      focus.lerp(v3.set(st.x, 0, st.z - AHEAD), 1 - Math.exp(-6 * Math.max(1, st.speedMul) * dt));
      if (focus.lengthSq() === 0 && st.t < 0.1) focus.set(st.x, 0, st.z - AHEAD);
      // an island arrival (sky exploration): the camera starts high over the island's middle looking down (the big tree and the whole ring
      // in view, the way you came down from the sky), then swoops down behind the player over ~3.4 s
      const arr = island?.arrive || arrive || landing ? 1 - THREE.MathUtils.smootherstep(st.t, 0.3, 3.4) : 0;
      const fX = focus.x * (1 - arr), fZ = focus.z * (1 - arr) + 2 * arr;
      BEND.uFocus.value.set(fX, fZ);
      GROW.uGrowC.value.set(focus.x, focus.z);
      const pA = PITCH + (THREE.MathUtils.degToRad(60) - PITCH) * arr, dA = DIST * (1 + 2.4 * arr);
      // a tall My Tree nearby (growth stages): pull back and look a touch higher so the door and the lower crown stay framed
      const tf = homeHW > 9 ? tallTreeFraming(homeHW, Math.hypot(st.x - (homeKit?.x ?? 0), st.z - (homeKit?.z ?? 0)), cam.aspect) : null;
      const dT = dA * (tf?.distK ?? 1), lT = tf?.lift ?? 0;
      cam.position.set(fX, Math.sin(pA) * dT, fZ + Math.cos(pA) * dT);
      if ((island?.arrive || arrive || landing) && scene.fog instanceof THREE.Fog) (scene.fog.near = 70 * (1 + 2.4 * arr)), (scene.fog.far = 190 * (1 + 2.4 * arr));
      camLook.set(fX, lT, fZ);
      cam.lookAt(camLook);
      if (departure) { departure.camera(cam.position, camLook); cam.lookAt(camLook); } // the departure's door arc and the launch follow
      diveK = 0;
      if (diveCam) {
        // the door dive (components/transition/DoorDive): the camera pushes in tight to the door (ease-in), or starts there and pulls back
        // out (ease-out) after leaving a room by its door
        // (out: on the plaza's own clock, from its first frames: a slow first build never eats the pull back)
        if (diveCam.dir === 'out' && diveCam.s0 == null) diveCam.s0 = st.t;
        const t = diveCam.dir === 'out' ? Math.max(0, Math.min(1, ((st.t - (diveCam.s0 ?? st.t)) * 1000 - 150) / diveCam.ms)) : Math.max(0, Math.min(1, (now - diveCam.t0) / diveCam.ms));
        // in: a smooth push that is already moving in the first frames, faster toward the door; out: starts at the door, eases back
        const k = diveCam.dir === 'in' ? t * t * (3 - 2 * t) * (0.6 + 0.4 * t) : (1 - t) ** 3;
        const d = diveCam.p, by = bendY(d.x, d.z);
        if (diveCam.crown != null) {
          // the window hand-off: from just above the crown, looking up into the sky the room's window opened onto, a curling descent
          // (a little swing to the side) down to the usual view of the door; the look tilts down a beat after the camera starts to fall
          const c = diveCam.crown + by, kk = (1 - t) ** 2.2, kl = Math.min(1, (1 - t) ** 1.4 * 1.15);
          dvA.copy(cam.position);
          dvB.set(d.x + 0.6, c + 1.1, d.z + 1.6);
          cam.position.lerpVectors(dvA, dvB, kk);
          cam.position.x += Math.sin(kk * Math.PI) * 1.6;
          cam.position.z += Math.sin(kk * Math.PI) * 1.2;
          dvC.copy(camLook).lerp(dvB.set(d.x, c + 5.5, d.z - 7), kl);
          cam.lookAt(dvC);
          if (t >= 1) diveCam = null;
        } else {
        dvA.copy(cam.position);
        dvB.set(d.x, d.y + by + 0.35, d.z + 1.5);
        diveK = diveCam.dir === 'in' ? k : 0;
        cam.position.lerpVectors(dvA, dvB, k);
        dvC.copy(camLook).lerp(dvB.set(d.x, d.y + by, d.z - 2), k);
        cam.lookAt(dvC);
        if (diveCam.dir === 'out' && t >= 1) diveCam = null;
        }
      }
      // the cinematic Showtime entry / exit: blend from the framing to the hand-off camera (and the bend focus to the seat)
      if (dive) {
        const u = Math.min(1, (performance.now() - dive.t0) / dive.ms);
        const e0 = dive.dir === 'to' ? u : 1 - u;
        const k = e0 < 0.5 ? 4 * e0 * e0 * e0 : 1 - Math.pow(-2 * e0 + 2, 3) / 2;
        diveQ.copy(cam.quaternion);
        diveP.copy(cam.position);
        cam.position.set(...dive.pose.pos);
        cam.lookAt(dive.pose.look[0], dive.pose.look[1], dive.pose.look[2]);
        cam.position.lerpVectors(diveP, v3.set(...dive.pose.pos), k);
        cam.quaternion.slerpQuaternions(diveQ, cam.quaternion.clone(), k);
        const fv = dive.fov0 + (dive.pose.fov - dive.fov0) * k;
        if (Math.abs(cam.fov - fv) > 1e-3) (cam.fov = fv), cam.updateProjectionMatrix();
        BEND.uFocus.value.set(fX + (dive.pose.look[0] - fX) * k, fZ + (dive.pose.look[2] - fZ) * k);
        if (dive.dir === 'from' && u >= 1) ((cam.fov = dive.fov0), cam.updateProjectionMatrix(), (dive = null));
      }
      sky.position.copy(cam.position);
      {
        const W = el.clientWidth, H = el.clientHeight;
        // the top of the far cloud band on the screen (the band sits 2.2-3.6 deg above the horizon, its cards ~3.5 deg tall)
        const hy = v3.copy(cam.position).add(dirAt(0, elH - THREE.MathUtils.degToRad(6.5), 420)).project(cam).y;
        const horizonY = ((1 - hy) / 2) * H;
        const key = `${W}x${H}:${Math.round(horizonY / 4)}`;
        if (key !== discKey) {
          discKey = key;
          const spec0 = currentPlanet().world.skyDisc, spec = { ...spec0, u: QP('discu', spec0.u), v: QP('discv', spec0.v) }; // lab ?discu=&discv= (placement checks)
          disc = QS('jupold', '0') === '1' ? null : skyDiscSpot({ w: W, h: H, uiScale: tokensFor(W, H).uiScale }, spec, horizonY);
          if (!island) setLiveSkyDisc(disc);
        }
        if (disc) {
          discDir.set((disc.x / W) * 2 - 1, 1 - (disc.y / H) * 2, 1).unproject(cam).sub(cam.position).normalize();
          jup.position.copy(cam.position).addScaledVector(discDir, 420);
          // the painted ball is 240 / 256 of the plane: world size for d css px at 420 along the ray
          const pxPerUnit = H / (2 * 420 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
          jup.scale.setScalar(disc.d / (240 / 256) / pxPerUnit);
        } else jup.position.copy(cam.position).add(JUP_DIR);
      }
      jup.lookAt(cam.position);
      band.position.copy(cam.position);
      const bob = Math.sin(st.t * 2.2) * 0.12;
      player.position.set(st.x, HOVER_Y + bob + bendY(st.x, st.z), st.z);
      if (landing?.heroHidden() || departure?.heroHidden()) player.visible = false; // the rider appears when the animal has stepped out and the door is shut
      // the door dive: the player goes in first (glides to the doorway ahead of the camera, then is through it), so the camera never pushes
      // through the player's back
      if (diveCam && diveCam.dir === 'in') {
        const d = diveCam.p;
        player.position.lerp(dvC.set(d.x, d.y + bendY(d.x, d.z) - 0.2, d.z + 0.2), Math.min(1, diveK * 1.8));
        player.visible = diveK < 0.5;
      } else if (!player.visible && !landing?.heroHidden() && !departure?.heroHidden()) player.visible = true;
      if (soarCb.current) stepSoar(dt);
      player.rotation.y = Math.PI - st.face;
      // the hero's flap: a slow glide when idle, ramping smoothly with the Bati's speed up to a fast flutter (a time scale on its clip)
      {
        const sp = Math.hypot(st.vx, st.vz) / (SPEED * Math.max(1, st.speedMul));
        const want = st.dash ? 2.8 : 0.9 + Math.min(1, sp) * 1.9;
        flapK += (want - flapK) * Math.min(1, dt * 3);
      }
      animalDt.v = dt;
      mini?.tick?.(tier >= 2 && frames % 2 ? 0 : dt * flapK * (tier >= 2 ? 2 : 1));
      setBlob(nStatic, st.x, st.z, 1.2);
      // occluder fades (trees, bushes, My Tree) every frame (smooth), LOD / culling a few times a second
      for (const e of treeM) e.fade = fadeTo(e.fade, blocks(e.t.x, e.t.z, e.t.h * 0.35), dt);
      for (let i = 0; i < bushes.length; i++) bushFade[i] = fadeTo(bushFade[i], blocks(bushes[i].x, bushes[i].z, 1.4 * bushes[i].s), dt);
      if (homeFade) { const h = trees.find((t) => t.kind === 'home')!; homeFade.value = fadeTo(homeFade.value, blocks(h.x, h.z, 3.5 * (st.homeK ?? 1)) * 0.9, dt); }
      stepGrow(dt);
      if (homeKit) setBlob(homeTreeI, homeKit.x + 0.3, homeKit.z + 0.3, 7 * (st.homeK ?? 1));
      sortT -= dt;
      reef?.tick(dt);
      {
        // fades change every frame: write them straight into the instance attributes
        const tf = trunkMesh.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
        treeM.forEach((e, i) => tf.setX(i, e.fade));
        tf.needsUpdate = true;
        doors?.setFades((t) => treeM.find((e) => e.t === t)?.fade ?? 0);
      }
      if (sortT <= 0) {
        sortT = 0.25;
        sortTrees(focus.x, focus.z);
        reef?.update(focus.x, focus.z);
        // bushes and cloud clusters: only those near the view are drawn
        let nb = 0;
        const bf = bushMesh.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
        // nearest band first: the bushes' ink stops at about half OUT_LOD (the far ones keep their painted look, without the hull)
        for (let pass = 0; pass < 2; pass++) {
          for (let i = 0; i < bushes.length; i++) {
            const d = Math.hypot(bushes[i].x - focus.x, bushes[i].z - focus.z);
            if (d < 22 && (pass === 0) === (OUT_LOD <= 0 || d < OUT_LOD * 0.5)) (bushMesh.setMatrixAt(nb, bushMats[i]), bf.setX(nb++, bushFade[i]));
          }
          if (pass === 0) bushInk = nb;
        }
        bushMesh.count = nb;
        bushMesh.instanceMatrix.needsUpdate = true;
        bf.needsUpdate = true;
        let nc = 0;
        for (let i = 0; i < cloudN; i++) if (Math.hypot(cloudPos[i].x - focus.x, cloudPos[i].z - focus.z) < 28) cloudMesh.setMatrixAt(nc++, cloudMats[i]);
        cloudMesh.count = nc;
        cloudMesh.instanceMatrix.needsUpdate = true;
      } else {
        // between the re-sorts the crown fades still follow (same order as the last sort)
        const nf = crownNear.geometry.attributes.aFade as THREE.InstancedBufferAttribute, ff = crownFar.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
        let n = 0, f = 0;
        for (const e of treeM) if (Math.hypot(e.t.x - focus.x, e.t.z - focus.z) < NEAR_TREE && tier < 2) nf.setX(n++, e.fade); else ff.setX(f++, e.fade);
        if (n === crownNear.count && f === crownFar.count) (nf.needsUpdate = true), (ff.needsUpdate = true);
        const bf = bushMesh.geometry.attributes.aFade as THREE.InstancedBufferAttribute;
        let nb = 0;
        for (let i = 0; i < bushes.length; i++) if (Math.hypot(bushes[i].x - focus.x, bushes[i].z - focus.z) < 22) bf.setX(nb++, bushFade[i]);
        bf.needsUpdate = true;
      }
      // friends: one instanced draw (max MAXF, nearest first when there are more)
      let bi = nStatic + 1, fi = 0;
      const mm = sM, sc = sS, pos = sP;
      // v2: the N nearest friends are 3D (shared bodies + leaf-arms; full heads for the nearest few), the rest are baked v2 cards
      const v2List: FriendDraw[] = [];
      const kitList: KitDraw[] = [];
      const near3 = new Set<number>();
      if ((fv2 || kits) && v2Ready) {
        // the N nearest are re-picked every 4th frame (a filter + sort over all friends per frame was wasteful); distances stay fresh
        if (nearAge-- <= 0 || !nearCache.length) {
          nearAge = 3;
          nearCache = st.friends.filter((f) => !(f.taken && f.pop >= 1)).sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z)).slice(0, N3 + 3);
        }
        const byD = nearCache.filter((f) => !(f.taken && f.pop >= 1)).map((f) => ({ f, d: Math.hypot(f.x - st.x, f.z - st.z) })).sort((a, b) => a.d - b.d).slice(0, N3);
        // the draw radius (PlanetConfig.friendRadius, owner 12/19): a friend comes in inside FR_IN and leaves past FR_OUT; it rises in from
        // below (and sinks away) over ~0.45 s with a puff of brush dabs, beyond the radius it is not drawn at all
        for (const { f, d } of byD) {
          const was = inR.get(f.id) ?? 0;
          const want = FR_IN <= 0 || d < FR_IN ? 1 : d > FR_OUT ? 0 : was > 0.001 ? 1 : 0;
          const k = GROW_CALM ? want : Math.max(0, Math.min(1, was + (want > was ? dt : -dt) * 2.2));
          if (was <= 0.001 && k > 0.001) {
            if (!(FX_RICH && !REDUCED_FX && fx && (plazaFx ??= createPlazaFx(fx, cam, currentPlanet().id)).playAppear({ x: f.x, y: f.y - 0.3, z: f.z }))) fx?.ripple(f.x, f.z, f.y - 0.4);
          } else if (was >= 0.999 && k < 0.999 && want === 0) {
            if (!(FX_RICH && !REDUCED_FX && fx && (plazaFx ??= createPlazaFx(fx, cam, currentPlanet().id)).playVanish({ x: f.x, y: f.y - 0.3, z: f.z }))) fx?.ripple(f.x, f.z, f.y - 0.4);
          }
          inR.set(f.id, k);
        }
        byD.forEach(({ f, d }, i) => {
          const kIn = inR.get(f.id) ?? 1;
          if (kIn <= 0.001) return;
          near3.add(f.id);
          // in range: the shared appear curve (plazaFx) while it rises in or sinks away, times its own keep / arrival life
          const sF = FIG * lifeScale(f) * (kIn >= 1 ? 1 : FX_RICH ? appearScale(kIn) : 0.35 + 0.65 * kIn);
          if (sF < 0.02) return;
          // turn toward the player when near or picked; otherwise along its little circle
          const a = st.t * f.w + f.ph;
          // far: each faces its own way (along its little circle; a crowd never all stares at you); it notices the player inside NOTICE
          // (lets go past NOTICE_OUT) and turns to them in ~0.5 s, before the real 3D head comes in (swap at <= 8), so the card and the head
          // share one yaw at the swap; a tapped friend turns at once
          const picked = st.preview === f.id || st.dash?.id === f.id;
          const noticed = noticeSet.has(f.id) ? d < NOTICE_OUT : d < NOTICE;
          if (noticed) noticeSet.add(f.id);
          else noticeSet.delete(f.id);
          // the visited plaza's owner (visit-plaza.md): stands by their My-○○ facing you, a short wave (a hop) now and then
          const target = picked || noticed || !!f.owner;
          const want = target ? Math.atan2(st.x - f.x, st.z - f.z) : Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w);
          let cur = faceOf.get(f.id) ?? want;
          let dd = want - cur;
          while (dd > Math.PI) dd -= Math.PI * 2;
          while (dd < -Math.PI) dd += Math.PI * 2;
          cur += dd * Math.min(1, dt * (picked ? 14 : 5));
          faceOf.set(f.id, cur);
          const wv = f.owner && !GROW_CALM ? Math.max(0, Math.sin(Math.min(1, (st.t % 5.5) / 1.4) * Math.PI * 3)) * (st.t % 5.5 < 1.4 ? 0.32 : 0) : 0;
          const y = f.y + Math.sin(st.t * 2 + f.ph) * 0.15 - FIG * 0.42 + wv - (1 - kIn) * (1 - kIn) * 1.6;
          // flap: a calm flutter, quicker when it moves faster or is picked
          const flap = 5 + Math.abs(f.w) * f.rad * 4 + (target ? 2 : 0);
          if (kits) kitList.push({ x: f.x, y, z: f.z, face: cur, s: sF, who: f.who, flap, ph: f.ph, head: i < FULL_HEADS ? 'full' : 'card', kit: kitOf(KIT_MODE!, f.id), accent: accentOf(f.host, f.who), id: f.id, d });
          else v2List.push({ x: f.x, y, z: f.z, face: cur, s: sF, who: f.who, flap, ph: f.ph, head: i < FULL_HEADS ? 'full' : 'card' });
        });
        if (kits) kits.update(kitList, st.t, cam);
        else fv2!.update(v2List, st.t, cam);
        // a tapped friend: its magic circle pops brush dabs up into a ring above its head, and the overlay (cut-in + round thumbnail) gets the
        // anchor every frame as a 'meadow:friendTap' window event (start / move / end) and window.__meadowTap (see MeadowTapAnchor)
        if (kits) {
          const tapId = st.dash?.id ?? st.preview ?? null;
          if (tapId !== tapNow) {
            if (tapNow != null) emitTap({ phase: 'end', friendId: tapNow });
            tapNow = tapId;
            tapT = 0;
          }
          if (tapNow != null) {
            const ca = kits.circleOf(tapNow);
            if (ca) {
              // the ring: centred above the head (screen-up), radius about one head and a half; never over the friend or the hero below it
              const R = 0.62 * ca.s * 0.62 * 1.5;
              const ringC: [number, number, number] = [ca.x - Math.sin(ca.face) * -0.165 * ca.s, ca.headTop + R + 0.35, ca.z - Math.cos(ca.face) * -0.165 * ca.s];
              const right = sRight.setFromMatrixColumn(cam.matrixWorld, 0);
              if (tapT === 0) fx?.ringPop([ca.x, ca.y, ca.z], ringC, R, right.x, right.z, ca.accent);
              tapT += dt;
              const scr = (x: number, y: number, z: number) => {
                const v = sProj.set(x, y + bendY(x, z), z).project(cam);
                return { x: (v.x * 0.5 + 0.5) * W(), y: (-v.y * 0.5 + 0.5) * H() };
              };
              const c0 = scr(...ringC), c1 = scr(ringC[0] + right.x * R, ringC[1], ringC[2] + right.z * R), circ = scr(ca.x, ca.y, ca.z), head = scr(ca.x, ca.headTop, ca.z);
              const toCam = Math.atan2(cam.position.x - ca.x, cam.position.z - ca.z);
              let dv = ca.face - toCam;
              while (dv > Math.PI) dv -= Math.PI * 2;
              while (dv < -Math.PI) dv += Math.PI * 2;
              emitTap({
                phase: tapT <= dt + 1e-6 ? 'start' : 'move', friendId: tapNow, who: ca.who, accent: ca.accent, t: tapT,
                screenX: circ.x, screenY: circ.y, circleVisible: Math.abs(dv) > Math.PI / 2,
                ringX: c0.x, ringY: c0.y, ringR: Math.hypot(c1.x - c0.x, c1.y - c0.y), headTopY: head.y,
              });
            }
          }
        }
      }
      for (const f of st.friends) {
        if (fi >= MAXF) break;
        if (animalFriends && !live3d.has(f.id) && !animalFriends.isCard(f.id)) continue; // animal plaza LOD: culled (beyond the card radius / over the card cap)
        // the 3D friends' contact shadow (in the shared blob draw): a soft spot the size of the little Bati
        if (near3.has(f.id)) { if (bi < blobMesh.count) setBlob(bi++, f.x, f.z, (kits ? 0.42 : 0.5) * lifeScale(f)); continue; }
        if (V2) {
          // a far v2 card: the baked figure (cell = member), same size as the 3D one
          const sF = FIG * 1.19 * lifeScale(f);
          if (sF < 0.02) continue;
          const y = f.y + Math.sin(st.t * 2 + f.ph) * 0.15 - FIG * 0.42 + FIG * 0.5;
          friendMesh.setMatrixAt(fi, mm.compose(pos.set(f.x, y, f.z), cam.quaternion, sc.set(sF, sF, 1)));
          fCell.setX(fi++, cellOf(f.who));
          if (bi < blobMesh.count) setBlob(bi++, f.x, f.z, friendMesh.visible ? 0.5 : 0);
          continue;
        }
        const s = 3.6 * lifeScale(f);
        if (s < 0.02) continue;
        if (live3d.has(f.id) && !f.taken) { if (bi < blobMesh.count) setBlob(bi++, f.x, f.z, 0.6); continue; }
        const y = f.y + Math.sin(st.t * 2 + f.ph) * 0.15;
        pos.set(f.x, y + s * 0.32, f.z);
        sc.set(s * (1 + Math.sin(st.t * 9 + f.ph) * 0.04), s, 1);
        friendMesh.setMatrixAt(fi, mm.compose(pos, cam.quaternion, sc));
        fCell.setX(fi++, cellOf(f.who));
        if (bi < blobMesh.count) setBlob(bi++, f.x, f.z, friendMesh.visible ? 0.55 * (s / 3) : 0);
      }
      friendMesh.count = fi;
      friendMesh.instanceMatrix.needsUpdate = true;
      fCell.needsUpdate = true;
      for (; bi < blobMesh.count; bi++) setBlob(bi, 0, -999, 0);
      blobMesh.instanceMatrix.needsUpdate = true;
      for (const [src, h] of hulls) {
        h.count = src.visible ? (src === crownFar ? Math.min(src.count, farInk) : src === bushMesh ? Math.min(src.count, bushInk) : src.count) : 0;
        const hf = (h.material as THREE.Material).userData.fade as { value: number } | undefined;
        const sf = (src.material as THREE.Material).userData.fade as { value: number } | undefined;
        if (hf && sf) hf.value = sf.value;
      }
      {
        // the brush trail rides with the Bati (its body height incl. the bob, a little behind it along the motion) when it dashes or flies fast
        const sp = Math.hypot(st.vx, st.vz);
        const fast = !!st.dash || sp > SPEED * st.speedMul * 0.6;
        const ux = sp > 0.01 ? st.vx / sp : 0, uz = sp > 0.01 ? st.vz / sp : 0;
        fx?.update(dt, cam, fast && !seaWake && gekiPhase !== 'transformed' ? { x: st.x - ux * 1.1, y: HOVER_Y + bob + HERO_H * 0.28, z: st.z - uz * 1.1 } : null);
        if (seaWake) ((wakeHero.x = st.x), (wakeHero.z = st.z), (wakeHero.vx = st.vx), (wakeHero.vz = st.vz), seaWake.update(dt, wakeHero, st.friends));
      }
      if (fx && st.collected.length > nKept) {
        const f = st.friends.find((x) => x.id === st.collected[st.collected.length - 1]);
        if (f) {
          if (FX_RICH && !REDUCED_FX) (plazaFx ??= createPlazaFx(fx, cam, currentPlanet().id)).playVanish({ x: f.x, y: f.y - 0.3, z: f.z }); else fx.splash(f.x, f.y + 0.9, f.z);
        }
      }
      nKept = st.collected.length;
      // a replacement friend appears: strokes sweep in and build it up (once per friend)
      if (fx && FX_RICH && !REDUCED_FX) for (const f of st.friends) if (f.born !== undefined && f.born < 1 && !f.taken && !appeared.has(f.id)) { appeared.add(f.id); if (appeared.size > 60) appeared.clear(); (plazaFx ??= createPlazaFx(fx, cam, currentPlanet().id)).playAppear({ x: f.x, y: f.y - 0.3, z: f.z }); }
      f3d.update(dt);
      idleFrames?.update(dt, st.t, cam, st, W(), H(), FR_IN > 0 ? friendShown : undefined);
      uchiwa?.update(cam.position.x, cam.position.z, dt);
      uSprites?.update(cam.position.x, cam.position.z, dt, cam.position.y, cam);
      seats?.update(st.x, st.z, dt);
      const tR = performance.now();
      renderer.info.reset();
      if (post) post.render(scene, cam);
      else renderer.render(scene, cam);
      const tE = performance.now();
      cpuMs = cpuMs * 0.95 + (tR - now) * 0.05;
      subMs = subMs * 0.95 + (tE - tR) * 0.05;
      lastCalls = renderer.info.render.calls;
      lastTris = renderer.info.render.triangles;
    };
    let cpuMs = 0, subMs = 0, nKept = 0, flapK = 1;
    const faceOf = new Map<number, number>();
    const noticeSet = new Set<number>();
    let tapNow: number | null = null, tapT = 0;
    const W = () => renderer.domElement.clientWidth || window.innerWidth, H = () => renderer.domElement.clientHeight || window.innerHeight;
    const emitTap = (d: MeadowTapAnchor) => {
      (window as unknown as { __meadowTap?: MeadowTapAnchor }).__meadowTap = d;
      window.dispatchEvent(new CustomEvent<MeadowTapAnchor>('meadow:friendTap', { detail: d }));
    };
    const NOTICE = 11, NOTICE_OUT = 13;
    let lastCalls = 0, lastTris = 0;
    renderer.info.autoReset = false;
    // ?tex=a..e: the painted tiles (colour-preserving detail; see extras.ts)
    // default look (client R114): the ink-wash set `c` on the ground grass only; ?tex=a..e paints every part (tests)
    const GROUND_SET = TEX_SET ?? (BASE_LOOK ? null : 'c');
    if (GROUND_SET)
      void (async () => {
        const [gr, lf, bk, cf] = await Promise.all((['ground', 'leaf', 'bark', 'cliff'] as const).map((k) => (k === 'ground' || TEX_SET ? loadPaintTex(GROUND_SET, k) : Promise.resolve(null))));
        if (gone) return;
        if (gr) {
          keep(gr.tex);
          gr.tex.repeat.set(0.5, 0.5);
          groundMat.map = gr.tex;
          groundMat.color.setRGB(gr.inv.x, gr.inv.y, gr.inv.z);
          tintGround(groundMat);
          groundMat.needsUpdate = true;
        }
        if (lf) (keep(lf.tex), paintDetail(crownMat, lf, 2.2, 'lf'), paintDetail(bushMesh.material as THREE.Material, lf, 1.6, 'lfb'));
        if (bk) (keep(bk.tex), paintDetail(trunkMesh.material as THREE.Material, bk, 3, 'bk'));
        if (cf) (keep(cf.tex), paintDetail(cliffMat, cf, 0.12, 'cf'));
      })();
    // the oshi trees' canopies painted like My Tree's (client audit: they looked flat next to it): the leaf-cluster tile on the crowns
    // (colour-preserving, the same material, no extra draw); ?crownpaint=a..e (the tile set) for experiments only. Client (R123): rejected
    // (it read as the floor paint on the leaves), so the default is off: the crowns keep their plain leafy look, the paint stays on the
    // ground. With ?tex= the set above paints them.
    const CROWN_SET = QS('crownpaint', '0');
    if (!TEX_SET && /^[a-e]$/.test(CROWN_SET))
      void loadPaintTex(CROWN_SET, 'leaf').then((lf) => {
        if (lf && !gone) (keep(lf.tex), paintDetail(crownMat, lf, 2.2, 'lfc' + CROWN_SET));
      });
    // an island's people carry the island's own works (its feed): one atlas cell per distinct picture (12 at most; a friend whose picture
    // did not fit carries none rather than a wrong one, and its butterfly tap still opens its card)
    const islandWorks = island ? idleWorksOf(island.srcs ?? [], (id) => island.workOf?.(id) ?? null) : undefined;
    const idleFrames = (island && !islandWorks?.srcs.length) || new URLSearchParams(window.location.search).get('frameoff') === 'none' || (new URLSearchParams(window.location.search).get('off') ?? '').split(',').includes('hud') ? null : createIdleFrames({ keep, add, fig: FIG, bendY, works: islandWorks });
    if (idleFrames) disposables.push({ dispose: idleFrames.dispose });
    const f3d = {
      // every frame: the pool's rigs sit on the N nearest friends (re-picked a few times a second), facing their way, animated
      t: 0,
      update(dt: number) {
        if (animalFriends) {
          live3d.clear();
          animalFriends.update(st.friends, st, dt, (f, g) => { g.position.set(f.x, f.y + Math.sin(st.t * 2 + f.ph) * 0.15 - 0.6 + bendY(f.x, f.z), f.z); const a = st.t * f.w + f.ph; g.rotation.y = Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w); }, st.preview);
          for (const f of st.friends) if (animalFriends.live(f.id)) live3d.add(f.id);
          return;
        }
        if (!f3dPool.length) return;
        if ((this.t -= dt) <= 0) {
          this.t = 0.3;
          const near = st.friends.filter((f) => !f.taken).sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z)).slice(0, f3dPool.length).map((f) => f.id);
          const keepIds = new Set(near);
          for (const p of f3dPool) if (!keepIds.has(p.id)) p.id = -1;
          for (const id of near) if (!f3dPool.some((p) => p.id === id)) { const free = f3dPool.find((p) => p.id === -1); if (free) free.id = id; }
          live3d.clear();
          for (const p of f3dPool) if (p.id >= 0) live3d.add(p.id);
        }
        for (const p of f3dPool) {
          const f = p.id >= 0 ? st.friends.find((x) => x.id === p.id) : null;
          p.g.visible = !!f && !f.taken;
          if (!f || f.taken) continue;
          const y = f.y + Math.sin(st.t * 2 + f.ph) * 0.15;
          p.g.position.set(f.x, y - 0.6 + bendY(f.x, f.z), f.z);
          // facing along its little circle
          { const a = st.t * f.w + f.ph; p.g.rotation.y = Math.atan2(-Math.sin(a) * f.w, Math.cos(a) * f.w); }
          p.api.tick?.(dt * 1.5); // friends circle gently: a steady, livelier flap than the old 1x
        }
      },
    };
    const fx = FLAGS.brush ? createBrushFx(scene, keep) : null;
    // the JUPITER LANDING (components/meadow/rocketLanding.ts, MOON-ARRIVAL.md section 10): the Moon's rocket lands in front of My Tree, the animal walks out, the rocket sinks into the ground with the brush strokes.
    // Only on the member's own plaza, with the flag the Moon leaves (or ?rocketarrive=1 in the lab; ?rocketarrive=0 = never): nothing exists otherwise
    let landing: Landing | null = null;
    if (!island && currentPlanet().id === 'jupiter') {
      const q = new URLSearchParams(window.location.search), want = q.get('rocketarrive');
      let flag = null as ReturnType<typeof arrivalTakeOnce>; try { flag = arrivalTakeOnce(window.sessionStorage, Date.now(), ARRIVE_JUPITER_KEY); } catch { /* no storage */ }
      if (want !== '0' && (want === '1' || flag)) {
        const sp = q.get('animal') ? { animal: q.get('animal'), colour: q.get('colour') ?? 'sakura', look: q.get('look'), robe: q.get('robe') } : flag?.spec ?? { animal: 'dog', colour: 'sakura', look: null, robe: null };
        landing = createLanding({ scene, keep, cam, spec: sp, reduced: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, place: (x, z) => { st.x = x; st.z = z; st.vx = st.vz = 0; }, showHero: () => { /* the loop shows the rider once heroHidden() is false */ } });
      }
    }
    // the DEPARTURE (components/meadow/rocketDeparture.ts): a planet in the sky was tapped and a destination chosen (MeadowLab's card sends 'meadow:depart'): the rocket appears out of the floor with big brush strokes at the
    // member's spot, their animal boards, the launch flies it, `navigate` hands over to the destination's own arrival (MOON-ARRIVAL.md section 10)
    let departure: Departure | null = null;
    const onDepart = (e: Event) => {
      const dest = (e as CustomEvent<{ dest: Destination }>).detail?.dest;
      if (!dest || departure || landing?.busy() || island) return;
      const q = new URLSearchParams(window.location.search);
      const ml = (() => { try { return memberLookOf(member, {}, true).spec; } catch { return null; } })();
      const spec = q.get('animal') ? { animal: q.get('animal'), colour: q.get('colour') ?? 'sakura', look: q.get('look'), robe: q.get('robe') } : specMemory.spec ?? (ml ? { animal: ml.animal, colour: ml.colour, look: ml.look, robe: ml.robe ?? null } : { animal: 'dog', colour: 'sakura', look: null, robe: null });
      const clamp = (x: number, z: number) => {
        for (let k = 0; k < 40 && islandD(x, z) > edgeAt(x, z) - 9; k++) { x *= 0.93; z = CZ + (z - CZ) * 0.93; }
        const d = Math.hypot(x, z); if (d < 9) { const l = d || 1; x = (x / l) * 9 || 9; z = (z / l) * 9; } // keep clear of My Tree (0, 0)
        return { x, z };
      };
      departure = createDeparture({
        scene, keep, cam, spec, reduced: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, dest, hero: { x: st.x, z: st.z }, clamp,
        place: (x, z) => { st.x = x; st.z = z; st.vx = st.vz = 0; },
        navigate: (d, palette) => {
          try {
            if ((window as unknown as { __meadowNoNav?: boolean }).__meadowNoNav) return false; // QA: the hand-over is not taken (the rocket comes back and sinks away)
            if (!arrivalSet(window.sessionStorage, d.id, palette.length >= 5 ? palette : DEFAULT_PALETTE)) return false;
            if (d.id === 'moon' || (d.id !== 'jupiter' && landsByRocket(d.id))) arrivalArm(window.sessionStorage, currentPlanet().id, Date.now(), d.id === 'moon' ? ARRIVE_KEY : landingKey(d.id), spec.animal ? { animal: spec.animal, colour: spec.colour ?? 'sakura', look: spec.look ?? null, robe: spec.robe ?? null } : null);
            const lab = window.location.pathname.startsWith('/lab/');
            const route = d.id === 'moon' && lab ? '/lab/moon3d' : d.arriveRoute ?? d.route;
            window.location.assign(route); return true;
          } catch { return false; }
        },
      });
    };
    window.addEventListener('meadow:depart', onDepart);
    // the planet's movement effect (world.wake): Jupiter's brush trail (fx above), or Mercury's foam wake on the water
    const seaWake = !island && currentPlanet().world.wake === 'sea' ? createSeaWake(keep, bend, SPEED * 1.6) : !island && currentPlanet().world.wake === 'snow' ? createSnowWake(keep, bend, SPEED * 1.6) : !island && currentPlanet().world.wake === 'cloud' ? createCloudWake(keep, bend, SPEED * 1.6) : null;
    if (seaWake) add('wake', seaWake.mesh);
    const wakeHero = { x: 0, z: 0, vx: 0, vz: 0 };
    const post = FLAGS.kuwahara ? createKuwaharaPass(renderer) : null;
    if (post) disposables.push(post);
    for (const [, h] of hulls) if (!h.parent) add('outline', h);
    loop();

    const proj = (x: number, y: number, z: number) => {
      v3.set(x, y + bendY(x, z), z).project(cam);
      const r = renderer.domElement.getBoundingClientRect();
      return { x: r.left + ((v3.x + 1) / 2) * r.width, y: r.top + ((1 - v3.y) / 2) * r.height, z: v3.z };
    };
    /** the nearest door under the finger (screen space, generous); the frontmost (nearest the camera) wins when two overlap */
    const doorAt = (x: number, y: number) => {
      // Mercury: the shell doors of the oshi islands are the tap targets (the same door-only rule as the oshi trees)
      if (reef) {
        let rh: { uid: number; kind: 'home' | 'tree'; z: number } | null = null;
        for (const d of reef.doors) {
          const c = proj(d.x, d.y, d.z), top = proj(d.x, d.y + d.h / 2, d.z), bot = proj(d.x, d.y - d.h / 2, d.z);
          if (c.z >= 1) continue;
          const h = Math.abs(bot.y - top.y);
          if (doorHit(c, h * (d.w / d.h), h, x, y) && (!rh || c.z < rh.z)) rh = { uid: d.uid, kind: 'tree', z: c.z };
        }
        return rh;
      }
      if (!doors) return null;
      let hit: { uid: number; kind: 'home' | 'tree'; z: number } | null = null;
      for (const t of doors.trees) {
        const d = doorSpot(t), c = proj(d.x, d.y, d.z), top = proj(d.x, d.y + d.h / 2, d.z), bot = proj(d.x, d.y - d.h / 2, d.z);
        if (c.z >= 1) continue;
        const h = Math.abs(bot.y - top.y);
        if (doorHit(c, h * (d.w / d.h), h, x, y) && (!hit || c.z < hit.z)) hit = { uid: t.uid, kind: t.kind === 'home' ? 'home' : 'tree', z: c.z };
      }
      return hit;
    };
    /** My Tree's whole-tree tap (and every tree's, without doors) */
    const treeAt = (x: number, y: number): { kind: 'home' } | { kind: 'tree'; uid: number } | null => {
      for (const t of st.trees) {
        // with doors, only My Tree keeps its whole-tree tap (an island's centre tree has a door); without (reef, ?doors=0) every tree does
        if (doors || reef ? t.kind !== 'home' || island : t.kind === 'plain') continue;
        const H = t.kind === 'home' && homeHW ? Math.min(homeHW, 13) : t.h;
        const top = proj(t.x, H, t.z), bot = proj(t.x, 0, t.z);
        const half = Math.abs(bot.y - top.y) * 0.45;
        if (Math.abs(x - top.x) < half && y > top.y - 10 && y < bot.y) return t.kind === 'home' ? { kind: 'home' } : { kind: 'tree', uid: t.uid };
      }
      return null;
    };
    // is the sky planet what shows at this pixel? one 1 x 1 px render of the real scene (bend, fog, depth, everything) with the disc
    // painted magenta: nearer things cover it exactly as on the screen. Runs only for a tap that lands on the disc's spot (~1 frame of cost)
    const pickRT = keep(new THREE.WebGLRenderTarget(1, 1));
    const px1 = new Uint8Array(4);
    /** the low parts (never in front of the sky disc), left out of its visibility probe */
    const PICK_SKIP = ['band', 'cloudsea', 'ground', 'path', 'cliff', 'tufts', 'flowers', 'blobs', 'friends', 'friends3d', 'idleframes', 'wake', 'seats', 'doors', 'bushes', 'sofa', 'outline', 'hero'];
    const discShows = (x: number, y: number): boolean => {
      if (!disc) return false;
      // a tap in the generous margin tests the nearest point on the painted ball
      const dx = x - disc.x, dy = y - disc.y, l = Math.hypot(dx, dy), rMax = disc.d * 0.42;
      const sx = l > rMax ? disc.x + (dx / l) * rMax : x, sy = l > rMax ? disc.y + (dy / l) * rMax : y;
      const r = renderer.domElement.getBoundingClientRect();
      const mat = jup.material as THREE.MeshBasicMaterial, c0 = mat.color.clone();
      mat.color.setRGB(1, 0, 1);
      cam.setViewOffset(r.width, r.height, sx - r.left, sy - r.top, 1, 1);
      // only what can stand in front of the sky disc is drawn for the probe (it runs about once a second: the whole plaza twice a second
      // was ~a full extra frame of vertex work); the frame's own draw / triangle counts are left as they were
      const hid: THREE.Object3D[] = [];
      for (const k of PICK_SKIP) for (const o of parts[k] ?? []) if (o.visible) (hid.push(o), (o.visible = false));
      const c1 = renderer.info.render.calls, t1 = renderer.info.render.triangles;
      renderer.setRenderTarget(pickRT);
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(pickRT, 0, 0, 1, 1, px1);
      renderer.setRenderTarget(null);
      renderer.info.render.calls = c1;
      renderer.info.render.triangles = t1;
      for (const o of hid) o.visible = true;
      cam.clearViewOffset();
      mat.color.copy(c0);
      return px1[1] < 60 && px1[0] > px1[1] + 50 && px1[2] > px1[1] + 40;
    };

    /** the box of what is drawn under `o` (world), from its visible meshes */
    const drawnBox = (o: THREE.Object3D) => {
      const bb = new THREE.Box3(), ob = new THREE.Box3();
      o.updateMatrixWorld(true);
      o.traverseVisible((o3) => {
        const m = o3 as THREE.Mesh;
        if (!m.isMesh) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        bb.union(ob.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
      });
      return bb;
    };
    const heroPics = new Map<string, { src: string; fill: number }>();
    const viewApi: MeadowView = {
      heroCard(side = 'front') {
        const hit = heroPics.get(side);
        if (hit) return hit;
        if (!heroIn || gone) return null;
        const S = 256;
        const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace });
        const parent = player.parent, p0 = player.position.clone(), r0 = player.rotation.y, v0 = player.visible;
        const b0 = BEND.uBend.value;
        BEND.uBend.value = 0;
        try {
          player.position.set(0, 0, 0);
          // front 3/4 toward the viewer (the flight), or from behind and above as the game camera sees it (take-off and landing)
          player.rotation.y = side === 'back' ? Math.PI : 0.42;
          player.visible = true;
          bakeScene.add(player);
          const bb = drawnBox(player);
          if (bb.isEmpty()) return null;
          const c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
          const half = Math.max(sz.x, sz.y, sz.z) * 0.56;
          const oc = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 60);
          if (side === 'back') oc.position.set(c.x, c.y + 12 * Math.sin(PITCH), c.z + 12 * Math.cos(PITCH));
          else oc.position.set(c.x, c.y + half * 0.5, c.z + 12);
          oc.lookAt(c);
          oc.updateProjectionMatrix();
          renderer.setRenderTarget(rt);
          renderer.setClearColor(0x000000, 0);
          renderer.clear();
          renderer.render(bakeScene, oc);
          const buf = new Uint8Array(S * S * 4);
          renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
          const cv = document.createElement('canvas');
          cv.width = cv.height = S;
          const g = cv.getContext('2d')!;
          const im = g.createImageData(S, S);
          for (let y = 0; y < S; y++) im.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
          g.putImageData(im, 0, 0);
          const pic = { src: cv.toDataURL('image/webp', 0.9), fill: Math.min(1, sz.y / (2 * half)) };
          heroPics.set(side, pic);
          return pic;
        } finally {
          renderer.setRenderTarget(null);
          if (parent) parent.add(player);
          player.position.copy(p0);
          player.rotation.y = r0;
          player.visible = v0;
          BEND.uBend.value = b0;
          rt.dispose();
        }
      },
      heroBox() {
        if (!heroIn || gone) return null;
        // the figure as the player sees it: feet to the top of the figure (HERO_H), the same projection as obstacles()
        const x = player.position.x, z = player.position.z, y0 = player.position.y - bendY(x, z);
        const a = proj(x, y0, z), t2 = proj(x, y0 + HERO_DRAW_H, z);
        // (x0.85: the figure seen from the camera's 33 deg pitch looks shorter than its upright height; matches the baked picture's figure)
        const h = Math.max(20, Math.abs(a.y - t2.y) * 0.85);
        return { x: a.x - h * 0.6, y: Math.min(a.y, t2.y), w: h * 1.2, h };
      },
      setHero(v) {
        player.visible = v;
      },
      diveCam(pose, ms, dir) {
        dive = pose ? { pose, t0: performance.now(), ms: Math.max(1, ms), dir, fov0: dive?.fov0 ?? cam.fov } : null;
      },
      camFov: () => (dive ? dive.fov0 : cam.fov),
      headCard(who) {
        if (ANIMAL_FORM) return animalHeadCard(who);
        const k = ((who % FRIEND_MEMBERS.length) + FRIEND_MEMBERS.length) % FRIEND_MEMBERS.length;
        const NEWC = cardFxOf() !== 'old'; // R131: the friend on the tap card at 2x (512 px target, 320 px sprite), framed knee-up, opaque
        const key = `${currentPlanet().id}:${k}${NEWC ? ':hd' : ''}`;
        const hit = HEAD_CARDS.get(key);
        if (hit) return hit;
        if (!v2Ready || !kits || gone) return null;
        // a small BUST of the friend as the plaza shows them (owner 12/19: not a badge): the planet's own S kit (winged Bati / jelly) with
        // their real head, front 3/4, rendered ONCE into a 256 px target, read back as a ~160 px transparent webp; the next frame's
        // kits.update() restores the crowd. No new asset, no per-frame cost, no new draw in the plaza.
        const S = NEWC ? 512 : 256;
        const rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, colorSpace: THREE.SRGBColorSpace });
        const parent = kits.group.parent;
        const b0 = BEND.uBend.value;
        BEND.uBend.value = 0;
        try {
          const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
          kits.update([{ x: 0, y: 0, z: 0, face: 0.32, s: 1, who: k, kit: kitOf(KIT_MODE!, 9000 + k), accent: HOME_ACCENTS[k % HOME_ACCENTS.length], flap: 0, ph: 0.9, head: 'full', id: 9000 + k, d: 0 }], 0.35, oc);
          bakeScene.add(kits.group);
          kits.group.updateMatrixWorld(true);
          // the box of what is DRAWN only (the head pool keeps hidden meshes from other frames; an instanced mesh counts its live instances)
          const bb = new THREE.Box3(), ob = new THREE.Box3();
          kits.group.traverseVisible((o3) => {
            const im = o3 as THREE.InstancedMesh;
            if (im.isInstancedMesh) {
              if (!im.count) return;
              im.computeBoundingBox();
              bb.union(ob.copy(im.boundingBox!).applyMatrix4(im.matrixWorld));
            } else if ((o3 as THREE.Mesh).isMesh) {
              const g3 = (o3 as THREE.Mesh).geometry;
              if (!g3.boundingBox) g3.computeBoundingBox();
              bb.union(ob.copy(g3.boundingBox!).applyMatrix4(o3.matrixWorld));
            }
          });
          if (bb.isEmpty()) return null;
          const top = bb.max.y, hgt = Math.max(0.01, bb.max.y - bb.min.y);
          // the bust: the upper ~62 % (head, shoulders, the top of the ride), framed square, a little from above
          const half = hgt * (NEWC ? 0.52 : 0.42), cy = top - half * (NEWC ? 0.96 : 0.9);
          Object.assign(oc, { left: -half, right: half, top: half, bottom: -half });
          oc.position.set(Math.sin(0.12) * 8, cy + 1.2, Math.cos(0.12) * 8);
          oc.lookAt((bb.min.x + bb.max.x) / 2, cy, (bb.min.z + bb.max.z) / 2);
          oc.updateProjectionMatrix();
          renderer.setRenderTarget(rt);
          renderer.setClearColor(0x000000, 0);
          renderer.clear();
          renderer.render(bakeScene, oc);
          const buf = new Uint8Array(S * S * 4);
          renderer.readRenderTargetPixels(rt, 0, 0, S, S, buf);
          const c = document.createElement('canvas');
          c.width = c.height = S;
          const g = c.getContext('2d')!;
          const im = g.createImageData(S, S);
          for (let y = 0; y < S; y++) im.data.set(buf.subarray((S - 1 - y) * S * 4, (S - y) * S * 4), y * S * 4);
          g.putImageData(im, 0, 0);
          const o = document.createElement('canvas');
          const OUT = NEWC ? 320 : 160;
          o.width = o.height = OUT;
          const og = o.getContext('2d')!;
          og.imageSmoothingQuality = 'high';
          og.drawImage(c, 0, 0, OUT, OUT);
          const url = o.toDataURL('image/webp', 0.88);
          HEAD_CARDS.set(key, url);
          return url;
        } finally {
          renderer.setRenderTarget(null);
          if (parent) parent.add(kits.group);
          BEND.uBend.value = b0;
          rt.dispose();
        }
      },
      pick(x, y) {
        // hit-test priority (owner 12/19): seat (a Showtime seat at an oshi tree, or My Tree's sofa) > butterfly / friend (its frame, then the
        // figure) > oshi door > nothing. The trunk and crown of an oshi tree no longer enter (a near-miss on a butterfly took you in): only the
        // door does. My Tree keeps its whole-tree tap.
        // (screen-matrix fix 12/19: the seat / sofa is hit only on its own projected box, and a friend flying IN FRONT of it, nearer the
        // camera, takes the tap: the seat no longer steals taps meant for a friend standing by it)
        const seatHit = seats?.hitAt(proj, x, y) ?? null;
        const sofaZ = sofa?.hitAt(proj, x, y) ?? null;
        const furn: { pick: { kind: 'seat'; uid: number } | { kind: 'sofa' }; z: number } | null =
          seatHit && (sofaZ == null || seatHit.z <= sofaZ) ? { pick: { kind: 'seat', uid: seatHit.uid }, z: seatHit.z } : sofaZ != null ? { pick: { kind: 'sofa' }, z: sofaZ } : null;
        let best: { kind: 'friend'; id: number } | null = null, bz = Infinity;
        if (idleFrames) for (const fr of idleFrames.frames()) if (Math.hypot(fr.x - x, fr.y - y) < fr.d * 0.5 + 6) {
          const f = st.friends.find((q) => q.id === fr.id);
          (best = { kind: 'friend', id: fr.id }), (bz = f ? proj(f.x, f.y + 1, f.z).z : -1);
          break;
        }
        if (!best) {
          let bd = 46;
          for (const f of st.friends) {
            if (f.taken || (FR_IN > 0 && !friendShown(f.id))) continue;
            const p = proj(f.x, V2 ? f.y : f.y + 1, f.z);
            const d = Math.hypot(p.x - x, p.y - y);
            if (d < bd) (bd = d), (best = { kind: 'friend', id: f.id }), (bz = p.z);
          }
        }
        if (furn && (!best || furn.z <= bz)) return furn.pick;
        if (best) return best;
        const dh = doorAt(x, y);
        if (dh) return dh.kind === 'home' ? { kind: 'home' } : { kind: 'tree', uid: dh.uid };
        // the planet in the sky (seat > butterfly / friend > door > sky planet), only where it really shows: one pixel of the real scene
        // decides, so a crown or a cloud in front of it is never the planet, and the rough box of My Tree's whole-tree tap below never
        // takes a tap on sky that shows the planet
        if (!island && disc && Math.hypot(x - disc.x, y - disc.y) < discTapR(disc.d) && discShows(x, y)) return { kind: 'skyPlanet' };
        return treeAt(x, y);
      },
      skyDisc: () => (island ? null : disc),
      // the centre and a point near the top of the ball: either showing = the planet can be tapped
      skyDiscShows: () => !island && !!disc && (discShows(disc.x, disc.y) || discShows(disc.x, disc.y - disc.d * 0.3)),
      dive(target, dir, ms, from = 'door') {
        // the door's world point: an oshi tree's painted door, a Mercury shell's modelled door, or My-○○'s door (front of the home tree)
        let p: THREE.Vector3 | null = null;
        if (target === 'home') {
          const h = st.trees.find((t) => t.kind === 'home');
          if (h) p = new THREE.Vector3(h.x, 1.3 * homeK, h.z + 2.0 * homeK);
        } else if (reef) {
          const d = reef.doors.find((q) => q.uid === target);
          if (d) p = new THREE.Vector3(d.x, d.y, d.z);
        } else if (doors) {
          const t = doors.trees.find((q) => q.uid === target);
          if (t) { const d = doorSpot(t); p = new THREE.Vector3(d.x, d.y, d.z); }
        }
        // (out: the clock starts with the first frame this plaza draws, after its mount, so the pull back is seen from the door)
        diveCam = p ? { p, t0: dir === 'out' ? -1 : performance.now(), ms: Math.max(1, ms), dir } : null;
        if (diveCam && p && from === 'crown' && dir === 'out') {
          // the crown's top: the tree (or shell) standing at the door (the nearest), else a guess above the door
          let best: { h: number } | null = null, bd = 25;
          for (const t of st.trees) {
            const dd = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
            if (dd < bd) (bd = dd), (best = t);
          }
          diveCam.crown = best ? best.h * (!reef && best === st.trees.find((t) => t.kind === 'home') ? homeK : 1) * 1.05 : p.y + (reef ? 8 : 6);
        }
        if (!p) return null;
        const c = proj(p.x, p.y, p.z);
        return { x: c.x, y: c.y };
      },
      endDive() {
        diveCam = null;
      },
      diveAt() {
        if (!diveCam) return null;
        const c = proj(diveCam.p.x, diveCam.p.y, diveCam.p.z);
        return c.z < 1 ? { x: c.x, y: c.y } : null;
      },
      doors() {
        if (reef)
          return reef.doors.map((d) => {
            const c = proj(d.x, d.y, d.z), top = proj(d.x, d.y + d.h / 2, d.z), bot = proj(d.x, d.y - d.h / 2, d.z);
            const h = Math.abs(bot.y - top.y);
            return { uid: d.uid, kind: 'tree' as const, x: c.x, y: c.y, w: h * (d.w / d.h), h, z: c.z, dist: Math.hypot(d.x - st.x, d.z - st.z) };
          }).filter((d) => d.z < 1);
        if (!doors) return [];
        return doors.trees.map((t) => {
          const d = doorSpot(t), c = proj(d.x, d.y, d.z), top = proj(d.x, d.y + d.h / 2, d.z), bot = proj(d.x, d.y - d.h / 2, d.z);
          const h = Math.abs(bot.y - top.y);
          return { uid: t.uid, kind: t.kind === 'home' ? ('home' as const) : ('tree' as const), x: c.x, y: c.y, w: h * (d.w / d.h), h, z: c.z, dist: Math.hypot(d.x - st.x, d.z - st.z) };
        }).filter((d) => d.z < 1);
      },
      anchor() {
        const p = proj(st.x, HOVER_Y + 0.6, st.z);
        return { x: p.x, y: p.y };
      },
      project: (x, y, z) => proj(x, y, z),
      frames() {
        return idleFrames ? idleFrames.frames().map((f) => ({ ...f, x: f.x, y: f.y })).filter((f) => f.x > -f.d && f.x < innerWidth + f.d && f.y > -f.d && f.y < innerHeight) : [];
      },
      obstacles() {
        const a = proj(st.x, HOVER_Y + 0.6, st.z), t = proj(st.x, HOVER_Y + 0.6 + HERO_DRAW_H, st.z);
        const hh = Math.max(90, Math.abs(a.y - t.y));
        const hero = { x: a.x - Math.max(100, hh * 0.95), y: a.y - hh * 1.05, w: Math.max(200, hh * 1.9), h: hh * 2 };
        const friends: { id: number; x: number; y: number; w: number; h: number }[] = [];
        for (const f of st.friends) {
          if (f.taken) continue;
          const c = proj(f.x, f.y, f.z), u = proj(f.x, f.y + FIG * 0.6, f.z);
          const h = Math.max(40, Math.abs(c.y - u.y) * 2), w = h;
          if (c.x > -w && c.x < innerWidth + w && c.y > -h && c.y < innerHeight + h) friends.push({ id: f.id, x: c.x - w / 2, y: c.y - h * 0.55, w, h });
        }
        return { hero, friends };
      },
      stats: () => ({ calls: lastCalls, tris: lastTris, fps, fpsMin: fpsMin === 99 ? fps : fpsMin, dpr: DPRS[dprI], tier, cpuMs, subMs, f3d: fv2 || kits ? Math.min(N3, st.friends.length) : f3dPool.filter((p) => p.g.visible).length }),
      fx(x, y) {
        if (!fx) return;
        const r = renderer.domElement.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), cam);
        const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
        if (hit) fx.ripple(hit.x, hit.z, HOVER_Y + 0.25);
      },
    };
    onView(viewApi);
    const dropHandle = setHandle('__meadow', {
      /** QA: the Jupiter landing's read-out, and one fixed frame in manual time */
      landing: () => landing?.state() ?? null,
      departure: () => departure?.state() ?? null,
      step: (d: number) => { stepping = true; try { const n = Math.max(1, Math.ceil(d / 0.05 - 1e-9)); for (let i = 0; i < n; i++) { forcedDt = d / n; loop(); } } finally { stepping = false; forcedDt = null; } },
      st, renderer, scene, cam, parts, view: viewApi, geki: gekiRig,
      /** My Tree's growth (lab): the stage shown, play a stage change, and the tree's own cost (draws / triangles) */
      get growStage() {
        return grow ? grow.to : homeShown;
      },
      growTo(n: number) {
        growOverride = clampStage(n);
      },
      homeStats() {
        if (!homeKit) return null;
        const tri = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
        const tree = tri(useSprout(homeShown) ? homeKit.sprout!.im.geometry : homeKit.im.geometry), deco = tri(homeKit.deco.geometry), props = tri(homeKit.props.geometry);
        const hulls = (homeKit.hull ? tree : 0) + (homeKit.propsHull ? props : 0);
        return { stage: homeShown, scale: homeK, heightW: +homeHW.toFixed(2), tree, deco, props, hulls, total: tree + deco + props + hulls, draws: 2 + (homeKit.hull ? 1 : 0) + (props ? 1 + (homeKit.propsHull ? 1 : 0) : 0) + (stageFx?.mesh.visible ? 1 : 0) };
      },
      get ready() {
        return heroIn;
      },
      /** lab / screens: is this friend drawn (inside the draw radius and risen in)? A friend not drawn yet cannot be tapped */
      friendShown: (id: number) => FR_IN <= 0 || friendShown(id),
      /** measuring: render the current frame n times (waiting for the GPU each time); ms per frame, plus the loop's own CPU ms */
      bench(n = 30) {
        const gl = renderer.getContext();
        const px1 = new Uint8Array(4);
        const t0 = performance.now();
        for (let i = 0; i < n; i++) {
          renderer.info.reset();
          if (post) post.render(scene, cam);
          else renderer.render(scene, cam);
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1); // waits for the GPU (finish() alone may not)
        }
        return { ms: (performance.now() - t0) / n, cpuMs, subMs, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
      },
    }, { renderer: { info: { render: { get frame() { return renderer.info.render.frame; } } } }, get ready() { return heroIn; } });

    return () => {
      dropHandle();
      gone = true;
      if (!island) setLiveSkyDisc(null);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('meadow:depart', onDepart);
      departure?.dispose();
      landing?.dispose();
      mini?.dispose();
      for (const p of f3dPool) p.api.dispose();
      animalFriends?.dispose();
      for (const d of disposables) d.dispose();
      disposeToonRamp();
      renderer.dispose();
      // give the WebGL context back now (the gallery opens its own while the meadow is closed: one context at a time)
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st]);
  return <div ref={host} style={{ position: 'absolute', inset: 0 }} />;
}
