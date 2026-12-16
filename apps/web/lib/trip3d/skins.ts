/**
 * Per-planet skins for the shared trip engine (client 2026-12-16): the engine is the same everywhere — forward into the
 * screen, hold to move/steer, tap to collect into Bluena, review at the end — and a skin only says what you look like,
 * what the world is, what you collect, and how fast. Only Jupiter is built (the prototype at /lab/trip-jupiter);
 * the others are listed with their agreed forms so the engine stays general. See design/spec/trip-engine.md.
 */
import type { TripSkinMotion } from './engine';
import type { WorldCfg } from './world';
export type { RollCfg } from './roll';

/** strong distortion stays off for fast flight */
export const LENS_FLIGHT_MAX = 0.5;
export const DEFAULT_LENS = { fisheye: 0.15, curve: 0.2 };

export type AvatarForm = 'butterfly' | 'jellyfish' | 'cloud-board' | 'flying-book' | 'shell-sub' | 'kororin' | 'mufo' | 'balloon';

export type TripSkin = {
  planet: string;
  /** the trip's Japanese title and the one-line goal */
  title: string;
  goal: string;
  form: AvatarForm;
  motion: TripSkinMotion;
  /**
   * The camera lens, shared by every planet's skin (a parameter, so a planet can be tried flatter or rounder):
   * - fisheye 0..1: widens the field of view (55° → 85°) for a rounder, "tiny planet" feel
   * - curve 0..1: bends the world down away from you (a curved horizon), done in the vertex shader (no post pass)
   * Default is mild. Both are capped at LENS_FLIGHT_MAX while flying fast (motion-sickness care); ?lens=f,c overrides in the lab.
   */
  lens: { fisheye: number; curve: number };
  /** colours: the haze far away and the page behind the canvas */
  fog: string;
  sky: string;
  /** the colour of the deep canopy far below, and the warm sky the finale fades to */
  ground: string;
  finaleSky: string;
  /** art (public paths) */
  art: {
    /** the far painting, wrapped around you as a 360° panorama */
    backdrop?: string;
    /** two painted tree-line bands, wrapped as rings below you (parallax when you turn) */
    bands?: string[];
    /** giant 3D models (instanced GLB, unit height; a decor spec's `model` indexes this list) */
    models?: string[];
    /** decor cards (billboards): `anchor` bottom = stands on its base point, center = floats */
    cards?: { src: string; aspect: number; h: number; anchor: 'bottom' | 'center'; opacity?: number }[];
    /** the other members' minis seen from behind / the side / the front: path prefixes; the file is <prefix><N>.webp */
    minis?: { back: string; side: string; front: string };
    wings?: { atlas: string; left: [number, number, number, number]; right: [number, number, number, number] };
    frame?: string;
  };
  /** the chunk world's layout (see ./world) */
  world: WorldCfg;
  /** words the lab shows: what the compass points at, and how the trip's landmarks are counted; the first-run hint */
  labels?: { compass: string; landmarks: string; hint: string; hintLand: string };
};

/** Jupiter: butterfly wings grow from your back; you fly (seen from behind) through the endless forest sky among other members' winged minis */
export const JUPITER: TripSkin = {
  planet: 'jupiter',
  title: '森の蝶の旅',
  goal: '気になる子を見つけたら、タップしてブルーナにしまおう',
  form: 'butterfly',
  motion: { speed: 12, accel: 2.4, steer: 7, turn: 0.95, yRange: [3, 90], duration: 150, finale: 30, captureRange: 150 },
  lens: { fisheye: 0.15, curve: 0.55 },
  fog: '#b7c59a',
  sky: '#f3dba8',
  ground: '#3d5226',
  finaleSky: '#f0b977',
  art: {
    backdrop: '/planets/jupiter/show/a-far.webp',
    bands: ['/planets/jupiter/show/a-mid.webp', '/planets/jupiter/show/a-front.webp'],
    cards: [
      { src: '/lab/trip-jupiter/tree.webp', aspect: 1024 / 1536, h: 16, anchor: 'bottom' },
      { src: '/lab/trip-jupiter/vine.webp', aspect: 1024 / 1536, h: 7, anchor: 'center' },
      { src: '/lab/trip-jupiter/island.webp', aspect: 1.488, h: 6, anchor: 'center' },
      { src: '/lab/trip-jupiter/flowers.webp', aspect: 1, h: 2.4, anchor: 'bottom' },
      { src: '/ac/sky/jupiter/c0.webp', aspect: 133 / 85, h: 4.5, anchor: 'center', opacity: 0.6 },
      { src: '/ac/sky/jupiter/c1.webp', aspect: 1.6, h: 4.5, anchor: 'center', opacity: 0.6 },
      { src: '/ac/sky/jupiter/c2.webp', aspect: 1.6, h: 4.5, anchor: 'center', opacity: 0.6 },
      // giant flowers and mushrooms on the forest floor (painted, ui-art queue design/style-ac-tripjup3-queue.json)
      { src: '/lab/trip-jupiter/flower-a.webp', aspect: 2 / 3, h: 9, anchor: 'bottom' },
      { src: '/lab/trip-jupiter/flower-b.webp', aspect: 2 / 3, h: 9, anchor: 'bottom' },
      { src: '/lab/trip-jupiter/shroom-a.webp', aspect: 1, h: 9, anchor: 'bottom' },
      { src: '/lab/trip-jupiter/shroom-b.webp', aspect: 1, h: 9, anchor: 'bottom' },
    ],
    // tree-A is a flat olive wash with little to see up close — B and C carry the forest
    models: ['/models3d/jupiter/tree-B.glb', '/models3d/jupiter/tree-C.glb'],
    minis: { back: '/lab/trip-jupiter/back-p', side: '/lab/trip-jupiter/side-p', front: '/ac/sample/jupiter/p' },
    wings: { atlas: '/rig/minis2/jupiter/atlas.webp', left: [0, 0, 197, 359], right: [201, 0, 197, 356] },
    frame: '/planets/jupiter/show/frame.webp',
  },
  world: {
    seed: 7,
    cell: 40,
    radius: 4,
    decor: [
      // giant trees (3D models, instanced; scale = height in units): trunks like towers, crowns you can rise above
      { card: 0, model: 0, p: 0.2, max: 1, y: [0, 0], scale: [50, 85], landmarkTree: true, clearOfLandmark: 150, solid: 0.085, solidTop: 0.55, crown: { y0: 0.5, r: 0.46 } },
      { card: 0, model: 1, p: 0.2, max: 1, y: [0, 0], scale: [40, 72], clearOfLandmark: 150, solid: 0.085, solidTop: 0.55, crown: { y0: 0.5, r: 0.46 } },
      { card: 1, p: 0.45, max: 1, y: [30, 62], scale: [2, 3.4], clearOfLandmark: 40 },
      { card: 2, p: 0.35, max: 1, y: [38, 88], scale: [2.6, 4.2], clearOfLandmark: 40 },
      { card: 3, p: 0.9, max: 3, y: [0, 0], scale: [2.2, 4.4] },
      { card: 4, p: 0.4, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 5, p: 0.3, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 6, p: 0.3, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 7, p: 0.5, max: 2, y: [0, 0], scale: [0.8, 1.7] },
      { card: 8, p: 0.5, max: 2, y: [0, 0], scale: [0.8, 1.7] },
      { card: 9, p: 0.4, max: 1, y: [0, 0], scale: [0.8, 2] },
      { card: 10, p: 0.4, max: 1, y: [0, 0], scale: [0.8, 2] },
    ],
    creatures: { p: 0.14, max: 2, y: [8, 75], count: 8, stories: 0.15 },
    landmark: { every: 70, forced: [[0, -6]], ring: 4 },
  },
};

/**
 * Saturn (client 2026-12-16): the member IS their own hooded kororin (a night-sky ball with the face under the hood) and ROLLS
 * on the tiny planet of Saturn's rings — hold = roll toward the finger with momentum, gentle slopes, small jumps off mounds,
 * boost rings; tap = a big springy leap to another member's kororin, which goes into Bluena. At the centre stands the member's
 * own マイレコード (a giant painted record): home base and the return point, visible from afar (the compass points at it).
 * Rolling skin: motion.roll switches the engine's ground mode (lib/trip3d/roll.ts); the renderer is components/trip3d/RollCanvas.tsx.
 */
export const SATURN: TripSkin = {
  planet: 'saturn',
  title: 'コロリンの輪っかころがり',
  goal: 'ころがって、ほかのコロリンにぶつかって、ブルーナにしまおう',
  form: 'kororin',
  motion: {
    speed: 13,
    accel: 22,
    steer: 0,
    turn: 0,
    yRange: [0, 60],
    duration: 150,
    finale: 30,
    captureRange: 70,
    roll: { r: 1.1, accel: 24, drag: 0.55, slope: 14, gravity: 26, boostMul: 1.7, boostTime: 1.8, hop: 7, homeCard: 3, homeScale: 26, gateCard: 4, gateScale: 22, arrive: 16, ringP: 0.35, moundP: 0.5 },
  },
  lens: { fisheye: 0.2, curve: 0.5 },
  fog: '#e7cfe6',
  sky: '#d9c3e8',
  ground: '#b99fc9',
  finaleSky: '#f4c9a8',
  art: {
    backdrop: '/planets/saturn/race/sky-a.webp',
    cards: [
      { src: '/lab/trip-saturn/spire.webp', aspect: 1024 / 1536, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-saturn/boulder.webp', aspect: 1, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-saturn/arch.webp', aspect: 1.5, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-saturn/my-record.webp', aspect: 1, h: 1, anchor: 'bottom' },
      { src: '/planets/saturn/race/gate.webp', aspect: 1100 / 704, h: 1, anchor: 'bottom' },
      { src: '/planets/saturn/race/side-b.webp', aspect: 564 / 720, h: 1, anchor: 'bottom' },
      { src: '/planets/saturn/race/side-c.webp', aspect: 249 / 720, h: 1, anchor: 'bottom' },
    ],
    frame: '/planets/jupiter/show/frame.webp',
  },
  world: {
    seed: 11,
    cell: 36,
    radius: 4,
    clearOrigin: 30,
    decor: [
      { card: 0, p: 0.5, max: 2, y: [0, 0], scale: [5, 9], solid: 0.1, solidTop: 2 },
      { card: 1, p: 0.6, max: 2, y: [0, 0], scale: [2.2, 4.2], solid: 0.3, solidTop: 1.5 },
      { card: 2, p: 0.12, max: 1, y: [0, 0], scale: [7, 10] },
      { card: 5, p: 0.12, max: 1, y: [0, 0], scale: [8, 12], solid: 0.08, solidTop: 2 },
      { card: 6, p: 0.08, max: 1, y: [0, 0], scale: [12, 16], solid: 0.1, solidTop: 2 },
    ],
    creatures: { p: 0.2, max: 2, y: [0, 0], count: 8, stories: 0 },
    landmark: { every: 40, forced: [], ring: 4, card: { card: 0, scale: 16, sat: 1, satScale: 4 }, creatureY: [0, 0] },
  },
  labels: { compass: 'マイレコード', landmarks: 'ブースト輪', hint: '長押しで、ゆびの方へころがる・見えたコロリンをタップでジャンプ', hintLand: '左でころがる・右でしまう' },
};

/** the other planets' agreed forms (not built yet) — kept here so the engine's choices stay planet-neutral */
export const TRIP_FORMS: Record<string, { form: AvatarForm; ja: string }> = {
  jupiter: { form: 'butterfly', ja: '背中から蝶の羽。蝶になって、作品を運ぶ蝶たちに会いに行く' },
  mercury: { form: 'jellyfish', ja: '自分のクラゲに乗って、光る海を漂う' },
  venus: { form: 'cloud-board', ja: '雲のボード（金斗雲のように）で雲の上をすべる' },
  pluto: { form: 'flying-book', ja: '大きな本に乗る。本が鳥のように羽ばたく' },
  neptune: { form: 'shell-sub', ja: '窓のある貝殻の潜水艦で、貝殻のゲーム街を探索' },
  saturn: { form: 'kororin', ja: 'コロリンになって転がるレース' },
  mars: { form: 'mufo', ja: 'ムーフォーで道を進む（今の火星の旅）' },
  uranus: { form: 'balloon', ja: '気球でセンター街へ。そこからは歩いて回る' },
};
