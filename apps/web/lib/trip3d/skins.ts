/**
 * Per-planet skins for the shared trip engine (client 2026-12-16): the engine is the same everywhere — forward into the
 * screen, hold to move/steer, tap to collect into Bluena, review at the end — and a skin only says what you look like,
 * what the world is, what you collect, and how fast. Only Jupiter is built (the prototype at /lab/trip-jupiter);
 * the others are listed with their agreed forms so the engine stays general. See design/spec/trip-engine.md.
 */
import type { TripSkinMotion } from './engine';
import type { SphereCfg, WorldCfg } from './world';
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
    /** per model: the art.cards indices of its baked impostor cards (a far tree is drawn as one of these, a bottom-anchored card of unit height) */
    impostors?: number[][];
    /** decor cards (billboards): `anchor` bottom = stands on its base point, center = floats */
    cards?: { src: string; aspect: number; h: number; anchor: 'bottom' | 'center'; opacity?: number; /** shrink away within this distance of the camera (big painted clusters up close are only a blob) */ nearFade?: number }[];
    /** the other members' minis seen from behind / the side / the front: path prefixes; the file is <prefix><N>.webp */
    minis?: { back: string; side: string; front: string };
    wings?: { atlas: string; left: [number, number, number, number]; right: [number, number, number, number] };
    frame?: string;
    /** the underwater skin (canvas 'sea'): game shells (closed + open picture each), the bubble, fish for the schools, your shell sub, the seabed tile */
    sea?: { shells: { closed: string; open: string }[]; bubble: string; fish: string[]; sub: string; ground: string };
  };
  /** the chunk world's layout (see ./world) */
  world: WorldCfg;
  /** which renderer draws it (default: the forest flight, TripCanvas); `sea` = the game-shell seabed, SeaCanvas; `roll` = the ground-rolling kororin (RollCanvas) */
  canvas?: 'forest' | 'sea' | 'roll' | 'sphere';
  /** the CLOSED-sphere world (canvas 'sphere'; ./engineSphere.ts, world/sphereCells.ts): a small planet you can circle, home at its centre. `world` stays for the flat engine */
  sphere?: SphereCfg;
  /** foliage experiment switches (lab `?foliage=` letters): a = brush-stroke crowns, b = painterly screen pass, c = giant trunks, d/none = baked models only */
  foliage?: string;
  /** texts and colours of the trip page (default: the Jupiter forest's) */
  ui?: { hint: string; hintLand: string; compass: string; landmarks: string; accent: string; ink: string; panel: string };
};

/** Jupiter: butterfly wings grow from your back; you fly (seen from behind) through the endless forest sky among other members' winged minis */
export const JUPITER: TripSkin = {
  planet: 'jupiter',
  title: '森の蝶の旅',
  goal: '気になる子を見つけたら、タップしてブルーナにしまおう',
  form: 'butterfly',
  motion: { speed: 12, accel: 2.4, steer: 7, turn: 0.95, yRange: [3, 330], duration: 150, finale: 55, captureRange: 150 },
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
      // leaf clusters hung round the tree crowns (ui-art queue design/style-ac-tripjup4-queue.json)
      { src: '/lab/trip-jupiter/leaves-a.webp', aspect: 800 / 594, h: 20, anchor: 'center', nearFade: 34 },
      { src: '/lab/trip-jupiter/leaves-b.webp', aspect: 800 / 600, h: 20, anchor: 'center', nearFade: 34 },
      // baked impostor cards of the two tree models (public/models3d/jupiter/manifest.json): far trees are these, near ones the 3D model
      { src: '/models3d/jupiter/tree-card-a.webp', aspect: 0.951, h: 1, anchor: 'bottom' },
      { src: '/models3d/jupiter/tree-card-b.webp', aspect: 0.951, h: 1, anchor: 'bottom' },
      { src: '/models3d/jupiter/tree-forest-card-a.webp', aspect: 0.834, h: 1, anchor: 'bottom' },
      { src: '/models3d/jupiter/tree-forest-card-b.webp', aspect: 0.834, h: 1, anchor: 'bottom' },
    ],
    impostors: [[13, 14], [15, 16]],
    // the 3D modelling lab's shipped trees (public/models3d/jupiter/manifest.json): the round broad tree and the narrower forest tree
    models: ['/models3d/jupiter/tree.glb', '/models3d/jupiter/tree-forest.glb'],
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
  canvas: 'sphere',
  // the closed planet: a lap (2πR ≈ 1070) takes ~89 s at cruising speed 12; My Tree stands at `home`, you start `startDist` away looking at it
  sphere: {
    seed: 7,
    R: 170,
    N: 6,
    view: 150,
    startDist: 150,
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
    leaves: { cards: [11, 12], per: 7 },
    landmark: { every: 30, ring: 4, homeH: 130, friendH: 95, home: [0, 0, 1] },
    // fly straight up above the canopy (My Tree's crown is the highest point) through the cloud layer: a sky world with four big genre islands
    sky: {
      cloud: [150, 186],
      islandCard: 2,
      islands: [
        { name: 'おすすめ', az: 0.35, dist: 60, y: 255, scale: 12 },
        { name: 'トレンド', az: 1.95, dist: 74, y: 280, scale: 10 },
        { name: '友達', az: 3.5, dist: 62, y: 250, scale: 11 },
        { name: '新着', az: 5.0, dist: 78, y: 272, scale: 10 },
      ],
      secret: true,
    },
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
  canvas: 'roll',
  ui: { hint: '長押しで、ゆびの方へころがる・見えたコロリンをタップでジャンプ', hintLand: '左でころがる・右でしまう', compass: 'マイレコード', landmarks: 'ブースト輪', accent: '#6a5acd', ink: '#2d2457', panel: '#f6eefc' },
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

/**
 * Neptune: you ride your own shell submarine (your home mini in its bubble sits in the shell) through an endless tiny-planet seabed full
 * of GAME SHELLS — giant clams and conches built like capsule / claw / arcade machines (client 2026-12-16: 'ゲーム貝'). Tap a shell: you
 * dash to it, it opens, its bubble floats out and Bluena draws the work in. Free bubbles drift above (the story ones). Coral, kelp and
 * rock gates are decor cards; fish schools (boids) swim past. See design/spec/trip-engine.md "海王星".
 */
export const NEPTUNE: TripSkin = {
  planet: 'neptune',
  title: 'ゲーム貝の海',
  goal: '貝をタップして、あいたシャボン玉をブルーナにしまおう',
  form: 'shell-sub',
  canvas: 'sea',
  motion: { speed: 9, accel: 2.4, steer: 6, turn: 0.95, yRange: [2.5, 42], startY: 9, duration: 150, finale: 30, captureRange: 80, turnEase: 2.2, climbEase: 2.6 },
  lens: { fisheye: 0.2, curve: 0.65 },
  fog: '#6a9fd0',
  sky: '#7aa8d6',
  ground: '#7d8fb8',
  finaleSky: '#a9c0ea',
  ui: { hint: '長押しで泳ぐ・ゆびの方へ・見えた貝やシャボン玉をタップ', hintLand: '左でおよぐ・右でしまう', compass: 'ゲーム貝の広場', landmarks: 'か所のゲーム貝の広場に行ったよ', accent: '#3d79b8', ink: '#16315a', panel: '#e9f3ffcc' },
  art: {
    cards: [
      { src: '/lab/trip-neptune/coral1.webp', aspect: 768 / 1152, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-neptune/coral2.webp', aspect: 896 / 600, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-neptune/coral3.webp', aspect: 768 / 1152, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-neptune/kelp.webp', aspect: 768 / 1152, h: 1, anchor: 'bottom' },
      { src: '/lab/trip-neptune/rock.webp', aspect: 896 / 600, h: 1, anchor: 'bottom' },
    ],
    sea: {
      shells: [1, 2, 3, 4].map((n) => ({ closed: `/lab/trip-neptune/s${n}c.webp`, open: `/lab/trip-neptune/s${n}o.webp` })),
      bubble: '/lab/trip-neptune/bubble.webp',
      fish: ['/lab/trip-neptune/fish1.webp', '/lab/trip-neptune/fish2.webp'],
      sub: '/lab/trip-neptune/sub.webp',
      ground: '/lab/trip-neptune/ground.webp',
    },
    backdrop: '/lab/trip-neptune/far.webp',
    minis: { back: '', side: '', front: '/ac/sample/neptune/p' },
  },
  world: {
    seed: 11,
    cell: 30,
    radius: 4,
    decor: [
      { card: 0, p: 0.55, max: 2, y: [0, 0], scale: [4, 9] },
      { card: 1, p: 0.5, max: 2, y: [0, 0], scale: [2.6, 5] },
      { card: 2, p: 0.45, max: 2, y: [0, 0], scale: [4, 8] },
      { card: 3, p: 0.7, max: 3, y: [0, 0], scale: [6, 15] },
      { card: 4, p: 0.07, max: 1, y: [0, 0], scale: [12, 20], clearOfLandmark: 60 },
    ],
    creatures: { p: 0.16, max: 2, y: [5, 34], count: 8, stories: 0.35, ground: [0.2, 0.5], spawn: [45, 90] },
    landmark: {
      every: 30,
      forced: [[0, -4]],
      ring: 8,
      props: [
        { card: 4, n: 2, r: [14, 24], y: [0, 0], scale: [22, 30] },
        { card: 0, n: 7, r: [10, 40], y: [0, 0], scale: [7, 11] },
        { card: 2, n: 5, r: [12, 38], y: [0, 0], scale: [7, 10] },
        { card: 3, n: 6, r: [10, 40], y: [0, 0], scale: [10, 16] },
      ],
    },
    finale: {
      props: [
        { card: 4, dx: 0, dz: 0, y: 0, scale: 46 },
        { card: 4, dx: -44, dz: 18, y: 0, scale: 30 },
        { card: 4, dx: 44, dz: -18, y: 0, scale: 30 },
        { card: 0, dx: -20, dz: 28, y: 0, scale: 11 },
        { card: 2, dx: 22, dz: 30, y: 0, scale: 10 },
        { card: 3, dx: -30, dz: -22, y: 0, scale: 16 },
        { card: 3, dx: 32, dz: 24, y: 0, scale: 16 },
        { card: 1, dx: 8, dz: -34, y: 0, scale: 6 },
      ],
    },
  },
};


/** the lab's foliage comparison (?foliage=a|b|c|d, letters combine: ac, abc …): returns the skin with that variant applied */
export function foliageSkin(skin: TripSkin, flags: string): TripSkin {
  const f = flags.toLowerCase();
  if (!skin.sphere) return skin;
  let sp: SphereCfg = skin.sphere;
  let motion = skin.motion;
  if (f.includes('c')) {
    // colossal trunks: the canopy is high above (seen from below as a distant ceiling), My Tree higher still, the cloud layer and islands raised above it
    const k = 1.8;
    sp = {
      ...sp,
      decor: sp.decor.map((d) => (d.model != null ? { ...d, p: d.p * 0.6, scale: [d.scale[0] * k, d.scale[1] * k] as [number, number], clearOfLandmark: (d.clearOfLandmark ?? 0) * 1.4, crown: d.crown ? { y0: 0.62, r: 0.4 } : d.crown } : d)),
      landmark: { ...sp.landmark, homeH: 200, friendH: 150 },
      startDist: 205,
      creatures: { ...sp.creatures, y: [10, 150] },
      sky: sp.sky ? { ...sp.sky, cloud: [236, 272], islands: sp.sky.islands.map((i) => ({ ...i, y: i.y + 90 })) } : sp.sky,
    };
    motion = { ...motion, yRange: [motion.yRange[0], 440] };
  }
  if (f.includes('a')) sp = { ...sp, leaves: undefined };
  return { ...skin, sphere: sp, motion, foliage: f };
}
