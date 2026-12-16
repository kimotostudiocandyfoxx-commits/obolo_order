/**
 * Per-planet skins for the shared trip engine (client 2026-12-16): the engine is the same everywhere — forward into the
 * screen, hold to move/steer, tap to collect into Bluena, review at the end — and a skin only says what you look like,
 * what the world is, what you collect, and how fast. Only Jupiter is built (the prototype at /lab/trip-jupiter);
 * the others are listed with their agreed forms so the engine stays general. See design/spec/trip-engine.md.
 */
import type { TripSkinMotion } from './engine';
import type { WorldCfg } from './world';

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
};

/** Jupiter: butterfly wings grow from your back; you fly (seen from behind) through the endless forest sky among other members' winged minis */
export const JUPITER: TripSkin = {
  planet: 'jupiter',
  title: '森の蝶の旅',
  goal: '気になる子を見つけたら、タップしてブルーナにしまおう',
  form: 'butterfly',
  motion: { speed: 12, accel: 2.4, steer: 7, turn: 0.95, yRange: [3, 90], duration: 150, finale: 55, captureRange: 150 },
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
    // the 3D modelling lab's shipped trees (public/models3d/jupiter/manifest.json): the round broad tree and the narrower forest tree
    models: ['/models3d/jupiter/tree.glb', '/models3d/jupiter/tree-forest.glb'],
    minis: { back: '/lab/trip-jupiter/back-p', side: '/lab/trip-jupiter/side-p', front: '/ac/sample/jupiter/p' },
    wings: { atlas: '/rig/minis2/jupiter/atlas.webp', left: [0, 0, 197, 359], right: [201, 0, 197, 356] },
    frame: '/planets/jupiter/show/frame.webp',
  },
  world: {
    seed: 7,
    // a CLOSED small planet: a lap (2πR ≈ 1070) takes ~89 s at cruising speed 12; home (My Tree) at its centre point
    R: 170,
    N: 6,
    view: 150,
    decor: [
      // giant trees (3D models, instanced; scale = height in units): trunks like towers, crowns you can rise above
      { card: 0, model: 0, p: 0.2, max: 1, y: [0, 0], scale: [50, 85], landmarkTree: true, clearOfLandmark: 110, solid: 0.085, solidTop: 0.55, crown: { y0: 0.5, r: 0.46 } },
      { card: 0, model: 1, p: 0.2, max: 1, y: [0, 0], scale: [40, 72], clearOfLandmark: 110, solid: 0.085, solidTop: 0.55, crown: { y0: 0.5, r: 0.46 } },
      { card: 1, p: 0.45, max: 1, y: [30, 62], scale: [2, 3.4], clearOfLandmark: 50 },
      { card: 2, p: 0.35, max: 1, y: [38, 88], scale: [2.6, 4.2], clearOfLandmark: 50 },
      { card: 3, p: 0.9, max: 3, y: [0, 0], scale: [2.2, 4.4] },
      { card: 4, p: 0.4, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 5, p: 0.3, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 6, p: 0.3, max: 1, y: [100, 135], scale: [6, 10] },
      { card: 7, p: 0.5, max: 2, y: [0, 0], scale: [0.8, 1.7] },
      { card: 8, p: 0.5, max: 2, y: [0, 0], scale: [0.8, 1.7] },
      { card: 9, p: 0.4, max: 1, y: [0, 0], scale: [0.8, 2] },
      { card: 10, p: 0.4, max: 1, y: [0, 0], scale: [0.8, 2] },
    ],
    creatures: { p: 0.1, max: 2, y: [8, 75], count: 8, stories: 0.15 },
    landmark: { every: 30, ring: 4, homeH: 130, friendH: 95, home: [0, 0, 1] },
    startDist: 150,
  },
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
