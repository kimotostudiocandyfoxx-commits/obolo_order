/**
 * Per-planet skins for the shared trip engine (client 2026-12-16): the engine is the same everywhere — forward into the
 * screen, hold to move/steer, tap to collect into Bluena, review at the end — and a skin only says what you look like,
 * what the world is, what you collect, and how fast. Only Jupiter is built (the prototype at /lab/trip-jupiter);
 * the others are listed with their agreed forms so the engine stays general. See design/spec/trip-engine.md.
 */
import type { TripSkinMotion } from './engine';

export type AvatarForm = 'butterfly' | 'jellyfish' | 'cloud-board' | 'flying-book' | 'shell-sub' | 'kororin' | 'mufo' | 'balloon';

export type TripSkin = {
  planet: string;
  /** the trip's Japanese title and the one-line goal */
  title: string;
  goal: string;
  form: AvatarForm;
  motion: TripSkinMotion;
  /** colours: the haze far away and the page behind the canvas */
  fog: string;
  sky: string;
  /** art (public paths) */
  art: {
    backdrop?: string;
    bands?: string[];
    cards?: { src: string; aspect: number; h: number; side: 'both' | 'high'; gap: number; spread: [number, number] }[];
    clouds?: string[];
    carriers?: string[];
    wings?: { atlas: string; left: [number, number, number, number]; right: [number, number, number, number] };
    frame?: string;
  };
};

/** Jupiter: butterfly wings grow from your back; you fly through the forest sky to the butterflies carrying works */
export const JUPITER: TripSkin = {
  planet: 'jupiter',
  title: '森の蝶の旅',
  goal: '気になる蝶を見つけたら、タップしてブルーナにしまおう',
  form: 'butterfly',
  motion: { speed: 6.2, accel: 2.6, steer: 4.2, xRange: 4.6, yRange: [1.4, 6.4], length: 520, itemGap: 15, captureRange: 15 },
  fog: '#e9cf98',
  sky: '#f3dba8',
  art: {
    backdrop: '/planets/jupiter/show/a-far.webp',
    bands: ['/planets/jupiter/show/a-mid.webp', '/planets/jupiter/show/a-front.webp'],
    cards: [
      { src: '/lab/trip-jupiter/tree.webp', aspect: 1024 / 1536, h: 16, side: 'both', gap: 16, spread: [7, 13] },
      { src: '/lab/trip-jupiter/vine.webp', aspect: 1024 / 1536, h: 7, side: 'high', gap: 23, spread: [3.5, 8] },
      { src: '/lab/trip-jupiter/island.webp', aspect: 1536 / 1024, h: 6, side: 'high', gap: 41, spread: [9, 18] },
      { src: '/lab/trip-jupiter/flowers.webp', aspect: 1, h: 2.2, side: 'both', gap: 11, spread: [4, 9] },
    ],
    clouds: ['/ac/sky/jupiter/c0.webp', '/ac/sky/jupiter/c1.webp', '/ac/sky/jupiter/c2.webp'],
    carriers: ['/planets/jupiter/show/bfly-gold.webp', '/planets/jupiter/show/bfly-pink.webp', '/planets/jupiter/show/bfly-sky.webp'],
    wings: { atlas: '/rig/minis2/jupiter/atlas.webp', left: [0, 0, 197, 359], right: [201, 0, 197, 356] },
    frame: '/planets/jupiter/show/frame.webp',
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
