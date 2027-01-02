import { GROWTH_THRESHOLDS } from '@/lib/planet/planets';

/**
 * MY URANUS (天王星, the members' 3D works): the numbers of design/spec/moon-core/URANUS-DESIGN-V2.md section 5 (owner's pick 2027-01-02). World units = the plaza's; the animal is RIDER_H tall.
 * マイバルーン (My Balloon) = the plump stitched patchwork balloon that sits in the middle, enterable, past works inside. 推しのバルーン = 8 patchwork balloons with a planet ring and a small house; they float in the sky and come DOWN to their landing
 * place when the visitor gets near. Pure data, no three.js.
 */
export const NAMES = { mine: 'マイバルーン', oshi: '推しのバルーン' } as const;
export type CraftGenreId = 'figure' | 'diorama' | 'fashion' | 'food' | 'building' | 'creature' | 'robot' | 'vehicle';
export type OshiBase = 'oshi-a' | 'oshi-b' | 'oshi-c';
/** patch colours replace the painted [blue, pink, mint, lilac] of the base model; ring = which painted ring band (bands.webp row 0-3); ring order so that neighbours never share a base shape */
export const GENRES: readonly { id: CraftGenreId; word: string; base: OshiBase; hex: string; patches: readonly [string, string, string, string]; ring: 0 | 1 | 2 | 3 }[] = [
  { id: 'figure', word: 'フィギュア', base: 'oshi-a', hex: '#a9c4ea', patches: ['#a9c4ea', '#f3c0c6', '#cfe3d2', '#d8c8ea'], ring: 0 },
  { id: 'diorama', word: 'ジオラマ', base: 'oshi-b', hex: '#a9d6ba', patches: ['#a9d6ba', '#f6e0a0', '#b9d3f1', '#f3c0c6'], ring: 2 },
  { id: 'fashion', word: 'ファッション', base: 'oshi-c', hex: '#f2a9bf', patches: ['#f2a9bf', '#d8b8ec', '#fbdfe6', '#f8cfa8'], ring: 1 },
  { id: 'food', word: 'たべもの', base: 'oshi-a', hex: '#f7c29b', patches: ['#f7c29b', '#f3b9c4', '#f5e5a3', '#b9dcb8'], ring: 2 },
  { id: 'building', word: 'たてもの', base: 'oshi-b', hex: '#c4afe8', patches: ['#c4afe8', '#f3c6d6', '#bcd6f2', '#f5e3b5'], ring: 1 },
  { id: 'creature', word: 'いきもの', base: 'oshi-a', hex: '#a493de', patches: ['#a493de', '#9cc8ea', '#f0b6dc', '#bfe6d6'], ring: 0 },
  { id: 'robot', word: 'ロボット', base: 'oshi-c', hex: '#93cbd8', patches: ['#93cbd8', '#b9c3ee', '#e3eaf3', '#f6d3a1'], ring: 3 },
  { id: 'vehicle', word: 'のりもの', base: 'oshi-b', hex: '#86aee4', patches: ['#86aee4', '#f6d98e', '#cfe3f5', '#f3b3b0'], ring: 3 },
];
export const genreOf = (id: string | null) => GENRES.find((g) => g.id === id) ?? null;

/** the animal is drawn this tall */
export const RIDER_H = 2.2;
/** My Balloon at full growth: height (flag pole top), the door stand in front of the steps, the circle nobody walks or rides through */
export const MY = { height: 18, stand: { x: 0, z: 10.7 }, body: 9.2, R: 14.2 } as const;
export const OSHI = { ringR: 30, R: 6.5, /** height of a balloon + house without the stair, by base */ height: { 'oshi-a': 9.4, 'oshi-b': 7.6, 'oshi-c': 10 } as Record<OshiBase, number>, /** the house floor over the ground when it is down */ floor: 2.5, stand: { x: 2.6, z: 3.4 }, /** the balloon starts to come down / is down at this distance of the visitor */ far: 20, near: 9 } as const;
export type Site = { id: string; kind: 'my' | 'oshi'; genre: CraftGenreId | null; cx: number; cz: number; R: number; /** where the balloon floats while nobody is near: x, height above the curved ground, z */ sky: readonly [number, number, number] };
export const MY_SITE: Site = { id: 'my', kind: 'my', genre: null, cx: 0, cz: 0, R: MY.R, sky: [0, 0, 0] };
/** the sky places: the four northern balloons frame My Balloon in the phone's start view (goal painting uranusG2), the others hang over their landing place */
const SKY: readonly (readonly [number, number, number])[] = [[9.6, 19.5, -13], [13.4, 8.5, -7], [27, 13, -9], [27, 9, 7], [-27, 10, 8], [-27, 12, -8], [-13.2, 9.5, -7], [-8.9, 20.5, -15]];
/** azimuth of the 8 places from north (-z), degrees: even, with a wider gap in the south for the start path */
const AZ = [22.5, 62, 101, 140, 220, 259, 298, 337.5] as const;
export const OSHI_SITES: readonly Site[] = GENRES.map((g, i) => { const a = (AZ[i] * Math.PI) / 180; return { id: `oshi-${g.id}`, kind: 'oshi' as const, genre: g.id, cx: Math.sin(a) * OSHI.ringR, cz: -Math.cos(a) * OSHI.ringR, R: OSHI.R, sky: SKY[i] }; });
export const ALL_SITES: readonly Site[] = [MY_SITE, ...OSHI_SITES];
export const siteById = (id: string | null): Site | null => ALL_SITES.find((s) => s.id === id) ?? null;
export const siteAt = (x: number, z: number): Site | null => ALL_SITES.find((s) => Math.hypot(x - s.cx, z - s.cz) < s.R) ?? null;
const sm = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x); };
/** 0 = floating at its sky place, 1 = down at its landing place, by the visitor's distance from the landing place */
export const landed = (s: Site, x: number, z: number): number => sm((OSHI.far - Math.hypot(x - s.cx, z - s.cz)) / (OSHI.far - OSHI.near));

export const START = { x: 0, z: 21.5, heading: Math.PI } as const;
export const MOVE = { cruise: 7, turnRate: 1.7, accel: 8, brake: 11, walk: 3.4, dismountSec: 0.8, standSec: 0.8, arrive: 0.7, rim: 1 } as const;

/** growth by the works inside (the template thresholds 1-3-6-11-20-33-55-88): the balloon swells and gets its parts one by one */
export const GROWTH_PARTS = ['cloth', 'small', 'door', 'pots', 'path', 'plinths', 'ropes', 'deck', 'flag'] as const;
export type GrowthPart = (typeof GROWTH_PARTS)[number];
export const GROWTH_SCALE = [0.3, 0.42, 0.58, 0.66, 0.76, 0.83, 0.9, 0.95, 1] as const;
export const hasPart = (stage: number, p: GrowthPart): boolean => GROWTH_PARTS.indexOf(p) <= stage;
export const stageOfWorks = (n: number): number => Math.min(8, GROWTH_THRESHOLDS.filter((t) => n >= t).length);
export const hasDoor = (stage: number): boolean => stage >= 2;
/** the inside keeps at most this many past works */
export const PAST_CAP = 88, FAN = 8, FLY_MS = 88 * 3_600_000;
